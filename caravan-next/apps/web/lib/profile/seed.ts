import type { StatusVibe, StudentProfile } from './types';

/**
 * Three Sample students for the Profile preview (honesty rule: shown with a "Sample" tag). The first is the preview persona
 * the rest of /next already uses (Rohan Mehta); the other two are what a visitor sees.
 */
export const SEED_PROFILES: StudentProfile[] = [
  {
    id: 'sample-rohan', handle: 'rohan_m', full_name: 'Rohan Mehta', avatar_url: null,
    bio: 'MS CS at NYU Tandon. Into distributed systems, chai and finding the best dosa south of 14th St.',
    university: { name: 'NYU Tandon', campus_city: 'Brooklyn, NY', verified_edu: true },
    academics: { major: 'Computer Science', degree_level: 'Masters', grad_year: '2027' },
    roots: { home_country: 'India', home_city: 'Mumbai', flag_emoji: '🇮🇳' },
    languages: ['English', 'Hindi', 'Marathi'],
    status_vibe: { emoji: '💼', label: 'Intern hunt' },
    interests: ['Cricket', 'Hackathons', 'Street food', 'Indie film'],
    clubs_and_chapters: [
      { id: 'c1', name: 'Indian Students Association', role: 'Events lead' },
      { id: 'c2', name: 'Tandon Hackers' },
    ],
    socials: { instagram: 'rohan.builds', linkedin: 'rohanmehta' },
    privacy: { show_home_city: true, edu_only_visibility: false, allow_direct_messages: true },
    stats: { connections: 128, events_attended: 14, saved_jobs: 9 },
    arrival: { stage: 'pre-arrival', move_in: '2027-01' },
    budget: { monthly_max: 1500 },
  },
  {
    id: 'sample-amara', handle: 'amara.o', full_name: 'Amara Okafor', avatar_url: null,
    bio: 'Public health PhD. Running the Sunday jollof potluck — bring a dish from home.',
    university: { name: 'Emory University', campus_city: 'Atlanta, GA', verified_edu: true },
    academics: { major: 'Epidemiology', degree_level: 'PhD', grad_year: '2028' },
    roots: { home_country: 'Nigeria', home_city: 'Lagos', flag_emoji: '🇳🇬' },
    languages: ['English', 'Yoruba', 'Igbo'],
    status_vibe: { emoji: '☕', label: 'Coffee chat open' },
    interests: ['Afrobeats', 'Potlucks', 'Running', 'Data viz', 'Mentoring'],
    clubs_and_chapters: [
      { id: 'c3', name: 'African Students Union', role: 'President' },
      { id: 'c4', name: 'Grad Women in STEM' },
    ],
    socials: { instagram: 'amara.runs', linkedin: 'amaraokafor' },
    privacy: { show_home_city: true, edu_only_visibility: true, allow_direct_messages: true },
    stats: { connections: 312, events_attended: 41, saved_jobs: 3 },
    arrival: { stage: 'settled' },
  },
  {
    id: 'sample-mingyu', handle: 'mingyu.lee', full_name: 'Min-gyu Lee', avatar_url: null,
    bio: 'Exchange semester from Seoul. Looking for a roommate near campus from January.',
    university: { name: 'UT Austin', campus_city: 'Austin, TX', verified_edu: false },
    academics: { major: 'Industrial Design', degree_level: 'Exchange', grad_year: '2026' },
    roots: { home_country: 'South Korea', home_city: 'Seoul', flag_emoji: '🇰🇷' },
    languages: ['Korean', 'English'],
    status_vibe: { emoji: '🏠', label: 'Roommate search' },
    interests: ['Film photos', 'Bouldering', 'K-BBQ', 'Product design'],
    clubs_and_chapters: [{ id: 'c5', name: 'Korean Student Association' }],
    socials: { instagram: 'mingyu.frames', whatsapp_or_wechat: 'KakaoTalk: mingyu_l' },
    privacy: { show_home_city: false, edu_only_visibility: false, allow_direct_messages: false },
    stats: { connections: 47, events_attended: 6, saved_jobs: 0 },
  },
];

export const STATUS_PRESETS: StatusVibe[] = [
  { emoji: '☕', label: 'Coffee chat open' },
  { emoji: '💼', label: 'Intern hunt' },
  { emoji: '🏠', label: 'Roommate search' },
  { emoji: '📚', label: 'Study buddy' },
  { emoji: '✈️', label: 'Just landed' },
  { emoji: '🎉', label: 'Down for events' },
];

export const LANGUAGE_OPTIONS = ['English', 'Hindi', 'Marathi', 'Mandarin', 'Spanish', 'Korean', 'Yoruba', 'Igbo', 'Arabic', 'Portuguese', 'Vietnamese', 'French'];
export const INTEREST_OPTIONS = ['Cricket', 'Hackathons', 'Street food', 'Indie film', 'Afrobeats', 'Potlucks', 'Running', 'Data viz', 'Mentoring', 'Film photos', 'Bouldering', 'K-BBQ', 'Product design', 'Chess', 'Hiking', 'Gaming'];

/** Activity cards, all Sample. Events echo the Events tab cards; jobs echo the H-1B / ATS cards on Jobs. */
export interface ActivityPost { id: string; text: string; ago: string; replies: number }
export interface ActivityEvent { id: string; title: string; city: string; day: string; time: string; going: number }
export interface ActivityJob { id: string; title: string; company: string; city: string; sponsor: string; ats: string }

export const SAMPLE_ACTIVITY: Record<string, { posts: ActivityPost[]; events: ActivityEvent[]; saved: ActivityJob[] }> = {
  'sample-rohan': {
    posts: [
      { id: 'p1', text: 'Anyone else doing CPT this summer? Comparing notes on the I-20 update timeline.', ago: '2h', replies: 12 },
      { id: 'p2', text: 'Diwali night at Tandon was packed. Thanks to everyone who brought sweets.', ago: '3d', replies: 31 },
    ],
    events: [
      { id: 'e1', title: 'Desi Hack Night', city: 'New York', day: 'Thu, Dec 18', time: '7:00 PM', going: 64 },
      { id: 'e2', title: 'OPT Q&A with alumni', city: 'New York', day: 'Sat, Jan 10', time: '2:00 PM', going: 120 },
    ],
    saved: [
      { id: 'j1', title: 'Software Engineer Intern', company: 'Datadog', city: 'New York', sponsor: '1,200+ H-1B filings', ats: 'Greenhouse' },
      { id: 'j2', title: 'ML Intern, Summer 2027', company: 'Pinterest', city: 'San Francisco', sponsor: '600+ H-1B filings', ats: 'Greenhouse' },
    ],
  },
  'sample-amara': {
    posts: [{ id: 'p3', text: 'Sunday potluck is on. Vegetarian jollof this week, bring a friend.', ago: '5h', replies: 18 }],
    events: [{ id: 'e3', title: 'Afrobeats Night', city: 'Atlanta', day: 'Fri, Dec 19', time: '9:00 PM', going: 210 }],
    saved: [{ id: 'j3', title: 'Research Data Analyst', company: 'CDC Foundation', city: 'Atlanta', sponsor: 'Cap-exempt', ats: 'Lever' }],
  },
  'sample-mingyu': {
    posts: [{ id: 'p4', text: 'Two-bed near West Campus from Jan 6, $900 each. DM if interested.', ago: '1d', replies: 7 }],
    events: [{ id: 'e4', title: 'Korean New Year dinner', city: 'Austin', day: 'Sat, Feb 14', time: '6:30 PM', going: 38 }],
    saved: [],
  },
};
