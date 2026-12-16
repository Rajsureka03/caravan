/**
 * Sample content for the Caravan v3 social tabs (Dec 16, 2026). Everything in this file is invented for the preview and is
 * shown with a "Sample" label: the preview profile, the sample students, the sample activity and the sample peer answers.
 * Real data (events, jobs, Caravan members, Caravan's answers) never comes from here.
 */

/** Who the new pages act as when nobody is signed in. Labelled "Preview profile · Sample" wherever it shows. */
export const PREVIEW_PERSONA = {
  name: 'Rohan Mehta', handle: '@rohan_m', program: 'MS CS · NYU Tandon', status: 'F-1 · Fall ’26',
  from: '🇮🇳 Mumbai', to: '🇺🇸 New York', initials: 'RM',
} as const;

export type Cohort = 'incoming' | 'current' | 'prospective' | 'alumni';
export interface SampleStudent {
  id: string; name: string; handle: string; school: string; program: string; flag: string; from: string; city: string;
  cohort: Cohort; status: string; tags: string[]; country: string;
  /** Term they start (or started) their program; visa stage for the Visa stage filter. */
  intake: string; stage: VisaStage;
}
export type VisaStage = 'Applying' | 'Admitted' | 'F-1 student' | 'OPT' | 'STEM OPT';
export const VISA_STAGES: VisaStage[] = ['Applying', 'Admitted', 'F-1 student', 'OPT', 'STEM OPT'];

export const COHORT_LABEL: Record<Cohort, string> = { incoming: 'Incoming', current: 'Current student', prospective: 'Prospective', alumni: 'Alumni & mentor' };

