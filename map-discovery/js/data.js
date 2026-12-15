/**
 * SAMPLE DATA: invented events and organizers at real Atlanta locations, so the app works out of the box.
 * Every item carries `sample: true` and the UI labels it. Replace `loadItems()` with your own source (see README).
 *
 * Event times are generated relative to today, so "Today", "This week" and "Weekend" always have results.
 * Place hours are illustrative, not the venues' real hours.
 */

export const CATEGORIES = {
  networking: { label: 'Networking', short: 'Network', color: '#2563EB', icon: 'briefcase' },
  workshops: { label: 'Workshops', short: 'Workshop', color: '#7C3AED', icon: 'wrench' },
  social: { label: 'Social', short: 'Social', color: '#BE185D', icon: 'sparkles' },
  food: { label: 'Food & Drink', short: 'Food', color: '#C2410C', icon: 'utensils' },
  arts: { label: 'Arts', short: 'Arts', color: '#0F766E', icon: 'palette' },
  outdoors: { label: 'Outdoors', short: 'Outdoors', color: '#15803D', icon: 'trees' },
};

/** A date `days` from today at hh:mm local time. Weekend helpers keep the "Weekend" filter populated. */
function at(days, hh, mm = 0) { const d = new Date(); d.setHours(hh, mm, 0, 0); d.setDate(d.getDate() + days); return d.toISOString(); }
function nextDow(dow, hh, mm = 0) { const d = new Date(); const add = (dow - d.getDay() + 7) % 7 || 7; d.setHours(hh, mm, 0, 0); d.setDate(d.getDate() + add); return d.toISOString(); }
const plus = (iso, h) => new Date(new Date(iso).getTime() + h * 3600e3).toISOString();

/** Weekly hours for places: index 0 = Sunday; [openHour, closeHour] in 24h, null = closed. */
const H = (sun, mon, tue, wed, thu, fri, sat) => [sun, mon, tue, wed, thu, fri, sat];

