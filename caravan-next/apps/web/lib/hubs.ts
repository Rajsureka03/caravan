/**
 * Hubs (Dec 18, 2026, founder brief "Final Implementation Plan", behind the socialFeedV2 switch).
 *
 * Feed, Community and Q&A open on Atlanta — Georgia Tech first, then four more US student cities. A hub is a filter, never
 * a wall: "All hubs" shows everything, Atlanta first. The posts and answers here are written by the Caravan team from
 * official pages (each links its source) — no invented students, no invented likes or replies. Photos are free-licence
 * pictures from Wikimedia Commons, resized into public/hubs/ and credited on every card.
 */
import { useCallback, useEffect, useState } from 'react';

export type HubId = 'atl' | 'nyc' | 'bos' | 'bay' | 'aus';
export interface Hub { id: HubId; label: string; city: string; campus: string; topicTag: string }

/** Order matters: Atlanta — Georgia Tech is the anchor and always comes first. */
export const HUBS: Hub[] = [
  { id: 'atl', label: 'Atlanta · Georgia Tech', city: 'Atlanta, GA', campus: 'Georgia Tech', topicTag: '#ATL' },
  { id: 'nyc', label: 'New York', city: 'New York, NY', campus: 'Columbia · NYU', topicTag: '#NYC' },
  { id: 'bos', label: 'Boston', city: 'Boston & Cambridge, MA', campus: 'MIT · Northeastern', topicTag: '#Boston' },
  { id: 'bay', label: 'Bay Area', city: 'San Francisco Bay Area, CA', campus: 'UC Berkeley', topicTag: '#BayArea' },
  { id: 'aus', label: 'Austin', city: 'Austin, TX', campus: 'UT Austin', topicTag: '#Austin' },
];
export const HUB_RANK: Record<HubId, number> = { atl: 0, nyc: 1, bos: 2, bay: 3, aus: 4 };
export const hubOf = (id: string | undefined) => HUBS.find(h => h.id === id);
export const isHub = (v: unknown): v is HubId => typeof v === 'string' && HUBS.some(h => h.id === v);

/** A credited photo. `src` is relative to the site root (prefix with basePath() when rendering). */
export interface HubImage { src: string; alt: string; credit: string; license: string; href: string; w: number; h: number }
const img = (file: string, alt: string, credit: string, license: string, page: string, w: number, h: number): HubImage =>
  ({ src: `/hubs/${file}.jpg`, alt, credit, license, href: `https://commons.wikimedia.org/wiki/${page}`, w, h });

export const HUB_IMAGES = {
  'atl-northave': img('atl-northave', 'The entrance to MARTA’s North Avenue station in Midtown Atlanta', 'JJonahJackalope', 'CC BY-SA 4.0', 'File:MARTA_North_Ave_station.jpg', 1200, 675),
  'atl-techtower': img('atl-techtower', 'Tech Tower, the red-brick clock tower on Georgia Tech’s campus, under a blue sky', 'Mistercontributer', 'CC0', 'File:Tech_Tower_Building_-_10.jpg', 1200, 900),
  'atl-piedmont': img('atl-piedmont', 'Midtown Atlanta’s skyline above the trees of Piedmont Park', 'Jerpericson', 'CC BY-SA 4.0', 'File:Atlanta_Skyline_from_Piedmont_Park_-_October_2024.png', 1200, 904),
  'atl-atlantic': img('atl-atlantic', 'A wide brick walkway lined with trees on Georgia Tech’s campus', 'JJonahJackalope', 'CC BY-SA 4.0', 'File:Atlantic_Drive,_Georgia_Tech.jpg', 1200, 675),
  'atl-crc': img('atl-crc', 'The glass front of Georgia Tech’s Campus Recreation Center', 'Mistercontributer', 'CC BY-SA 3.0', 'File:GT_Campus_Rec_Center.jpg', 1200, 718),
  'nyc-subway': img('nyc-subway', 'A New York City subway train at Broadway–Lafayette Street station', 'Sashimi-b', 'CC BY 4.0', 'File:B_train_at_Broadway%E2%80%93Lafayette_Street_station.jpg', 1200, 801),
  'nyc-columbia': img('nyc-columbia', 'Low Memorial Library and its steps on Columbia University’s campus', 'King of Hearts', 'CC BY-SA 4.0', 'File:Columbia_University_New_York_November_2016_002.jpg', 1200, 720),
  'bos-dome': img('bos-dome', 'MIT’s Great Dome across a snow-covered Killian Court', 'Peacearth', 'CC BY-SA 4.0', 'File:Great_dome_of_MIT,_Feb_2021_(2)_(cropped).jpg', 1200, 687),
  'bos-neu': img('bos-neu', 'A brick path between buildings on Northeastern University’s campus in autumn', 'Sdkb', 'CC BY-SA 4.0', 'File:Northeastern_University_in_fall_2021.jpg', 1200, 900),
  'sf-bart': img('sf-bart', 'A BART train arriving at Civic Center station in San Francisco', '4300streetcar', 'CC BY 4.0', 'File:BART_Blue_Line_train_at_Civic_Center_UN_Plaza_January_2026.jpg', 1200, 800),
  'sf-berkeley': img('sf-berkeley', 'A white stone building with Sather Tower behind it at UC Berkeley', 'Elisa.rolle', 'CC BY-SA 4.0', 'File:I_University_of_California,_Berkeley,_CA,_USA.jpg', 1200, 900),
  'aus-tower': img('aus-tower', 'The UT Austin Main Building and Tower above the South Mall', 'Daderot', 'CC0', 'File:Main_Building_(University_of_Texas_at_Austin)_-_DSC08595.jpg', 1200, 800),
  'aus-rail': img('aus-rail', 'Seats and a table inside a CapMetro MetroRail car', 'Sahmeditor', 'CC BY-SA 3.0', 'File:VIP_section_MetroRail.JPG', 1200, 803),
} as const;

