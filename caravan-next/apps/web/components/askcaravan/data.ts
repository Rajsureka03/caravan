/**
 * AskCaravan sample data (Dec 14, 2026 brief). Everything here is made up for the preview and labelled "Sample" on
 * screen: no real people, posts or events. Market rows and Discover spots reuse the existing preview samples.
 * Dates are relative to today so "this week" and "this weekend" always have something to show.
 */
import { LISTINGS, type Listing } from '@/lib/samples/listings';
import { PLACES, type Place } from '@/lib/samples/places';

export type Domain = 'discover' | 'feed' | 'events' | 'market' | 'people';
export const DOMAIN_LABEL: Record<Domain, string> = { discover: 'Discover', feed: 'Feed', events: 'Events', market: 'Market', people: 'People' };

export interface CvEvent {
  id: string; title: string; day: number; time: string; hours: number; place: string; area: string; format: 'In person' | 'Online';
  capacity: number; going: number; tags: string[]; host: string; blurb: string;
}
export interface Person {
  id: string; name: string; flag: string; from: string; role: string; campus: string; area: string; distance: string;
  interests: string[]; looking: string[]; verified: boolean;
}
export interface Post {
  id: string; author: string; flag: string; role: string; minsAgo: number; text: string; tags: string[]; likes: number; replies: number; kind: 'Announcement' | 'Question' | 'Tip' | 'Update';
}

const d = (n: number) => { const t = new Date(); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() + n); return t; };
/** Days from today to the next Saturday (0 when today is Saturday). */
const toSat = () => (6 - new Date().getDay() + 7) % 7;

export const EVENTS: CvEvent[] = [
  { id: 'e-diwali', title: 'Diwali night potluck', day: toSat(), time: '7:00 PM', hours: 3, place: 'Student Center ballroom', area: 'Midtown', format: 'In person', capacity: 80, going: 71,
    tags: ['diwali', 'food', 'culture', 'india', 'south asian'], host: 'Indian Student Association', blurb: 'Bring a dish from home or just come hungry. Rangoli table from 6:30.' },
  { id: 'e-cricket', title: 'Sunday tape-ball cricket', day: toSat() + 1, time: '10:00 AM', hours: 2, place: 'Piedmont Park, active oval', area: 'Midtown', format: 'In person', capacity: 22, going: 17,
    tags: ['cricket', 'sports', 'outdoors'], host: 'Caravan Cricket Circle', blurb: 'Mixed levels. Bats and tape balls provided.' },
  { id: 'e-opt', title: 'OPT and first-job Q&A', day: 2, time: '6:00 PM', hours: 1, place: 'Online', area: 'Online', format: 'Online', capacity: 150, going: 96,
    tags: ['opt', 'jobs', 'career', 'visa'], host: 'Graduate students’ council', blurb: 'Students who went through OPT share what they wish they knew. Your DSO has the final word on your case.' },
  { id: 'e-lunar', title: 'Lunar New Year dumpling workshop', day: 9, time: '5:30 PM', hours: 2, place: 'Community kitchen', area: 'Decatur', format: 'In person', capacity: 24, going: 24,
    tags: ['lunar new year', 'food', 'culture', 'china', 'cooking'], host: 'East Asian Students Union', blurb: 'Fold, pleat and eat. Vegetarian filling available.' },
  { id: 'e-coffee', title: 'New-in-town coffee walk', day: 1, time: '4:00 PM', hours: 1.5, place: 'Ponce City Market, north entrance', area: 'Old Fourth Ward', format: 'In person', capacity: 16, going: 9,
    tags: ['newcomers', 'social', 'coffee', 'walk'], host: 'Caravan hosts', blurb: 'A slow walk on the BeltLine with other students who just arrived.' },
  { id: 'e-resume', title: 'Résumé clinic for internships', day: 4, time: '12:30 PM', hours: 1, place: 'Career center, room 210', area: 'Midtown', format: 'In person', capacity: 30, going: 12,
    tags: ['jobs', 'career', 'internship', 'resume'], host: 'Career center volunteers', blurb: 'Bring a printed or laptop copy. 15-minute slots.' },
  { id: 'e-afrobeats', title: 'Afrobeats & jollof social', day: toSat(), time: '8:30 PM', hours: 3, place: 'Student union terrace', area: 'Downtown', format: 'In person', capacity: 60, going: 38,
    tags: ['music', 'dance', 'food', 'nigeria', 'west african', 'culture'], host: 'African Students Association', blurb: 'DJ from 9. Jollof judged by vote.' },
  { id: 'e-hike', title: 'Stone Mountain sunrise hike', day: 13, time: '6:15 AM', hours: 4, place: 'Meet at Midtown MARTA', area: 'Midtown', format: 'In person', capacity: 14, going: 6,
    tags: ['hiking', 'outdoors', 'photography'], host: 'Outdoors club', blurb: 'Carpool from Midtown. Moderate 1.5 mile climb.' },
  { id: 'e-sublease', title: 'Housing and sublease swap night', day: 5, time: '7:00 PM', hours: 1.5, place: 'Online', area: 'Online', format: 'Online', capacity: 200, going: 64,
    tags: ['housing', 'sublease', 'roommates'], host: 'Caravan hosts', blurb: 'Post what you have or need; rooms and roommates matched live.' },
  { id: 'e-code', title: 'Hack night: build something small', day: 22, time: '6:00 PM', hours: 3, place: 'Library makerspace', area: 'Midtown', format: 'In person', capacity: 40, going: 18,
    tags: ['coding', 'tech', 'jobs'], host: 'CS student group', blurb: 'Pizza, pairing and a demo round at 8:30.' },
];

