/* Caravan Agent: visa timeline engine (Nov 12, 2026). Pure date math, no DOM.
   window.CaravanVisa.build(input, today?) -> { milestones: [...], missing: [...], summary, input }
   input: { program_end_date, degree_level, stem, stage, employment_start_date, dso_recommendation_date, i765_filed_date,
            ead_start_date, ead_end_date, done: { [milestoneId]: true } }
   Each milestone: { id, title, detail, start, end, due, status, docs: [..], rule }
     status: 'done' | 'action' (due within 14 days or overdue and not done) | 'open' (window open now) | 'upcoming' | 'missed' | 'info'
   Rules used (8 CFR 214.2(f), USCIS I-765 instructions, the Jan 17, 2025 H-1B modernization rule for cap-gap):
     - Post-completion OPT: Form I-765 may be filed from 90 days before the program end date until 60 days after it, and
       within 30 days of the DSO's OPT recommendation in SEVIS. The OPT start date must fall within the 60 days after the
       program end date. Up to 90 days of unemployment on post-completion OPT.
     - 60-day grace period after the program end date (if no OPT) or after the OPT end date.
     - STEM OPT (24 months): file I-765 up to 90 days before the post-completion EAD expires (and before it expires), within
       60 days of the DSO's STEM recommendation; needs an E-Verify employer and Form I-983. +60 unemployment days (150 total).
     - H-1B cap-gap: if a cap petition is filed on time and the EAD would end before Oct 1, status and work authorization
       extend to April 1 of the next year (2025 rule).
     - CPT must be authorized by the DSO (on the I-20) before work starts; 12+ months of full-time CPT ends OPT eligibility.
   It is informational: the card always tells students to confirm dates with their DSO. */