/** Channels match components/community/CommunityHub CHANNELS. */
export type GuideChannel = 'housing' | 'finds' | 'meetups' | 'visa' | 'firstyear' | 'grad';
export interface HubGuide {
  id: string; hub: HubId; channel: GuideChannel; flair: string; title: string; body: string; image: HubImage;
  /** The one official page the guide is drawn from; the detail view's single call to action. */
  source: { title: string; url: string }; at: string;
}

const AT = '2026-12-18T15:00:00.000Z';
export const HUB_GUIDES: HubGuide[] = [
  { id: 'g-atl-arrive', hub: 'atl', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['atl-northave'], at: AT,
    title: 'Airport to Georgia Tech on MARTA',
    body: 'Airport station, inside the domestic terminal, is the end of MARTA’s Red and Gold lines. Ride north to North Avenue station, at the east edge of campus, with no transfers. Pay with a Breeze card or the Breeze mobile app; current fares and late-night times are on MARTA’s site.',
    source: { title: 'MARTA: rail lines, fares and schedules', url: 'https://itsmarta.com/' } },
  { id: 'g-atl-isss', hub: 'atl', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['atl-techtower'], at: AT,
    title: 'New at Georgia Tech? Start with ISSS',
    body: 'International Student & Scholar Services (ISSS), part of Georgia Tech’s Office of International Education, looks after your I-20, your SEVIS record and international orientation. New F-1 and J-1 students complete ISSS’s arrival steps once they reach Atlanta; the checklist and orientation dates for your term are on its site. Ask ISSS before changing your course load, your program or your job.',
    source: { title: 'Georgia Tech International Student & Scholar Services', url: 'https://isss.oie.gatech.edu/' } },
  { id: 'g-atl-housing', hub: 'atl', channel: 'housing', flair: 'Lease question', image: HUB_IMAGES['atl-piedmont'], at: AT,
    title: 'Housing near Georgia Tech: what to compare',
    body: 'On-campus halls and application dates are on Housing & Residence Life’s site. Students living off campus often look in Home Park, right next to campus, and in Midtown to the east along the MARTA line. Before you sign anything, read the full lease, ask which utilities are included, and never send a deposit for a place you haven’t seen in person or on a live video call.',
    source: { title: 'Georgia Tech Housing & Residence Life', url: 'https://housing.gatech.edu/' } },
  { id: 'g-atl-stinger', hub: 'atl', channel: 'firstyear', flair: 'Classes', image: HUB_IMAGES['atl-atlantic'], at: AT,
    title: 'Getting around campus without a car',
    body: 'Georgia Tech runs free Stinger buses across campus; routes and live arrival times are on Parking & Transportation Services’ site. For trips into the city, North Avenue and Midtown MARTA stations sit at the east side of campus.',
    source: { title: 'Georgia Tech Parking & Transportation Services', url: 'https://pts.gatech.edu/' } },
  { id: 'g-atl-crc', hub: 'atl', channel: 'meetups', flair: 'Campus life', image: HUB_IMAGES['atl-crc'], at: AT,
    title: 'The CRC: gym, pools and intramurals',
    body: 'The Campus Recreation Center has the gym, the pools and the intramural sports leagues. Joining an intramural team or a club sport is one of the quickest ways to meet people outside your program. Hours and how to get access are on the CRC’s site.',
    source: { title: 'Georgia Tech Campus Recreation Center', url: 'https://crc.gatech.edu/' } },
  { id: 'g-nyc-omny', hub: 'nyc', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['nyc-subway'], at: AT,
    title: 'Riding the subway with OMNY',
    body: 'Tap a contactless bank card, your phone or an OMNY card at any subway turnstile or bus fare reader. Use the same card or phone every time: after 12 paid rides in seven days, the rest of that seven-day period is free.',
    source: { title: 'OMNY: how to pay your fare', url: 'https://omny.info/' } },
  { id: 'g-nyc-isso', hub: 'nyc', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['nyc-columbia'], at: AT,
    title: 'Columbia’s ISSO and your I-20',
    body: 'Columbia’s International Students and Scholars Office (ISSO) issues I-20s, runs new-student check-in and signs your I-20 for travel. Its site lists the arrival steps for your term and how to reach an adviser.',
    source: { title: 'Columbia International Students and Scholars Office', url: 'https://isso.columbia.edu/' } },
  { id: 'g-bos-iso', hub: 'bos', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['bos-dome'], at: AT,
    title: 'MIT’s International Students Office',
    body: 'New F-1 and J-1 students at MIT check in with the International Students Office (ISO), which also advises on CPT, OPT and travel. Its site lists what to bring and when to do it.',
    source: { title: 'MIT International Students Office', url: 'https://iso.mit.edu/' } },
  { id: 'g-bos-neu', hub: 'bos', channel: 'visa', flair: 'CPT', image: HUB_IMAGES['bos-neu'], at: AT,
    title: 'Northeastern: co-op on an F-1 visa',
    body: 'Northeastern’s Office of Global Services runs the International Student Hub: immigration check-in, orientation and work authorization. F-1 co-ops use Curricular Practical Training (CPT), which must be approved before your co-op starts.',
    source: { title: 'Northeastern International Student Hub', url: 'https://international.northeastern.edu/' } },
  { id: 'g-bay-clipper', hub: 'bay', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['sf-bart'], at: AT,
    title: 'One card for BART, Muni and the buses',
    body: 'Clipper works across Bay Area transit, including BART, Muni, AC Transit and Caltrain, and you can keep it in your phone’s wallet. On BART, tap in and tap out again on the way out: the fare depends on how far you ride.',
    source: { title: 'Clipper card', url: 'https://www.clippercard.com/' } },
  { id: 'g-bay-bio', hub: 'bay', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['sf-berkeley'], at: AT,
    title: 'Berkeley International Office',
    body: 'UC Berkeley’s Berkeley International Office (BIO) advises F-1 and J-1 students on keeping their status, working and travelling, and lists the steps new students complete each term.',
    source: { title: 'Berkeley International Office', url: 'https://internationaloffice.berkeley.edu/' } },
  { id: 'g-aus-isss', hub: 'aus', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['aus-tower'], at: AT,
    title: 'UT Austin: Texas Global’s ISSS',
    body: 'At UT Austin, International Student & Scholar Services sits within Texas Global. New international students complete its check-in requirements and orientation; the dates and forms for your term are on its site.',
    source: { title: 'Texas Global: International Student & Scholar Services', url: 'https://global.utexas.edu/isss' } },
  { id: 'g-aus-capmetro', hub: 'aus', channel: 'finds', flair: 'Deal', image: HUB_IMAGES['aus-rail'], at: AT,
    title: 'Getting around Austin on CapMetro',
    body: 'CapMetro runs Austin’s buses and the MetroRail Red Line. UT Austin has a transit agreement with CapMetro for students, so check what your UT ID covers before you buy a pass. Trip planning and fares are on CapMetro’s site.',
    source: { title: 'CapMetro: routes, fares and trip planning', url: 'https://www.capmetro.org/' } },
];