export const SAMPLE_STUDENTS: SampleStudent[] = [
  { id: 's1', name: 'Priya Shah', handle: '@priya_s', school: 'NYU Tandon', program: 'MS CS', flag: '🇮🇳', from: 'Pune', city: 'New York', cohort: 'incoming', status: 'Incoming Fall ’26', tags: ['Roommates', 'AI research'], country: 'India', intake: 'Fall ’26', stage: 'Admitted' },
  { id: 's2', name: 'Kenji Tanaka', handle: '@kenji_t', school: 'Georgia Tech', program: 'MS Robotics', flag: '🇯🇵', from: 'Osaka', city: 'Atlanta', cohort: 'current', status: 'Current F-1', tags: ['Hackathons', 'Study partner'], country: 'Japan', intake: 'Fall ’25', stage: 'F-1 student' },
  { id: 's3', name: 'Ana Souza', handle: '@ana_souza', school: 'UT Austin', program: 'MS Data Science', flag: '🇧🇷', from: 'São Paulo', city: 'Austin', cohort: 'incoming', status: 'Incoming Fall ’26', tags: ['Housing', 'Startups'], country: 'Brazil', intake: 'Fall ’26', stage: 'Admitted' },
  { id: 's4', name: 'Chidi Okafor', handle: '@chidi_o', school: 'Columbia', program: 'MBA', flag: '🇳🇬', from: 'Lagos', city: 'New York', cohort: 'current', status: 'Current F-1', tags: ['Startups', 'Football'], country: 'Nigeria', intake: 'Fall ’25', stage: 'F-1 student' },
  { id: 's5', name: 'Minh Tran', handle: '@minh_t', school: 'Purdue', program: 'BS ECE', flag: '🇻🇳', from: 'Hanoi', city: 'West Lafayette', cohort: 'prospective', status: 'Applying Fall ’27', tags: ['SOP help', 'TOEFL'], country: 'Vietnam', intake: 'Fall ’27', stage: 'Applying' },
  { id: 's6', name: 'Ji-woo Park', handle: '@jiwoo_p', school: 'UC Berkeley', program: 'PhD EECS', flag: '🇰🇷', from: 'Seoul', city: 'Berkeley', cohort: 'current', status: 'Current F-1', tags: ['AI research', 'Hiking'], country: 'South Korea', intake: 'Fall ’24', stage: 'F-1 student' },
  { id: 's7', name: 'Mei Lin', handle: '@mei_l', school: 'Northeastern', program: 'MS Information Systems', flag: '🇨🇳', from: 'Chengdu', city: 'Boston', cohort: 'alumni', status: 'OPT year 1', tags: ['Job search', 'Mentoring'], country: 'China', intake: 'Fall ’23', stage: 'OPT' },
  { id: 's8', name: 'Arjun Nair', handle: '@arjun_n', school: 'UIUC', program: 'MS CS', flag: '🇮🇳', from: 'Kochi', city: 'Champaign', cohort: 'incoming', status: 'Incoming Spring ’27', tags: ['Roommates', 'Cricket'], country: 'India', intake: 'Spring ’27', stage: 'Admitted' },
  { id: 's9', name: 'Lena Fischer', handle: '@lena_f', school: 'Columbia', program: 'MPA', flag: '🇩🇪', from: 'Munich', city: 'New York', cohort: 'current', status: 'Current F-1', tags: ['Policy', 'Running'], country: 'Germany', intake: 'Fall ’25', stage: 'F-1 student' },
  { id: 's10', name: 'Sofia Martínez', handle: '@sofia_m', school: 'Georgia Tech', program: 'MS Industrial Eng.', flag: '🇲🇽', from: 'Monterrey', city: 'Atlanta', cohort: 'alumni', status: 'STEM OPT', tags: ['H-1B lottery', 'Mentoring'], country: 'Mexico', intake: 'Fall ’22', stage: 'STEM OPT' },
  { id: 's11', name: 'Omar Haddad', handle: '@omar_h', school: 'NYU Stern', program: 'MS Business Analytics', flag: '🇯🇴', from: 'Amman', city: 'New York', cohort: 'prospective', status: 'Admitted Fall ’26', tags: ['I-20', 'Housing'], country: 'Jordan', intake: 'Fall ’26', stage: 'Admitted' },
  { id: 's12', name: 'Aisha Bello', handle: '@aisha_b', school: 'UT Austin', program: 'PhD Chemistry', flag: '🇳🇬', from: 'Abuja', city: 'Austin', cohort: 'current', status: 'Current F-1', tags: ['Study partner', 'Church'], country: 'Nigeria', intake: 'Fall ’24', stage: 'F-1 student' },
];

export interface SampleActivity { id: string; handle: string; school: string; verb: string; what: string; ago: string; kind: 'events' | 'peers' }
export const SAMPLE_ACTIVITY: SampleActivity[] = [
  { id: 'a1', handle: '@priya_s', school: 'NYU Tandon', verb: 'Registered for', what: 'an OPT & H-1B info session', ago: '12m ago', kind: 'events' },
  { id: 'a2', handle: '@kenji_t', school: 'Georgia Tech', verb: 'Studied 2h 40m for', what: 'an F-1 visa mock interview', ago: '34m ago', kind: 'peers' },
  { id: 'a3', handle: '@ana_souza', school: 'UT Austin', verb: 'Is looking for', what: 'a roommate near campus for Fall ’26', ago: '1h ago', kind: 'peers' },
  { id: 'a4', handle: '@chidi_o', school: 'Columbia', verb: 'Is going to', what: 'a career fair this week', ago: '2h ago', kind: 'events' },
  { id: 'a5', handle: '@mei_l', school: 'Northeastern', verb: 'Started', what: 'OPT year 1 at a Boston startup', ago: '5h ago', kind: 'peers' },
  { id: 'a6', handle: '@sofia_m', school: 'Georgia Tech', verb: 'Shared tips on', what: 'the STEM OPT extension', ago: '1d ago', kind: 'peers' },
];

