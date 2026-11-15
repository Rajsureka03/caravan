// Run the matching model on three made-up student profiles against the real job pool and print the top picks.
const M = require('./caravan-match.js');
const jobs = require('./jobs_enriched.json');
const NOW = '2026-10-28';
const people = {
  'A · MS-HCI, UX research, graduates May 2027': {
    resume: { skills: ['Figma', 'user interviews', 'usability testing', 'survey design', 'Python', 'R', 'Qualtrics', 'prototyping', 'SQL'],
      languages: [{ language: 'English' }, { language: 'Hindi' }], target_roles: ['UX Researcher', 'Product Designer'], interests: ['healthcare AI', 'accessibility'],
      experience: [{ title: 'UX Research Intern', organization: 'Scotts Miracle-Gro' }, { title: 'AI Anthropology Analyst', organization: 'Lexmark' }],
      education: [{ degree: 'MS', field: 'Human-Computer Interaction', grad: 'May 2027' }], years: 2 },
    prof: { segment: 'current', major: 'Human-Computer Interaction', degree: 'MS', grad: 'May 2027' }, prefs: { states: ['GA'], remote: true, now: NOW } },
  'B · BS Computer Science, on OPT, graduated May 2026': {
    resume: { skills: ['Python', 'Java', 'React', 'TypeScript', 'AWS', 'Docker', 'PostgreSQL', 'Git', 'REST APIs', 'distributed systems'],
      languages: [{ language: 'English' }, { language: 'Mandarin' }], target_roles: ['Software Engineer', 'Backend Engineer'],
      experience: [{ title: 'Software Engineering Intern', organization: 'A fintech startup' }], education: [{ degree: 'BS', field: 'Computer Science', grad: 'May 2026' }], years: 0.5 },
    prof: { segment: 'current', major: 'Computer Science', degree: 'BS', grad: 'May 2026' }, prefs: { states: ['CA', 'WA', 'NY'], remote: true, now: NOW } },
  'C · MS Finance (not STEM), graduates Dec 2026': {
    resume: { skills: ['Excel', 'financial modeling', 'DCF', 'Bloomberg', 'SQL', 'Tableau', 'PowerPoint'], languages: [{ language: 'English' }, { language: 'Spanish' }],
      target_roles: ['Investment Banking Analyst', 'Financial Analyst'], experience: [{ title: 'Equity Research Intern', organization: 'A boutique bank' }],
      education: [{ degree: 'MS', field: 'Finance', grad: 'December 2026' }], years: 1 },
    prof: { segment: 'current', major: 'Finance', degree: 'MS', grad: 'December 2026' }, prefs: { states: ['NY'], now: NOW } },
};
for (const [name, p] of Object.entries(people)) {
  const P = M.profile(p.resume, p.prof, p.prefs);
  const ranked = M.rank(jobs, P);
  const dist = { e: 0, s: 0, g: 0 }; ranked.forEach(x => { if (x.m.score >= 80) dist.e++; else if (x.m.score >= 68) dist.s++; else if (x.m.score >= 55) dist.g++; });
  console.log('\n=== ' + name + ' — ' + ranked.length + ' open to international students · excellent ' + dist.e + ' · strong ' + dist.s + ' · good ' + dist.g);
  ranked.slice(0, 10).forEach((x, i) => {
    const j = x.job, m = x.m;
    console.log(`${i + 1}. [${m.score} ${m.label}] ${j.title} — ${j.company} (${(j.locations || [])[0] || ''}; ${j.type}; posted ${j.posted})`);
    console.log(`     sponsor: ${m.sponsor.label} (${m.sponsor.score}) | ${m.factors.map(f => f.key + ' ' + Math.round(f.value * 100)).join(' · ')}`);
    console.log('     ✓ ' + m.why.join(' | '));
    if (m.gaps.length) console.log('     ! ' + m.gaps.join(' | '));
  });
}
