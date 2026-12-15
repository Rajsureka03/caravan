/**
 * Sample data for the Liquid Glass chat (/chat). Every person, group, count and price here is made up and is labelled
 * "Sample" on screen. Places are real cities and neighborhoods; nothing claims a real event, school page or student.
 * Privacy rules (student-privacy-and-clarity): first names only, distance buckets instead of points, no contact details.
 */

export type Topic = 'visa' | 'housing' | 'community' | 'culture' | 'arrival';

export interface Hub {
  id: string; city: string; country: string; flag: string; lat: number; lon: number;
  topic: Topic;
  /** One-line "pulse": what students there are talking about (sample). */
  pulse: string;
  /** Sample count of students active in that thread. */
  active: number;
}

export const HUBS: Hub[] = [
  { id: 'atl', city: 'Atlanta', country: 'United States', flag: '🇺🇸', lat: 33.75, lon: -84.39, topic: 'visa', pulse: 'talking about F-1 OPT timelines', active: 14 },
  { id: 'nyc', city: 'New York', country: 'United States', flag: '🇺🇸', lat: 40.71, lon: -74.0, topic: 'housing', pulse: 'swapping sublease tips for spring', active: 22 },
  { id: 'bos', city: 'Boston', country: 'United States', flag: '🇺🇸', lat: 42.36, lon: -71.06, topic: 'community', pulse: 'planning a Lunar New Year potluck', active: 9 },
  { id: 'tor', city: 'Toronto', country: 'Canada', flag: '🇨🇦', lat: 43.65, lon: -79.38, topic: 'arrival', pulse: 'sharing first-winter packing lists', active: 6 },
  { id: 'lon', city: 'London', country: 'United Kingdom', flag: '🇬🇧', lat: 51.51, lon: -0.13, topic: 'culture', pulse: 'getting ready for a Diwali night meetup', active: 18 },
  { id: 'lag', city: 'Lagos', country: 'Nigeria', flag: '🇳🇬', lat: 6.52, lon: 3.38, topic: 'arrival', pulse: 'comparing pre-departure checklists', active: 11 },
  { id: 'del', city: 'Delhi', country: 'India', flag: '🇮🇳', lat: 28.61, lon: 77.21, topic: 'visa', pulse: 'preparing for visa interviews', active: 27 },
  { id: 'seo', city: 'Seoul', country: 'South Korea', flag: '🇰🇷', lat: 37.57, lon: 126.98, topic: 'community', pulse: 'finding classmates heading to Boston', active: 8 },
  { id: 'sao', city: 'São Paulo', country: 'Brazil', flag: '🇧🇷', lat: -23.55, lon: -46.63, topic: 'housing', pulse: 'asking about roommates in New York', active: 7 },
];

/** Light arcs: where students in one hub are heading (sample). */
export const ARCS: [string, string][] = [['del', 'atl'], ['lag', 'lon'], ['seo', 'bos'], ['sao', 'nyc'], ['lon', 'nyc'], ['tor', 'atl'], ['del', 'lon']];

export const hubById = (id: string | null | undefined) => HUBS.find(h => h.id === id) ?? null;

export interface Circle {
  id: string; name: string; hub: string; topic: Topic; members: number; flags: string[];
  /** Next meetup, written out (month names, no numeric dates). */
  next: string; place: string;
}

export const CIRCLES: Circle[] = [
  { id: 'c-opt', name: 'OPT first-timers', hub: 'atl', topic: 'visa', members: 31, flags: ['🇮🇳', '🇨🇳', '🇳🇬', '🇧🇷'], next: 'Thu, Jan 8 · 6:00 PM', place: 'Online' },
  { id: 'c-diwali', name: 'Diwali night crew', hub: 'lon', topic: 'culture', members: 46, flags: ['🇮🇳', '🇳🇵', '🇱🇰', '🇬🇧'], next: 'Sat, Jan 10 · 7:00 PM', place: 'Student union' },
  { id: 'c-lunar', name: 'Lunar New Year potluck', hub: 'bos', topic: 'culture', members: 19, flags: ['🇨🇳', '🇰🇷', '🇻🇳', '🇹🇼'], next: 'Sun, Jan 18 · 5:00 PM', place: 'Campus kitchen' },
  { id: 'c-rooms', name: 'Spring roommates', hub: 'nyc', topic: 'housing', members: 24, flags: ['🇧🇷', '🇮🇳', '🇲🇽', '🇰🇷'], next: 'Wed, Jan 7 · 8:00 PM', place: 'Online' },
  { id: 'c-arrive', name: 'Arriving in January', hub: 'atl', topic: 'arrival', members: 38, flags: ['🇳🇬', '🇬🇭', '🇮🇳', '🇵🇰'], next: 'Mon, Jan 5 · 5:30 PM', place: 'Library steps' },
  { id: 'c-cs', name: 'CS study group', hub: 'atl', topic: 'community', members: 27, flags: ['🇮🇳', '🇨🇳', '🇲🇽', '🇺🇸'], next: 'Tue, Jan 6 · 7:00 PM', place: 'Library, 2nd floor' },
  { id: 'c-lang', name: 'Language exchange: Spanish, Korean, Hindi', hub: 'nyc', topic: 'culture', members: 33, flags: ['🇲🇽', '🇰🇷', '🇮🇳', '🇨🇴'], next: 'Thu, Jan 8 · 6:30 PM', place: 'Online' },
  { id: 'c-brasil', name: 'Brazilian students network', hub: 'nyc', topic: 'community', members: 21, flags: ['🇧🇷', '🇵🇹'], next: 'Sat, Jan 10 · 4:00 PM', place: 'Washington Square' },
  { id: 'c-seoul', name: 'Seoul to Boston', hub: 'seo', topic: 'community', members: 12, flags: ['🇰🇷'], next: 'Fri, Jan 9 · 9:00 AM (Seoul time)', place: 'Online' },
];

