/* Caravan job matching model (v1, 2026-10-28).
   Scores one job for one student from 0 to 100 and explains every point. Pure functions, no network:
   works in the page (window.CaravanMatch) and in Node (module.exports) for testing.

   Eight factors, weighted (weights shift for internships vs full-time roles):
     role fit · skills · sponsorship likelihood · level (type, years, degree, timing) · visa runway (CPT / OPT / STEM OPT)
     · location · pay · freshness
   Sponsorship likelihood blends the posting's own words with the employer's real filing history from the U.S. Department
   of Labor (certified H-1B Labor Condition Applications and PERM green-card filings). It never says an employer "will"
   sponsor: it says what the posting says and what the employer has done. */
(function (root) {
  'use strict';
  var VOCAB = {"_note":"Canonical skill -> [family, regex (case-insensitive unless it starts with (?-i))]. Shared by jobs_collect.py (postings) and caravan-match.js (resumes).","Python":["code","\\bpython\\b|pandas|numpy|scipy|jupyter"],"Java":["code","\\bjava\\b(?!\\s*script)|spring boot|\\bj2ee\\b"],"C++":["code","c\\+\\+|\\bcpp\\b"],"C#":["code","\\bc#|\\.net\\b|asp\\.net"],"C":["code","(?-i)\\bC/C\\+\\+|\\bC(?=\\s*(,|/|and|or)\\s*(C\\+\\+|Python|Java|Rust|Go|assembly)\\b)|\\bANSI C\\b|\\bC programming"],"JavaScript":["code","javascript|\\bjs\\b|ecmascript|es6"],"TypeScript":["code","typescript"],"Go":["code","(?-i)\\b[Gg]olang\\b|\\bGo\\b(?=\\s*(,|/|\\)|and|or)\\s)|\\bGo (programming|language)\\b"],"Rust":["code","\\brust\\b(?!\\s*belt)"],"Kotlin":["code","\\bkotlin\\b"],"Swift":["code","\\bswift(ui)?\\b"],"Scala":["code","\\bscala\\b"],"R":["data","(?-i)(?<![\\w/])R(?=\\s*(,|/|\\)|and|or)\\s*(Python|SQL|SAS|Stata|MATLAB|Julia)\\b)|(Python|SQL|SAS|Stata)\\s*(,|/|and|or)\\s*R\\b|\\bRStudio\\b|\\btidyverse\\b|\\bggplot"],"SQL":["data","\\bsql\\b|postgres|mysql|sqlite|t-sql|pl/sql|oracle database|sql server"],"MATLAB":["code","\\bmatlab\\b|simulink"],"Ruby":["code","\\bruby\\b|rails"],"PHP":["code","\\bphp\\b|laravel"],"Julia":["code","(?-i)\\bJulia\\b"],"SAS":["data","(?-i)\\bSAS\\b"],"Stata":["data","\\bstata\\b"],"Bash/Shell":["code","\\bbash\\b|shell script|\\bzsh\\b|powershell"],"Verilog/VHDL":["hardware","verilog|systemverilog|\\bvhdl\\b|\\brtl\\b"],"HTML/CSS":["web","\\bhtml5?\\b|\\bcss3?\\b|tailwind|sass|scss"],"React":["web","\\breact(\\.js|js| native)?\\b(?!ion)|next\\.js|nextjs"],"Angular":["web","\\bangular(js)?\\b"],"Vue":["web","\\bvue(\\.js|js)?\\b|nuxt"],"Node.js":["web","node\\.?js|express\\.js|\\bnestjs\\b"],"Django/Flask":["web","\\bdjango\\b|\\bflask\\b|fastapi"],"REST/APIs":["web","rest(ful)? api|\\bapis?\\b|graphql|grpc"],"iOS":["mobile","\\bios\\b|xcode|uikit"],"Android":["mobile","\\bandroid\\b|jetpack compose"],"AWS":["cloud","\\baws\\b|amazon web services|\\bec2\\b|\\bs3\\b|lambda functions|sagemaker"],"Azure":["cloud","\\bazure\\b"],"GCP":["cloud","\\bgcp\\b|google cloud|bigquery"],"Docker":["cloud","\\bdocker\\b|containers?\\b"],"Kubernetes":["cloud","kubernetes|\\bk8s\\b|helm"],"Terraform":["cloud","terraform|infrastructure as code|\\biac\\b|cloudformation"],"CI/CD":["cloud","ci/cd|continuous integration|github actions|jenkins|gitlab ci|circleci"],"Linux":["cloud","\\blinux\\b|\\bunix\\b|ubuntu"],"Git":["code","\\bgit\\b|github|gitlab|version control"],"Distributed systems":["code","distributed systems?|microservices|scalab(le|ility)|high[- ]availability|concurrency"],"Data structures & algorithms":["code","data structures|algorithms"],"Testing":["code","unit test|test automation|pytest|junit|selenium|cypress|\\bqa\\b|quality assurance"],"Security":["security","cyber ?security|information security|penetration test|\\bsoc\\b analyst|siem|vulnerabilit|threat|cryptograph|network security"],"Networking":["security","\\btcp/ip\\b|networking|\\bccna\\b|routing|firewall"],"Machine learning":["ml","machine learning|\\bml\\b|scikit[- ]?learn|sklearn|xgboost|predictive model|classification|regression model|random forest"],"Deep learning":["ml","deep learning|neural networks?|\\bcnn\\b|\\brnn\\b|transformers?\\b"],"PyTorch":["ml","pytorch|\\btorch\\b"],"TensorFlow":["ml","tensorflow|keras"],"LLMs":["ml","\\bllms?\\b|large language models?|generative ai|genai|gpt|langchain|llamaindex|prompt engineering|\\brag\\b|retrieval[- ]augmented|hugging ?face|fine[- ]tun"],"NLP":["ml","\\bnlp\\b|natural language processing|text mining|spacy|nltk"],"Computer vision":["ml","computer vision|opencv|image processing|object detection|image segmentation"],"Reinforcement learning":["ml","reinforcement learning"],"MLOps":["ml","mlops|mlflow|kubeflow|model deployment|feature store"],"Vector databases":["ml","vector (database|store|db)|pinecone|chroma(db)?|weaviate|faiss|milvus|pgvector"],"Statistics":["data","statistic|hypothesis test|a/b test|experiment design|experimentation|regression analysis|bayesian|causal inference|econometric"],"Data analysis":["data","data analy|analytics|exploratory data|insights|kpis?\\b|metrics"],"Data visualization":["data","data visuali|dashboards?|tableau|power ?bi|looker|matplotlib|seaborn|plotly|d3\\.js"],"Tableau":["data","tableau"],"Power BI":["data","power ?bi"],"Excel":["business","\\bexcel\\b|spreadsheets?|vlookup|pivot tables?|google sheets"],"Spark":["data","\\bspark\\b|pyspark|databricks"],"Hadoop":["data","hadoop|\\bhive\\b|mapreduce"],"Snowflake":["data","snowflake"],"dbt":["data","\\bdbt\\b"],"Airflow":["data","airflow|dagster|prefect"],"Kafka":["data","kafka|kinesis|pub/sub|streaming data"],"ETL/data pipelines":["data","\\betl\\b|\\belt\\b|data pipelines?|data engineering|data warehous|data model(l)?ing"],"NoSQL":["data","nosql|mongodb|dynamodb|cassandra|redis|elasticsearch"],"Figma":["design","\\bfigma\\b|sketch app|adobe xd"],"UX research":["design","user research|ux research|usability (test|stud)|user interviews|personas|journey map|contextual inquiry|heuristic evaluation|survey design"],"UX/UI design":["design","\\bux\\b|\\bui\\b|user experience|interaction design|wireframe|prototyp|design systems?|information architecture"],"Adobe Creative Suite":["design","photoshop|illustrator|indesign|after effects|premiere|adobe creative"],"Accessibility":["design","accessibility|wcag|\\ba11y\\b"],"Product management":["product","product manag|roadmap|product requirements|\\bprd\\b|go[- ]to[- ]market|user stories|backlog"],"Agile/Scrum":["product","agile|scrum|kanban|jira|sprint"],"Project management":["business","project manag|\\bpmp\\b|stakeholder management|program manag"],"Financial modeling":["finance","financial model|\\bdcf\\b|valuation|lbo\\b|three[- ]statement|discounted cash flow"],"Accounting":["finance","accounting|\\bgaap\\b|ifrs|accounts (payable|receivable)|reconciliation|general ledger|\\bcpa\\b|audit"],"Corporate finance":["finance","corporate finance|\\bfp&a\\b|financial planning|budgeting|forecasting"],"Investment banking":["finance","investment banking|m&a|mergers and acquisitions|capital markets|equity research"],"Quantitative finance":["finance","quantitative|\\bquant\\b|derivatives|options pricing|stochastic|risk model|portfolio (optimization|management)|trading strateg"],"Bloomberg":["finance","bloomberg terminal|\\bbloomberg\\b|factset|capital iq"],"Risk & compliance":["finance","risk management|compliance|\\baml\\b|\\bkyc\\b|regulatory"],"Consulting":["business","consulting|case interview|client engagement|strategy consulting"],"Business analysis":["business","business analy|requirements gathering|process improvement|process mapping|business intelligence"],"Marketing":["marketing","marketing|brand management|campaigns?\\b|market research|consumer insights"],"Digital marketing":["marketing","digital marketing|\\bseo\\b|\\bsem\\b|google analytics|social media marketing|content marketing|email marketing|hubspot|google ads"],"Sales":["marketing","\\bsales\\b|business development|lead generation|account management|crm\\b"],"Salesforce":["business","salesforce"],"SAP":["business","(?-i)\\bSAP\\b"],"Supply chain":["ops","supply chain|logistics|procurement|inventory|demand planning|lean six sigma|six sigma|operations research"],"Writing & communication":["business","technical writing|copywriting|communication skills|public speaking|presentations?\\b"],"CAD":["hardware","\\bcad\\b|solidworks|autocad|catia|creo|\\bnx\\b|fusion 360|inventor"],"FEA/CFD":["hardware","\\bfea\\b|finite element|ansys|abaqus|\\bcfd\\b|computational fluid|comsol"],"Embedded systems":["hardware","embedded|firmware|microcontroller|rtos|arduino|raspberry pi|\\bstm32\\b"],"Circuit design":["hardware","circuit design|pcb|altium|cadence|spice|analog design|mixed[- ]signal|power electronics"],"FPGA/ASIC":["hardware","\\bfpga\\b|\\basic\\b|vlsi|physical design|synthesis|timing closure"],"Robotics":["hardware","robotics?|\\bros2?\\b|motion planning|kinematics|slam\\b"],"Controls":["hardware","control systems|controls engineering|\\bplc\\b|\\bpid\\b|scada"],"Manufacturing":["hardware","manufacturing|gd&t|machining|cnc|injection molding|process engineering|dfm\\b"],"Semiconductors":["hardware","semiconductor|lithography|wafer|\\bcmos\\b|process integration"],"Biology lab":["science","\\bpcr\\b|cell culture|western blot|crispr|elisa|flow cytometry|wet lab|molecular biology|assay"],"Bioinformatics":["science","bioinformatics|genomic|sequencing|\\bngs\\b|computational biology"],"Chemistry":["science","chemistry|chemical|spectroscopy|hplc|\\bnmr\\b|mass spectrometry|synthesis of"],"Clinical research":["science","clinical (research|trials?)|\\bgcp\\b|\\birb\\b|clinical data"],"Healthcare informatics":["science","health informatics|\\behr\\b|\\bemr\\b|epic systems|hl7|fhir|hipaa"],"Unity/Unreal":["code","\\bunity\\b(?! of)|unreal engine|game development"]};

  // ---------- vocabulary ----------
  var SK = [];
  Object.keys(VOCAB).forEach(function (name) {
    var v = VOCAB[name]; if (name.charAt(0) === '_' || !v || v[0] === 'language') return;
    var rx = v[1], cs = rx.indexOf('(?-i)') === 0;
    try { SK.push({ name: name, fam: v[0], rx: new RegExp(cs ? rx.slice(5) : rx, cs ? '' : 'i') }); } catch (e) { /* engine without lookbehind */ }
  });
  function canonSkills(list, text) {
    var out = {}, blob = (list || []).join(' \n ') + '\n' + (text || '');
    SK.forEach(function (s) { if (s.rx.test(blob)) out[s.name] = s.fam; });
    return out;
  }

  // ---------- role families ----------
  var FAM = [
    ['ml', /machine learning|\bml\b|\bai\b(?=[ /-]*(ml|engineer|scientist|research|developer|infrastructure|platform|model|software|systems))|(ai|ml) (engineer|scientist)|deep learning|computer vision|\bnlp\b|llm|applied scien|research scien/i],
    ['data', /data (scien|analy|engineer)|analytics|business intelligence|statistic|\bbi\b|insights analyst|reporting analyst/i],
    ['software', /software|developer|\bswe\b|full[- ]?stack|front[- ]?end|back[- ]?end|web|mobile|\bios\b|android|platform|infrastructure|devops|site reliability|\bsre\b|cloud|programm/i],
    ['security', /security|cyber|infosec|threat|penetration/i],
    ['hardware', /hardware|electrical|mechanical|embedded|firmware|asic|fpga|silicon|semiconductor|robotic|aerospace|controls|manufactur|civil|structural|chemical eng|industrial eng|materials|circuit|mixed[- ]signal|analog|digital design|design verification|verification eng|\brf\b|layout eng|physical design|\bpcie\b|\bsoc\b|\bpcb\b|ecad/i],
    ['product', /product manag|product owner|\bapm\b|\bpm\b|program manag|technical program/i],
    ['design', /\bux\b|\bui\b|user (experience|research|interface)|ux research|usability|product design|designer|interaction design|visual design|graphic design|brand design|service design|design research|human[- ]computer|\bhci\b|human factors|accessibility/i],
    ['finance', /financ|invest|banking|trading|trader|equity|credit|risk|actuar|accounting|accountant|audit|tax\b|treasury|valuation|wealth|asset manag|\bquant(?!um)|securit(y|ies) (analyst|product)|capital markets|private equity|hedge|portfolio|pricing/i],
    ['consulting', /consult|strategy|advisory/i],
    ['marketing', /marketing|growth|brand|content|communications|social media|\bseo\b|sales|business development|account exec|customer success/i],
    ['ops', /operations|supply chain|logistics|procurement|business analyst|project manag|program coordinat/i],
    ['science', /(?<!ux |user |market |equity |design |proprietary |investment |credit |quantitative |sector |trading & |trading and )research(?!er\b.*\bux)|scientist|biolog|chemi|physic|\blab\b|clinical|health|medical|pharma|bioinformatic|neuro|psycholog/i],
    ['people', /recruit|talent|human resources|\bhr\b|people (ops|partner)/i]
  ];
  var NEAR = { ml: { data: 0.75, software: 0.6, science: 0.4 }, data: { ml: 0.7, finance: 0.45, ops: 0.45, software: 0.45, marketing: 0.35, consulting: 0.4, science: 0.35 },
    software: { ml: 0.5, security: 0.55, data: 0.4, hardware: 0.35 }, security: { software: 0.6 }, hardware: { software: 0.35, science: 0.35 },
    product: { design: 0.5, software: 0.35, data: 0.35, ops: 0.4, consulting: 0.4, marketing: 0.35 }, design: { product: 0.55, science: 0.3, marketing: 0.3 },
    finance: { consulting: 0.6, data: 0.45, ops: 0.35 }, consulting: { finance: 0.6, ops: 0.55, product: 0.4, data: 0.45 },
    marketing: { product: 0.35, design: 0.3, data: 0.35, consulting: 0.3 }, ops: { consulting: 0.55, data: 0.4, product: 0.4 },
    science: { data: 0.45, ml: 0.4, design: 0.3, hardware: 0.3 }, people: { ops: 0.4 } };
  var CAT_FAM = { 'Software engineering': 'software', 'Data & AI': 'data', 'Hardware & engineering': 'hardware', 'Product & design': 'product',
    'Finance & consulting': 'finance', 'Marketing & sales': 'marketing', 'Operations & supply chain': 'ops', 'Research & science': 'science', 'People & recruiting': 'people' };
  var FAM_LABEL = { ml: 'AI / machine learning', data: 'data & analytics', software: 'software', security: 'security', hardware: 'engineering & hardware',
    product: 'product', design: 'design & UX research', finance: 'finance', consulting: 'consulting & strategy', marketing: 'marketing & sales', ops: 'operations',
    science: 'research & science', people: 'people & recruiting' };
  // fields of study -> the kinds of roles they lead to (first = closest)
  var FIELD = [
    [/computer (science|engineering)|software|\bcs\b|computing|informatics/i, ['software', 'ml', 'data', 'security']],
    [/data science|analytics|statistic|biostatistic/i, ['data', 'ml']],
    [/math/i, ['data', 'finance', 'software']],
    [/information (system|science|technolog|management)|\bmis\b/i, ['data', 'software', 'product', 'security']],
    [/cyber/i, ['security', 'software']],
    [/human[- ]computer|\bhci\b|interaction design|human factors|user experience|\bux\b/i, ['design', 'product', 'science']],
    [/design|architecture|fine art|graphic/i, ['design']],
    [/psycholog|cognitive|anthropolog|sociolog/i, ['science', 'design', 'people']],
    [/electrical|electronic|computer engineering/i, ['hardware', 'software']],
    [/mechanical|aerospace|civil|chemical eng|industrial|materials|biomedical eng|manufactur|robotic|nuclear|petroleum|environmental eng/i, ['hardware', 'ops']],
    [/operations research|supply chain|logistics/i, ['ops', 'data']],
    [/financ|accounting|actuar/i, ['finance', 'consulting']],
    [/econom/i, ['finance', 'data', 'consulting']],
    [/business|management|\bmba\b|commerce/i, ['consulting', 'finance', 'marketing', 'ops', 'product']],
    [/marketing|communication|journalism|media|advertising/i, ['marketing']],
    [/biolog|chemi|physics|neuroscien|biochem|bioinformatic|public health|pharma|nursing|medicine|health/i, ['science', 'data']],
    [/human resources|organizational/i, ['people', 'ops']]
  ];
  function fieldFams(text) {
    var o = [];
    FIELD.forEach(function (f) { if (f[0].test(text || '')) f[1].forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); });
    return o.length ? o : famsOf(text);
  }
  function famsOf(text) { var o = []; FAM.forEach(function (f) { if (f[1].test(text || '')) o.push(f[0]); }); return o; }
  function jobFams(j) { var f = famsOf(j.title); if (f.indexOf('hardware') >= 0) f = f.filter(function (x) { return x !== 'design'; }); if (!f.length && CAT_FAM[j.category]) f = [CAT_FAM[j.category]]; return f; }

  var STOP = /^(and|of|the|for|in|at|to|a|an|with|intern|internship|co|op|new|grad|graduate|summer|fall|spring|winter|20\d\d|i|ii|iii|junior|associate|entry|level|program|early|career|university|student|full|time|part|role|position)$/i;
  function toks(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').split(' ').filter(function (t) { return t.length > 1 && !STOP.test(t); }); }
  function overlap(a, b) { if (!a.length || !b.length) return 0; var B = {}; b.forEach(function (t) { B[t] = 1; }); var n = 0; a.forEach(function (t) { if (B[t]) n++; }); return n / Math.min(a.length, b.length); }

  // ---------- student profile ----------
  var STEM = /computer|software|data|statistic|math|physics|chemi|biolog|bioinformatic|engineer|information (science|system|technolog)|cyber|analytics|robotic|neuro|human[- ]computer|\bhci\b|actuar|econometric|quantitative|operations research|aerospace|electrical|mechanical|civil|materials|geolog|environmental (science|engineer)/i;
  var DEG_RANK = { Associate: 0, BS: 1, MS: 2, MBA: 2, PhD: 3 };
  function degOf(s) { s = String(s || ''); return /ph\.?d|doctor/i.test(s) ? 'PhD' : /\bmba\b/i.test(s) ? 'MBA' : /master|\bm\.?s\b|\bmeng|\bm\.?a\b|\bms-?/i.test(s) ? 'MS' : /bachelor|\bb\.?s\b|\bb\.?a\b|\bb\.?e\b|\bbtech|undergrad/i.test(s) ? 'BS' : /associate/i.test(s) ? 'Associate' : ''; }
  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11, spring: 4, summer: 7, fall: 11, winter: 0 };
  function parseWhen(s) {   // "May 2027", "2027", "Spring 2026", "2026-05" -> Date (end of that month)
    s = String(s || '').toLowerCase(); var y = s.match(/(20\d\d)/); if (!y) return null;
    var m = s.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|spring|summer|fall|winter)/), n = s.match(/20\d\d-(\d\d)/);
    var mo = m ? MONTHS[m[1]] : n ? (+n[1] - 1) : 4;
    return new Date(+y[1], mo + 1, 0);
  }

  function profile(resume, prof, prefs) {
    var R = resume || {}, p = prof || {}, pr = prefs || {};
    var ed = (R.education || [])[0] || {};
    var exp = (R.experience || R.work || []).filter(Boolean);
    var fieldTxt = [p.major, p.field, ed.field, ed.degree, ed.major].filter(Boolean).join(' ');
    var target = (R.target_roles || R.targetRoles || []).concat(pr.roles || []);
    var skillText = [(R.skills || []).join(', '), exp.map(function (e) { return [e.title, (e.highlights || e.bullets || []).join(' '), e.description].join(' '); }).join(' '),
      (R.projects || []).map(function (x) { return typeof x === 'string' ? x : [x.name, x.description, (x.tech || []).join(' ')].join(' '); }).join(' ')].join('\n');
    var sk = canonSkills((R.skills || []).concat(p.skills || []), skillText);
    var gradDate = parseWhen(p.grad || ed.grad || ed.graduation || ed.end || ed.year);
    var deg = p.degree ? degOf(p.degree) || p.degree : degOf(ed.degree);
    return {
      skills: sk, skillCount: Object.keys(sk).length,
      careerFams: (pr.careerFams || []).slice(), targetFams: famsOf(target.join(' | ')), pastFams: famsOf(exp.map(function (e) { return e.title; }).join(' | ')),
      fieldFams: fieldFams(fieldTxt), interestFams: famsOf((R.interests || []).join(' | ') + ' ' + (p.interests || []).join(' ')),
      targetToks: toks(target.join(' ')), pastToks: toks(exp.map(function (e) { return e.title; }).join(' ')),
      pastTitles: exp.map(function (e) { return e.title + (e.organization || e.company ? ' at ' + (e.organization || e.company) : ''); }),
      target: target, field: fieldTxt, stem: STEM.test(fieldTxt), degree: deg, gradDate: gradDate,
      years: R.years != null ? +R.years : null, langs: (R.languages || []).map(function (l) { return String(l.language || l).toLowerCase(); }),
      states: (pr.states || []).concat(p.state ? [p.state] : []), cities: (pr.cities || []).map(function (c) { return String(c).toLowerCase(); }),
      remoteOk: pr.remote !== false, workplace: pr.workplace || '', minPay: pr.minPay || 0,
      segment: p.segment || 'current', schoolState: p.schoolState || '', now: pr.now ? new Date(pr.now) : new Date(),
      hasResume: !!resume, has: !!(resume || p.major || p.field || p.degree || p.grad || (p.skills || []).length)
    };
  }

  // ---------- sponsorship likelihood ----------
  function money(n) { return n >= 1000 ? '$' + Math.round(n / 1000) + 'k' : '$' + n; }
  function sponsorship(j, P) {
    var s = j.sponsorship || 'unspecified', h = j.h1b || {}, why = [], sc, label, tone;
    var strong = h.m === 'exact' || h.m === 'brand', ef = h.ef || 0, f = h.f || 0;
    var hist = '';
    if (f && strong) hist = (h.e || j.company) + ' had ' + f.toLocaleString() + ' H-1B filings certified (Oct 2024–Jun 2026), ' + (ef ? ef.toLocaleString() + ' at entry-level pay' : 'none at entry-level pay');
    else if (f && h.m === 'partial') hist = 'Possible match in Labor Dept. records: ' + (h.e || '') + ' (' + f + ' H-1B filings) — check the name';
    if (s === 'citizens') { sc = 0; label = 'Citizens or clearance only'; tone = 'no'; why.push('The posting requires U.S. citizenship, a security clearance or export-control status.'); }
    else if (s === 'no') { sc = 8; label = 'Says no sponsorship'; tone = 'no'; why.push('The posting says it will not sponsor a visa.'); if (hist) why.push(hist + ', so they sponsor other roles but say not this one.'); }
    else if (s === 'yes') { sc = 95; label = 'Says it sponsors'; tone = 'yes'; why.push('The posting itself says it sponsors or accepts OPT/CPT.'); if (hist) why.push(hist + '.'); }
    else if (s === 'unclear') { sc = 45; label = 'Mixed wording'; tone = 'mid'; why.push('The posting mentions sponsorship in mixed terms. Ask the recruiter.'); if (hist) why.push(hist + '.'); }
    else if (strong && f) {
      sc = ef >= 200 ? 86 : ef >= 40 ? 79 : ef >= 10 ? 70 : ef >= 3 ? 60 : ef >= 1 ? 52 : 46;
      if (h.fit) { sc += 5; }
      if (h.last && h.last >= '2026-01-01') sc += 2;
      sc = Math.min(92, sc);
      label = sc >= 78 ? 'Very likely' : sc >= 65 ? 'Likely' : sc >= 52 ? 'Possible' : 'Uncertain';
      tone = sc >= 65 ? 'yes' : 'mid';
      why.push('The posting doesn’t mention sponsorship.'); why.push(hist + '.');
      if (h.fit) why.push('They sponsor people in this kind of role.');
      if (h.p) why.push('They also filed ' + h.p.toLocaleString() + ' green-card (PERM) applications.');
    } else if (h.m === 'partial' && f) { sc = 40; label = 'Unclear'; tone = 'mid'; why.push('The posting doesn’t mention sponsorship.'); why.push(hist + '.'); }
    else { sc = j.startup ? 32 : 26; label = 'No record'; tone = 'mid'; why.push('The posting doesn’t mention sponsorship, and we found no H-1B filings for this employer in Labor Dept. data (Oct 2024–Jun 2026).');
      if (P && P.stem && j.type === 'New grad') why.push('With a STEM degree you could still work up to 3 years on OPT + STEM OPT if they use E-Verify.'); }
    return { score: sc, label: label, tone: tone, why: why };
  }

  // ---------- the score ----------
  function daysAgo(d, now) { if (!d) return null; var t = Date.parse(d); return isNaN(t) ? null : Math.max(0, Math.round((now - t) / 864e5)); }
  function payOf(j) {   // first number in "USD 45–55 / hour" or "$120K – $150K"
    var s = String(j.pay || ''); var m = s.replace(/,/g, '').match(/(\d+(\.\d+)?)\s*(k)?/i); if (!m) return null;
    var v = +m[1] * (m[3] ? 1000 : 1); if (/hour|hr/i.test(s) || v < 300) v *= 2080; else if (/month/i.test(s)) v *= 12;
    return v >= 15000 && v < 1e6 ? v : null;
  }

  function score(j, P) {
    var now = P.now || new Date(), F = [], why = [], gaps = [];
    var intern = j.type === 'Internship';
    var W = intern ? { role: 26, skills: 20, sponsor: 14, level: 18, runway: 4, location: 6, pay: 5, fresh: 7 }
                   : { role: 24, skills: 20, sponsor: 22, level: 14, runway: 6, location: 5, pay: 5, fresh: 4 };
    if (P.states.length || P.cities.length) W.location = intern ? 12 : 11;
    function add(key, label, v, text, gap) { F.push({ key: key, label: label, value: Math.max(0, Math.min(1, v)), weight: W[key], text: text || '' }); if (gap) gaps.push(gap); }

    // 1. role fit
    var jf = jobFams(j), jt = toks(j.title), rv = 0, rtext = '';
    function famHit(list, w, src) {
      list.forEach(function (sf) { jf.forEach(function (f) { var v = sf === f ? 1 : (NEAR[sf] && NEAR[sf][f]) || 0; if (v * w > rv) { rv = v * w; rtext = (v === 1 ? 'A ' + FAM_LABEL[f] + ' role, ' : 'Close to ') + src + (v === 1 ? '' : ' (' + FAM_LABEL[sf] + ')'); } }); });
    }
    famHit(P.targetFams, 1, 'which you’re aiming for'); famHit(P.careerFams || [], 0.95, 'one of your career interests'); famHit(P.pastFams, 0.9, 'like your past roles'); P.fieldFams.forEach(function (f, i) { famHit([f], i === 0 ? 0.85 : 0.72, 'which fits your field of study'); }); famHit(P.interestFams, 0.45, 'which matches your interests');
    var ov = Math.max(overlap(jt, P.targetToks), 0.85 * overlap(jt, P.pastToks));
    if (ov >= 0.5 && ov > rv) { rv = Math.min(1, 0.6 + ov * 0.4); rtext = 'The title matches ' + (overlap(jt, P.targetToks) >= 0.5 ? 'a role you’re aiming for' : 'your experience'); }
    else if (ov >= 0.5) rv = Math.min(1, rv + 0.1);
    if (!P.targetFams.length && !P.pastFams.length && !P.fieldFams.length && !(P.careerFams || []).length) { rv = 0.5; rtext = 'Add your resume or major to rate role fit'; }
    add('role', 'Role fit', rv, rtext);
    if (rv >= 0.7) why.push(rtext);

    // 2. skills
    var js = (j.skills || []).filter(function (s) { return VOCAB[s]; }), have = js.filter(function (s) { return P.skills[s]; }), miss = js.filter(function (s) { return !P.skills[s]; });
    var sv, stext;
    if (!js.length) { sv = 0.5; stext = 'The posting doesn’t list specific tools'; }
    else if (!P.skillCount) { sv = 0.4; stext = 'Add your resume to compare skills'; }
    else {
      var famHave = js.filter(function (s) { return !P.skills[s] && Object.keys(P.skills).some(function (k) { return P.skills[k] === VOCAB[s][0]; }); }).length;
      sv = Math.min(1, (have.length + 0.35 * famHave) / Math.max(3, Math.min(js.length, 6)));
      stext = have.length ? 'You have ' + have.length + ' of ' + js.length + ' listed skills: ' + have.slice(0, 5).join(', ') : 'None of the listed skills appear on your resume';
      if (have.length >= 2) why.push('Your skills: ' + have.slice(0, 4).join(', '));
      if (miss.length && sv < 0.85) gaps.push('Skills to show or learn: ' + miss.slice(0, 3).join(', '));
    }
    add('skills', 'Skills', sv, stext);

    // 3. sponsorship likelihood
    var sp = sponsorship(j, P);
    add('sponsor', 'Sponsorship', sp.score / 100, sp.label + ' — ' + sp.why[sp.why.length > 1 ? 1 : 0]);
    if (sp.score >= 65) why.push(sp.label + ' to sponsor: ' + (sp.why[1] || sp.why[0]));

    // 4. level: position type vs graduation, years, degree, internship term
    var lv = [], ltext = [], degGap = false;
    var gm = P.gradDate ? (P.gradDate - now) / (30.4 * 864e5) : null;   // months until graduation (negative = graduated)
    if (gm == null) lv.push(0.65);
    else if (intern) {
      var term = j.term && parseWhen(j.term), afterGrad = term && P.gradDate && term > P.gradDate;
      if (afterGrad) { lv.push(0.1); gaps.push('This internship (' + j.term + ') starts after you graduate'); }
      else if (gm >= 3) { lv.push(1); ltext.push('an internship fits while you’re still studying'); }
      else if (gm >= 0) lv.push(0.5); else { lv.push(0.15); gaps.push('Internships usually need current enrollment (CPT)'); }
    } else {
      if (gm <= 9 && gm >= -24) { lv.push(1); ltext.push('a full-time role fits your graduation date'); }
      else if (gm > 9) { lv.push(0.35); gaps.push('You graduate in ' + Math.round(gm) + ' months; most new-grad roles hire within a year'); }
      else lv.push(0.55);
    }
    if (j.min_years != null && j.min_years > 0) {
      var y = P.years != null ? P.years : 0;
      if (j.min_years > y + 0.5) { lv.push(Math.max(0, 1 - (j.min_years - y) * 0.35)); gaps.push('Asks for ' + j.min_years + '+ years of experience' + (P.years != null ? ' (you have about ' + P.years + ')' : '')); }
      else lv.push(1);
    }
    if (j.degrees && j.degrees.length && P.degree) {
      var minReq = Math.min.apply(null, j.degrees.map(function (d) { return DEG_RANK[d] != null ? DEG_RANK[d] : 1; }));
      var mine = DEG_RANK[P.degree] != null ? DEG_RANK[P.degree] : 1;
      if (mine >= minReq) { lv.push(1); } else { lv.push(0.05); degGap = true; gaps.push('Asks for a ' + j.degrees.join(' / ') + ' degree'); }
    }
    var lvv = lv.reduce(function (a, b) { return a + b; }, 0) / lv.length;
    add('level', 'Level & timing', lvv, ltext.length ? 'Right level: ' + ltext.join('; ') : lvv >= 0.8 ? 'Your experience and degree meet what it asks' : 'Some level mismatch');
    if (ltext.length && lvv >= 0.8) why.push('Right level: ' + ltext[0]);

    // 5. visa runway: how long you could work there before needing H-1B
    var h = j.h1b || {}, rw, rtx;
    if (intern) { rw = gm == null || gm >= 0 ? 1 : 0.3; rtx = 'Internships during your degree usually use CPT (or pre-completion OPT)'; }
    else if (sp.score >= 58) { rw = 1; rtx = 'OPT now' + (P.stem ? ' + STEM OPT' : '') + ', and this employer has a record of H-1B filings after that'; }
    else if (P.stem) { rw = 0.7; rtx = 'OPT + STEM OPT could cover up to 3 years (the employer must use E-Verify)'; }
    else { rw = 0.3; rtx = 'Only 12 months of OPT without a STEM degree; this employer has little H-1B history'; if (sp.score < 50 && sp.score > 0) gaps.push('Limited runway: 12-month OPT and no clear H-1B path here'); }
    add('runway', 'Visa runway', rw, rtx);

    // 6. location
    var lo = 0.6, ltx = 'No location preference set';
    var locs = (j.locations || []).join(' | ').toLowerCase(), st = j.states || [];
    if (P.states.length || P.cities.length) {
      var hitS = st.some(function (s) { return P.states.indexOf(s) >= 0; }), hitC = P.cities.some(function (c) { return locs.indexOf(c) >= 0; });
      lo = hitC ? 1 : hitS ? 0.9 : (j.remote && P.remoteOk) ? 0.85 : 0.25;
      ltx = hitC || hitS ? 'In a place you chose' : j.remote ? 'Remote' : 'Outside the places you chose';
    } else if (j.remote) { lo = 0.75; ltx = 'Remote'; }
    else if (P.schoolState && st.indexOf(P.schoolState) >= 0) { lo = 0.8; ltx = 'Near your school'; }
    if (P.workplace && j.workplace && P.workplace !== j.workplace) lo *= 0.8;
    add('location', 'Location', lo, ltx);

    // 7. pay
    var pv = 0.5, ptx = 'Pay not listed';
    var jp = payOf(j);
    if (h.w && h.m !== 'partial' && (h.ef || 0) >= 5) { pv = 0.35 + 0.65 * ((h.wp != null ? h.wp : 50) / 100); ptx = 'Entry-level H-1B hires here are paid about ' + money(h.w) + ' a year (median)' + (h.wp != null ? ', more than ' + h.wp + '% of sponsoring employers for this kind of role' : ''); }
    if (jp) { ptx = (j.pay ? 'Listed pay: ' + j.pay + '. ' : '') + ptx; if (P.minPay && jp < P.minPay) { pv *= 0.5; gaps.push('Pay is below your minimum'); } }
    add('pay', 'Pay', pv, ptx);

    // 8. freshness
    var d = daysAgo(j.posted, now), fv = d == null ? 0.45 : d <= 3 ? 1 : d <= 7 ? 0.85 : d <= 14 ? 0.7 : d <= 30 ? 0.5 : 0.25;
    add('fresh', 'Freshness', fv, d == null ? 'Posting date unknown' : d === 0 ? 'Posted today' : 'Posted ' + d + ' day' + (d === 1 ? '' : 's') + ' ago — early applicants are seen first');
    if (d != null && d <= 3) why.push('Posted ' + (d === 0 ? 'today' : d + ' day' + (d === 1 ? '' : 's') + ' ago'));

    // total, then hard limits
    var tot = 0, wsum = 0; F.forEach(function (f) { tot += f.value * f.weight; wsum += f.weight; });
    var sc = 100 * tot / wsum;
    sc *= 0.5 + 0.5 * rv;            // a role outside what you want can't be a top match, however good the rest looks
    if (sp.score === 0) { sc = Math.min(sc, 15); gaps.unshift('Not open to international students (citizens or clearance only)'); }
    else if (sp.score <= 10) sc = Math.min(sc, 35);
    if (degGap) sc = Math.min(sc, 50);
    (j.langs || []).forEach(function (L) {
      if (P.langs.some(function (x) { return x.indexOf(L.toLowerCase()) >= 0; })) { sc = Math.min(100, sc + 6); why.unshift('You speak ' + L + ', which the role asks for'); }
      else { sc *= 0.7; gaps.unshift('Asks for ' + L); }
    });
    sc = Math.round(Math.max(0, Math.min(100, sc)));
    return { score: sc, label: sc >= 80 ? 'Excellent fit' : sc >= 68 ? 'Strong fit' : sc >= 55 ? 'Good fit' : sc >= 40 ? 'Possible' : 'Long shot',
      factors: F, why: why.slice(0, 4), gaps: gaps.slice(0, 3), sponsor: sp };
  }

  // rank: best first; at most `perCompany` roles from one employer near the top; ties go to the newer posting
  function rank(jobs, P, opts) {
    opts = opts || {}; var per = opts.perCompany || 3, incl = opts.includeClosed;
    var L = jobs.map(function (j) { return { job: j, m: score(j, P) }; }).filter(function (x) { return incl || x.m.sponsor.score > 0; });
    L.sort(function (a, b) { return b.m.score - a.m.score || String(b.job.posted || '').localeCompare(String(a.job.posted || '')); });
    var seen = {}, top = [], rest = [];
    L.forEach(function (x) { var c = String(x.job.company || '').toLowerCase(); seen[c] = (seen[c] || 0) + 1; (seen[c] <= per ? top : rest).push(x); });
    return top.concat(rest);
  }

  var API = { profile: profile, score: score, rank: rank, sponsorship: sponsorship, canonSkills: canonSkills, families: famsOf, version: '1.0' };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CaravanMatch = API;
})(typeof window !== 'undefined' ? window : this);
