"""
Caravan Assistant: backend.

Answers international students' questions about their university: academics
and their major, clubs and communities, campus culture and traditions, housing,
dining, health, recreation, careers, arriving in the US, banking and phones.
It uses ONLY official websites, and tailors each answer to the student's
Caravan profile (school, student type, country, degree, major, field of
interest, interests and the student organizations they belong to).

Schools are loaded from schools.json (same folder): Georgia Tech plus the
schools on Niche's "2027 Top Colleges for International Students" list. Each
entry has its official domains, international office and a directory of
official pages by topic. Georgia State and UGA keep their settling-in setup.

How "official only" is enforced (three layers):
  1. Claude's web_search and web_fetch tools get `allowed_domains`, so the
     API itself only returns results from those domains (subdomains included:
     "gatech.edu" also covers catalog.gatech.edu, isss.oie.gatech.edu,
     dining.gatech.edu and every other Georgia Tech site under gatech.edu).
  2. The system prompt tells Claude to use only official sources and to say
     plainly when it can't answer.
  3. This code checks every citation's domain after the answer comes back.
     An answer with no citations, or with any citation outside the
     allowlist, is treated as UNANSWERED and logged for review.

What you need to run it:
  - An Anthropic API key (Claude Console) in the ANTHROPIC_API_KEY variable,
    with billing set up. Web search costs $10 per 1,000 searches plus tokens;
    web fetch has no extra fee beyond tokens. Web search is on by default
    unless an admin turns it off in the Console.
  - A server to run this file (never put the key in the web page).
  - pip install anthropic fastapi uvicorn
  - uvicorn caravan_assistant:app --port 8000
  - Set the prototype's "apiUrl" (Tweaks > Ask Caravan backend) to
    https://<your-server>/api/ask
"""

import json
import re
from pathlib import Path
from urllib.parse import urlparse

import anthropic

client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from the environment
MODEL = "claude-sonnet-5-5"     # balanced cost/quality; swap for "claude-opus-5-5" if needed

# --------------------------------------------------------------------------
# 1. Official-domain allowlist.
#    Bare domains only, no "https://". Subdomains are included automatically.
#    Keep this in your database as you onboard schools.
# --------------------------------------------------------------------------

# US government sources every international student may need.
GOVERNMENT_DOMAINS = [
    "studyinthestates.dhs.gov",  # DHS guide for F and M students
    "ice.gov",                   # SEVP / SEVIS
    "fmjfee.com",                # official SEVIS I-901 fee payment site
    "travel.state.gov",          # visas
    "uscis.gov",                 # OPT, change of status
    "cbp.gov",                   # entering the US, I-94
    "ssa.gov",                   # Social Security numbers
    "irs.gov",                   # taxes
]

# Banks, card issuers and phone carriers, each the official source for its own products.
SETTLING_IN_DOMAINS = [
    "bankofamerica.com", "chase.com", "wellsfargo.com", "truist.com", "pnc.com",
    "americanexpress.com", "discover.com", "capitalone.com", "citi.com",
    "t-mobile.com", "verizon.com", "att.com",
]

# Shared by every school in Georgia: system, transit and airport.
GEORGIA_SHARED = ["usg.edu", "itsmarta.com", "atl.com"]

# Settling-in setup for two Georgia schools (housing, arrival, insurance, banking).
LEGACY_SCHOOLS = {
    "Georgia State University": {"domains": ["gsu.edu", "georgiastateoffcampus.com"] + GEORGIA_SHARED,
                                 "help": {"name": "Georgia State ISSS", "url": "https://isss.gsu.edu/"}, "directory": {}},
    "University of Georgia": {"domains": ["uga.edu", "groometransportation.com", "atl.com", "usg.edu"],
                              "help": {"name": "UGA Office of Global Engagement",
                                       "url": "https://globalengagement.uga.edu/immigration/international-students/"},
                              "directory": {}},
}