/** Q&A threads answered by the Caravan team from official pages. Topics match QuestionsHub TOPICS. */
export interface HubAnswer { id: string; hub: HubId; topic: 'f1' | 'opt' | 'h1b' | 'admissions'; question: string; answer: string; source: { title: string; url: string }; at: string }
export const HUB_ANSWERS: HubAnswer[] = [
  { id: 'q-atl-dso', hub: 'atl', topic: 'f1', at: AT, question: 'Who are my DSOs at Georgia Tech?',
    answer: 'Your Designated School Officials (DSOs) are the advisers at Georgia Tech’s International Student & Scholar Services (ISSS). They keep your SEVIS record current, sign your I-20 for travel and recommend you for OPT. Talk to them before you change your course load, your program or your address.',
    source: { title: 'Georgia Tech ISSS', url: 'https://isss.oie.gatech.edu/' } },
  { id: 'q-atl-work', hub: 'atl', topic: 'f1', at: AT, question: 'Can I work on campus in my first semester?',
    answer: 'Yes. F-1 students can work on campus from the start of their program: up to 20 hours a week while classes are in session, and full-time during official breaks. Any off-campus work needs authorization first (CPT or OPT). Check with ISSS before you accept a job.',
    source: { title: 'Study in the States: working in the United States', url: 'https://studyinthestates.dhs.gov/students/work/working-in-the-united-states' } },
  { id: 'q-atl-opt', hub: 'atl', topic: 'opt', at: AT, question: 'When can I apply for OPT after my degree?',
    answer: 'For post-completion OPT you can file Form I-765 from 90 days before your program end date until 60 days after it, and within 30 days of your DSO entering the OPT recommendation in SEVIS. You can’t start working until the start date on your EAD card.',
    source: { title: 'USCIS: Optional Practical Training for F-1 students', url: 'https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students' } },
  { id: 'q-nyc-address', hub: 'nyc', topic: 'f1', at: AT, question: 'I moved apartments. Do I need to tell my school?',
    answer: 'Yes. F-1 students must report a new US address within 10 days. Tell your international student office (at Columbia, ISSO; at NYU, the Office of Global Services) so your SEVIS record is updated.',
    source: { title: 'Study in the States: maintaining your status', url: 'https://studyinthestates.dhs.gov/students/maintaining-status' } },
  { id: 'q-bos-capexempt', hub: 'bos', topic: 'h1b', at: AT, question: 'Which employers are exempt from the H-1B cap?',
    answer: 'Universities, nonprofits affiliated with a university, and nonprofit or government research organizations can file H-1B petitions without going through the yearly cap lottery. Many of Boston’s universities and research institutes qualify; confirm with the employer before you rely on it.',
    source: { title: 'USCIS: H-1B specialty occupations', url: 'https://www.uscis.gov/working-in-the-united-states/h-1b-specialty-occupations' } },
  { id: 'q-bay-stem', hub: 'bay', topic: 'opt', at: AT, question: 'How does the STEM OPT extension work?',
    answer: 'If your degree is on the STEM Designated Degree Program List, you can apply for a 24-month extension of OPT. Your employer must use E-Verify, and you and your employer complete a training plan (Form I-983). File before your current OPT card expires, up to 90 days ahead.',
    source: { title: 'Study in the States: STEM OPT hub', url: 'https://studyinthestates.dhs.gov/stem-opt-hub' } },
  { id: 'q-aus-travel', hub: 'aus', topic: 'f1', at: AT, question: 'Can I travel home over winter break?',
    answer: 'Usually, yes. To come back you need a valid passport, a valid F-1 visa (unless you’re exempt) and an I-20 with a recent travel signature from your DSO, so ask Texas Global’s ISSS for one before you leave. If your visa has expired, plan for a consulate appointment while you’re away.',
    source: { title: 'SEVP: travel for F and M students', url: 'https://www.ice.gov/sevis/travel' } },
];

