// Sample Caravan rows for one member (Pass 282 tests). Fictional; shaped like the live tables.
import type { RawSources } from '../src/niche/schemas.js';
const d = (daysAgo: number, h = 19) => new Date(Date.now() - daysAgo * 864e5 + h * 36e5).toISOString();
export const SAMPLE: RawSources = {
  profile: { city: 'Atlanta', degree: 'grad student' },
  feed_posts: [
    { id: 'fp1', caption: 'Hyderabadi biryani upstairs, splitting the family size', tags: ['food'], place_name: 'Biryani House', neighborhood: 'Midtown', city: 'Atlanta', lat_r: 33.7812, lng_r: -84.3841, created_at: d(3) },
    { id: 'fp2', caption: 'Second biryani run this month', tags: ['food'], place_name: 'Biryani House', neighborhood: 'Midtown', city: 'Atlanta', lat_r: 33.7812, lng_r: -84.3841, created_at: d(12) },
    { id: 'fp3', caption: 'Dosa night with the language exchange crew', tags: ['food'], place_name: 'Madras Chettinaad', neighborhood: 'Decatur', city: 'Atlanta', created_at: d(20) },
    { id: 'fp4', caption: 'Bollywood x afro house was unreal', tags: ['music'], event_key: 'ev-crossfade', event_title: 'Cross Fade (IndoHouse X Afro X Global Music)', place_name: 'Azara', neighborhood: 'Old Fourth Ward', city: 'Atlanta', created_at: d(6, 23) },
    { id: 'fp5', caption: 'quick stop', place_name: 'Emory Urgent Care', neighborhood: 'Midtown', city: 'Atlanta', created_at: d(2) },
    { id: 'fp6', caption: 'Korean language exchange over boba, finally ordered in Korean', tags: ['language'], place_name: 'Boba Tea Lab', neighborhood: 'Doraville', city: 'Atlanta', created_at: d(9) },
  ],
  saved_places: [
    { id: 'sp1', name: 'Chai Pani', kind: 'Indian restaurant', address: '406 W Ponce de Leon Ave', lat: 33.7744, lon: -84.2963, created_at: d(30) },
    { id: 'sp2', name: 'Home', kind: 'home', address: '123 Peachtree St NE', lat: 33.7712, lon: -84.3853, created_at: d(60) },
  ],
  place_reviews: [
    { id: 'pr1', place_name: 'Biryani House', kind: 'restaurant', tags: ['biryani', 'late night'], body: 'Best biryani near campus. Call 404-555-0100 to order ahead.', rating: 5, created_at: d(4) },
  ],
  event_registrations: [
    { event_key: 'ev-diwali', title: 'Diwali Night: food, dance and lights', starts_at: d(25), platform: 'Eventbrite', created_at: d(30) },
    { event_key: 'ev-lx', title: 'Korean - English Language Exchange (All Levels)', starts_at: d(-3), platform: 'Meetup', created_at: d(5) },
    { event_key: 'ev-career', title: 'Career Fair Prep Workshop', starts_at: d(40), platform: 'Campus', created_at: d(45) },
  ],
  threads: [
    { id: 'th1', title: 'Where do you get real biryani near Tech?', body: 'Not the buffet kind. DM me @sam.lee or email sam@example.com', tags: ['food'], folder: 'food', created_at: d(15), votes: 6, replies: 4 },
    { id: 'th2', title: 'Is the Korean language exchange beginner friendly?', body: 'I only know hangul.', tags: ['language'], folder: 'social', created_at: d(11), votes: 2, replies: 3 },
  ],
  thread_replies: [
    { id: 'tr1', body: 'Try the dosa place in Decatur, go on a weeknight, way less crowded.', thread_title: 'South Indian food recs', thread_tags: ['food'], created_at: d(18), votes: 3 },
    { id: 'tr2', body: 'For OPT just ask your DSO early.', thread_title: 'OPT timeline', thread_tags: ['visa'], created_at: d(8), votes: 1 },
  ],
  thread_saves: [ { thread_id: 'x1', title: 'Best afro house and amapiano nights in ATL', tags: ['music'], created_at: d(7) } ],
  class_posts: [],
  signals: [
    { kind: 'view', entity_type: 'place', entity_id: 'pl-9', features: { title: 'Random Gas Station' }, created_at: d(1) },
    { kind: 'rsvp', entity_type: 'event', entity_id: 'ev-salsa', features: { title: 'Salsa on the BeltLine', tags: ['dance'] }, created_at: d(10) },
  ],
};
