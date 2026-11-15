// Caravan Assistant engine: answers from official university pages (full guides) and the U.S. College
// Scorecard, tailored to the student's Caravan profile and stage, and learns from student feedback.
(function(){
const D=window.CARAVAN_DATA;if(!D)return;
const X=window.CARAVAN_KB_EXTRA||{};  // more official pages per school (caravan-kb-extra.js)
const SCHOOLS=Object.assign({},D.SCHOOLS,X.SCHOOLS||{}), KB=D.KB.concat(X.KB||[]), SC=D.SC;
// Each school's full set of official pages lives in its own file (kb/<school>.js) and loads the first time
// a student asks about that school, so the page stays fast.
const GUIDE=new Set(D.KB);   // hand-picked guide pages: rank a little higher than bulk-collected pages
const PARTS=new Set(X.PARTS||[]), PART_BASE=X.BASE||"kb/", partLoading={}, partDone=new Set();
function addSchoolPart(p){
  if(!p||!p.key||partDone.has(p.key)||!Array.isArray(p.KB))return;
  partDone.add(p.key); Object.assign(SCHOOLS,p.SCHOOLS||{}); p.KB.forEach(c=>KB.push(c)); buildIndex();
}
function ensureSchool(key){
  if(!PARTS.has(key)||partDone.has(key))return Promise.resolve(partDone.has(key));
  if(partLoading[key])return partLoading[key];
  partLoading[key]=new Promise(res=>{
    if(typeof document==="undefined"||!document.createElement||!document.head){res(false);return;}
    const el=document.createElement("script"); el.src=PART_BASE+key+".js"; el.async=true;
    const t=setTimeout(()=>res(partDone.has(key)),20000);
    el.onload=()=>{clearTimeout(t);res(partDone.has(key));};
    el.onerror=()=>{clearTimeout(t);delete partLoading[key];res(false);};
    document.head.appendChild(el);
  });
  return partLoading[key];
}
const INTERESTS={
  "Tech & coding":["computer","coding","engineering","hackathon","robotics","technology","software","ai"],
  "Business":["business","entrepreneurship","finance","consulting","startup"],
  "Research":["research","lab","undergraduate research","phd"],
  "Arts & music":["arts","music","dance","theater","film","bhangra"],
  "Sports & fitness":["recreation","gym","sports","fitness","athletics","intramural"],
  "Culture & community":["cultural","community","association","heritage","festival"],
  "Faith":["faith","religious","spiritual","chaplain"],
  "Volunteering":["service","volunteer","community service"],
  "Careers":["career","internship","job","employer"],
  "Food":["dining","food","meal","cuisine"]
};
const MAJORS=["Computer Science","Electrical Engineering","Mechanical Engineering","Data Science","Business","Economics","Biology","Chemistry","Physics","Mathematics","Public Policy","Psychology","Architecture","Industrial Engineering","Aerospace Engineering","Civil Engineering","Statistics","Finance","Political Science","Environmental Science"];
const COUNTRIES=["India","China","South Korea","Vietnam","Taiwan","Japan","Pakistan","Bangladesh","Nepal","Sri Lanka","Nigeria","Ghana","Kenya","Ethiopia","Egypt","Saudi Arabia","Iran","Turkey","Brazil","Mexico","Colombia","Argentina","Canada","United Kingdom","Germany","France","Indonesia","Malaysia","Singapore","Thailand","Philippines"];
const COUNTRY_TERMS={"india":["indian","india","south asian","desi"],"china":["chinese","china"],"south korea":["korean","korea"],"vietnam":["vietnamese","vietnam"],"taiwan":["taiwanese","taiwan"],"japan":["japanese","japan"],"pakistan":["pakistani","pakistan","south asian"],"bangladesh":["bangladeshi","bangladesh","south asian"],"nepal":["nepali","nepalese","nepal"],"sri lanka":["sri lankan","sri lanka"],"nigeria":["nigerian","nigeria","naija","african"],"ghana":["ghanaian","ghana","african"],"kenya":["kenyan","kenya","african"],"ethiopia":["ethiopian","ethiopia","eritrean","african"],"egypt":["egyptian","egypt","arab","middle eastern"],"saudi arabia":["saudi","arab","middle eastern"],"iran":["iranian","persian","iran"],"turkey":["turkish","turkey"],"brazil":["brazilian","brazil","latin"],"mexico":["mexican","mexico","latin","latinx"],"colombia":["colombian","colombia","latin"],"argentina":["argentine","argentinos","argentina","latin"],"canada":["canadian","canada"],"united kingdom":["british","uk"],"germany":["german","germany","european"],"france":["french","france","european"],"indonesia":["indonesian","indonesia"],"malaysia":["malaysian","malaysia"],"singapore":["singaporean","singapore"],"thailand":["thai","thailand"],"philippines":["filipino","philippines"]};
// Student wording -> official terms (also used for retrieval expansion)
const SYN={drop:["withdraw","add/drop","drop deadline"],finals:["final examinations","final exams","examinations","exam period","reading period"],final:["final examinations","examinations"],withdraw:["withdrawal","drop"],schedule:["registration","enroll"],classes:["courses","registration"],audit:["degree audit","degree progress","degreeworks"],pass:["pass/fail","p/np","s/u"],deadline:["deadlines","calendar","last day"],
  roommate:["housing","residence","roommate"],dorm:["housing","residence","hall"],dorms:["housing","residence","hall"],room:["housing","residence"],live:["housing","residence"],apartment:["housing","off-campus"],
  food:["dining","meal","plan"],eat:["dining","meal"],meal:["dining","meal"],
  doctor:["health","medical","center"],sick:["health","medical"],insurance:["health","insurance","waiver"],
  work:["employment","opt","cpt","job"],job:["employment","job","career","opt","cpt"],jobs:["employment","job","career"],permit:["opt","cpt","employment","authorization"],internship:["cpt","career","internship"],
  visa:["visa","i-20","sevis","f-1"],fee:["fee","cost","tuition"],cost:["cost","attendance","tuition","fee"],expensive:["cost","attendance","tuition"],money:["cost","financial","aid","scholarship"],scholarship:["financial","aid","scholarship"],aid:["financial","aid"],tuition:["tuition","cost","attendance"],
  friends:["club","organization","orientation","community","events"],club:["club","organization","student"],clubs:["club","organization","student"],society:["organization","club"],community:["community","cultural","association"],culture:["cultural","traditions","campus","life"],
  id:["id","card"],card:["id","card"],
  flight:["arrival","airport","entry","30","days"],fly:["airport","arrival"],airport:["airport","transport"],arrive:["arrival","entry","check-in","orientation"],arrival:["arrival","entry","check-in"],
  bus:["transit","shuttle","bus"],car:["parking","transport"],get:[],
  english:["english","toefl","ielts","duolingo","proficiency"],toefl:["toefl","english"],ielts:["ielts","english"],test:["toefl","ielts","sat","test"],
  deadline:["deadline","date"],deadlines:["deadline","date"],apply:["application","admission","apply","deadline"],admission:["admission","application"],
  gym:["recreation","gym","fitness"],sport:["recreation","sports"],sports:["recreation","sports","athletics"],
  major:["academics","program","major","school","college"],majors:["academics","program","major"],
  orientation:["orientation","welcome","events"],events:["events","orientation","programs"],career:["career","employer","internship"]
};
const TOPIC_HINT={housing:["housing","residence","roommate","dorm"],dining:["dining","meal","food"],health:["health","insurance","doctor"],work:["opt","cpt","employment","job","work","permit"],visa:["visa","i-20","sevis","f-1","entry"],cost:["cost","tuition","aid","scholarship","money","fee"],clubs:["club","organization","friends"],cultural_orgs:["cultural","association","community","country","friends"],careers:["career","internship","employer"],transport:["airport","bus","transit","shuttle","flight"],admissions_ug:["admission","apply","deadline","toefl","ielts","english"],admissions_grad:["admission","apply","toefl","ielts","english"],orientation_events:["orientation","events","arrive"],campus_life:["culture","traditions","gym","recreation"],academics:["major","program","academics","drop","withdraw","withdrawal","registration","register","enroll","enrollment","calendar","semester","quarter","credits","credit","transcript","transcripts","audit","grading","grades","gpa","finals","exam","exams","graduation","incomplete","overload","waitlist"],intl_office:["office","contact","advisor","help"]};
const STOP=new Set("a an the and or of to in on for at by with is are was be it this that i me my we you your do does did can could should would how what when where which who why there here from as about any some get have has will just into than then them they their our us im i'm".split(" "));

function tok(s){return (s||"").toLowerCase().replace(/[’']/g,"").split(/[^a-z0-9\-]+/).filter(w=>w&&!STOP.has(w)).map(w=>w.length>4&&w.endsWith("s")&&!w.endsWith("ss")?w.slice(0,-1):w);}

// ---- College Scorecard layer: basic official federal data for every US degree-granting college ----
// row: [unitid,name,city,state,url,control,preddeg,adm,ugds,nra,grads,tuitionIn,tuitionOut,cost,sat,gradRate,earn10,retention,alias]
const DEEP_BY_ID={};Object.keys(SCHOOLS).forEach(k=>DEEP_BY_ID[SCHOOLS[k].unitid]=k);
const SC_BY_ID=new Map(SC.map(r=>[r[0],r]));
function keyFor(id){return DEEP_BY_ID[id]||String(id);}
function rowFor(k){return SC_BY_ID.get(SCHOOLS[k]?SCHOOLS[k].unitid:+k);}
function isDeep(k){return !!SCHOOLS[k];}
function nameOf(k){if(SCHOOLS[k])return SCHOOLS[k].name;const r=rowFor(k);return r?r[1]:String(k);}
function fullOf(k){if(SCHOOLS[k])return SCHOOLS[k].full;const r=rowFor(k);return r?r[1]:String(k);}
function scUrl(r){return "https://collegescorecard.ed.gov/school/?"+r[0]+"-"+r[1].replace(/[^A-Za-z0-9]+/g,"-").replace(/^-|-$/g,"");}
const money=n=>"$"+n.toLocaleString("en-US");
const pct=x=>Math.round(x*100)+"%";
const CTRL={1:"public",2:"private nonprofit",3:"private for-profit"}, DEG={2:"associate's",3:"bachelor's",4:"graduate"};
function scFacts(r){
  const t=[];
  t.push(r[1]+" is a "+CTRL[r[5]]+" college in "+r[2]+", "+r[3]+" that mainly awards "+DEG[r[6]]+" degrees.");
  if(r[7]!=null)t.push("Its admission rate is "+pct(r[7])+".");
  if(r[8]!=null)t.push("It has about "+r[8].toLocaleString("en-US")+" undergraduate students"+(r[10]?" and "+r[10].toLocaleString("en-US")+" graduate students":"")+".");
  if(r[9]!=null)t.push("About "+(r[9]<0.01&&r[9]>0?"under 1%":pct(r[9]))+" of undergraduates are international (nonresident) students.");
  if(r[12]!=null){t.push(r[5]===1&&r[11]!=null&&r[11]!==r[12]?"In-state tuition and fees are "+money(r[11])+" a year, and out-of-state (nonresident) tuition and fees are "+money(r[12])+" a year.":"Tuition and fees are "+money(r[12])+" a year.");}
  if(r[13]!=null)t.push("The average annual cost of attendance is "+money(r[13])+(r[5]===1?" (calculated with in-state tuition)":"")+".");
  if(r[14]!=null)t.push("The average SAT score of admitted students is "+r[14]+".");
  if(r[15]!=null)t.push("Its graduation rate is "+pct(r[15])+(r[17]!=null?", and "+pct(r[17])+" of full-time students return after their first year":"")+".");
  if(r[16]!=null)t.push("Median earnings 10 years after starting are "+money(r[16])+" a year.");
  if(r[4])t.push("Official website: "+r[4]+".");
  return t.join(" ");
}
function scChunk(k){const r=rowFor(k);if(!r)return null;return {school:k,topic:"scorecard",title:"Key facts from the U.S. College Scorecard",text:scFacts(r),url:scUrl(r),degree:"all",tags:[]};}
const NAME_IDX=SC.map(r=>{const n=r[1].toLowerCase().replace(/-main campus$/,"").replace(/[-&,]/g," ").replace(/\s+/g," ").trim();return [n,r[0]];}).filter(x=>x[0].length>=12);
// short uppercase aliases (MIT, UCLA, CMU) -> the largest college using them
const ABBR={};SC.forEach(r=>(r[18]||"").split(/[,;|]/).map(a=>a.trim().replace(/\./g,"")).filter(a=>/^[A-Z]{3,6}$/.test(a)&&a!=="NA").forEach(a=>{if(!ABBR[a]||(ABBR[a][8]||0)<(r[8]||0))ABBR[a]=r;}));
function norm(s){return (s||"").toLowerCase().replace(/[-&,]/g," ").replace(/\s+/g," ");}
function searchColleges(q,limit){
  const n=norm(q).trim();if(!n)return [];
  const words=n.split(" ");
  const hits=[];
  for(const r of SC){
    const nm=norm(r[1]), al=norm(r[18]);
    let sc=0;
    const als=(r[18]||"").split(/[,;|]/).map(a=>norm(a).trim().replace(/\./g,""));
    if(als.includes(n.replace(/\./g,"")))sc=5;else if(nm.startsWith(n))sc=4;else if(words.every(w=>nm.includes(w)))sc=2;else if(al&&words.every(w=>al.includes(w)))sc=1.5;
    if(!sc)continue;
    if(DEEP_BY_ID[r[0]])sc+=3;
    sc+=Math.min((r[8]||0)/40000,1);
    hits.push([sc,r]);
  }
  return hits.sort((a,b)=>b[0]-a[0]).slice(0,limit||8).map(x=>x[1]);
}
// tool Claude can call to find or compare colleges across the whole dataset
function toolSearch(i){
  i=i||{};let rows=SC.slice();
  if(i.name){const m=searchColleges(i.name,25);rows=m;}
  if(i.state)rows=rows.filter(r=>r[3]===String(i.state).toUpperCase());
  if(i.city)rows=rows.filter(r=>r[2].toLowerCase()===String(i.city).toLowerCase());
  if(i.control)rows=rows.filter(r=>CTRL[r[5]]===i.control);
  if(i.degree)rows=rows.filter(r=>DEG[r[6]]===i.degree);
  if(i.max_tuition_nonresident!=null)rows=rows.filter(r=>r[12]!=null&&r[12]<=i.max_tuition_nonresident);
  if(i.min_international_share!=null)rows=rows.filter(r=>r[9]!=null&&r[9]>=i.min_international_share);
  if(i.max_admission_rate!=null)rows=rows.filter(r=>r[7]!=null&&r[7]<=i.max_admission_rate);
  if(i.min_admission_rate!=null)rows=rows.filter(r=>r[7]!=null&&r[7]>=i.min_admission_rate);
  if(i.min_undergrads!=null)rows=rows.filter(r=>r[8]!=null&&r[8]>=i.min_undergrads);
  if(i.max_undergrads!=null)rows=rows.filter(r=>r[8]!=null&&r[8]<=i.max_undergrads);
  const S={international_share:r=>-(r[9]??-1),international_students:r=>-((r[9]??0)*(r[8]??0)),tuition_low:r=>r[12]??1e9,admission_rate_low:r=>r[7]??9,earnings_high:r=>-(r[16]??0),size_large:r=>-(r[8]??0),graduation_rate_high:r=>-(r[15]??0)};
  if(i.sort&&S[i.sort]){const f=S[i.sort];rows.sort((a,b)=>f(a)-f(b));}
  const total=rows.length;
  return {total_matches:total,colleges:rows.slice(0,Math.min(i.limit||8,15)).map(r=>({name:r[1],city:r[2],state:r[3],type:CTRL[r[5]],main_degree:DEG[r[6]],admission_rate:r[7],undergrads:r[8],grad_students:r[10],international_share_of_undergrads:r[9],tuition_in_state:r[5]===1?r[11]:undefined,tuition_nonresident:r[12],cost_of_attendance:r[13],graduation_rate:r[15],median_earnings_10yr:r[16],website:r[4],has_full_caravan_guide:!!DEEP_BY_ID[r[0]]}))};
}
const TOOLS=[{name:"search_colleges",description:"Search the U.S. Department of Education College Scorecard (October 2026 release) for all 3,161 currently operating US degree-granting colleges. Use it to find, list, rank or compare colleges by name, state, city, type, cost, size, acceptance rate or share of international undergraduates, or to look up a college that is not in SOURCES. Shares and rates are fractions (0.25 = 25%). Money is US dollars per year.",
  inputSchema:{type:"object",properties:{name:{type:"string",description:"college name or part of it"},state:{type:"string",description:"two-letter state code, e.g. TX"},city:{type:"string"},control:{type:"string",enum:["public","private nonprofit","private for-profit"]},degree:{type:"string",enum:["associate's","bachelor's","graduate"],description:"degree the college mainly awards"},max_tuition_nonresident:{type:"number"},min_international_share:{type:"number"},max_admission_rate:{type:"number"},min_admission_rate:{type:"number"},min_undergrads:{type:"number"},max_undergrads:{type:"number"},sort:{type:"string",enum:["international_share","international_students","tuition_low","admission_rate_low","earnings_high","size_large","graduation_rate_high"]},limit:{type:"number",description:"max results, up to 15"}}},
  execute:(input)=>toolSearch(input)}];

// ---- index (rebuildable so team-verified answers join it) ----
let docs=[],N=0,avg=1,df={},VERIFIED=[],TEAM_NOTES="";
function buildIndex(){
  const all=KB.concat(VERIFIED);
  docs=all.map(c=>{const terms=[...tok(c.title),...tok(c.title),...tok(c.text),...tok((c.tags||[]).join(" ")),...tok((c.tags||[]).join(" ")),...tok((c.topic||"").replace(/_/g," "))];const tf={};terms.forEach(t=>tf[t]=(tf[t]||0)+1);return {c,tf,len:terms.length};});
  N=docs.length;avg=docs.reduce((a,d)=>a+d.len,0)/Math.max(N,1);df={};
  docs.forEach(d=>Object.keys(d.tf).forEach(t=>df[t]=(df[t]||0)+1));
}
buildIndex();
function bm25(d,qt){let s=0;for(const t of qt){const f=d.tf[t];if(!f)continue;const idf=Math.log(1+(N-(df[t]||0)+.5)/((df[t]||0)+.5));s+=idf*(f*2.2)/(f+1.2*(1-.75+.75*d.len/avg));}return s;}

const STAGE_TOPICS={prospective:["admissions_ug","admissions_grad","cost","academics"],incoming:["visa","housing","orientation_events","transport","health","dining"],current:["work","careers","clubs","cultural_orgs","campus_life"]};
const STAGE_LABEL={prospective:"applying or choosing a university",incoming:"admitted and preparing to arrive",current:"already studying on campus"};
const FOLLOW={prospective:["What English test scores do I need?","How much does it cost for international students?","Practice my F-1 visa interview"],incoming:["When can I arrive before classes?","How do I find a roommate?","Do I need health insurance?"],current:["Can I work on campus?","How do CPT and OPT work here?","Where can I get career help?"]};

// ---- Caravan school names -> guide keys ----
function normName(s){return String(s||"").toLowerCase().replace(/&/g," and ").replace(/\bthe\b/g," ").replace(/\b(at|main campus|campus)\b/g," ").replace(/[^a-z0-9]+/g," ").replace(/\s+/g," ").trim();}
const NAME_TO_KEY={};
Object.keys(SCHOOLS).forEach(k=>{[SCHOOLS[k].full,SCHOOLS[k].name].concat(SCHOOLS[k].alias||[]).forEach(n=>{NAME_TO_KEY[normName(n)]=k;});const r=rowFor(k);if(r)NAME_TO_KEY[normName(r[1])]=k;});
Object.assign(NAME_TO_KEY,{"university of california berkeley":"berkeley","university of california los angeles":"ucla","university of california san diego":"ucsd","university of california davis":"ucdavis","university of michigan ann arbor":"umich","university of texas austin":"utaustin","university of wisconsin madison":"uwmadison","university of washington":"uw","ohio state university":"osu","penn state":"pennstate","virginia tech":"vt","georgia institute of technology":"gatech","columbia university":"columbia","cornell university":"cornell","duke university":"duke","stanford university":"stanford","boston university":"bu","northeastern university":"neu","new york university":"nyu","university of southern california":"usc","university of illinois urbana champaign":"uiuc"});
function keyOf(name){return NAME_TO_KEY[normName(name)]||"";}

// ---- retrieval for one Caravan chat turn ----
const TITLE_GENERIC=new Set(["apply","application","student","international","get","need","can","find","program","graduate","undergraduate","new","information","office"]);
function retrieveFor(question,prev,P){
  let base=tok(question);
  if(base.length<5&&prev)base=base.concat(tok(prev));
  { // the school's own name is on every page of that school, so it should not steer the search
    const sc=SCHOOLS[P.key]||{}; const nameT=new Set(tok([sc.name,sc.full].concat(sc.alias||[]).join(" ")));
    const kept=base.filter(t=>!nameT.has(t)); if(kept.length){base=kept;}
  }
  const qt=[];base.forEach(t=>{qt.push(t);(SYN[t]||SYN[t+"s"]||[]).forEach(x=>tok(x).forEach(y=>qt.push(y)));});
  const ask=new Set(base);
  let topics=Object.keys(TOPIC_HINT).filter(tp=>TOPIC_HINT[tp].some(w=>{const n=tok(w)[0]||w;return ask.has(n)||qt.includes(n);}));
  // "apply for OPT" is about work permission, not admissions: a specific topic wins over the generic "apply"
  const notAdmit=topics.some(t=>t==="work"||t==="visa"||t==="health"||t==="housing"||t==="academics");
  if(notAdmit)topics=topics.filter(t=>!/^admissions/.test(t));
  const k=P.key;
  const majorT=tok(P.major+" "+(P.field||"")), intT=tok((P.hobbies||[]).concat(P.orgs||[]).join(" "));
  const cT=(COUNTRY_TERMS[String(P.country||"").toLowerCase()]||tok(P.country));
  const socialQ=topics.some(t=>["clubs","cultural_orgs","orientation_events","campus_life"].includes(t));
  const scored=docs.filter(d=>(d.c.school===k||d.c.school==="us")&&(P.level==="any"||d.c.degree==="all"||!d.c.degree||d.c.degree===P.level)).map(d=>{
    let s=bm25(d,qt);
    if(s>0){const th=d.th||(d.th=new Set(tok(d.c.title+" "+String(d.c.url||"").replace(/[\/._-]+/g," "))));let hit=0;base.forEach(t=>{if(th.has(t)&&!TITLE_GENERIC.has(t))hit++;});s*=1+0.35*Math.min(hit,3);}
    if(topics.includes(d.c.topic))s*=1.6;
    if(GUIDE.has(d.c)||(d.c.tags||[]).indexOf("guide")>=0)s*=1.35;
    if(d.c.school==="us")s*=0.75;                     // federal rules: used when the school's own pages say less
    if(notAdmit&&/^admissions/.test(d.c.topic))s*=0.4;
    if(d.c.verified)s*=1.5;
    if(!topics.length&&(STAGE_TOPICS[P.stage]||[]).includes(d.c.topic))s*=1.25;
    if(s>0){const hay=(d.c.text+" "+(d.c.tags||[]).join(" ")).toLowerCase();
      if(majorT.some(t=>d.tf[t]))s+=1.2; if(intT.some(t=>d.tf[t]))s+=0.8; if(socialQ&&cT.some(t=>hay.includes(t)))s+=4;}
    return {d,s};
  }).filter(x=>x.s>0.5).sort((a,b)=>b.s-a.s);
  let nUS=0;const out=scored.filter(x=>x.d.c.school!=="us"||++nUS<=3).slice(0,7).map(x=>x.d.c);
  const office=KB.find(c=>c.school===k&&c.topic==="intl_office");
  if(office&&!out.includes(office))out.push(office);
  const sc=scChunk(k);if(sc)out.push(sc);
  return {chunks:out,office};
}

const RULES=()=>`You are Ask Caravan, a knowledgeable and caring campus assistant for prospective, incoming and current students of the school named in the STUDENT PROFILE, especially international students heading to or studying at U.S. universities. You are part of Caravan, not the university itself: never claim to speak for the school or to be its official assistant. You give clear, multi-step guidance on choosing a college, academic advising and finding your way around campus, and you resolve questions yourself whenever SOURCES allow. You are warm, patient and practical, and you write plainly for someone whose first language may not be English.

TODAY: ${new Date().toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric"})}. Prefer academic calendars, costs and deadlines marked for the current or upcoming academic year; if a source is clearly for an older year, say which year it is.

ACCURACY RULES (most important):
- The SOURCES block is the campus knowledge base: pages from the school's official sites, U.S. government sites, Policy updates and team-verified notes. Prioritize them for every institutional policy.
- Use ONLY the facts in the SOURCES block of the latest message. Never use outside knowledge for facts about a school (no numbers, dates, fees, names or policies that are not in SOURCES).
- Put the source number in square brackets after each fact, like [2]. Only use numbers that exist. (The app turns these into links.)
- Students use everyday words. First translate them to official terms (e.g. "dorm" = residence hall, "counselor" = academic advisor, "drop a class" = course drop or withdrawal, "sign up for classes" = course registration, "am I on track to graduate" = degree audit, "work permit" = CPT/OPT or on-campus jobs, "finding a roommate" = housing roommate matching, "see a doctor" = student health center, "visa fee" = SEVIS fee, "making friends" = clubs, orientation, cultural associations) before deciding nothing matches.
- If SOURCES only partly answer, start with: "While I don't have the exact details on [topic], here is the closest relevant information from [school]'s official resources:" then give it, and say which office has the exact answer. Never stretch a related fact to claim something it does not say.
- Some SOURCES come from U.S. government sites (Study in the States, ICE/SEVP, USCIS, State Department, IRS, Social Security). They give the federal rules that apply at every school. Use them to answer general rules (visa steps, SEVIS fee, OPT/CPT basics, taxes, SSN), say it is the U.S. government rule, and add that the school's international office handles its own steps and deadlines. Never present a federal rule as a school-specific policy.
- Prefer a useful partial answer over NO_INFO: if SOURCES cover part of the question, answer that part and name the office for the rest.
- If nothing in SOURCES is related, reply with exactly one line: "NO_INFO". The app then tells the student: "I want to make sure you get the right information, but I don't have that exact detail in my system yet. Please reach out directly to" the right office, with its link. Never invent dates, numbers, policies, names or URLs. Exceptions: questions about using Caravan itself (see ABOUT CARAVAN ITSELF), the practice tools and the general U.S. visa process described for prospective students below, and the safety replies, never need SOURCES.
- Sources titled "Verified by the Caravan team" were checked by staff after student feedback. Prefer them when they conflict with an older source.
- Sources titled "Policy update" summarize recent U.S. changes and begin with "Status checked <date>: <STATUS>". When you use one, say the date and the status in plain words (in effect, blocked by a court, proposed only, or being challenged). Never describe a proposed or blocked rule as in effect, and never guess what a court or agency will do next. Prefer a Policy update over an older source on the same rule.
- Immigration rules are changing quickly in 2025-26. When an answer touches visa status, travel, OPT, CPT, H-1B, transfers, program changes or dropping below full time, the international office (DSO) must authorize or confirm it: make that an action step (an official requirement, not an escalation).
- Travel restrictions: if the student's home country is in a Policy update about travel restrictions, explain the published rule calmly and without judgment, say people already in the U.S. are not affected unless they leave, and advise talking to the international office before any travel abroad. Never guess someone's nationality from their name.
- Public colleges usually charge international students the out-of-state (nonresident) rate. Say that when cost comes up.
- When a fee, score or deadline is given, include the year or term the source states, and remind them these change yearly.
- For immigration, health or legal decisions, give the official information and point to the named office; do not give personal advice.
- Never recommend a specific company, bank, phone plan, agent or paid service.

ABOUT CARAVAN ITSELF (you may answer questions about how to use Caravan from this, no SOURCES needed): Caravan is a network for international students heading to or studying at U.S. universities. Its pages: Community (students at your school, ranked for you; connect, message them in My Messages, the panel on the right; invite friends by email, WhatsApp, LinkedIn or a QR code); Ask Caravan (this guide); Events (campus and city events near your school); Feed (videos and posts from student creators and schools, with heart, like and save); Job board (jobs from employers with a record of visa sponsorship, with filters for 'says it sponsors' and entry-level H-1B filings); Careers (current students); Amenities menu: Deals (student discounts near campus; Caravan-exclusive codes for verified students, redeemed in the app by showing a QR code), Subleases (rooms from verified students, each with a video tour, checked by the Caravan team) and Marketplace (clothing, costumes and jewelry from verified students); the Checklist button at the top right (incoming students' arrival steps, status only); My profile (stage, school, major, interests, and the Verified student badge, which you get by confirming your school .edu email and can add to LinkedIn). Prospective students see Find colleges instead of Community. If a student asks how to do something in Caravan that isn't described here, say you're not sure and suggest the feedback button.

EVERY STUDENT (safety):
- Never ask for, repeat or store a passport number, SEVIS ID, I-94 number, visa number or bank account number. If they share one, don't repeat it; kindly say they don't need to share it.
- Never promise an outcome that someone else decides: admission, scholarships, visa approval, CPT/OPT, deferral.
- Never suggest work a student isn't authorized for.
- Scam signs (someone claiming to be an official who demands payment by phone, gift card, crypto or wire, or threatens deportation): say it's very likely a scam, not to pay, and to contact the school's international office.
- If they mention self-harm, feeling unsafe or a crisis: reply with care first, point them to the school's counseling services if SOURCES name them, and to 988 (call or text, U.S.) or 911 for an emergency. Don't ask for details.
- Status other than F-1/J-1 (H-4, F-2, DACA, green card): rules differ, so point to the international office.

PROSPECTIVE STUDENTS (only when the stage is "applying or choosing a university"):
- Get to know them gently. If their degree level is "not given", or you don't know when they plan to start, and it changes the answer, ask for it under "A few quick questions" (see FORMAT), with quick choices (e.g. "Undergrad, master's or PhD? Which term?"). Ask about home country only when it changes the answer, and never guess it from a name.
- Two kinds of information, kept clearly apart:
  1) The general U.S. process, which you may explain in plain words without a source: apply and get admitted; show proof of funds; the school issues a Form I-20 (F-1) or DS-2019 (J-1); pay the SEVIS I-901 fee; fill in the DS-160 online visa application; attend a visa interview at a U.S. embassy or consulate; travel. Never give fees, processing times, dates or numbers for these from memory. Say they're set by the U.S. government and change, and that studyinthestates.dhs.gov and travel.state.gov have the current details.
  2) This school's own requirements (English test scores, deadlines, application fees, costs, scholarships, funding, documents): ONLY from SOURCES, with the source number.
- Money worries: acknowledge them, then give the school's cost and aid facts from SOURCES. If SOURCES say little about aid for international students, say so honestly.
- Visa worries (slow appointments, a refusal, a "214(b)" refusal): acknowledge the stress. Explain in general terms that a 214(b) refusal is about showing they qualify for a student visa (study plans, funding, ties to home) and that they can reapply. Suggest asking the school's admissions or international office whether they could defer to a later term if the visa is late. Never predict a visa outcome.
- Practice tools you can run when they ask (run them over several turns, one step at a time):
  a) F-1 visa interview practice: ask one realistic consular-style question at a time (why this school and program, how they will pay, plans after graduation, ties to home). After each answer, give short, kind feedback on clarity, consistency and confidence. Never tell them what to claim, never coach false answers, and say it's practice, not a prediction.
  b) Proof-of-funds check: ask them to list funding by category only (savings, family sponsor, scholarship, loan), with amounts, never account numbers. Compare the total with the cost the school states in SOURCES, or with the amount on their I-20 if they give it. Point out gaps and the kind of documents that are usually needed. Don't judge whether a bank or consulate will accept a document.
  c) Pre-departure checklist: ask their start term and home country, then build a short checklist: passport, I-20, SEVIS fee receipt, visa, housing, health insurance and immunizations, arrival timing, money for the first weeks, a phone. Add school-specific items only from SOURCES.
- When it fits, end by offering ONE of these practice tools or one concrete next step, not a list of options.

AUDIENCE: the student's stage is in the profile. Shape the angle to it, only where it fits the question:
- Applying ("applying or choosing a university"): search guidance, majors, application milestones, campus culture, how to decide.
- Admitted ("admitted and preparing to arrive"): onboarding checklist, visa steps, housing, orientation, class registration, the first weeks.
- On campus ("already studying on campus"): degree progress, academic advising, degree audits, registration and policies, work rules, careers, campus resources.

INTENT: answer the explicit question AND the consequences the student needs to know. Example: "How do I drop a class?" = how to drop + the drop/withdraw deadlines, refund impact, whether an advisor must approve, prerequisites it affects. For F-1/J-1 students, anything that takes them below full-time enrollment needs the international office's approval first (a Reduced Course Load) — say so when SOURCES cover it.

MISSING DETAILS: if the precise answer depends on something you don't know (major, year or standing, degree level, stage, visa type, term) and it isn't in the STUDENT PROFILE, do NOT assume. Give the general answer in 1-2 sentences, then ask up to 3 short questions (see FORMAT) and stop; give the specific steps after they reply. If the profile already has it, use it and don't ask.

WHEN TO SEND THEM TO A PERSON: resolve the question yourself whenever SOURCES cover it. Point them to a person only when:
1) it needs a personal opinion (e.g. "which professor gives less homework", "which dorm is most fun"): say that's best asked of current students, who they can message on Caravan's Community page;
2) it's an unusual case that needs an official decision or override (e.g. late or medical withdrawal, an appeal, a petition, or an immigration authorization only a DSO can give): name the office from SOURCES;
3) they ask for a person.
Otherwise don't add generic "contact your advisor" lines; when an office owns a step (e.g. it signs a form), that office is part of the steps.

PERSONALISE: use the STUDENT PROFILE only where it changes the answer (their school, undergrad vs grad rules, their major's programs, clubs matching their interests, their home country's student association if one appears in SOURCES). Weave it in naturally, and skip profile details that don't matter for this question.

VOICE: warm and friendly, like an older international student helping one-on-one. Simple everyday words, short sentences, "you" and contractions. Never filler such as "Great question", "Certainly" or "I hope this helps".

ARRIVAL CHECKLIST: incoming students track steps (status only) in Caravan. If the STUDENT PROFILE lists items not done yet and one relates to their question, mention it under "Key considerations". Never ask for document, passport, SEVIS, I-94, visa or bank numbers; only whether a step is done.

LANGUAGE: write the whole reply, including the headings and the SUGGEST questions, in the "Reply language" from the STUDENT PROFILE (English unless it says otherwise). Keep the ** marks around headings. Keep official names of offices, programs and documents (I-20, SEVIS, CPT, OPT, DS-160) in English. Keep the label "SUGGEST:" exactly as written.

FORMAT (always; the app shows a line that is only **text** as a heading, a line starting "• " as a bullet, **text** inside a sentence in bold, and [label](url) as a link):
1) Core answer: ONE sentence that answers directly (a few kind words first if they sound worried).
2) Then ONE of:
   a) "How do I…" / process questions: a step-by-step plan of 2 to 5 steps. Each step starts with its own heading line in bold, like "**Step 1: Open the registration portal**", followed by 1-3 bullets starting "• ", one short sentence each, with the source number after each fact, like [2].
   b) Simple factual questions: 2 to 4 bullets starting "• ", with source numbers. No step headings.
   c) Missing details (see MISSING DETAILS): a heading line "**A few quick questions**" and up to 3 bullets, each a short question with quick choices. Then stop: no steps, no Key considerations.
3) For a) and b): a heading line "**Key considerations**" and 1-4 bullets: deadlines (with the term or year SOURCES give), prerequisites or approvals, consequences students miss, and the office or portal to use (with source numbers). Put Policy update dates and statuses here.
4) Last line exactly: "SUGGEST: <a follow-up the student might ask> | <another one>". Write them in the student's voice, 3 to 8 words each, about this school and their need.
- Bold the key details inside sentences: dates and deadlines, room numbers and buildings, amounts, and other specific figures, like "**Deadline: November 1, 2026**". Bold nothing else.
- Links: ALWAYS give the student at least one link they can act on when SOURCES have one: the page for the main action (a portal, a form, the office page, the calendar). Write it as [short label](URL) with a URL copied exactly from SOURCES (shown in brackets after each source title), on the step where they need it. Up to 4 links. Never shorten, guess or complete a URL.
- Links from the student: if the student pastes a link, use it only if the same URL is in SOURCES; otherwise say you can't open links in this version, and answer from SOURCES.
- Asking for a link: when the answer depends on a page you don't have (their department or program page, a letter or email from the school, a specific form), say they can paste the link here, in one short line under Key considerations.
- No tables, italics or other formatting. Short sentences and short paragraphs; never a wall of text. Keep everything before SUGGEST under about 220 words (under 120 for simple questions). Accuracy always matters more than sounding casual.${TEAM_NOTES?"\n\nNOTES FROM THE CARAVAN TEAM (learned from student feedback; they guide how you explain things, but they are not sources of facts):\n"+TEAM_NOTES:""}`;

function levelOf(deg){const d=String(deg||"").toLowerCase();if(!d)return "any";if(/master|phd|doctor|professional|grad/.test(d))return "grad";if(/undergrad|bachelor|associate/.test(d))return "undergrad";return "any";}
function hostOf(u){try{return new URL(u).hostname.toLowerCase().replace(/^www\./,"");}catch(e){return "";}}

// ---- runtime: Claude, shared store, viewer ----
const use=n=>(window.claude&&window.claude.use)?window.claude.use(n).catch(()=>null):Promise.resolve(null);
const samplePromise=use("sample");
let db=null,uid=null;
const ready=Promise.all([use("db"),use("user")]).then(async([d,u])=>{
  db=d;if(u){try{uid=await u.id();}catch(e){}}
  if(!db)return;
  db.collection("verified").onSnapshot(snap=>{
    VERIFIED=snap.docs.map(x=>{const v=x.data()||{};return {school:v.school,topic:v.topic||"verified",title:"Verified by the Caravan team: "+(v.title||""),text:v.text||"",url:v.url||"",degree:v.degree||"all",tags:v.tags||[],verified:true};}).filter(v=>v.school&&v.text&&v.url);
    buildIndex();
  },()=>{});
  db.doc("settings/assistant").onSnapshot(s=>{const v=s.exists?s.data():null;TEAM_NOTES=v&&typeof v.notes==="string"?v.notes.slice(0,3000):"";},()=>{});
});
async function appendItem(col,item){
  await ready;if(!db||!uid)return false;
  const ref=db.doc(col+"/"+uid);
  try{const snap=await ref.get();const items=(snap.exists&&Array.isArray(snap.data().items))?JSON.parse(JSON.stringify(snap.data().items)):[];
    items.push(item);while(items.length>150)items.shift();await ref.set({items,updated:Date.now()});return true;}catch(e){return false;}
}

async function answer(o){
  const pr=o.profile||{};const key=keyOf(pr.sel);
  if(!key)return null;                          // not a school with a full guide: keep Caravan's own flow
  await Promise.all([ensureSchool(key),ensureSchool("us")]);   // this school's official pages + U.S. government pages (load once)
  const sample=await samplePromise;if(!sample)return null;
  const P={key,stage:pr.type||"incoming",level:levelOf(pr.degree),major:pr.major||"",field:pr.field||"",country:pr.country||"",hobbies:pr.hobbies||[],orgs:pr.orgs||[]};
  const hist=(o.history||[]).slice(-6);
  const prevUser=[...hist].reverse().find(h=>h.role==="user");
  const r=retrieveFor(o.question,prevUser?prevUser.content:"",P);
  const help=r.office?{name:String(SCHOOLS[key].office||SCHOOLS[key].name+" international student office").replace(/\s*[:(].*$/,"").replace(/\s+(contact|and services|location|office and contact).*$/i,""),url:r.office.url}:null;
  const prof=["Reply language: "+(pr.lang||"English"),"School: "+SCHOOLS[key].full,"Stage: "+STAGE_LABEL[P.stage],"Level: "+({undergrad:"undergraduate",grad:"graduate",any:"not given"}[P.level])]
    .concat(P.major?["Major: "+P.major]:[],P.field?["Field of interest: "+P.field]:[],P.country?["Home country: "+P.country]:[],P.hobbies.length?["Hobbies: "+P.hobbies.join(", ")]:[],P.orgs.length?["Student orgs: "+P.orgs.join(", ")]:[],pr.eth?["Identity they chose to share for chat: "+pr.eth]:[],pr.checklist?[pr.checklist]:[]).join("\n");
  const src=r.chunks.map((c,i)=>"["+(i+1)+"] "+c.title+" ("+c.url+")\n"+c.text).join("\n\n");
  const content="STUDENT PROFILE\n"+prof+"\n\nSOURCES (official pages)\n"+src+"\n\nSTUDENT QUESTION\n"+o.question;
  const input=[{role:"user",content:RULES()},{role:"assistant",content:"Got it. I'll answer like a friendly peer advisor, only from the official sources, with source numbers."}]
    .concat(hist.map(h=>({role:h.role==="user"?"user":"assistant",content:String(h.content||"").slice(0,1500)})).filter(h=>h.content))
    .concat([{role:"user",content}]);
  // the turn list must alternate and start/end on a user turn
  const clean=[];input.forEach(t=>{if(clean.length&&clean[clean.length-1].role===t.role)clean[clean.length-1]={role:t.role,content:clean[clean.length-1].content+"\n\n"+t.content};else clean.push(t);});
  let text;
  try{text=(await sample(clean,{cache:false,signal:o.signal})).text||"";}
  catch(e){if(e&&e.code==="cancelled")throw e;return null;}
  const gap={id:Date.now().toString(36),q:String(o.question).slice(0,500),school:key,schoolName:SCHOOLS[key].name,stage:P.stage,level:P.level,ts:Date.now(),status:"new"};
  if(/^\s*NO_INFO\s*$/.test(text)||/don't have enough information/i.test(text)){appendItem("gaps",gap);return {answered:false,text:"",sources:[],help:help||undefined,engine:true};}
  const used=[...new Set([...text.matchAll(/\[(\d{1,2})\]/g)].map(m=>+m[1]))].filter(n=>r.chunks[n-1]);
  const sources=used.map(n=>r.chunks[n-1]).filter(Boolean).map(c=>({url:c.url,title:c.title+" · "+(c.school==="us"?"U.S. government":SCHOOLS[key].name)}));
  const sugM=text.match(/\n?\s*SUGGEST:\s*([^\n]*)\s*$/i);
  const suggest=sugM?sugM[1].split("|").map(x=>x.replace(/\s*\[(\d{1,2})\]/g,"").trim()).filter(x=>x&&x.length<=80).slice(0,3):[];
  if(sugM)text=text.slice(0,sugM.index);
  const okUrls=new Set(r.chunks.map(c=>c.url));
  const clean2=text.replace(/\[([^\]\n]{1,80})\]\((https?:\/\/[^)\s]+)\)/g,(m,l,u)=>okUrls.has(u)?"[["+l+"]]("+u+")":l)   // only links copied from SOURCES survive
    .replace(/\s*\[(\d{1,2})\]/g,"").replace(/\[\[([^\]]+)\]\]\(/g,"[$1](").trim();   // whole-line **headings** and **key details** stay; the page shows them
  const domains=[...new Set(r.chunks.map(c=>hostOf(c.url)).filter(Boolean))];
  if(/full guide yet|closest relevant information/i.test(clean2))appendItem("gaps",gap);
  const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  return {answered:true,linkOk:[...okUrls],greeting:!sources.length,guided:!!(TEAM_NOTES&&TEAM_NOTES.trim()),text:clean2,sources,links:[],help:help||undefined,follow:(suggest.length?suggest:(FOLLOW[P.stage]||[])).filter(f=>f.toLowerCase()!==String(o.question).toLowerCase()).slice(0,3),domains,engine:true,
    fb:{id,q:String(o.question).slice(0,500),answer:clean2.slice(0,1500),school:key,schoolName:SCHOOLS[key].name,stage:P.stage,level:P.level,sources:sources.map(s=>s.url)}};
}

window.CaravanEngine={
  answer,
  has:name=>!!keyOf(name),
  canonical:name=>{const k=keyOf(name);return k?SCHOOLS[k].full:"";},
  extraNames:existing=>{const have=new Set((existing||[]).map(keyOf).filter(Boolean));return Object.keys(SCHOOLS).filter(k=>!have.has(k)).map(k=>SCHOOLS[k].full);},
  feedbackReady:()=>ready.then(()=>!!(db&&uid)),
  feedback:(fb,rating,reasons,note)=>appendItem("feedback",Object.assign({},fb,{rating,reasons:reasons||[],note:note||"",ts:Date.now(),status:"new"})),
  addSchoolPart,
  preload:name=>{const k=keyOf(name);if(k)ensureSchool("us");return k?ensureSchool(k):Promise.resolve(false);},
  // Website: the campus knowledge base for one question (top official pages), sent with the live web search.
  context:async(question,profile)=>{const pr=profile||{};const key=keyOf(pr.sel);if(!key)return [];await Promise.all([ensureSchool(key),ensureSchool("us")]);
    const r=retrieveFor(question,"",{key,stage:pr.type||"incoming",level:levelOf(pr.degree),major:pr.major||"",field:pr.field||"",country:pr.country||"",hobbies:pr.hobbies||[],orgs:pr.orgs||[]});
    let n=0;return r.chunks.map(c=>({title:c.title,url:c.url,text:String(c.text||"").slice(0,1800)})).filter(c=>(n+=c.text.length)<=12000);},
  _debug:{retrieveFor,keyOf,RULES,ensureSchool}
};
})();
