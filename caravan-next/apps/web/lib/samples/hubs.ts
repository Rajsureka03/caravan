/**
 * Guide content for Ask Caravan's housing and visa answers: Atlanta neighborhoods near Georgia Tech, where to check visa
 * questions, and the usual OPT steps. No people, groups or counts (invented ones were removed Dec 14, 2026).
 */

export interface Neighborhood { id: string; name: string; walk: string; transit: string; rent: string; feel: string }

/** Atlanta neighborhoods near Georgia Tech. Times are rough sample estimates and rent is a sample range. */
export const NEIGHBORHOODS: Neighborhood[] = [
  { id: 'n-home', name: 'Home Park', walk: 'About 10 min walk', transit: 'No train needed', rent: '$850–1,100 a room', feel: 'Quiet streets, many students' },
  { id: 'n-mid', name: 'Midtown', walk: 'About 20 min walk', transit: 'About 8 min by MARTA', rent: '$1,100–1,500 a room', feel: 'Busy, high-rise, near the park' },
  { id: 'n-wf', name: 'West End', walk: 'Too far to walk', transit: 'About 15 min by MARTA', rent: '$700–950 a room', feel: 'Lower rent, longer trip' },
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