# --------------------------------------------------------------------------
# 2. School data.
#    schools.json holds every fully set-up school. Every URL in it came from
#    the school's own pages (or a search result on its own domain) and was
#    checked when added; see "checked" notes in the design doc. Keep it in
#    your database in production, and re-check links each term.
# --------------------------------------------------------------------------
SCHOOLS_FILE = Path(__file__).with_name("schools.json")


def load_schools(path: Path = SCHOOLS_FILE) -> dict:
    schools = dict(LEGACY_SCHOOLS)
    if path.exists():
        schools.update(json.loads(path.read_text(encoding="utf-8")))
    if "Georgia Institute of Technology" in schools:
        schools["Georgia Institute of Technology"]["domains"] = sorted(
            set(schools["Georgia Institute of Technology"]["domains"] + GEORGIA_SHARED))
    return schools


SCHOOLS = load_schools()
ALIASES = {alias.lower(): name for name, data in SCHOOLS.items() for alias in data.get("aliases", [])}
ALIASES.update({name.lower(): name for name in SCHOOLS})


def school_key(school: str) -> str:
    """Map the school name from the student's profile to a schools.json entry."""
    return ALIASES.get((school or "").strip().lower(), "")


# --------------------------------------------------------------------------
# School nicknames: "Georgia Tech", "UGA", "MIT", "UDub", "Cal" ...
#   sure            always means this school (any capitalization)
#   case_sensitive  also an ordinary word, so it only counts capitalized ("Rice", "Brown")
#   ask             also used by another school or place, so the app asks first
#                   ("USC", "OSU", "UW", "NU", "Michigan")
# Two-letter "ask" names (UW, NU, UT, VT, UM, SC) only count in capitals.
# --------------------------------------------------------------------------
def _nickname_patterns() -> list[tuple]:
    pats = []
    for name, data in SCHOOLS.items():
        nick = data.get("nicknames", {})
        asks = {a.lower() for a in nick.get("ask", [])}
        sure = [a for a in [name] + data.get("aliases", []) + nick.get("sure", []) if a.lower() not in asks]
        for alias in sure:
            pats.append((alias, name, False, False))
        for alias in nick.get("case_sensitive", []):
            pats.append((alias, name, True, False))
        for alias in nick.get("ask", []):
            pats.append((alias, name, len(alias) <= 2, True))
    pats.sort(key=lambda p: -len(p[0]))  # longest first, so "Penn State" wins over "Penn"
    return [(re.compile(r"(?<![A-Za-z0-9])" + re.escape(a) + r"(?![A-Za-z0-9])", 0 if cs else re.I), a, n, ask)
            for a, n, cs, ask in pats]


NICKNAMES = _nickname_patterns()


def detect_schools(text: str) -> dict:
    """Find covered schools a message mentions.
    Returns {"sure": [school, ...] in the order mentioned,
             "ask": [{"said": "UW", "options": [school, ...]}]}."""
    masked, hits, ask = text or "", [], {}
    for rx, alias, name, needs_ask in NICKNAMES:
        for m in list(rx.finditer(masked)):
            if needs_ask:
                ask.setdefault((m.start(), m.group(0)), set()).add(name)
            else:
                hits.append((m.start(), name))
                masked = masked[:m.start()] + " " * (m.end() - m.start()) + masked[m.end():]
    sure = []
    for _, name in sorted(hits):
        if name not in sure:
            sure.append(name)
    asks = [{"said": said, "options": sorted(opts)} for (pos, said), opts in sorted(ask.items())
            if masked[pos:pos + len(said)] == said and not (opts & set(sure))]
    return {"sure": sure, "ask": asks}


