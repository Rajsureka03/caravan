"""
Pre-build plain-English answers to the questions students ask most, for every
school in schools.json, so the app can show them instantly.

Each answer is produced by caravan_assistant.ask(), so it follows the same
rules as the live chat: official websites only, every fact cited, plain English,
and "couldn't find it" when an official page doesn't say. Unanswered questions
are kept out of the cache and listed in the report, so you can see the gaps.

Run weekly (official pages change):
    export ANTHROPIC_API_KEY=...
    python build_answers.py                 # all schools
    python build_answers.py --school "Duke University" --type incoming

Cost: about 52 schools x 15 questions = 780 questions per full run. Each question
uses up to 5 web searches ($0.01 each) plus tokens, so expect a full run to cost
tens of dollars. Start with one school to check quality.

Output: answers.json
  {school: {student_type: {question: {"text", "sources", "checked"}}}}
"""

import argparse
import datetime as dt
import json
import time
from pathlib import Path

import caravan_assistant as ca

OUT = Path(__file__).with_name("answers.json")

# The questions behind the app's suggested-question buttons, per student type.
# "{school}" is filled with the school's name.
QUESTIONS = {
    "prospective": [
        "How do international students apply to {school}?",
        "What does {school} cost for an international student, and is there financial aid?",
        "What English test scores does {school} accept?",
        "What is campus life like at {school}?",
        "How do I find clubs at {school}?",
    ],
    "incoming": [
        "What do I need to do before my first semester at {school}?",
        "How do I check in with the international office when I arrive?",
        "Where can I live, and how do I apply for housing?",
        "What are the meal plans?",
        "How do I find clubs that match my interests?",
    ],
    "current": [
        "Can I work on campus as an international student?",
        "How do I apply for CPT or OPT?",
        "Where do I get career help?",
        "How do I find clubs that match my interests?",
        "What health insurance do I need?",
    ],
}


def build(schools: list[str], types: list[str]) -> dict:
    cache = json.loads(OUT.read_text()) if OUT.exists() else {}
    report = []
    today = dt.date.today().isoformat()
    for school in schools:
        short = school
        for stype in types:
            for template in QUESTIONS[stype]:
                question = template.format(school=short)
                profile = {"school": school, "student_type": stype}
                try:
                    result = ca.ask(question, profile)
                except Exception as err:  # keep going; report it
                    report.append((school, stype, question, f"error: {err}"))
                    continue
                if result.get("answered"):
                    cache.setdefault(school, {}).setdefault(stype, {})[template] = {
                        "text": result["text"], "sources": result["sources"], "checked": today}
                else:
                    cache.get(school, {}).get(stype, {}).pop(template, None)  # drop stale answers
                    report.append((school, stype, question, "not found on official sites"))
                time.sleep(1)  # be gentle with rate limits
        OUT.write_text(json.dumps(cache, indent=1, ensure_ascii=False))  # save after each school
    for row in report:
        print(" | ".join(row))
    print(f"Done. {len(report)} questions without an official answer.")
    return cache


def cached_answer(school: str, student_type: str, question: str, max_age_days: int = 14) -> dict | None:
    """Return a fresh cached answer if `question` is one of the suggested questions."""
    if not OUT.exists():
        return None
    entry = json.loads(OUT.read_text()).get(school, {}).get(student_type, {})
    for template, ans in entry.items():
        if template.format(school=school).lower() == question.strip().lower():
            age = (dt.date.today() - dt.date.fromisoformat(ans["checked"])).days
            return ans if age <= max_age_days else None
    return None


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--school", action="append", help="limit to these schools (repeatable)")
    ap.add_argument("--type", action="append", choices=list(QUESTIONS), help="limit to these student types")
    args = ap.parse_args()
    schools = args.school or [s for s, d in ca.SCHOOLS.items() if d.get("directory")]
    build(schools, args.type or list(QUESTIONS))
