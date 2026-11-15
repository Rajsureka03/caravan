/* Caravan resume matcher (Nov 12, 2026): the resume-first Job board's service layer. No API key needed.
   window.CaravanResumeMatcher = {
     extractText(file)                      -> Promise<string>   .pdf (pdf.js, loaded on demand from cdnjs), .docx (mammoth), .txt
     parse(text)                            -> resume            deterministic: skills (Caravan's skill vocabulary, caravan-match.js),
                                                                 education + graduation, experience + years, human languages, interests,
                                                                 target roles, career tracks. Same shape the job board already stores.
     questions(resume, profile, answers, ctx) -> [question]     2-3 follow-ups about what is missing or ambiguous; never what's known
     adjust(job, base, answers, ctx)        -> { score, why }   applies the student's answers to a 0-100 match from caravan-match.js
     analyzeResumeAndMatch(resumeText, userProfile, jobs, opts) -> Promise<{ engine, resume, scores, questions }>
         Tries POST /api/agent/match (Claude on the Worker, website + signed in + ANTHROPIC_API_KEY set); otherwise the
         claude.ai preview's built-in Claude for parsing; otherwise everything runs here. Same output either way:
         scores = { [jobId]: { score, why: [string] } } only for jobs the AI re-scored (the page scores the rest itself).
     load() / save(obj)                     -> localStorage 'caravan_resume_profile_v1' (parsed summary, answers; never the file
                                                or contact details)
   }
   THRESHOLD = 50: the page hides every job scoring below it. */
