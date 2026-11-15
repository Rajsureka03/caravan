/* Caravan Threads: sample threads (Nov 12, 2026). Shown, clearly labeled "Sample", until a school has 5 real threads of its own
   (and always in the claude.ai preview). Every author is a made-up "Sample student"; there are no real or named advisors, and
   "endorsed" answers here are marked as sample endorsements. Visa facts follow the F-1 rules (8 CFR 214.2(f)) as of 2026 and
   tell students to confirm with their DSO. Text only; caravan-threads.js renders it with textContent. */
window.CARAVAN_THREAD_SAMPLES = [
  { id: 's-opt-window', kind: 'question', folder: 'visa', days: 2, anonymous: false, author: { name: 'Sample student', major: 'Computer Science', segment: 'current' },
    title: 'When is the earliest I can file for post-completion OPT?', tags: ['OPT', 'F-1', 'Summer 2027'], helpful: 24, status: 'resolved',
    body: 'My program ends in May 2027. I keep hearing different things about when to file the I-765. Do I need the new I-20 first?',
    replies: [
      { body: 'You can file up to 90 days before your program end date and up to 60 days after it. You need your DSO to recommend OPT in SEVIS first (that gives you the new I-20), and you have to file within 30 days of that recommendation. So for a May end date, ask your DSO in early February and file soon after.', author: { name: 'Sample student', major: 'Data Science', segment: 'current' }, helpful: 31, endorsed: true, resolution: true },
      { body: 'Do it early. Processing took about 6 weeks for me and you can’t start work until the EAD card is approved and the start date has arrived.', author: { name: 'Sample student', major: 'Electrical Engineering', segment: 'current' }, helpful: 12 }] },
  { id: 's-stem-opt', kind: 'question', folder: 'visa', days: 5, anonymous: true, author: { name: 'Sample student', major: 'Human-Computer Interaction', segment: 'current' },
    title: 'Does an HCI master’s count for the STEM OPT extension?', tags: ['STEM OPT', 'HCI', 'CIP code'], helpful: 18, status: 'open',
    body: 'My degree is in Human-Computer Interaction. Some people say it’s on the STEM list and some say it isn’t. How do I check?',
    replies: [
      { body: 'It depends on the CIP code on your I-20, not the degree name. Look at the “Major” section of your I-20 for the code, then check it against the DHS STEM Designated Degree Program List. Your DSO can confirm.', author: { name: 'Sample student', major: 'Information Science', segment: 'current' }, helpful: 14 }] },
  { id: 's-cpt-first-year', kind: 'question', folder: 'visa', days: 9, anonymous: false, author: { name: 'Sample student', major: 'Mechanical Engineering', segment: 'incoming' },
    title: 'Can I do CPT in my first year?', tags: ['CPT', 'F-1', 'Internships'], helpful: 15, status: 'resolved',
    body: 'I start in August. If I get a summer internship offer for next year, can I use CPT for it?',
    replies: [
      { body: 'Usually you need to finish one full academic year in status before CPT (some graduate programs that require it from day one are an exception). Your school’s international office decides, and CPT has to be on your I-20 before your first day of work.', author: { name: 'Sample student', major: 'Industrial Engineering', segment: 'current' }, helpful: 20, endorsed: true, resolution: true }] },
  { id: 's-travel-signature', kind: 'question', folder: 'visa', days: 14, anonymous: false, author: { name: 'Sample student', major: 'Economics', segment: 'current' },
    title: 'Do I need a new travel signature to go home over winter break?', tags: ['Travel', 'I-20', 'F-1'], helpful: 9, status: 'open',
    body: 'My I-20 was signed last January. I’m flying home in December and coming back in January.',
    replies: [
      { body: 'Travel signatures are generally valid for 12 months while you’re studying (6 months on OPT). If yours expires before you re-enter, request a new one through your office’s portal a few weeks ahead.', author: { name: 'Sample student', major: 'Finance', segment: 'current' }, helpful: 7 }] },
  { id: 's-referral-pm', kind: 'discussion', folder: 'internships', days: 1, anonymous: false, author: { name: 'Sample student', major: 'Business Analytics', segment: 'current' },
    title: 'Happy to refer for product and data internships (Summer 2027)', tags: ['Referrals', 'Product Management', 'Data Science', 'Summer 2027'], helpful: 27, status: 'open',
    body: 'I interned on a product analytics team last summer. If you’re applying for product or data internships, send me your resume and the job link and I’ll refer you where I can. The company sponsored my CPT.',
    replies: [
      { body: 'Thank you! Is it better to send a tailored resume for each role?', author: { name: 'Sample student', major: 'Statistics', segment: 'current' }, helpful: 3 },
      { body: 'Yes, one page, and lead with the project closest to the role. Referrals help most when the resume already fits.', author: { name: 'Sample student', major: 'Business Analytics', segment: 'current' }, helpful: 8 }] },
  { id: 's-ux-interview', kind: 'discussion', folder: 'internships', days: 3, anonymous: false, author: { name: 'Sample student', major: 'Human-Computer Interaction', segment: 'current' },
    title: 'My UX research internship interview loop, step by step', tags: ['UX research', 'Interviews', 'Portfolio', 'HCI'], helpful: 33, status: 'open',
    body: 'Recruiter screen → portfolio walkthrough (one research project, 30 min) → a take-home study plan → panel with a designer and a PM. They cared most about how I picked methods and what changed because of my findings.',
    replies: [
      { body: 'Did they ask about sponsorship in the recruiter screen?', author: { name: 'Sample student', major: 'Design', segment: 'current' }, helpful: 4 },
      { body: 'Yes, “Will you need sponsorship now or in the future?” I said I’d work on CPT for the internship and OPT after graduation. That was fine for them.', author: { name: 'Sample student', major: 'Human-Computer Interaction', segment: 'current' }, helpful: 11 }] },
  { id: 's-h1b-companies', kind: 'question', folder: 'internships', days: 6, anonymous: true, author: { name: 'Sample student', major: 'Computer Science', segment: 'current' },
    title: 'How do I tell if a company actually sponsors H-1B?', tags: ['H-1B', 'Sponsorship', 'Job search'], helpful: 21, status: 'resolved',
    body: 'Postings almost never say. I don’t want to spend weeks on a process and then hear they don’t sponsor.',
    replies: [
      { body: 'Check the employer’s past H-1B filings (Labor Condition Applications) from the Department of Labor. Caravan’s job board shows the count on each job. Past filings aren’t a promise for your role, so still ask the recruiter early.', author: { name: 'Sample student', major: 'Information Systems', segment: 'current' }, helpful: 19, endorsed: true, resolution: true }] },
  { id: 's-career-fair', kind: 'discussion', folder: 'internships', days: 10, anonymous: false, author: { name: 'Sample student', major: 'Industrial Engineering', segment: 'current' },
    title: 'Career fair tip: ask about sponsorship last, not first', tags: ['Career fair', 'Networking', 'Sponsorship'], helpful: 16, status: 'open',
    body: 'Lead with what you’ve built and why the team interests you. If they want to move forward, ask about CPT/OPT and sponsorship then. Have a 30-second pitch ready.', replies: [] },
  { id: 's-figma-react', kind: 'question', folder: 'tech', days: 4, anonymous: false, author: { name: 'Sample student', major: 'Human-Computer Interaction', segment: 'current' },
    title: 'Is it worth learning React as a product designer?', tags: ['Product Design', 'React', 'Figma', 'Front-end'], helpful: 13, status: 'open',
    body: 'I’m comfortable in Figma and prototyping. Would basic React make me a stronger candidate for design internships?',
    replies: [
      { body: 'For design-engineer or prototyping roles, yes. For most product design roles, a strong case study matters more. A small coded prototype in your portfolio is a nice bonus.', author: { name: 'Sample student', major: 'Computer Science', segment: 'current' }, helpful: 9 }] },
  { id: 's-leetcode-plan', kind: 'discussion', folder: 'tech', days: 8, anonymous: false, author: { name: 'Sample student', major: 'Computer Science', segment: 'current' },
    title: 'An 8-week interview prep plan that worked for me (SWE internships)', tags: ['Software Engineering', 'Interviews', 'Python'], helpful: 29, status: 'open',
    body: 'Weeks 1–3: arrays, hashing, two pointers. 4–5: trees and graphs. 6: dynamic programming basics. 7–8: mock interviews twice a week. Explain your thinking out loud; it matters as much as the code.', replies: [] },
  { id: 's-ml-research', kind: 'question', folder: 'tech', days: 12, anonymous: true, author: { name: 'Sample student', major: 'Data Science', segment: 'current' },
    title: 'How did you get a research assistant position in an ML lab?', tags: ['Machine Learning', 'Research', 'RA'], helpful: 11, status: 'open',
    body: 'I emailed three professors and heard nothing back. Is there a better way?',
    replies: [
      { body: 'Read one of the lab’s recent papers and mention something specific, and ask the lab’s PhD students first. They often know which projects need help.', author: { name: 'Sample student', major: 'Computer Science', segment: 'current' }, helpful: 10 }] },
  { id: 's-roommate-spring', kind: 'discussion', folder: 'housing', days: 1, anonymous: false, author: { name: 'Sample student', major: 'Civil Engineering', segment: 'current' },
    title: 'Looking for a roommate near campus for spring (quiet, non-smoker)', tags: ['Roommates', 'Housing', 'Spring 2027'], helpful: 7, status: 'open',
    body: '2-bed apartment about 0.8 miles from campus, $950/month each, lease January to July. I study at home most evenings and cook a lot. Message me if interested.', replies: [] },
  { id: 's-lease-ssn', kind: 'question', folder: 'housing', days: 7, anonymous: true, author: { name: 'Sample student', major: 'Biomedical Engineering', segment: 'incoming' },
    title: 'Can I sign a lease without an SSN or US credit history?', tags: ['Housing', 'Lease', 'SSN', 'Incoming'], helpful: 19, status: 'resolved',
    body: 'I arrive in August and landlords keep asking for an SSN and a credit score.',
    replies: [
      { body: 'Many places near campus accept international students with a passport, I-20 and proof of funds instead, sometimes with a bigger deposit or a guarantor service. University housing and subleases from students are the easiest first year.', author: { name: 'Sample student', major: 'Chemical Engineering', segment: 'current' }, helpful: 16, endorsed: true, resolution: true }] },
  { id: 's-winter-gear', kind: 'discussion', folder: 'housing', days: 15, anonymous: false, author: { name: 'Sample student', major: 'Architecture', segment: 'current' },
    title: 'First winter? What I wish I’d bought (and what I didn’t need)', tags: ['Winter', 'Arrival', 'Budget'], helpful: 22, status: 'open',
    body: 'Worth it: a proper insulated coat, waterproof boots, thermal layers. Skip: buying everything before you arrive; local stores and the student marketplace are cheaper.', replies: [] },
  { id: 's-friends-first-month', kind: 'question', folder: 'campus', days: 3, anonymous: true, author: { name: 'Sample student', major: 'Psychology', segment: 'incoming' },
    title: 'How did you make friends in your first month?', tags: ['Campus life', 'Clubs', 'Incoming'], helpful: 25, status: 'open',
    body: 'I’m nervous about not knowing anyone when I arrive.',
    replies: [
      { body: 'Go to the international student orientation events, join one club that meets weekly, and say yes to the first few invitations even if you’re tired. Week 1–3 is when everyone is looking for friends.', author: { name: 'Sample student', major: 'Economics', segment: 'current' }, helpful: 18 }] },
  { id: 's-campus-job', kind: 'question', folder: 'campus', days: 11, anonymous: false, author: { name: 'Sample student', major: 'Mathematics', segment: 'current' },
    title: 'How many hours can I work on campus during the semester?', tags: ['On-campus jobs', 'F-1', 'Work'], helpful: 14, status: 'resolved',
    body: 'I found a job at the library. Is there a limit?',
    replies: [
      { body: 'On an F-1 you can usually work on campus up to 20 hours a week while classes are in session and full-time during official breaks. You’ll need an SSN for payroll; your international office can give you the letter for it.', author: { name: 'Sample student', major: 'Statistics', segment: 'current' }, helpful: 13, endorsed: true, resolution: true }] },
  { id: 's-full-time-load', kind: 'question', folder: 'academics', days: 5, anonymous: false, author: { name: 'Sample student', major: 'Data Science', segment: 'current' },
    title: 'Can I drop a class and still be full-time?', tags: ['Course load', 'F-1', 'Academics'], helpful: 12, status: 'open',
    body: 'I’m struggling in one course. If I drop it I’d be below full-time.',
    replies: [
      { body: 'Don’t drop below full-time without talking to your international office first. A Reduced Course Load is only allowed for specific reasons and has to be approved before you drop.', author: { name: 'Sample student', major: 'Computer Science', segment: 'current' }, helpful: 15 }] },
  { id: 's-study-group', kind: 'discussion', folder: 'academics', days: 2, anonymous: false, author: { name: 'Sample student', major: 'Computer Science', segment: 'current' },
    title: 'Starting a study group for algorithms (meets Tuesdays)', tags: ['Study group', 'Algorithms', 'Coursework'], helpful: 8, status: 'open',
    body: 'We work through the problem set together in the library, 6–8pm. All levels welcome; bring questions.', replies: [] }
];