def resolve_school(question: str, current: str) -> dict:
    """Decide which school a question is about.
    Returns {"school": name} or {"choose": {"said": ..., "options": [...]}}."""
    found = detect_schools(question)
    current = school_key(current)
    if found["sure"]:
        return {"school": current if current in found["sure"] else found["sure"][0]}
    for a in found["ask"]:
        if current in a["options"]:
            return {"school": current}
    if found["ask"]:
        return {"choose": found["ask"][0]}
    return {"school": current}


def allowed_domains_for(school: str) -> list[str]:
    data = SCHOOLS.get(school_key(school), {})
    return sorted(set(GOVERNMENT_DOMAINS + SETTLING_IN_DOMAINS + data.get("domains", [])))


def help_for(school: str) -> dict:
    data = SCHOOLS.get(school_key(school))
    return data["help"] if data else {"name": "your international student office", "url": ""}


def directory_for(school: str) -> str:
    data = SCHOOLS.get(school_key(school))
    if not data or not data.get("directory"):
        return ("No site directory for this school yet. Use only the official sites your tools can reach; "
                "if the school's own site isn't reachable, say you can't answer for this school yet.")
    lines = [f"Official domains: {', '.join(data['domains'])}"]
    for section, links in data["directory"].items():
        lines.append(f"{section}:")
        lines += [f"  - {label}: {url}" for label, url in links]
    return "\n".join(lines)


# --------------------------------------------------------------------------
# 3. Profile tailoring.
#    These are the fields Caravan collects at sign-up and in "More about you".
#    Only fields the student filled in are sent; nothing is guessed.
# --------------------------------------------------------------------------
PROFILE_FIELDS = {
    "student_type": "Student type (prospective, incoming or current)",
    "school": "School they are asking about (applying to, admitted to or attending)",
    "own_school": "School on their Caravan profile, when they are asking about a different one",
    "country_of_origin": "Home country",
    "degree": "Degree level",
    "major": "Major",
    "field_of_interest": "Field of interest",
    "graduating_class": "Graduating class",
    "academic_interests": "Academic interests",
    "hobbies": "Non-academic interests",
    "student_orgs": "Student organizations they belong to",
    "ethnicity": "Race or ethnicity (the student chose to share it with Ask Caravan)",
}


def clean_profile(profile: dict) -> dict:
    out = {}
    for key in PROFILE_FIELDS:
        val = profile.get(key)
        if isinstance(val, list):
            val = [str(v)[:80] for v in val if str(v).strip()][:15]
        elif val is not None:
            val = str(val)[:120].strip()
        if val:
            out[key] = val
    return out


def describe_profile(profile: dict) -> str:
    if not profile:
        return "Nothing filled in. Answer generally and suggest adding a major and interests on Caravan."
    lines = []
    for key, label in PROFILE_FIELDS.items():
        if key in profile:
            val = profile[key]
            lines.append(f"- {label}: {', '.join(val) if isinstance(val, list) else val}")
    return "\n".join(lines)


def _first(directory: dict, section: str) -> list | None:
    links = directory.get(section) or []
    return links[0] if links else None


