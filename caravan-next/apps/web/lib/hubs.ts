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
  'nyc-housing': img('nyc-housing', 'John Jay Hall, a red-brick residence hall on Columbia’s Morningside campus', 'JSquish', 'CC BY-SA 4.0', 'File:John_Jay_Hall_Columbia_University.jpg', 1200, 936),
  'nyc-shuttle': img('nyc-shuttle', 'A tree-lined street of apartment buildings in Morningside Heights, near Columbia', 'Petri Krohn', 'CC BY-SA 3.0', 'File:West_116th_Street_-_Morningside.jpg', 1200, 900),
  'nyc-dodge': img('nyc-dodge', 'Levien Gymnasium, inside Dodge Fitness Center, during a Columbia basketball game', 'Michael Greiner', 'CC BY 4.0', 'File:Levien_gym_timeout.jpg', 1200, 675),
  'bos-housing': img('bos-housing', 'Simmons Hall, an MIT residence hall with a grid of small square windows', 'Daderot.', 'CC BY-SA 3.0', 'File:Simmons_Hall,_MIT,_Cambridge,_Massachusetts.JPG', 1200, 900),
  'bos-mbta': img('bos-mbta', 'A Red Line train arriving at Kendall/MIT station', 'IliketrainsR211T', 'CC BY 4.0', 'File:Kendall_MIT_Northbound_MBTA_Red_Line_Platform,_October_2025.jpg', 1200, 900),
  'bos-zcenter': img('bos-zcenter', 'The glass front of MIT’s Zesiger Sports and Fitness Center', 'Madcoverboy', 'CC BY-SA 3.0', 'File:MIT_Z_Center.jpg', 1200, 801),
  'bay-housing': img('bay-housing', 'Shops and people along Telegraph Avenue in Berkeley', 'BrokenSphere', 'CC BY-SA 3.0', 'File:Telegraph_Ave.,_Berkeley_looking_north_1.JPG', 1200, 900),
  'bay-bus': img('bay-bus', 'A BART train at Downtown Berkeley station', 'Pi.1415926535', 'CC BY-SA 3.0', 'File:Richmond-bound_train_at_Downtown_Berkeley_station,_June_2019.JPG', 1200, 900),
  'bay-rsf': img('bay-rsf', 'The entrance of Haas Pavilion, next door to the RSF on Berkeley’s campus', 'Aaron2222', 'Public domain', 'File:Haas_Pavilion_Exterior.jpg', 1200, 900),
  'aus-housing': img('aus-housing', 'Jester Center, a large residence hall at UT Austin, at sunset', 'Enoch Lai', 'CC BY-SA 3.0', 'File:Jester_Dormitory_on_the_campus_of_the_University_of_Texas_at_Austin_(19_03_2003).jpg', 1200, 900),
  'aus-pcl': img('aus-pcl', 'The concrete exterior of the Perry-Castañeda Library at UT Austin', 'Zereshk', 'CC BY 2.5', 'File:PCL3.JPG', 1200, 900),
  'aus-gregory': img('aus-gregory', 'Gregory Gymnasium’s brick front on the UT Austin campus', 'Michael Barera', 'CC BY-SA 4.0', 'File:University_of_Texas_at_Austin_August_2019_24_(Gregory_Gymnasium).jpg', 1200, 799),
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
  // Dec 19, 2026: every hub gets the same set as Atlanta (arrival, school office, housing, getting around, campus gym).
  { id: 'g-nyc-housing', hub: 'nyc', channel: 'housing', flair: 'Lease question', image: HUB_IMAGES['nyc-housing'], at: AT,
    title: 'Housing at Columbia: undergrad vs grad',
    body: 'Undergraduates live in residence halls run by Columbia Housing. Graduate students apply through Columbia Residential, which manages university apartments for graduate students; places are limited, so apply early. If you rent privately, read the full lease, ask which utilities are included, and never send a deposit for a place you haven’t seen in person or on a live video call.',
    source: { title: 'Columbia Housing', url: 'https://housing.columbia.edu/' } },
  { id: 'g-nyc-shuttle', hub: 'nyc', channel: 'firstyear', flair: 'Classes', image: HUB_IMAGES['nyc-shuttle'], at: AT,
    title: 'Columbia’s free shuttles',
    body: 'Columbia Transportation runs shuttles between the Morningside and Manhattanville campuses and the Medical Center. They’re free for Columbia ID holders: tap your CUID as you board. Routes, schedules and any stop changes are on Columbia Transportation’s site.',
    source: { title: 'Columbia Transportation: shuttles', url: 'https://transportation.columbia.edu/' } },
  { id: 'g-nyc-dodge', hub: 'nyc', channel: 'meetups', flair: 'Campus life', image: HUB_IMAGES['nyc-dodge'], at: AT,
    title: 'Dodge Fitness Center: gym, pool and intramurals',
    body: 'Dodge Fitness Center, under the northwest corner of the Morningside campus, has the pool, an indoor track and the gyms. Students who pay the University Facilities Fee get in with their Columbia ID. Intramural and club sports are a quick way to meet people outside your program; hours and sign-ups are on Physical Education & Recreation’s site.',
    source: { title: 'Columbia Physical Education & Recreation', url: 'https://perec.columbia.edu/' } },
  { id: 'g-bos-housing', hub: 'bos', channel: 'housing', flair: 'Lease question', image: HUB_IMAGES['bos-housing'], at: AT,
    title: 'Housing near MIT: what to compare',
    body: 'MIT’s housing site lists the undergraduate residence halls, the graduate residences and how to apply for each. Students who live off campus often look in Cambridge and Somerville, near the Red Line. Before you sign anything, read the full lease, ask which utilities are included, and never send a deposit for a place you haven’t seen in person or on a live video call.',
    source: { title: 'MIT Housing', url: 'https://housing.mit.edu/' } },
  { id: 'g-bos-t', hub: 'bos', channel: 'firstyear', flair: 'Arrival', image: HUB_IMAGES['bos-mbta'], at: AT,
    title: 'Riding the T: CharlieCard or tap to pay',
    body: 'The MBTA runs Boston’s subway, buses and commuter rail. Load a CharlieCard, or tap a contactless bank card or phone at the fare gates. The Red Line stops at Kendall/MIT, next to MIT’s campus. Fares and reduced-fare programs are on the MBTA’s site.',
    source: { title: 'MBTA: CharlieCard and fares', url: 'https://www.mbta.com/fares/charliecard' } },
  { id: 'g-bos-zcenter', hub: 'bos', channel: 'meetups', flair: 'Campus life', image: HUB_IMAGES['bos-zcenter'], at: AT,
    title: 'The Z Center: MIT’s gym and pool',
    body: 'The Zesiger Sports and Fitness Center, known as the Z Center, has a 50-meter pool and two floors of fitness space. Intramural and club sports are a quick way to meet people outside your lab or program. Hours and access are on DAPER’s site.',
    source: { title: 'MIT DAPER: Zesiger Sports and Fitness Center', url: 'https://daper.mit.edu/location/al-51-barrie-zesiger-sports-and-fitness-center' } },
  { id: 'g-bay-housing', hub: 'bay', channel: 'housing', flair: 'Lease question', image: HUB_IMAGES['bay-housing'], at: AT,
    title: 'Housing near UC Berkeley: what to compare',
    body: 'Residence halls and university apartments, with application dates, are on Berkeley Housing’s site. Students who live off campus often look in Southside, along Telegraph Avenue, and in Northside, near the campus’s north gate. Before you sign anything, read the full lease, ask which utilities are included, and never send a deposit for a place you haven’t seen in person or on a live video call.',
    source: { title: 'UC Berkeley Housing', url: 'https://housing.berkeley.edu/' } },
  { id: 'g-bay-transit', hub: 'bay', channel: 'firstyear', flair: 'Classes', image: HUB_IMAGES['bay-bus'], at: AT,
    title: 'Getting around Berkeley without a car',
    body: 'UC Berkeley’s Parking & Transportation runs the Bear Transit shuttles around campus; routes and times are on its site. For trips around the Bay, Downtown Berkeley BART station is a short walk west of campus.',
    source: { title: 'UC Berkeley Parking & Transportation', url: 'https://pt.berkeley.edu/' } },
  { id: 'g-bay-rsf', hub: 'bay', channel: 'meetups', flair: 'Campus life', image: HUB_IMAGES['bay-rsf'], at: AT,
    title: 'The RSF: Berkeley’s main gym',
    body: 'The Recreational Sports Facility (RSF), next to Haas Pavilion, is Berkeley’s largest fitness center, with weight rooms, courts and group classes. Intramural sports are a quick way to meet people outside your program. Hours and access are on Recreation & Wellbeing’s site.',
    source: { title: 'UC Berkeley Recreation & Wellbeing: RSF', url: 'https://recwell.berkeley.edu/facilities/rsf/' } },
  { id: 'g-aus-housing', hub: 'aus', channel: 'housing', flair: 'Lease question', image: HUB_IMAGES['aus-housing'], at: AT,
    title: 'Housing near UT Austin: what to compare',
    body: 'Residence halls and their application dates are on University Housing and Dining’s site. Students who live off campus often look in West Campus, just west of Guadalupe Street, and in North Campus. Before you sign anything, read the full lease, ask which utilities are included, and never send a deposit for a place you haven’t seen in person or on a live video call.',
    source: { title: 'UT Austin University Housing and Dining', url: 'https://housing.utexas.edu/' } },
  { id: 'g-aus-pcl', hub: 'aus', channel: 'firstyear', flair: 'Classes', image: HUB_IMAGES['aus-pcl'], at: AT,
    title: 'PCL: UT Austin’s main library',
    body: 'The Perry-Castañeda Library, known as the PCL, is UT Libraries’ main library, with study space, computers and help finding sources. UT Libraries’ site lists hours and the other libraries on campus.',
    source: { title: 'UT Libraries', url: 'https://www.lib.utexas.edu/' } },
  { id: 'g-aus-gregory', hub: 'aus', channel: 'meetups', flair: 'Campus life', image: HUB_IMAGES['aus-gregory'], at: AT,
    title: 'Gregory Gym and RecSports',
    body: 'Gregory Gym on Speedway is home to RecSports, with weight rooms, a pool and a climbing wall. Any semester you’re enrolled, your UT ID gets you into RecSports facilities. Intramural and club sports are a quick way to meet people outside your program.',
    source: { title: 'UT Austin: Recreational Sports', url: 'https://catalog.utexas.edu/general-information/student-services/recreational-sports/' } },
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
  // Dec 19, 2026: the same core answers for every hub, naming each school's office.
  { id: 'q-nyc-work', hub: 'nyc', topic: 'f1', at: AT, question: 'Can I work on campus in my first semester?',
    answer: 'Yes. F-1 students can work on campus from the start of their program: up to 20 hours a week while classes are in session, and full-time during official breaks. Any off-campus work needs authorization first (CPT or OPT). Check with your international student office (at Columbia, ISSO; at NYU, the Office of Global Services) before you accept a job.',
    source: { title: 'Study in the States: working in the United States', url: 'https://studyinthestates.dhs.gov/students/work/working-in-the-united-states' } },
  { id: 'q-nyc-opt', hub: 'nyc', topic: 'opt', at: AT, question: 'When can I apply for OPT after my degree?',
    answer: 'For post-completion OPT you can file Form I-765 from 90 days before your program end date until 60 days after it, and within 30 days of your DSO (at your school’s international student office) entering the OPT recommendation in SEVIS. You can’t start working until the start date on your EAD card.',
    source: { title: 'USCIS: Optional Practical Training for F-1 students', url: 'https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students' } },
  { id: 'q-bos-work', hub: 'bos', topic: 'f1', at: AT, question: 'Can I work on campus in my first semester?',
    answer: 'Yes. F-1 students can work on campus from the start of their program: up to 20 hours a week while classes are in session, and full-time during official breaks. Any off-campus work needs authorization first (CPT or OPT). Check with your international student office (at MIT, the ISO; at Northeastern, the Office of Global Services) before you accept a job.',
    source: { title: 'Study in the States: working in the United States', url: 'https://studyinthestates.dhs.gov/students/work/working-in-the-united-states' } },
  { id: 'q-bos-opt', hub: 'bos', topic: 'opt', at: AT, question: 'When can I apply for OPT after my degree?',
    answer: 'For post-completion OPT you can file Form I-765 from 90 days before your program end date until 60 days after it, and within 30 days of your DSO (at your school’s international student office) entering the OPT recommendation in SEVIS. You can’t start working until the start date on your EAD card.',
    source: { title: 'USCIS: Optional Practical Training for F-1 students', url: 'https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students' } },
  { id: 'q-bay-work', hub: 'bay', topic: 'f1', at: AT, question: 'Can I work on campus in my first semester?',
    answer: 'Yes. F-1 students can work on campus from the start of their program: up to 20 hours a week while classes are in session, and full-time during official breaks. Any off-campus work needs authorization first (CPT or OPT). Check with Berkeley International Office (BIO) before you accept a job.',
    source: { title: 'Study in the States: working in the United States', url: 'https://studyinthestates.dhs.gov/students/work/working-in-the-united-states' } },
  { id: 'q-bay-address', hub: 'bay', topic: 'f1', at: AT, question: 'I moved apartments. Do I need to tell my school?',
    answer: 'Yes. F-1 students must report a new US address within 10 days. Tell Berkeley International Office (BIO) so your SEVIS record is updated.',
    source: { title: 'Study in the States: maintaining your status', url: 'https://studyinthestates.dhs.gov/students/maintaining-status' } },
  { id: 'q-aus-work', hub: 'aus', topic: 'f1', at: AT, question: 'Can I work on campus in my first semester?',
    answer: 'Yes. F-1 students can work on campus from the start of their program: up to 20 hours a week while classes are in session, and full-time during official breaks. Any off-campus work needs authorization first (CPT or OPT). Check with Texas Global’s International Student & Scholar Services (ISSS) before you accept a job.',
    source: { title: 'Study in the States: working in the United States', url: 'https://studyinthestates.dhs.gov/students/work/working-in-the-united-states' } },
  { id: 'q-aus-opt', hub: 'aus', topic: 'opt', at: AT, question: 'When can I apply for OPT after my degree?',
    answer: 'For post-completion OPT you can file Form I-765 from 90 days before your program end date until 60 days after it, and within 30 days of your DSO (at Texas Global’s ISSS) entering the OPT recommendation in SEVIS. You can’t start working until the start date on your EAD card.',
    source: { title: 'USCIS: Optional Practical Training for F-1 students', url: 'https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students' } },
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