export const sourceHost = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/* ------------------------------------------------------------------ the chosen hub, shared by Feed, Community and Q&A */

export type HubChoice = HubId | 'all';
const KEY = 'caravan-next.hub', EVT = 'caravan:hub';
function readHub(): HubChoice {
  if (typeof window === 'undefined') return 'all';
  try {
    const q = new URLSearchParams(window.location.search).get('hub');
    if (q !== null) { const v: HubChoice = isHub(q) ? q : 'all'; window.localStorage.setItem(KEY, v); return v; }
    const v = window.localStorage.getItem(KEY);
    return isHub(v) ? v : 'all';
  } catch { return 'all'; }
}

/** The member's hub choice. Starts at "All hubs" (static page and first render match), then reads ?hub= or the saved one. */
export function useHub(): [HubChoice, (h: HubChoice) => void] {
  const [hub, set] = useState<HubChoice>('all');
  useEffect(() => {
    set(readHub());
    const on = (e: Event) => set((e as CustomEvent<HubChoice>).detail);
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  const choose = useCallback((h: HubChoice) => {
    try { window.localStorage.setItem(KEY, h); } catch { /* private mode: this page only */ }
    window.dispatchEvent(new CustomEvent<HubChoice>(EVT, { detail: h }));
  }, []);
  return [hub, choose];
}