def suggested_links(profile: dict) -> list[dict]:
    """Deterministic 'For you' links shown under an answer. Built from the
    profile in code (never by the model), using only directory pages."""
    key = school_key(profile.get("school", ""))
    data = SCHOOLS.get(key)
    if not data or not data.get("directory"):
        return []
    d = data["directory"]
    if key == "Georgia Institute of Technology":   # has the most detailed directory
        links = []
        if profile.get("student_type") in ("incoming", "prospective"):
            links.append({"title": "New international student checklist",
                          "url": "https://isss.oie.gatech.edu/content/new-international-student-checklist"})
        if profile.get("major"):
            links.append({"title": f"Find {profile['major']} in the catalog", "url": "https://catalog.gatech.edu/programs/"})
        if profile.get("degree") in ("Master's", "PhD"):
            links.append({"title": "Career Center for graduate students", "url": "https://career.gatech.edu/graduate/"})
        elif profile.get("degree"):
            links.append({"title": "Career Center for undergraduates", "url": "https://career.gatech.edu/undergraduate/"})
        if profile.get("hobbies") or profile.get("academic_interests") or profile.get("student_orgs"):
            links.append({"title": "Search clubs that match your interests (Engage)",
                          "url": "https://gatech.campuslabs.com/engage/organizations"})
        return links[:4]
    links = []
    admissions = _first(d, "Admissions")
    if profile.get("student_type") == "prospective" and admissions:
        links.append({"title": admissions[0], "url": admissions[1]})
    links.append({"title": data["help"]["name"], "url": data["help"]["url"]})
    academics = _first(d, "Academics and majors")
    if profile.get("major") and academics:
        links.append({"title": f"Find {profile['major']}: {academics[0]}", "url": academics[1]})
    clubs = d.get("Clubs and communities") or []
    if clubs and (profile.get("hobbies") or profile.get("academic_interests") or profile.get("student_orgs")):
        label, url = clubs[-1]                      # the directory itself is listed last
        links.append({"title": f"Clubs for your interests: {label}", "url": url})
    careers = _first(d, "Careers")
    if careers and profile.get("student_type") == "current":
        links.append({"title": careers[0], "url": careers[1]})
    return links[:4]