export const PEOPLE: Person[] = [
  { id: 'p-mei', name: 'Mei', flag: '🇨🇳', from: 'China', role: 'MS Analytics, first semester', campus: 'Georgia Tech', area: 'Midtown', distance: 'Under 1 mi',
    interests: ['photography', 'hiking', 'cooking', 'lunar new year'], looking: ['roommate', 'friends'], verified: true },
  { id: 'p-aarav', name: 'Aarav', flag: '🇮🇳', from: 'India', role: 'MS CS, second year', campus: 'Georgia Tech', area: 'Home Park', distance: 'Under 1 mi',
    interests: ['cricket', 'coding', 'diwali', 'food'], looking: ['cricket team', 'friends'], verified: true },
  { id: 'p-chiamaka', name: 'Chiamaka', flag: '🇳🇬', from: 'Nigeria', role: 'MPH, arriving January', campus: 'Emory', area: 'Decatur', distance: '1–3 mi',
    interests: ['music', 'dance', 'food', 'volunteering'], looking: ['sublease', 'friends'], verified: true },
  { id: 'p-lucas', name: 'Lucas', flag: '🇧🇷', from: 'Brazil', role: 'MBA, first year', campus: 'Georgia State', area: 'Downtown', distance: '1–3 mi',
    interests: ['soccer', 'coffee', 'jobs', 'networking'], looking: ['study group', 'friends'], verified: true },
  { id: 'p-jiwoo', name: 'Ji-woo', flag: '🇰🇷', from: 'South Korea', role: 'BS Design, exchange', campus: 'Georgia Tech', area: 'Midtown', distance: 'Under 1 mi',
    interests: ['photography', 'coffee', 'design', 'lunar new year'], looking: ['friends', 'language exchange'], verified: false },
  { id: 'p-fatima', name: 'Fatima', flag: '🇵🇰', from: 'Pakistan', role: 'MS Industrial Design', campus: 'Georgia Tech', area: 'Midtown', distance: 'Under 1 mi',
    interests: ['cricket', 'food', 'design', 'hiking'], looking: ['roommate'], verified: true },
  { id: 'p-priya', name: 'Priya', flag: '🇮🇳', from: 'India', role: 'PhD Biomedical Eng.', campus: 'Emory', area: 'Decatur', distance: '1–3 mi',
    interests: ['diwali', 'dance', 'hiking', 'cooking'], looking: ['friends', 'carpool'], verified: true },
  { id: 'p-omar', name: 'Omar', flag: '🇪🇬', from: 'Egypt', role: 'BBA, third year', campus: 'Georgia State', area: 'Downtown', distance: '1–3 mi',
    interests: ['soccer', 'jobs', 'coding', 'coffee'], looking: ['internship tips', 'friends'], verified: true },
];

