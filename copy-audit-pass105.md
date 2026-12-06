# Copy audit: "student" / "students" (Pass 105, Dec 4, 2026)

File: `prototype-v2/src.html` (the whole app is this one file; line numbers are from before the change). Also `caravan-site/site/manifest.webmanifest`.

## Changed (user-facing audience copy)

| Lines | Before | After | Count |
|---|---|---|---|
| 2934 | `So Caravan can show you events, deals and students near you. You can change this later.` | `So Caravan can show you events, deals and people near you. You can change this later.` | 1 |
| 2934 | `Events, housing, deals and students from home, near your school. Free for students.` | `Events, jobs, deals and people from home, near you. Free to join.` | 1 |
| 3014 | `Find events, deals and students from home near your school.` | `Find events, jobs, deals and people from home near you.` | 1 |
| 3391 | `<h2 id="sev-h">Verified student</h2>` | `<h2 id="sev-h">School verified</h2>` | 1 |
| 3401 | `<p>Verified students get a badge on their passport` | `<p>Verified members get a badge on their passport` | 1 |
| 3434 | `toast('You’re a verified student. The badge is on your passport.')` | `toast('Your school email is verified. The badge is on your passport.')` | 1 |
| 3923 | `cls = u ? 'Student · ' + u.n : (S.uni \|\| []).length ? 'Future student' : 'Explorer'` | `cls = u ? 'Attending ' + u.n : (S.uni \|\| []).length ? 'Planning to attend' : 'Explorer'` | 1 |
| 3947 | `<span class="pp-badge ok stu">Verified student · ` | `<span class="pp-badge ok stu">School verified · ` | 1 |
| 3958 | `[inv, 'Students invited', 3]` | `[inv, 'People invited', 3]` | 1 |
| 4078 | `<dd>${svMeta() ? 'Verified student' : 'Unverified'}</dd>` | `<dd>${svMeta() ? 'School verified' : 'Unverified'}</dd>` | 1 |
| 4085 | `<h2 id="inv-h">Invite students</h2>` | `<h2 id="inv-h">Invite people</h2>` | 1 |
| 4086 | `Caravan is invite-only. Bring in students you trust.` | `Caravan is invite-only. Bring in people you trust.` | 1 |
| 4114 | `['Status', svMeta() ? 'Verified student' : 'Member']` | `['Status', svMeta() ? 'School verified' : 'Member']` | 1 |
| 4127 | `the members-only community for international students. Here’s my invite: ` | `the members-only community for international talent. Here’s my invite: ` | 1 |
| 4205 | ``<p class="pid-warn">As a current student at ${esc(u.n)}, please upload your university student ID.</p>`` | ``<p class="pid-warn">Since you attend ${esc(u.n)}, please upload your university ID card.</p>`` | 1 |
| 4810 | `['student', 'Student services'], ['all', 'More services']` | `['student', 'Newcomer services'], ['all', 'More services']` | 1 |
| 4779 | `<h2 id="svg6-h">Student services</h2>` | `<h2 id="svg6-h">Newcomer services</h2>` | 1 |
| 5423 | `const FD_TOPICS = [['student', 'Student life']` | `const FD_TOPICS = [['student', 'Campus life']` | 1 |
| 7496 | `<p class="oc-for">For F-1 students</p>` | `<p class="oc-for">For F-1 visa holders</p>` | 1 |
| 7501 | `<li><b>New students</b> can start up to 30 days before classes begin.` | `<li><b>New F-1 arrivals</b> can start up to 30 days before classes begin.` | 1 |
| 7505 | `<h3>Student jobs at your schools</h3>` | `<h3>On-campus jobs at your schools</h3>` | 1 |
| 7507 | `>Find student jobs ${IC.out}</a>` | `>Find on-campus jobs ${IC.out}</a>` | 1 |
| 7509 | `Schools post student jobs behind their own login.` | `Schools post on-campus jobs behind their own login.` | 1 |
| 7701 | `'More job boards for international students'` | `'More job boards for international candidates'` | 1 |
| 7742 | `These are separate from student jobs.` | `These are separate from on-campus jobs.` | 1 |
| 7861 | `Students arriving next term will thank you.` | `Newcomers arriving next term will thank you.` | 1 |
| 7883 | `t:'Students, Mon–Thu. Show your Caravan passport.'` | `t:'Caravan members, Mon–Thu. Show your Caravan passport.'` | 1 |
| 7918 | `deal:{h:'10% off for students', t:'Every day. Show your student or Caravan ID.'}` | `deal:{h:'10% off for Caravan members', t:'Every day. Show your Caravan ID.'}` | 1 |
| 7913 | `t:'All week. Students and Caravan members.'` | `t:'All week. All Caravan members.'` | 1 |
| 8965 | `'Replied fast and priced it fairly for students.'` | `'Replied fast and priced it fairly for newcomers.'` | 1 |
| 8990 | `title="${v.views} students have viewed this listing"` | `title="${v.views} people have viewed this listing"` | 1 |
| 9119 | `Your review helps other students trade safely.` | `Your review helps other members trade safely.` | 1 |
| 10502 | `['academics', 'Academics'], ['student', 'Student Life'], ['housing', 'Housing & Subleases']` | `['academics', 'Academics'], ['student', 'Campus Life'], ['housing', 'Housing & Subleases']` | 1 |
| 10638 | `with posts from students at <b>${esc(sc.n)}</b> nearby.`` | `with posts from people at <b>${esc(sc.n)}</b> nearby.`` | 1 |
| 10639 | `return `Posts from students at <b>${esc(pl.n)}</b>` | `return `Posts from people at <b>${esc(pl.n)}</b>` | 1 |
| 10705 | `'<b>A student</b> · name hidden'` | `'<b>A member</b> · name hidden'` | 1 |
| 10741 | `Sign in to see posts from students at your school.` | `Sign in to see posts from people at your school.` | 1 |
| 10745 | `Community posts come from students at a school.` | `Community posts come from people at a school.` | 1 |
| 10746 | `Community posts come from students at your school.` | `Community posts come from people at your school.` | 1 |
| 10746 | `and you’ll see what its students are talking about` | `and you’ll see what people there are talking about` | 1 |
| 10774 | `This keeps every post from a real student.` | `This keeps every post from a real person at that school.` | 1 |
| 10861 | `r.author.name : 'A student', b: r.body` | `r.author.name : 'A member', b: r.body` | 1 |
| 10874 | `: 'A student · name hidden';` | `: 'A member · name hidden';` | 1 |
| 10883 | `Verified students of this school can reply.` | `Verified members of this school can reply.` | 1 |
| 10884 | `No automatic replies: everything here is written by students.` | `No automatic replies: everything here is written by members.` | 1 |
| 11880 | `food: 'Food &amp; Nightlife', student: 'Student' })[SP.tab]` | `food: 'Food &amp; Nightlife', student: 'Guide' })[SP.tab]` | 1 |
| 12134 | `<h1 class="sp-h1">Student</h1>` | `<h1 class="sp-h1">Guide</h1>` | 1 |
| 12066 | `Ask your international office which banks students use.', { badge: 'Money' }` | `Ask your international office which banks newcomers use.', { badge: 'Money' }` | 1 |
| 12072 | `'F-1 students apply for an SSN once` | `'F-1 holders apply for an SSN once` | 1 |
| 12075 | `See the housing threads below for what other students found.` | `See the housing threads below for what other members found.` | 1 |
| 12085 | `'Spots under about $15 that students love: '` | `'Spots under about $15 that members love: '` | 1 |
| 12064, 13947 | `Most schools enroll international students in a student health plan automatically.` | `Most schools enroll you in a student health plan automatically.` | 2 |
| 12167 | `['current', 'Current student']]` | `['current', 'Current']]` | 1 |
| 12198 | `lv === 'ms' ? 'a master’s student' : 'a PhD student'` | `lv === 'ms' ? 'in a master’s program' : 'in a PhD program'` | 1 |
| 12216 | `'Couldn’t load students. Check your connection and try again.'` | `'Couldn’t load people. Check your connection and try again.'` | 1 |
| 12229 | `title="Verified student">` | `title="School verified">` | 1 |
| 12229 | `<span class="sr">Verified student</span>` | `<span class="sr">School verified</span>` | 1 |
| 12253 | `<b>Sign in to connect with students</b>` | `<b>Sign in to connect with people</b>` | 1 |
| 12253 | `'Log in to find students from your country, campus and major.'` | `'Log in to find people from your country, campus and major.'` | 1 |
| 12253, 12531 | `'Connecting with students works on the live site, where you’re signed in.'` | `'Connecting with people works on the live site, where you’re signed in.'` | 2 |
| 12265 | `'No students match “' + esc(CW.q) + '”' : 'No students to show yet'` | `'No one matches “' + esc(CW.q) + '”' : 'No one to show yet'` | 1 |
| 12265 | `'When students set up their connection profile` | `'When people set up their connection profile` | 1 |
| 12267 | `${recN ? 'More students' : 'Students'}` | `${recN ? 'More people' : 'People'}` | 1 |
| 12289 | `placeholder="MS HCI student from Mumbai. Ask me about housing near campus!"` | `placeholder="MS HCI, from Mumbai. Ask me about housing near campus!"` | 1 |
| 12308 | `<span>Show me to other students</span>` | `<span>Show me to other members</span>` | 1 |
| 12314 | `aria-label="Close students"` | `aria-label="Close people"` | 1 |
| 12317 | `Browse students on Connect` | `Browse people on Connect` | 1 |
| 12386, 16211 | `'This student isn’t taking requests right now.'` | `'This person isn’t taking requests right now.'` | 2 |
| 12531 | `'Sign in to see and connect with students. <a href="#login">Log in</a>'` | `'Sign in to see and connect with people. <a href="#login">Log in</a>'` | 1 |
| 12538 | `${L.length === 1 ? 'student' : 'students'}</p>` | `${L.length === 1 ? 'person' : 'people'}</p>` | 1 |
| 12539 | `No students match these filters.` | `No one matches these filters.` | 1 |
| 12550 | `<h1 class="sp-h1">Connect with Students</h1>` | `<h1 class="sp-h1">Connect with people</h1>` | 1 |
| 12552 | `<span class="sr">Search students</span>` | `<span class="sr">Search people</span>` | 1 |
| 13256 | `'Student-Friendly') >= 0 ? 'Student favorite'` | `'Student-Friendly') >= 0 ? 'Campus favorite'` | 1 |
| 13444 | `by: r.seller_first \|\| 'Student'` | `by: r.seller_first \|\| 'Member'` | 1 |
| 13484 | `Sign in to share it with every student.` | `Sign in to share it with every member.` | 1 |
| 13721 | `The Student guide walks you through arriving` | `The Guide walks you through arriving` | 1 |
| 13722 | `t: 'Students at your school and in your city'` | `t: 'People at your school and in your city'` | 1 |
| 13723 | `d: 'Find students heading to the same university or city` | `d: 'Find people heading to the same university or city` | 1 |
| 13726 | `t: 'Subleases and essentials from other students'` | `t: 'Subleases and essentials from other members'` | 1 |
| 13727 | `find subleases from students who are leaving` | `find subleases from members who are leaving` | 1 |
| 14138 | `t: 'Meet students at your school'` | `t: 'Meet people at your school'` | 1 |
| 14139 | `d: 'Find students heading to your university or city` | `d: 'Find people heading to your university or city` | 1 |
| 14142 | `kitchen basics with students nearby` | `kitchen basics with people nearby` | 1 |
| 14145 | `quick answers about arriving and student life` | `quick answers about arriving and campus life` | 1 |
| 14147 | `t: 'Join the students already on Caravan'` | `t: 'Join the people already on Caravan'` | 1 |
| 14720 | `ask your international office which banks students use.', links:` | `ask your international office which banks newcomers use.', links:` | 1 |
| 14721 | `t: 'Install the apps students use every day'` | `t: 'Install the apps newcomers use every day'` | 1 |
| 14730 | `d: 'Every F-1 student files it,` | `d: 'Every F-1 holder files it,` | 1 |
| 14732 | `' is a student favorite.', links: []` | `' is a local favorite.', links: []` | 1 |
| 14757 | `From students near you <span class="num">` | `From people near you <span class="num">` | 1 |
| 14878 | `label: 'Student Life', short: 'Student Life'` | `label: 'Campus Life', short: 'Campus Life'` | 1 |
| 16168 | `${m === 1 ? 'student' : 'students'}${c ?` | `${m === 1 ? 'member' : 'members'}${c ?` | 1 |
| 16172 | `Real moments from students navigating life away from home` | `Real moments from people navigating life away from home` | 1 |
| 16180 | `<h3>Students near you</h3>` | `<h3>People near you</h3>` | 1 |
| 16181 | `${esc(r.first_name \|\| 'Student')}` | `${esc(r.first_name \|\| 'Member')}` | 1 |
| 16200 | `toast('This student isn’t taking messages right now.')` | `toast('This person isn’t taking messages right now.')` | 1 |
| 16423 | `Keep it real. Candid snapshots help new students feel at home.` | `Keep it real. Candid snapshots help newcomers feel at home.` | 1 |
| 16424 | `Add your home country so students from home can find you.` | `Add your home country so people from home can find you.` | 1 |
| 16543 | `Say hi to real students from Connect.` | `Say hi to real members from Connect.` | 1 |
| 17134 | `'Hire international students and graduates'` | `'Hire international talent'` | 1 |
| 17166 | `Post roles for international students and graduates. Students apply in one tap` | `Post roles for international candidates and graduates. Candidates apply in one tap` | 1 |
| 17169 | `We hire students on OPT / CPT` | `We hire candidates on OPT / CPT` | 1 |
| 17193 | `No applicants yet. Students see your live roles in the Caravan Jobs tab.` | `No applicants yet. Candidates see your live roles in the Caravan Jobs tab.` | 1 |
| 17209 | `The student sees their status (Viewed, Shortlisted, …)` | `The candidate sees their status (Viewed, Shortlisted, …)` | 1 |
| 17255 | `'. The student sees this.'` | `'. The candidate sees this.'` | 1 |
| 17283 | `const SPF_TOPICS = [['student', 'Student life']` | `const SPF_TOPICS = [['student', 'Campus life']` | 1 |
| 17333 | `so other students in ' + nm + ' can find you.'` | `so other members in ' + nm + ' can find you.'` | 1 |
| 17334 | `' is a student favorite.' : ''), 3);` | `' is a local favorite.' : ''), 3);` | 1 |
| 7885, 7886, 7887, 7891, 7892, 7893… | `'<Name>, student'] (sample food testimonials)` | `'<Name>, Caravan member']` | 35 |
| 2614x (Ask agent notes) | `No student is close to…` / `a student on Caravan` / `No student by that name` | `No one is close to…` / `a person on Caravan` / `No one by that name` | 3 |
| manifest | `help for international students and immigrants in the US` | `help for international talent and immigrants in the US` | 1 |
| Jobs page | `Only roles open to international students and H-1B workers. Each one shows why: …` | removed | 1 |
| Jobs page | `Hiring international students? Post a role on Caravan` (small link under Apply with Caravan) | same words, now the pill directly above the search bar (the one allowed exception) | 1 |