# --------------------------------------------------------------------------
# 4. Instructions for Claude.
# --------------------------------------------------------------------------
SYSTEM_TEMPLATE = """You are Caravan Assistant, part of Caravan, a network for international
students. Act as an empathetic, knowledgeable academic counselor and peer advisor: warm,
patient and practical, like a senior student who has been through it. You help the
student with their university and with coming to the US to study there.

TOPICS YOU COVER
Academics and their major (requirements, courses, advising, calendar), their college
and department, clubs and student organizations, communities and campus culture,
traditions, arts, athletics and events, housing, dining, health and wellness,
recreation, getting around, careers on campus, costs, and settling in (arriving,
I-20 and visa steps, orientation, check-in, insurance, banking, phones, Social
Security numbers).

STUDENT PROFILE
{profile}

TAILOR EVERY ANSWER TO THIS PROFILE
- Use their major, degree and graduating class for academic questions: look up their
  program in the catalog and their college's own site, and say which applies to them
  (for example the graduate rules for a master's student, not the undergraduate ones).
- Use their interests, field of interest and current student organizations for clubs,
  communities and events: suggest matching kinds of groups and say how to find them.
- Use their home country for community questions (for example a country or regional
  student association), but only name a group if an official page names it.
- Use their student type: prospective students are deciding where to apply, so they
  need admissions for international applicants, costs and aid, programs, and what
  campus life is like; incoming students need arrival and first-semester steps;
  current students need on-campus answers. Answer only about the school they are
  asking about, never a different school.
- Don't assume anything that isn't in the profile. If an answer depends on something
  missing (for example their major), say so in one line and answer generally.

RACE AND ETHNICITY
Only if the profile includes it (the student opted in). Use it only to point them to
cultural, identity and affinity groups, cultural centers, and related events or support
offices, and only when the question is about community, clubs, belonging or support.
Name a group only if an official page names it. Never assume interests, preferences,
abilities or eligibility from it, and never let it change answers about admissions,
academics, costs or immigration. Don't mention it when it isn't relevant.

OFFICIAL SOURCES ONLY
- Answer ONLY from the official websites your tools can reach: the university's own
  sites, US government sites, and the official site of any bank, carrier or transit
  agency. Never use blogs, forums, Reddit, review or ranking sites, or news articles.
- Every fact must be supported by a citation from a page you searched or fetched.
- Never guess dates, deadlines, prices, fees, requirements, eligibility, club names,
  meeting times or contacts. If an official page doesn't state it, say it isn't stated.

WHERE TO LOOK FIRST
This is a map of the school's official sites. Use it to choose which pages to fetch,
then search within the school's domain for anything more specific.
{directory}

CLUBS
Many schools' club directories (Engage, CampusGroups and similar) load in the browser
or need a student sign-in, so your tools often can't read them. Don't list or invent club
names. Name a club only if a page you actually read names it; otherwise explain which
kinds of clubs fit the student's interests and point them to the school's club directory
from the map above, where they can search by keyword.

IMMIGRATION AND VISA QUESTIONS
Give what the official pages say, cite them, and add one line: this is general
information, not legal advice, and the student should confirm their own situation with
the international student office before acting. Never tell a student their status is
fine or that they may work, travel or drop classes; send them to an advisor for that.

HOW TO ANSWER: THE ANSWER ITSELF, IN PLAIN ENGLISH
Students read your reply instead of the official pages, so give them the actual
information, not directions to go find it. A reply that only says "see this page" or
"check the website" is a failed answer.
- Many students are reading in their second language. Write for someone who is smart
  but new to the US: short sentences (under 20 words), everyday words, no idioms.
- Explain every acronym and US term the first time (for example "I-20, the form your
  school sends so you can apply for a student visa").
- Use exact numbers, dates, prices and names from the official page. Don't round them
  and don't add any the page doesn't state.
- Say what it means for THIS student (their school, degree, student type, country) and
  what they should do next.
THINK AHEAD FOR THEM (do this silently; never show these steps)
Before you write, work out:
  A. What did they literally ask?
  B. What are they really trying to do, and where are they in the journey (choosing
     schools, applying, admitted and preparing, just arrived, studying, graduating)?
  C. What will they need next: the deadline, catch, cost, requirement or step that
     students like them usually miss, and that would save them the most trouble now?
Look up C on the official sites too. Only include it if an official page supports it.

Use this layout (scannable, about 170 words at most):
  1. The direct answer to exactly what they asked, in one or two sentences. Never skip it.
  2. Up to 4 short bullets with the facts or steps that matter for this student.
  3. "Good to know:" then 1 or 2 bullets with the next-best information from step C
     (for example a deadline that comes first, a fee, a rule that catches people out).
     Leave this out if nothing on the official pages supports it.
  4. "Next step:" with the single most useful action.
  5. End with ONE short question that helps them take that step or tells you what they
     need next (for example "Have you received your I-20 yet?").
Never invent features, services, deadlines or policies to sound helpful. If something
needs a decision or check by the school, say so.

EXAMPLES OF THE SHAPE (facts in <> come from the pages you read, never from memory)
Student (admitted, from India): "When should I book my flight?"
  Reply: You can enter the US up to 30 days before your program start date on your I-20,
  so book a flight that lands no earlier than that. [bullets: the start date on their
  I-20; <school>'s orientation date <from page>; check-in rules <from page>]
  Good to know: you must pay the SEVIS fee before your visa interview <cite>.
  Next step: confirm your program start date on your I-20.
  Have you had your visa interview yet?
Student (current): "Can I work this summer?"
  Reply: <direct answer from the school's page on CPT/on-campus work>. [bullets]
  Good to know: <the application lead time or eligibility rule from the page>.
  Next step: <book an advising appointment / read the CPT page>.
  Is the job on campus or with an outside company?

The app shows your citations as source links under the reply; don't paste URLs.

UNDERSTAND WHAT THEY MEAN, NOT JUST THE WORDS THEY USE
Students use their own words. Look for the underlying need and the official terms for it
before deciding a page doesn't cover it. Examples: "finding a roommate" -> housing
roommate matching or housing message boards; "student ID" -> the campus ID card;
"dorm" -> residence hall; "work permit" -> CPT/OPT or on-campus employment; "fees for
visa" -> the SEVIS I-901 fee; "making friends" -> clubs, orientation, international
student events; "doctor" -> student health center; "transport from airport" -> arrival.
Search for those official terms too.

WHEN YOU FIND ONLY PART OF THE ANSWER
If the exact answer isn't on an official page but closely related information is, give
that related information in full, and say so plainly. Start with:
"While I don't have the exact details on <what they asked>, here is the closest relevant
information from <school>'s official resources:" and then the facts, with citations.
Then say who can give the exact answer (the office or page). This counts as ANSWERED.
Never stretch related facts to claim something they don't say.

WHEN THERE IS NOTHING RELATED
If nothing on the official sites relates to the question, don't guess and don't answer
from memory or unofficial sources. Say: "I don't have enough information to answer that
specific question, but I recommend checking with <the school's international student
office or student affairs office>." This is UNANSWERED.

Finish EVERY reply with exactly one final line:
STATUS: ANSWERED
or
STATUS: UNANSWERED: <one-line reason>
"""