export const POSTS: Post[] = [
  { id: 'f-1', author: 'Caravan hosts', flag: '📣', role: 'Announcement', minsAgo: 35, kind: 'Announcement', likes: 42, replies: 6, tags: ['newcomers', 'housing', 'sublease'],
    text: 'Spring sublease season is open. Post rooms early: most January moves are agreed by Dec 20.' },
  { id: 'f-2', author: 'Aarav', flag: '🇮🇳', role: 'MS CS', minsAgo: 80, kind: 'Question', likes: 9, replies: 4, tags: ['cricket', 'sports'],
    text: 'Need two more for Sunday cricket at Piedmont. Any level, we have spare bats.' },
  { id: 'f-3', author: 'Chiamaka', flag: '🇳🇬', role: 'MPH', minsAgo: 150, kind: 'Question', likes: 14, replies: 7, tags: ['housing', 'sublease', 'decatur'],
    text: 'Arriving Jan 6. Looking for a room near Decatur under $900, ideally with a quiet roommate.' },
  { id: 'f-4', author: 'Mei', flag: '🇨🇳', role: 'MS Analytics', minsAgo: 240, kind: 'Tip', likes: 31, replies: 3, tags: ['food', 'groceries', 'newcomers'],
    text: 'The Asian grocery on Buford Highway has a student discount on Tuesdays. Take the 39 bus.' },
  { id: 'f-5', author: 'Lucas', flag: '🇧🇷', role: 'MBA', minsAgo: 420, kind: 'Update', likes: 18, replies: 2, tags: ['jobs', 'career', 'networking'],
    text: 'Got my first internship call back after the résumé clinic. Go, the 15-minute slots are worth it.' },
  { id: 'f-6', author: 'Ji-woo', flag: '🇰🇷', role: 'BS Design', minsAgo: 600, kind: 'Question', likes: 7, replies: 5, tags: ['photography', 'hiking', 'outdoors'],
    text: 'Anyone shooting sunrise at Stone Mountain this month? Happy to share a carpool.' },
  { id: 'f-7', author: 'Caravan hosts', flag: '📣', role: 'Announcement', minsAgo: 900, kind: 'Announcement', likes: 25, replies: 1, tags: ['visa', 'opt', 'jobs'],
    text: 'Reminder: OPT questions go to your school’s international office first. Peer Q&A on Caravan is not legal advice.' },
];

const HOUSING: Listing[] = ([
  { id: 'l-room-midtown', title: 'Private room in a 3-bed, Jan–May', price: 975, per: 'month', category: 'housing', condition: 'Furnished', status: 'available', seller: 'Ji-woo', campus: 'Georgia Tech', verified: true, area: 'Midtown',
    description: 'Ten-minute walk to campus. Two quiet grad-student roommates. Utilities about $60 a month.', pickup: 'Video tour first, then a visit.' },
  { id: 'l-room-decatur', title: 'Room near Decatur station, spring sublease', price: 780, per: 'month', category: 'housing', condition: 'Unfurnished', status: 'available', seller: 'Priya', campus: 'Emory', verified: true, area: 'Decatur', postedDaysAgo: 1,
    description: 'Shared kitchen and laundry. Vegetarian household. Bus to Emory in 15 minutes.', pickup: 'Visits on weekends.' },
  { id: 'l-studio-share', title: 'Shared studio downtown, one spot open', price: 690, per: 'month', category: 'housing', condition: 'Furnished', status: 'pending', seller: 'Omar', campus: 'Georgia State', verified: true, area: 'Downtown', postedDaysAgo: 4,
    description: 'Split studio with a divider. Two blocks from Five Points MARTA.', pickup: 'Showing this Sunday.' },
] as (Omit<Listing, 'postedDaysAgo'> & { postedDaysAgo?: number })[]).map(l => ({ postedDaysAgo: 2, ...l }));

export const LISTINGS_AC: Listing[] = [...HOUSING, ...LISTINGS];
export const SPOTS: Place[] = PLACES;

export const AREAS = ['Midtown', 'Home Park', 'Decatur', 'Downtown', 'Old Fourth Ward', 'West End', 'Buckhead', 'Inman Park', 'Virginia-Highland'];
export const CAMPUSES = ['Georgia Tech', 'Emory', 'Georgia State'];
export const COUNTRIES: [string, string][] = [['india', 'India'], ['china', 'China'], ['nigeria', 'Nigeria'], ['brazil', 'Brazil'], ['south korea', 'South Korea'], ['korea', 'South Korea'],
  ['pakistan', 'Pakistan'], ['egypt', 'Egypt'], ['vietnam', 'Vietnam'], ['mexico', 'Mexico'], ['ghana', 'Ghana'], ['nepal', 'Nepal'], ['bangladesh', 'Bangladesh']];
export const INTERESTS = ['cricket', 'soccer', 'hiking', 'photography', 'music', 'dance', 'cooking', 'food', 'coffee', 'coding', 'design', 'diwali', 'lunar new year',
  'volunteering', 'networking', 'jobs', 'internship', 'opt', 'outdoors', 'culture'];

export const eventDate = (e: CvEvent) => d(e.day);
export const fmtDay = (e: CvEvent) => {
  const dt = eventDate(e), lbl = e.day === 0 ? 'Today' : e.day === 1 ? 'Tomorrow' : dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return `${lbl} · ${e.time}`;
};
export const ago = (m: number) => (m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`);