(function () {
  'use strict';
  var KEY = 'caravan_resume_profile_v1', THRESHOLD = 50;
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  function loadScript(src) { return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error('Could not load ' + src)); }; document.head.appendChild(s); }); }

  // ---------- text ----------
  function extractText(file) {
    var name = (file.name || '').toLowerCase();
    if (/\.pdf$/.test(name) || file.type === 'application/pdf') {
      return (window.pdfjsLib ? Promise.resolve() : loadScript(PDFJS + 'pdf.min.js')).then(function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
        return file.arrayBuffer();
      }).then(function (buf) { return window.pdfjsLib.getDocument({ data: buf }).promise; }).then(function (pdf) {
        var pages = [];
        for (var i = 1; i <= Math.min(pdf.numPages, 6); i++) pages.push(pdf.getPage(i).then(function (p) { return p.getTextContent(); }).then(function (c) {
          var out = '', lastY = null;   // keep line breaks: a new line whenever the text moves down the page
          c.items.forEach(function (x) { var y = x.transform ? Math.round(x.transform[5]) : null; if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) out += '\n'; else if (out && !/\s$/.test(out)) out += ' '; out += x.str; lastY = y; });
          return out;
        }));
        return Promise.all(pages).then(function (t) { return t.join('\n'); });
      });
    }
    if (/\.docx$/.test(name)) {
      return (window.mammoth ? Promise.resolve() : loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js'))
        .then(function () { return file.arrayBuffer(); }).then(function (buf) { return window.mammoth.extractRawText({ arrayBuffer: buf }); }).then(function (r) { return r.value; });
    }
    return file.text();
  }

  // ---------- parse ----------
  var MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11, spring: 4, summer: 7, fall: 11, autumn: 11, winter: 0 };
  var DATE = '(?:(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec|spring|summer|fall|autumn|winter)[a-z]*\\.?\\s*)?(\\d{4})';
  var RANGE = new RegExp(DATE + '\\s*(?:-|–|—|to)\\s*(?:' + DATE + '|(present|current|now|expected))', 'i');
  function toDate(mon, yr) { return new Date(+yr, mon ? MON[mon.toLowerCase().slice(0, mon.toLowerCase() === 'sept' ? 4 : 3)] || MON[mon.toLowerCase()] || 0 : 5, 15); }
  var DEG = /\b(ph\.?\s?d\.?|doctor(ate)? of|master'?s?|m\.?\s?s\.?(?=\s|,|$)|m\.?eng|mba|m\.?a\.?(?=\s|,)|bachelor'?s?|b\.?\s?s\.?(?=\s|,|$)|b\.?\s?a\.?(?=\s|,)|b\.?tech|b\.?e\.?(?=\s|,)|b\.?sc|associate'?s? degree)/i;
  var TITLE = /\b(intern(ship)?|engineer|developer|analyst|scientist|researcher|research assistant|teaching assistant|assistant|designer|manager|consultant|associate|fellow|lead|coordinator|specialist|architect|officer|founder|co-?founder|president|tutor|technician|programmer)\b/i;
  var HUMAN = ['English', 'Hindi', 'Mandarin', 'Chinese', 'Cantonese', 'Spanish', 'French', 'German', 'Japanese', 'Korean', 'Arabic', 'Portuguese', 'Russian', 'Italian', 'Bengali', 'Urdu', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi', 'Vietnamese', 'Thai', 'Indonesian', 'Malay', 'Turkish', 'Persian', 'Farsi', 'Swahili', 'Yoruba', 'Igbo', 'Hausa', 'Amharic', 'Nepali', 'Sinhala', 'Tagalog', 'Filipino', 'Dutch', 'Polish', 'Ukrainian', 'Greek', 'Hebrew'];
  var TRACKS = [   // career tracks (same names as the job board's career interests) <- skill-vocabulary families
    ['Software engineering', ['code', 'web', 'mobile', 'cloud', 'security']], ['Data & AI', ['data', 'ml']], ['Product & design', ['design', 'product']],
    ['Hardware & engineering', ['hardware']], ['Finance & consulting', ['finance', 'business']], ['Marketing & sales', ['marketing']], ['Research & science', ['science']], ['Operations & supply chain', ['ops']]];
  var TRACK_FAMS = { 'Software engineering': ['software', 'security'], 'Data & AI': ['data', 'ml'], 'Product & design': ['product', 'design'], 'Hardware & engineering': ['hardware'], 'Finance & consulting': ['finance', 'consulting'], 'Marketing & sales': ['marketing'], 'Research & science': ['science'], 'Operations & supply chain': ['ops'] };
  var STRIP = /([\w.+-]+@[\w-]+\.[\w.]+)|((?:\+\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b)|(https?:\/\/\S+)|(linkedin\.com\/\S+)|(github\.com\/\S+)/gi;   // contact details never leave this function

  function lines(text) { return String(text || '').replace(STRIP, ' ').split(/\r?\n/).map(function (l) { return l.replace(/[•▪●◦·]/g, ' ').replace(/\s+/g, ' ').trim(); }).filter(Boolean); }
  function section(L, names) {   // lines under a heading like "EDUCATION" until the next all-caps / known heading
    var H = /^(education|experience|work experience|professional experience|research experience|projects?|skills|technical skills|leadership|activities|awards|honors|publications|certifications|languages|interests|summary|objective|profile|coursework|relevant coursework|volunteer)\b[:\s]*$/i;
    var out = [], on = false;
    L.forEach(function (l) { var h = H.test(l) || (/^[A-Z][A-Z &/]{3,30}$/.test(l) && l.split(' ').length <= 4); if (h) { on = names.test(l); return; } if (on) out.push(l); });
    return out;
  }
  function parse(text) {
    var L = lines(text), blob = L.join('\n');
    var CM = window.CaravanMatch, skills = CM ? Object.keys(CM.canonSkills([], blob)) : [];
    var fams = CM ? CM.canonSkills([], blob) : {};
    // education
    var edu = [], eduL = section(L, /education/i); if (!eduL.length) eduL = L;
    eduL.forEach(function (l, i) {
      var m = DEG.exec(l); if (!m || edu.length >= 3) return;
      var near = l + ' ' + (eduL[i + 1] || '') + ' ' + (eduL[i - 1] || '');
      var f = /\bin\s+([A-Z][A-Za-z&/ -]{2,60}?)(?=\s*(?:,|\||\(|–|—|\d|expected|gpa|minor|$))/i.exec(l) || /\bof\s+([A-Z][A-Za-z&/ -]{2,60}?)(?=\s*(?:,|\||\(|–|—|\d|expected|gpa|minor|$))/i.exec(l);
      var dn = /ph\.?\s?d|doctor/i.test(m[0]) ? 'PhD' : /mba/i.test(m[0]) ? 'MBA' : /^m/i.test(m[0]) ? "Master's" : /^b/i.test(m[0]) ? "Bachelor's" : 'Associate';
      var yrs = near.match(/(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|spring|summer|fall|winter)[a-z]*\.?\s*)?(20\d{2}|19\d{2})/gi) || [];
      var last = yrs.sort(function (a, b) { return +(b.match(/\d{4}/)[0]) - +(a.match(/\d{4}/)[0]); })[0] || '';
      var sch = (eduL[i - 1] && /universit|college|institute|school/i.test(eduL[i - 1]) ? eduL[i - 1] : (/universit|college|institute/i.test(l) ? l : '')).replace(/\s*[,|–-].*$/, '').slice(0, 80);
      edu.push({ degree: dn, field: f ? f[1].trim().replace(/[,\s]+$/, '') : '', school: sch, graduation: last.replace(/\s+/g, ' ').trim() });
    });
    // experience
    var exp = [], expL = section(L, /experience|employment|research|leadership/i); if (!expL.length) expL = L;
    var months = 0;
    expL.forEach(function (l, i) {
      var r = RANGE.exec(l), t = TITLE.exec(l), prev = expL[i - 1] || '';
      if (!r || exp.length >= 8) return;
      var head = t ? l : (TITLE.test(prev) ? prev + ' ' + l : '');
      if (!head) return;
      var clean = head.replace(RANGE, '').replace(/\s*[|,–—-]\s*$/, '').trim();
      var parts = clean.split(/\s+(?:at|@)\s+|\s*[|–—]\s*|,\s+/);
      var title = (parts.filter(function (p) { return TITLE.test(p); })[0] || parts[0] || '').slice(0, 80);
      var org = (parts.filter(function (p) { return p !== title && p.length > 1; })[0] || '').slice(0, 80);
      var a = toDate(r[1], r[2]), b = r[5] ? new Date() : toDate(r[3], r[4] || r[2]);
      var mo = Math.max(1, Math.round((b - a) / (30.4 * 864e5)));
      months += /intern|assistant|fellow|tutor/i.test(title) ? mo * 0.5 : mo;
      exp.push({ title: title, organization: org, start: (r[1] ? r[1] + ' ' : '') + r[2], end: r[5] ? 'Present' : ((r[3] ? r[3] + ' ' : '') + (r[4] || '')) });
    });
    // languages (human), interests, target roles
    var langs = HUMAN.filter(function (h) { return new RegExp('\\b' + h + '\\b').test(blob); }).map(function (h) { var m = new RegExp(h + '\\s*\\(([^)]{2,20})\\)').exec(blob); return { language: h, level: m ? m[1] : '' }; });
    var intL = section(L, /interests/i).join(', ');
    var interests = intL ? intL.split(/[,;]/).map(function (s) { return s.trim(); }).filter(function (s) { return s && s.length < 40; }).slice(0, 8) : [];
    var obj = /(?:seeking|looking for|interested in|aspiring|objective[:\s])\s*(?:an?\s+)?((?:summer|fall|spring)?\s*(?:20\d\d\s*)?[A-Za-z /&-]{3,70}(?:intern(?:ship)?|role|position|engineer|analyst|scientist|designer|developer|researcher|co-?op)s?)\b/i.exec(blob);
    var target = obj ? [obj[1].trim().replace(/^(summer|fall|spring)\s*(20\d\d)?\s*/i, '').replace(/\s+/g, ' ')] : [];
    var wants = obj ? (/intern|co-?op/i.test(obj[1]) ? 'internship' : /new grad|full[- ]?time/i.test(obj[1]) ? 'fulltime' : '') : '';
    // career tracks: skills per track + past titles
    var count = {};
    Object.keys(fams).forEach(function (s) { TRACKS.forEach(function (t) { if (t[1].indexOf(fams[s]) >= 0) count[t[0]] = (count[t[0]] || 0) + 1; }); });
    var titleFams = CM && CM.families ? CM.families(exp.map(function (e) { return e.title; }).join(' | ')) : [];
    Object.keys(TRACK_FAMS).forEach(function (t) { if (TRACK_FAMS[t].some(function (f) { return titleFams.indexOf(f) >= 0; })) count[t] = (count[t] || 0) + 2; });
    var tracks = Object.keys(count).filter(function (t) { return count[t] >= 2; }).sort(function (a, b) { return count[b] - count[a]; });
    return { skills: skills.slice(0, 30), languages: langs.slice(0, 8), experience: exp, education: edu, interests: interests, targetRoles: target, years: Math.round(months / 12 * 10) / 10,
      tracks: tracks.slice(0, 4), trackStrength: count, wants: wants, updated: new Date().toISOString().slice(0, 10), source: 'local' };
  }

  // ---------- follow-up questions (only what's missing or ambiguous) ----------
  function gradOf(resume, profile) {
    var rg = ((resume.education || [])[0] || {}).graduation || '', g = profile.grad || rg;
    if (/[a-z]/i.test(rg) && (!profile.grad || String(rg).indexOf(String(profile.grad).slice(0, 4)) >= 0)) g = rg;   // the resume's "May 2027" is more specific than the profile's "2027"
    var m = /(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|spring|summer|fall|winter)[a-z]*\.?\s*)?(20\d{2})/i.exec(String(g));
    return m ? { year: +m[2], month: m[1] ? MON[m[1].toLowerCase().slice(0, 3)] != null ? MON[m[1].toLowerCase().slice(0, 3)] : MON[m[1].toLowerCase()] : 4, label: (m[1] ? m[1].charAt(0).toUpperCase() + m[1].slice(1, 3).toLowerCase() + ' ' : '') + m[2] } : null;
  }
  function questions(resume, profile, answers, ctx) {
    resume = resume || {}; profile = profile || {}; answers = answers || {}; ctx = ctx || {};
    var Q = [], now = new Date();
    // 1. timeline / role type (asked from the graduation date we already know, never "when do you graduate")
    var g = gradOf(resume, profile), target = (resume.targetRoles || []).join(' ');
    if (g && !resume.wants && !ctx.typeTab) {
      var months = (g.year - now.getFullYear()) * 12 + (g.month - now.getMonth());
      var summer = now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear();
      Q.push(months <= 3
        ? { id: 'roletype', topic: 'Timeline', text: 'You graduate in ' + g.label + '. Should I focus on full-time new-grad roles, or keep internships in the mix too?', options: [['fulltime', 'Full-time new grad'], ['both', 'Both'], ['internship', 'Internships only']] }
        : { id: 'roletype', topic: 'Timeline', text: 'You graduate in ' + g.label + '. Should I prioritize Summer ' + summer + ' internships and co-ops, full-time new-grad roles, or also part-time and fellowship roles?', options: [['internship', 'Summer ' + summer + ' internships & co-ops'], ['fulltime', 'Full-time new grad'], ['flexible', 'Part-time & fellowships too']] });
    } else if (!g) Q.push({ id: 'roletype', topic: 'Role type', text: 'Are you looking for internships or full-time roles?', options: [['internship', 'Internships'], ['fulltime', 'Full-time'], ['both', 'Both']] });
    // 2. two distinct tracks on one resume
    var tr = (resume.tracks || []).filter(function (t) { return t !== 'Operations & supply chain'; });
    if (tr.length >= 2 && (resume.trackStrength || {})[tr[1]] >= 2) Q.push({ id: 'track', topic: 'Focus', text: 'Your resume covers both ' + tr[0] + ' and ' + tr[1] + '. Want matches for both tracks, or one?', options: [[tr[0], tr[0] + ' only'], [tr[1], tr[1] + ' only'], ['both', 'Both tracks']] });
    // 3. work mode / location, unless already set on the board
    if (!ctx.workplaceSet) Q.push({ id: 'mode', topic: 'Work mode', text: 'Are you open to on-site roles anywhere in the US, or remote / hybrid only?', options: [['anywhere', 'On-site anywhere is fine'], ['remote', 'Remote or hybrid only'], ['near', ctx.schoolState ? 'Near campus (' + ctx.schoolState + ')' : 'Near my campus']], free: 'Or name a city' });
    // 4. sponsorship after OPT (only if there's room)
    if (/master|ms|phd|doctor/i.test(profile.degree || '') || ((resume.education || [])[0] || {}).degree) Q.push({ id: 'sponsor', topic: 'Sponsorship', text: 'Will you need H-1B sponsorship after OPT? I can rank employers with a strong H-1B record first.', options: [['strong', 'Yes, rank strong sponsors first'], ['any', 'Not a priority']] });
    return Q.filter(function (q) { return !(q.id in answers); }).slice(0, 3);
  }

  // ---------- apply answers to a base score ----------
  function adjust(j, base, answers, ctx) {
    var s = base.score, why = (base.why || []).slice(), A = answers || {}, intern = j.type === 'Internship';
    var fam = window.CaravanMatch && window.CaravanMatch.families ? window.CaravanMatch.families(j.title) : [];
    // qualification: how much of what the posting asks for is on the resume (postings list their skills in j.skills)
    var mine = (ctx && ctx.skills) || [], need = (j.skills || []).filter(function (x, i, arr) { return arr.indexOf(x) === i; });
    if (mine.length && need.length >= 2) {
      var have = need.filter(function (x) { return mine.indexOf(x) >= 0; }), cov = have.length / need.length;
      s *= 0.62 + 0.38 * Math.min(1, cov / 0.6);
      if (have.length) why.unshift('Has ' + have.slice(0, 3).join(', ') + (need.length > have.length ? ' (' + have.length + ' of ' + need.length + ' listed skills)' : ''));
    }
    if (ctx && ctx.years != null && j.min_years && j.min_years > ctx.years + 1) s *= 0.7;
    if (A.roletype === 'internship' && !intern) s *= 0.55;
    if (A.roletype === 'fulltime' && intern) s *= 0.55;
    if (A.roletype === 'flexible' && !intern && !/part[- ]?time|fellow/i.test(j.title)) s *= 0.75;
    if (A.track && A.track !== 'both') { var tf = TRACK_FAMS[A.track] || []; if (fam.length && !fam.some(function (f) { return tf.indexOf(f) >= 0; })) s *= 0.7; else if (fam.length) why.push('In your ' + A.track + ' focus'); }
    var wp = j.workplace || (j.remote ? 'Remote' : 'On-site');
    if (A.mode === 'remote' && !/remote|hybrid/i.test(wp)) s *= 0.6;
    if (A.mode === 'near' && ctx && ctx.schoolState && (j.states || []).length && (j.states || []).indexOf(ctx.schoolState) < 0 && !/remote/i.test(wp)) s *= 0.75;
    if (A.mode && A.mode.indexOf('city:') === 0) { var c = A.mode.slice(5).toLowerCase(); if (!(j.locations || []).some(function (l) { return String(l).toLowerCase().indexOf(c) >= 0; }) && !/remote/i.test(wp)) s *= 0.7; else why.unshift('In ' + A.mode.slice(5)); }
    if (A.sponsor === 'strong') { var ef = (j.h1b && (j.h1b.ef || j.h1b.f)) || 0; if (ef >= 10 || j.sponsorship === 'yes') { s = Math.min(100, s + 6); why.push(ef >= 10 ? ef + ' H-1B filings on record' : 'Posting says it sponsors'); } else s *= 0.85; }
    return { score: Math.round(Math.max(0, Math.min(100, s))), why: why };
  }

  // ---------- storage ----------
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(v) { try { if (v == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

  // ---------- the service: Worker LLM when configured, else the preview's Claude for parsing, else local ----------
  function bearer() {
    var c = window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client();
    if (!c || !c.auth) return Promise.resolve('');
    return c.auth.getSession().then(function (r) { return r && r.data && r.data.session ? r.data.session.access_token : ''; }).catch(function () { return ''; });
  }
  function compactJob(j) { return { id: j.id, title: j.title, company: j.company, type: j.type, category: j.category, skills: (j.skills || []).slice(0, 12), degrees: j.degrees, min_years: j.min_years, workplace: j.workplace, locations: (j.locations || []).slice(0, 2), sponsorship: j.sponsorship, h1b_filings: j.h1b ? (j.h1b.ef || j.h1b.f || 0) : 0 }; }
  function remote(text, profile, candidates, answers) {
    if (!window.CARAVAN_WEBSITE) return Promise.resolve(null);
    return bearer().then(function (tok) {
      if (!tok) return null;
      return fetch('/api/agent/match', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok },
        body: JSON.stringify({ resumeText: String(text).replace(STRIP, ' ').slice(0, 18000), profile: profile, answers: answers || {}, jobs: candidates.map(compactJob) }) })
        .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    });
  }
  function previewParse(text) {   // claude.ai preview: the page's built-in Claude reads the resume (same JSON as parse())
    if (window.CARAVAN_WEBSITE || !window.claude || !window.claude.use) return Promise.resolve(null);
    return Promise.race([window.claude.use('sample'), new Promise(function (r) { setTimeout(function () { r(null); }, 2500); })]).then(function (sm) {
      if (!sm || typeof sm.json !== 'function') return null;
      return sm.json('Extract a job-matching profile from this resume. Return ONLY JSON: {"skills":[string],"languages":[{"language":string,"level":string}],"experience":[{"title":string,"organization":string,"start":string,"end":string}],"education":[{"degree":string,"field":string,"school":string,"graduation":string}],"interests":[string],"targetRoles":[string],"years":number}. Skills: tools, programming languages and professional skills written in the resume (max 30). Do NOT include name, email, phone, address, links or ID numbers. Use only what the resume says.\n\nRESUME:\n' + String(text).replace(STRIP, ' ').slice(0, 18000), { modelTier: 'default' }).catch(function () { return null; });
    }).catch(function () { return null; });
  }
  function merge(localR, ai) {   // keep the local parse's tracks; take the AI's richer fields where present
    if (!ai) return localR;
    var arr = function (x, n) { return Array.isArray(x) ? x.slice(0, n) : null; };
    var CM = window.CaravanMatch, out = Object.assign({}, localR);
    var sk = arr(ai.skills, 30); if (sk && sk.length) { out.skills = sk.map(String); if (CM) { var f = CM.canonSkills(out.skills, ''); Object.keys(f).forEach(function (s) { if (out.skills.indexOf(s) < 0) out.skills.push(s); }); } }
    ['experience', 'education', 'interests', 'targetRoles'].forEach(function (k) { var v = arr(ai[k], 8); if (v && v.length) out[k] = v; });
    var lg = arr(ai.languages, 8); if (lg && lg.length) out.languages = lg.map(function (l) { return typeof l === 'string' ? { language: l, level: '' } : { language: String(l.language || ''), level: String(l.level || '') }; });
    if (typeof ai.years === 'number') out.years = ai.years;
    out.source = 'ai';
    return out;
  }
  function analyzeResumeAndMatch(resumeText, userProfile, jobs, opts) {
    opts = opts || {};
    var local = parse(resumeText);
    var candidates = (opts.rank ? opts.rank(local) : []).slice(0, 120);   // the page's own top local matches, for the AI to re-score
    return remote(resumeText, userProfile, candidates, opts.answers).then(function (r) {
      if (r && r.resume) {
        var sc = {}; (r.matches || []).forEach(function (m) { if (m && m.id != null && isFinite(m.score)) sc[m.id] = { score: Math.round(m.score), why: (m.why || []).slice(0, 3).map(String) }; });
        return { engine: 'worker', resume: merge(local, r.resume), scores: sc, questions: Array.isArray(r.questions) ? r.questions.slice(0, 3) : null };
      }
      return previewParse(resumeText).then(function (ai) { return { engine: ai ? 'preview' : 'local', resume: merge(local, ai), scores: {}, questions: null }; });
    });
  }

  window.CaravanResumeMatcher = { THRESHOLD: THRESHOLD, KEY: KEY, extractText: extractText, parse: parse, questions: questions, adjust: adjust, load: load, save: save,
    analyzeResumeAndMatch: analyzeResumeAndMatch, tracks: TRACK_FAMS };
})();