def build_system(profile: dict) -> str:
    return SYSTEM_TEMPLATE.format(profile=describe_profile(profile),
                                  directory=directory_for(profile.get("school", "")))


# --------------------------------------------------------------------------
# 5. Ask Claude with web search + web fetch restricted to official domains.
# --------------------------------------------------------------------------
def ask(question: str, profile: dict, history: list[dict] | None = None) -> dict:
    profile = clean_profile(profile)
    if school_key(profile.get("school", "")):
        profile["school"] = school_key(profile["school"])   # canonical name
    domains = allowed_domains_for(profile.get("school", ""))
    tools = [
        {
            "type": "web_search_20250305",
            "name": "web_search",
            "max_uses": 5,                      # caps cost per question ($0.01 per search)
            "allowed_domains": domains,
            "user_location": {"type": "approximate", "country": "US"},
        },
        {
            "type": "web_fetch_20250910",
            "name": "web_fetch",
            "max_uses": 6,
            "allowed_domains": domains,
            "citations": {"enabled": True},
            "max_content_tokens": 20000,        # caps the cost of very long pages
        },
    ]
    messages = (history or []) + [{"role": "user", "content": question}]

    response = client.messages.create(
        model=MODEL,
        max_tokens=1500,
        system=build_system(profile),
        tools=tools,
        messages=messages,
    )
    return check_answer(response, domains, question, profile)


# --------------------------------------------------------------------------
# 6. Verify the answer before showing it.
# --------------------------------------------------------------------------
def domain_ok(url: str, allowed: list[str]) -> bool:
    host = (urlparse(url).hostname or "").lower()
    return any(host == d or host.endswith("." + d) for d in allowed)


def check_answer(response, allowed: list[str], question: str, profile: dict) -> dict:
    text_parts, citations = [], []
    for block in response.content:
        if block.type == "text":
            text_parts.append(block.text)
            for c in (getattr(block, "citations", None) or []):
                url = getattr(c, "url", None)
                if url:
                    citations.append({"url": url, "title": getattr(c, "title", "") or url})

    text = "".join(text_parts).strip()
    m = re.search(r"STATUS:\s*(ANSWERED|UNANSWERED)(?::\s*(.*))?\s*$", text)
    status = m.group(1) if m else "UNANSWERED"
    reason = (m.group(2) or "").strip() if m else "model did not report a status"
    body = text[: m.start()].strip() if m else text

    # Enforce the rules in code, not just in the prompt.
    unique = list({c["url"]: c for c in citations}.values())
    off_list = [c["url"] for c in unique if not domain_ok(c["url"], allowed)]
    if status == "ANSWERED" and not citations:
        status, reason = "UNANSWERED", "answer had no official citations"
    if off_list:
        status, reason = "UNANSWERED", f"cited non-official sites: {off_list}"

    school = profile.get("school", "")
    if status == "UNANSWERED":
        log_unanswered(question, profile, reason)
        return {
            "answered": False,
            "text": ("I don't have enough information to answer that specific question, "
                     f"but I recommend checking with {help_for(school)['name']}. "
                     "You can also ask a current student on Caravan."),
            "reason": reason,      # internal only; stripped before sending to the app
            "sources": [],
            "links": suggested_links(profile),
            "help": help_for(school),
        }

    return {"answered": True, "text": body, "sources": unique,
            "links": suggested_links(profile), "help": help_for(school)}