export interface Student { id: string; name: string; flag: string; from: string; study: string; distance: string; topic: Topic }

/** "Students near you": first names, a distance bucket, never a point on a map. */
export const STUDENTS: Student[] = [
  { id: 's1', name: 'Aarav', flag: '🇮🇳', from: 'Pune', study: 'MS Computer Science', distance: 'Under 1 mi', topic: 'visa' },
  { id: 's2', name: 'Chiamaka', flag: '🇳🇬', from: 'Enugu', study: 'PhD Public Health', distance: '1–3 mi', topic: 'arrival' },
  { id: 's3', name: 'Mei', flag: '🇨🇳', from: 'Chengdu', study: 'MS Analytics', distance: 'Under 1 mi', topic: 'housing' },
  { id: 's4', name: 'Lucas', flag: '🇧🇷', from: 'Curitiba', study: 'MBA', distance: '1–3 mi', topic: 'community' },
  { id: 's5', name: 'Ji-woo', flag: '🇰🇷', from: 'Busan', study: 'BS Mechanical Engineering', distance: '3–5 mi', topic: 'culture' },
  { id: 's6', name: 'Fatima', flag: '🇵🇰', from: 'Lahore', study: 'MS Industrial Design', distance: 'Under 1 mi', topic: 'housing' },
];

export interface Neighborhood { id: string; name: string; walk: string; transit: string; rent: string; feel: string }

/** Atlanta neighborhoods near Georgia Tech. Times are rough sample estimates and rent is a sample range. */
export const NEIGHBORHOODS: Neighborhood[] = [
  { id: 'n-home', name: 'Home Park', walk: 'About 10 min walk', transit: 'No train needed', rent: '$850–1,100 a room', feel: 'Quiet streets, many students' },
  { id: 'n-mid', name: 'Midtown', walk: 'About 20 min walk', transit: 'About 8 min by MARTA', rent: '$1,100–1,500 a room', feel: 'Busy, high-rise, near the park' },
  { id: 'n-wf', name: 'West End', walk: 'Too far to walk', transit: 'About 15 min by MARTA', rent: '$700–950 a room', feel: 'Lower rent, longer trip' },
];

export interface Roommate { id: string; name: string; flag: string; study: string; from: string; wants: string; verified: boolean }
export const ROOMMATES: Roommate[] = [
  { id: 'r1', name: 'Mei', flag: '🇨🇳', study: 'MS Analytics', from: 'Moving in mid-January', wants: 'Quiet, vegetarian kitchen', verified: true },
  { id: 'r2', name: 'Fatima', flag: '🇵🇰', study: 'MS Industrial Design', from: 'Moving in February', wants: 'Near MARTA, non-smoking', verified: false },
];

export interface ThreadMsg { id: string; name: string; flag: string; lang: string; text: string; en: string; note?: string }

/** A sample circle thread. Each message carries its own English version and, sometimes, a short cultural note. */
export const THREAD: ThreadMsg[] = [
  { id: 't1', name: 'Aarav', flag: '🇮🇳', lang: 'Hindi', text: 'क्या कोई शनिवार को दिवाली नाइट के लिए साथ चल रहा है?', en: 'Is anyone going together to Diwali night on Saturday?',
    note: 'Diwali is the festival of lights. People often go in groups and bring sweets to share.' },
  { id: 't2', name: 'Lucas', flag: '🇧🇷', lang: 'Portuguese', text: 'Eu vou! Posso levar brigadeiros.', en: 'I’m going! I can bring brigadeiros.',
    note: 'Brigadeiros are small Brazilian chocolate sweets, a party favourite.' },
  { id: 't3', name: 'Ji-woo', flag: '🇰🇷', lang: 'Korean', text: '저도 갈게요. 처음이라 조금 긴장돼요.', en: 'I’ll come too. It’s my first time, so I’m a little nervous.' },
];

export interface CampusResource { id: string; title: string; detail: string }
/** Where to check visa questions. Generic on purpose: the member's own school office is the source. */
export const VISA_RESOURCES: CampusResource[] = [
  { id: 'v1', title: 'Your international student office', detail: 'Your DSO can answer for your own case. Book a meeting or walk in.' },
  { id: 'v2', title: 'Your school’s OPT page', detail: 'Usually on the international office’s .edu site, with the steps your school uses.' },
  { id: 'v3', title: 'Study in the States (DHS)', detail: 'The US government’s student pages explain the rules in plain words.' },
];

/** Usual order of OPT steps, written generally. The DSO confirms the details and dates for each student. */
export const OPT_STEPS = [
  { id: 'o1', title: 'Talk to your DSO', detail: 'Ask when you can apply for your program and what your school needs from you.' },
  { id: 'o2', title: 'Get your DSO’s recommendation', detail: 'Your DSO records it and gives you an updated I-20.' },
  { id: 'o3', title: 'Send your application', detail: 'Your DSO tells you which form to file and the window to file it in.' },
  { id: 'o4', title: 'Wait for your card before you start work', detail: 'You can usually check your case status online while you wait.' },
];