export interface PeerAnswer { id: string; topic: string; handle: string; school: string; text: string; votes: number }
/** Sample peer answers. Facts in them are general and point to the official source; they are still labelled Sample. */
export const SAMPLE_PEER_ANSWERS: PeerAnswer[] = [
  { id: 'p1', topic: 'opt', handle: '@mei_l', school: 'Northeastern', votes: 24, text: 'Apply as early as your DSO lets you: the I-765 can go in 90 days before your program ends. My card took about 2 months.' },
  { id: 'p2', topic: 'f1', handle: '@kenji_t', school: 'Georgia Tech', votes: 18, text: 'At the visa interview, keep answers short and bring your I-20, SEVIS fee receipt and proof of funds. They asked me about my plans after graduation.' },
  { id: 'p3', topic: 'h1b', handle: '@sofia_m', school: 'Georgia Tech', votes: 15, text: 'Universities and their nonprofit research labs are usually cap-exempt, so they can file H-1Bs any time of year without the lottery.' },
  { id: 'p4', topic: 'admissions', handle: '@omar_h', school: 'NYU Stern', votes: 11, text: 'Ask each school’s international office which bank statement format they accept for the I-20. Mine needed a letter, not a screenshot.' },
  { id: 'p5', topic: 'o1', handle: '@jiwoo_p', school: 'UC Berkeley', votes: 9, text: 'For O-1A you need to meet at least 3 of the 8 criteria. Papers, reviews you did for journals and press coverage each count separately.' },
];

/**
 * Sample question threads for the Questions board (Dec 16, 2026), each labelled Sample. Askers are the sample students;
 * replies reuse SAMPLE_PEER_ANSWERS. Some threads have no replies on purpose, so there is something to answer.
 */
export interface SampleThread { id: string; topic: string; handle: string; school: string; question: string; context: string; ago: string; mins: number; votes: number; replies: string[] }
export const SAMPLE_THREADS: SampleThread[] = [
  { id: 't1', topic: 'opt', handle: '@arjun_n', school: 'UIUC', question: 'When should I file for OPT if my program ends in May?', context: 'MS CS, graduating May ’27', ago: '2h', mins: 120, votes: 31, replies: ['p1'] },
  { id: 't2', topic: 'f1', handle: '@priya_s', school: 'NYU Tandon', question: 'First F-1 visa interview next month. What did they ask you?', context: 'Incoming Fall ’26', ago: '4h', mins: 240, votes: 27, replies: ['p2'] },
  { id: 't3', topic: 'h1b', handle: '@mei_l', school: 'Northeastern', question: 'Didn’t get picked in the H-1B lottery twice. Are cap-exempt jobs worth looking at?', context: 'OPT year 1', ago: '7h', mins: 420, votes: 22, replies: ['p3'] },
  { id: 't4', topic: 'admissions', handle: '@minh_t', school: 'Purdue', question: 'Do schools accept bank statements for the I-20, or do I need a bank letter?', context: 'Applying Fall ’27', ago: '1d', mins: 1440, votes: 14, replies: ['p4'] },
  { id: 't5', topic: 'o1', handle: '@lena_f', school: 'Columbia', question: 'Can a PhD student realistically qualify for an O-1A?', context: '', ago: '1d', mins: 1500, votes: 12, replies: ['p5'] },
  { id: 't6', topic: 'h1b', handle: '@chidi_o', school: 'Columbia', question: 'If I change jobs on an H-1B, do I go through the lottery again?', context: 'MBA, H-1B next year', ago: '3h', mins: 180, votes: 9, replies: [] },
  { id: 't7', topic: 'admissions', handle: '@omar_h', school: 'NYU Stern', question: 'Is the GRE still worth taking for MS applications next year?', context: 'Admitted Fall ’26', ago: '5h', mins: 300, votes: 6, replies: [] },
  { id: 't8', topic: 'f1', handle: '@ana_souza', school: 'UT Austin', question: 'Can I work on campus in my first semester on F-1?', context: 'Incoming Fall ’26', ago: '35m', mins: 35, votes: 4, replies: [] },
];