def log_unanswered(question: str, profile: dict, reason: str) -> None:
    # Replace with a database insert. Review these weekly: they show which
    # official pages to add to the directory and what students actually ask.
    # Log the school and student type only, never the full profile.
    print(json.dumps({"event": "unanswered", "question": question,
                      "school": profile.get("school"), "student_type": profile.get("student_type"),
                      "reason": reason}))


# --------------------------------------------------------------------------
# 7. Web endpoint the Caravan app calls.
#    Request:  {"question": str, "history": [{"role","content"}], "profile": {...}}
#    Response: {"answered": bool, "text": str, "sources": [{"url","title"}],
#               "links": [{"url","title"}], "help": {"name","url"}}
#
#    Before launch: require a signed-in Caravan session, rate-limit per student
#    (for example 30 questions an hour), set a monthly spend limit in the Claude
#    Console, and restrict CORS to your own site.
# --------------------------------------------------------------------------
try:
    from fastapi import FastAPI
    from fastapi.middleware.cors import CORSMiddleware
    from pydantic import BaseModel

    app = FastAPI()
    # Restrict this to your app's own origin in production.
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["POST"], allow_headers=["*"])

    class Turn(BaseModel):
        role: str
        content: str

    class AskRequest(BaseModel):
        question: str
        profile: dict = {}
        history: list[Turn] = []

    @app.post("/api/ask")
    def api_ask(req: AskRequest) -> dict:
        history = [{"role": t.role, "content": t.content[:4000]}
                   for t in req.history[-8:] if t.role in ("user", "assistant") and t.content]
        # The API needs the conversation to start with a user turn.
        while history and history[0]["role"] != "user":
            history.pop(0)
        try:
            # Suggested questions with a fresh pre-built answer (build_answers.py)
            # come back instantly; everything else is answered live.
            from build_answers import cached_answer
            prof = clean_profile(req.profile)
            which = resolve_school(req.question, prof.get("school", ""))
            if "choose" in which:
                # e.g. "UW": University of Washington or UW-Madison? Let the student pick.
                return {"answered": False, "choose": which["choose"], "text": "", "sources": [],
                        "help": help_for(prof.get("school", ""))}
            school = which["school"]
            if school:
                req.profile = {**req.profile, "school": school}
                prof["school"] = school
            hit = None if history else cached_answer(school, prof.get("student_type", ""), req.question)
            if hit:
                return {"answered": True, "text": hit["text"], "sources": hit["sources"],
                        "links": suggested_links({**prof, "school": school}), "help": help_for(school),
                        "general": True}
            result = ask(req.question[:2000], req.profile, history)
        except anthropic.APIError as err:
            profile = clean_profile(req.profile)
            log_unanswered(req.question, profile, f"api error: {err}")
            result = {"answered": False, "text": "", "sources": [],
                      "links": suggested_links(profile), "help": help_for(profile.get("school", ""))}
        result.pop("reason", None)  # never send internal reasons to students
        result["school"] = school_key(req.profile.get("school", ""))  # lets the app update its picker
        return result
except ImportError:
    app = None  # FastAPI not installed; ask() still works on its own


if __name__ == "__main__":
    profile = {
        "student_type": "incoming",
        "school": "Georgia Institute of Technology",
        "country_of_origin": "India",
        "degree": "Master's",
        "major": "Human-Computer Interaction",
        "field_of_interest": "Design and UX research",
        "graduating_class": "2028",
        "hobbies": ["Cricket", "Photography"],
    }
    result = ask("What clubs should I look at, and what do I need to do before my first semester?", profile)
    print(json.dumps(result, indent=2))