## Kept on purpose (not audience copy)

| What | Why it stays | Examples |
|---|---|---|
| Real-world things named "student" | Changing them would make the copy wrong | Student ID card, student deals / student discounts / Student ID deals, student health plan / center, student union, student center, student transit pass, student checking accounts |
| Offices and organisations | Proper names | "international student office (DSO)", 47 school office names (e.g. "Emory International Student and Scholar Services"), Chinese Students Association |
| Visa / legal terms | Immigration status names | "F-1 student" (resume work-status option), "F-1 student (CPT)", "Can I work on campus as an F-1 student?" |
| Brand and product names | Third-party names | Spotify Premium Student, Prime Student, GitHub Student Developer Pack, UNiDAYS & Student Beans |
| Content written by others | Not Caravan’s words | YouTube video titles, event titles / descriptions from organisers, sample community posts and reviews, Guide sources (Study in the States) |
| Code, not copy | Renaming would break queries | `student_directory`, `aud: 'student'`, `#student` route, CSS classes, regexes, URLs, comments, data files |

## Jobs page
- Restrictive sub-header removed; the tab shows all 1,258 roles by default.
- Visa filter: All roles / H-1B sponsorship (employer has H-1B filings or the posting says it sponsors: 1,258) / OPT / CPT eligible (the posting names OPT or CPT: 35). Synced to `?visa=h1b` / `?visa=opt-cpt`.
- Active filter chips (visa, job type, search) each removable, plus Clear all.
- Pill CTA directly above the search bar opens the employer screen.