(function () {
  'use strict';
  var DAY = 864e5;
  function parse(s) { if (!s) return null; var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s)); if (!m) return null; var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return isNaN(d) ? null : d; }
  function iso(d) { return d ? d.toISOString().slice(0, 10) : ''; }
  function add(d, n) { return d ? new Date(d.getTime() + n * DAY) : null; }
  function addMonths(d, n) { if (!d) return null; var x = new Date(d.getTime()); x.setUTCMonth(x.getUTCMonth() + n); return x; }
  function days(a, b) { return Math.round((b.getTime() - a.getTime()) / DAY); }
  function todayUTC(t) { var d = t ? new Date(t) : new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); }

  function status(m, today, done) {
    if (done) return 'done';
    var start = m.start, end = m.end || m.due;
    if (!start && !end) return 'info';
    if (end && today > end) return m.kind === 'window' || m.kind === 'deadline' ? 'missed' : 'info';
    if (end && days(today, end) <= 14 && (!start || today >= start)) return 'action';
    if (start && today >= start) return m.kind === 'window' ? 'open' : 'info';
    return 'upcoming';
  }

  function build(input, now) {
    var I = Object.assign({}, input || {}), done = I.done || {}, today = todayUTC(now);
    var end = parse(I.program_end_date), dso = parse(I.dso_recommendation_date), filed = parse(I.i765_filed_date);
    var eadS = parse(I.ead_start_date), eadE = parse(I.ead_end_date), job = parse(I.employment_start_date);
    var stem = I.stem === true, stage = I.stage || '';
    // steps that are evidently behind the student count as done (an EAD means OPT was filed and approved)
    done = Object.assign({}, done);
    if (filed || eadS || /^(opt_active|stem_opt|h1b_cap_gap)$/.test(stage)) { done.dso_opt = true; done.i765 = true; }
    if (eadS || /^(opt_active|stem_opt|h1b_cap_gap)$/.test(stage)) { done.opt_start = true; done.receipt = true; }
    if (stage === 'stem_opt') done.stem = true;
    var missing = [], M = [];
    if (!end) missing.push('program_end_date');
    if (I.stem == null) missing.push('stem');
    if (!stage) missing.push('stage');
    if (!job && (stage === 'studying' || stage === 'opt_pending' || !stage)) missing.push('employment_start_date');

    function push(m) { m.status = status(m, today, !!done[m.id]); M.push(m); }

    // CPT (while studying)
    if (!stage || stage === 'studying' || stage === 'cpt') push({ id: 'cpt', kind: 'info', title: 'CPT for internships during your program',
      detail: 'Your DSO must authorize CPT on your I-20 before you start work. 12 months or more of full-time CPT ends OPT eligibility.',
      docs: ['Internship offer letter', 'CPT request form (your school)', 'Updated I-20 with CPT dates'], rule: '8 CFR 214.2(f)(10)(i)' });

    if (end) {
      var winS = add(end, -90), winE = add(end, 60);
      push({ id: 'dso_opt', kind: 'window', title: 'Ask your DSO to recommend OPT (new I-20)', start: winS, end: end,
        detail: 'Request the OPT recommendation in SEVIS so you can file. Do it early: you must file within 30 days of it.',
        docs: ['OPT request form (your school)', 'Current I-20'], rule: '8 CFR 214.2(f)(11)(i)(B)' });
      var fileEnd = winE; if (dso) { var d30 = add(dso, 30); if (d30 < fileEnd) fileEnd = d30; }
      push({ id: 'i765', kind: 'window', title: 'File Form I-765 for post-completion OPT', start: dso && dso > winS ? dso : winS, end: fileEnd,
        detail: 'Window: 90 days before your program end date to 60 days after it' + (dso ? ', and within 30 days of your DSO recommendation (' + iso(add(dso, 30)) + ').' : '. It also has to be within 30 days of your DSO recommendation.'),
        docs: ['Form I-765 (category (c)(3)(B))', 'I-20 with OPT recommendation', 'Passport, visa and I-94', '2 passport photos (paper filing)', 'Filing fee'], rule: '8 CFR 214.2(f)(11)(i)(B)(2)' });
      if (filed) push({ id: 'receipt', kind: 'info', title: 'USCIS receipt notice (I-797C)', start: filed, detail: 'Keep your receipt number. Processing often takes about 1-3 months; check the case status online.', docs: ['I-797C receipt notice'], rule: '' });
      push({ id: 'opt_start', kind: 'window', title: 'OPT start date must fall in this window', start: add(end, 1), end: winE,
        detail: 'Pick a start date within 60 days after your program end date' + (job ? '. Your planned job start is ' + iso(job) + (job > winE ? ', which is after this window: talk to your DSO.' : '.') : '.'),
        docs: [], rule: '8 CFR 214.2(f)(11)(i)(A)(1)(ii)' });
      if (!eadS && (stage === '' || stage === 'studying' || stage === 'cpt'))
        push({ id: 'grace', kind: 'deadline', title: '60-day grace period ends (if you don\'t get OPT)', start: add(end, 1), end: winE,
          detail: 'Without OPT or a new program, leave the US, change status or transfer by this date.', docs: [], rule: '8 CFR 214.2(f)(5)(iv)' });
    }

    if (eadS && eadE) {
      push({ id: 'opt_active', kind: 'window', title: 'Post-completion OPT', start: eadS, end: eadE,
        detail: 'Up to 90 days of unemployment in total. Report your employer and address changes to your DSO / the SEVP portal within 10 days.',
        docs: ['EAD card', 'Offer letter', 'SEVP portal login'], rule: '8 CFR 214.2(f)(10)(ii)(E)' });
      var unemp = eadS && !job ? add(eadS, 90) : null;
      if (unemp) push({ id: 'unemp', kind: 'deadline', title: '90-day unemployment limit', end: unemp, start: eadS, detail: 'If you haven\'t started qualifying work by this date, you go over the OPT unemployment limit.', docs: [], rule: '8 CFR 214.2(f)(10)(ii)(E)' });
      if (stem) {
        push({ id: 'stem', kind: 'window', title: 'File for the 24-month STEM OPT extension', start: add(eadE, -90), end: add(eadE, -1),
          detail: 'Needs an E-Verify employer, Form I-983 signed with them, and your DSO\'s STEM recommendation (file within 60 days of it). Filing on time lets you keep working up to 180 days while it is pending.',
          docs: ['Form I-983 training plan', 'I-20 with STEM recommendation', 'Copy of degree', 'Current EAD', 'Form I-765 (category (c)(3)(C))'], rule: '8 CFR 214.2(f)(10)(ii)(C)' });
        push({ id: 'stem_end', kind: 'info', title: 'STEM OPT would end', start: addMonths(eadE, 24), detail: '24 months after your current EAD ends. Unemployment allowance becomes 150 days in total.', docs: [], rule: '' });
      }
      // next registration season (March) whose April filing date still falls inside the work authorization
      var capYear = today < new Date(Date.UTC(today.getUTCFullYear(), 3, 1)) ? today.getUTCFullYear() : today.getUTCFullYear() + 1;
      var authEnd = stem && stage !== 'stem_opt' ? addMonths(eadE, 24) : eadE;
      var reg = new Date(Date.UTC(capYear, 2, 1)), apr1 = new Date(Date.UTC(capYear, 3, 1)), oct1 = new Date(Date.UTC(capYear, 9, 1));
      if ((apr1 <= authEnd && authEnd < oct1) || stage === 'h1b_cap_gap' || (apr1 <= authEnd && eadE < oct1)) push({ id: 'capgap', kind: 'info', title: 'H-1B cap-gap', start: reg,
        detail: 'Registration usually opens in March ' + capYear + '. If your employer files an H-1B cap petition on time while your OPT is valid, cap-gap can extend your status and work authorization to April 1, ' + (capYear + 1) + '.',
        docs: ['H-1B receipt notice', 'Updated I-20 showing cap-gap'], rule: '8 CFR 214.2(f)(5)(vi)' });
      push({ id: 'grace_opt', kind: 'deadline', title: '60-day grace period after OPT', start: add(eadE, 1), end: add(eadE, 60),
        detail: 'After your OPT ends you have 60 days to leave, change status or start a new program' + (stem ? ' (unless your STEM OPT is pending or approved).' : '.'), docs: [], rule: '8 CFR 214.2(f)(5)(iv)' });
    } else if (stage === 'opt_active' || stage === 'stem_opt') missing.push('ead_dates');

    M.sort(function (a, b) { var x = a.start || a.end || a.due, y = b.start || b.end || b.due; return (x ? x.getTime() : 0) - (y ? y.getTime() : 0); });
    M.forEach(function (m) {
      var target = m.status === 'upcoming' ? m.start : (m.end || m.start);
      m.countdown = target ? days(today, target) : null;
      m.startISO = iso(m.start); m.endISO = iso(m.end);
    });
    var act = M.filter(function (m) { return m.status === 'action'; }), open = M.filter(function (m) { return m.status === 'open'; });
    var summary = act.length ? act.length + ' action' + (act.length > 1 ? 's' : '') + ' needed soon' : open.length ? open.length + ' window' + (open.length > 1 ? 's' : '') + ' open now' : M.length ? 'Nothing due in the next two weeks' : 'Add your program end date to start';
    return { milestones: M, missing: missing, summary: summary, input: I, today: iso(today) };
  }
  window.CaravanVisa = { build: build, iso: iso, parse: parse };
})();