function build() {
  const ev = (o) => ({ type: 'event', sample: true, ...o, end: o.end ?? plus(o.start, 2) });
  const pl = (o) => ({ type: 'place', sample: true, ...o });
  return [
    ev({ id: 'e1', title: 'Founders & Friends Mixer', category: 'networking', start: at(0, 18), venue: 'Atlanta Tech Village', address: '3423 Piedmont Rd NE, Atlanta, GA 30305', lat: 33.8489, lng: -84.3733,
      organizer: 'Sample: Buckhead Builders', capacity: 120, going: 87, tags: ['Startups', 'Free'], price: 'Free',
      description: 'Casual evening for early-stage founders, engineers and anyone curious about building a company in Atlanta. Name tags at the door, short intros at 6:30.' }),
    ev({ id: 'e2', title: 'Intro to Product Design', category: 'workshops', start: at(1, 17, 30), venue: 'Georgia Tech Student Center', address: '350 Ferst Dr NW, Atlanta, GA 30332', lat: 33.7740, lng: -84.3986,
      organizer: 'Sample: Design Club', capacity: 40, going: 38, tags: ['Beginner', 'Bring a laptop'], price: 'Free',
      description: 'A hands-on two-hour session: user interviews, sketching flows and a first clickable prototype. No experience needed.' }),
    ev({ id: 'e3', title: 'Rooftop Food Hall Crawl', category: 'food', start: nextDow(6, 13), venue: 'Ponce City Market', address: '675 Ponce De Leon Ave NE, Atlanta, GA 30308', lat: 33.7726, lng: -84.3655,
      organizer: 'Sample: Eat ATL Crew', capacity: 25, going: 14, tags: ['Pay as you go'], price: 'Pay as you go',
      description: 'Meet by the central stairs, then try four food-hall counters together and finish on the rooftop. Bring cash or card for what you order.' }),
    ev({ id: 'e4', title: 'Sunday Run Club: 5K Loop', category: 'outdoors', start: nextDow(0, 8), end: undefined, venue: 'Piedmont Park, 12th St entrance', address: '400 Park Dr NE, Atlanta, GA 30306', lat: 33.7851, lng: -84.3738,
      organizer: 'Sample: Midtown Milers', capacity: null, going: 52, tags: ['All paces', 'Free'], price: 'Free',
      description: 'An easy-pace loop around the park with a faster group up front. Coffee afterwards for anyone who wants to stay.' }),
    ev({ id: 'e5', title: 'Friday Jazz in the Galleries', category: 'arts', start: nextDow(5, 19), venue: 'High Museum of Art', address: '1280 Peachtree St NE, Atlanta, GA 30309', lat: 33.7901, lng: -84.3856,
      organizer: 'Sample: Arts After Dark', capacity: 300, going: 211, tags: ['Live music', 'Ticketed'], price: '$18',
      description: 'A live jazz trio in the atrium while the galleries stay open late. Ticket includes museum entry.' }),
    ev({ id: 'e6', title: 'Remote Workers Coffee', category: 'networking', start: at(2, 9), venue: 'Switchyards Downtown Club', address: '151 Ted Turner Dr NW, Atlanta, GA 30303', lat: 33.7537, lng: -84.3916,
      organizer: 'Sample: Work From ATL', capacity: 30, going: 11, tags: ['Morning', 'Free'], price: 'Free',
      description: 'Bring your laptop, meet other remote workers, and stay to co-work for the morning.' }),
    ev({ id: 'e7', title: 'Resume & LinkedIn Clinic', category: 'workshops', start: at(3, 16), venue: 'Emory Student Center', address: '1599 Clifton Rd NE, Atlanta, GA 30322', lat: 33.7925, lng: -84.3240,
      organizer: 'Sample: Career Peers', capacity: 60, going: 23, tags: ['Bring your resume'], price: 'Free',
      description: 'One-on-one 15-minute reviews with volunteers who hire in tech, healthcare and finance. Sign up for a slot at the door.' }),
    ev({ id: 'e8', title: 'Live Music: Local Bands Night', category: 'social', start: nextDow(6, 20), venue: 'Underground Atlanta', address: '50 Upper Alabama St SW, Atlanta, GA 30303', lat: 33.7487, lng: -84.3913,
      organizer: 'Sample: ATL Sound Collective', capacity: 400, going: 290, tags: ['21+', 'Ticketed'], price: '$15',
      description: 'Three local bands on one bill. Doors at 7:30, first set at 8.' }),
    ev({ id: 'e9', title: 'BeltLine Sunset Bike Ride', category: 'outdoors', start: at(0, 19, 15), venue: 'Historic Fourth Ward Park', address: '680 Dallas St NE, Atlanta, GA 30308', lat: 33.7637, lng: -84.3624,
      organizer: 'Sample: Spokes Social', capacity: 35, going: 35, tags: ['Bring a bike', 'Helmets required'], price: 'Free',
      description: 'An easy ride north along the Eastside Trail to watch the sunset, then back. Lights required after dark.' }),
    ev({ id: 'e10', title: 'Decatur Night Market', category: 'social', start: nextDow(5, 18), end: undefined, venue: 'Decatur Square', address: '509 N McDonough St, Decatur, GA 30030', lat: 33.7748, lng: -84.2963,
      organizer: 'Sample: Square Makers', capacity: null, going: 140, tags: ['Family friendly', 'Free entry'], price: 'Free entry',
      description: 'Makers, food stalls and a small stage on the square. Free to walk around.' }),
    ev({ id: 'e11', title: 'Design + Tech Meetup', category: 'networking', start: at(4, 18, 30), venue: 'Westside Provisions District', address: '1198 Howell Mill Rd, Atlanta, GA 30318', lat: 33.7863, lng: -84.4101,
      organizer: 'Sample: Westside Makers', capacity: 80, going: 44, tags: ['Talks', 'Free'], price: 'Free',
      description: 'Two short talks on shipping design systems, then open networking. Light snacks provided.' }),
    pl({ id: 'p1', title: 'Sweet Auburn Curb Market', category: 'food', venue: 'Sweet Auburn Curb Market', address: '209 Edgewood Ave SE, Atlanta, GA 30303', lat: 33.7547, lng: -84.3803,
      organizer: 'Market hall', hours: H([9, 17], [8, 18], [8, 18], [8, 18], [8, 18], [8, 19], [8, 19]), tags: ['Lunch', 'Groceries'], price: '$–$$',
      description: 'A historic indoor market with lunch counters, a butcher, produce stalls and bakeries under one roof.' }),
    pl({ id: 'p2', title: 'Atlanta Central Library', category: 'workshops', venue: 'Atlanta-Fulton Central Library', address: '1 Margaret Mitchell Sq NW, Atlanta, GA 30303', lat: 33.7564, lng: -84.3880,
      organizer: 'Public library', hours: H([14, 18], [9, 20], [9, 20], [9, 20], [9, 20], [9, 18], [10, 18]), tags: ['Quiet study', 'Free Wi-Fi'], price: 'Free',
      description: 'Study rooms, free Wi-Fi and printing downtown, with regular free classes. Library card needed for some services.' }),
    pl({ id: 'p3', title: 'Krog Street Market', category: 'food', venue: 'Krog Street Market', address: '99 Krog St NE, Atlanta, GA 30307', lat: 33.7570, lng: -84.3639,
      organizer: 'Food hall', hours: H([11, 21], [11, 21], [11, 21], [11, 21], [11, 21], [11, 22], [11, 22]), tags: ['Food hall', 'Groups'], price: '$$',
      description: 'A food hall by the BeltLine with a dozen counters, good for groups that can’t agree on one place.' }),
    pl({ id: 'p4', title: 'Atlanta Contemporary', category: 'arts', venue: 'Atlanta Contemporary', address: '535 Means St NW, Atlanta, GA 30318', lat: 33.7726, lng: -84.4062,
      organizer: 'Art center', hours: H([12, 17], null, null, [11, 17], [11, 20], [11, 17], [11, 17]), tags: ['Free entry'], price: 'Free',
      description: 'A contemporary art center with rotating exhibitions and artist studios. Free admission.' }),
  ];
}

/**
 * The data layer. Today it returns the sample list; swap the body for a fetch to your backend and keep the shape:
 *   { id, type: 'event'|'place', title, category, lat, lng, venue, address, description, tags[], price,
 *     organizer, start?, end?, capacity?, going?, hours?, sample? }
 */
export async function loadItems() {
  return build();
}
