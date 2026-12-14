/**
 * Discover data for Atlanta (the preview's sample city).
 * Neighborhoods, MARTA stations, libraries and Ponce City Market are real places with approximate coordinates.
 * Anything named "Sample: …" is an example spot, not a real business, and the UI labels it that way.
 */
export type PlaceKind = 'neighborhood' | 'transit' | 'study' | 'food' | 'essentials';
export type PlaceTag = 'budget' | 'late' | 'quiet' | 'near_transit' | 'vegetarian' | 'halal' | 'groceries' | 'shared_housing';

export interface Place {
  id: string; name: string; kind: PlaceKind; sample: boolean;
  lat: number; lon: number; area: string;
  blurb: string; transit: string; tags: PlaceTag[];
}

export const PLACE_KIND_LABEL: Record<PlaceKind, string> = {
  neighborhood: 'Neighborhoods', transit: 'Transit', study: 'Study spots', food: 'Food & groceries', essentials: 'Essentials',
};
export const PLACE_KIND_ONE: Record<PlaceKind, string> = {
  neighborhood: 'Neighborhood', transit: 'Transit', study: 'Study spot', food: 'Food', essentials: 'Essentials',
};
export const PLACE_TAG_LABEL: Record<PlaceTag, string> = {
  budget: 'Budget-friendly', late: 'Open late', quiet: 'Quiet', near_transit: 'Near MARTA', vegetarian: 'Vegetarian options',
  halal: 'Halal options', groceries: 'Groceries', shared_housing: 'Shared rentals',
};

export const CAMPUSES = [
  { id: 'gt', name: 'Georgia Tech', lat: 33.7756, lon: -84.3963 },
  { id: 'gsu', name: 'Georgia State', lat: 33.7531, lon: -84.3853 },
  { id: 'emory', name: 'Emory', lat: 33.7925, lon: -84.3240 },
] as const;

export const PLACES: Place[] = [
  { id: 'n-midtown', name: 'Midtown', kind: 'neighborhood', sample: false, lat: 33.7810, lon: -84.3840, area: 'East of Georgia Tech',
    blurb: 'Walkable and busy, with high-rise apartments, Piedmont Park and lots of places to eat. Rents are on the higher side.',
    transit: 'Midtown and North Avenue MARTA stations', tags: ['near_transit', 'late'] },
  { id: 'n-homepark', name: 'Home Park', kind: 'neighborhood', sample: false, lat: 33.7880, lon: -84.4030, area: 'North of Georgia Tech',
    blurb: 'Older houses right next to Georgia Tech. Many students share a house and split the rent.',
    transit: 'Walk or bike to campus; campus buses run nearby', tags: ['shared_housing', 'budget'] },
  { id: 'n-westmidtown', name: 'West Midtown', kind: 'neighborhood', sample: false, lat: 33.7860, lon: -84.4120, area: 'West of Georgia Tech',
    blurb: 'Converted warehouses, food halls and newer apartments. Lively in the evenings.',
    transit: 'Bus or bike to campus', tags: ['late'] },
  { id: 'n-downtown', name: 'Downtown', kind: 'neighborhood', sample: false, lat: 33.7550, lon: -84.3890, area: 'Around Georgia State',
    blurb: 'Georgia State’s campus, offices and big venues. Every MARTA rail line meets here.',
    transit: 'Five Points and Peachtree Center stations', tags: ['near_transit'] },
  { id: 'n-decatur', name: 'Decatur', kind: 'neighborhood', sample: false, lat: 33.7748, lon: -84.2963, area: 'East of Atlanta, near Emory',
    blurb: 'A small city with a walkable square, quieter streets and family-friendly housing.',
    transit: 'Decatur MARTA station (Blue Line)', tags: ['near_transit', 'quiet'] },
  { id: 'n-bufordhwy', name: 'Buford Highway', kind: 'neighborhood', sample: false, lat: 33.8650, lon: -84.2950, area: 'Northeast, in DeKalb County',
    blurb: 'A long corridor of immigrant-owned restaurants and international grocery stores. Good for food from home.',
    transit: 'Easiest by car or bus', tags: ['groceries', 'budget', 'halal', 'vegetarian'] },

  { id: 't-northave', name: 'North Avenue station', kind: 'transit', sample: false, lat: 33.7716, lon: -84.3873, area: 'Next to Georgia Tech',
    blurb: 'The closest rail station to Georgia Tech’s east side. Red and Gold lines.',
    transit: 'MARTA Red and Gold lines', tags: ['near_transit'] },
  { id: 't-midtown', name: 'Midtown station', kind: 'transit', sample: false, lat: 33.7810, lon: -84.3864, area: 'Midtown',
    blurb: 'Busy station in the middle of Midtown, one stop north of North Avenue.',
    transit: 'MARTA Red and Gold lines', tags: ['near_transit'] },
  { id: 't-fivepoints', name: 'Five Points station', kind: 'transit', sample: false, lat: 33.7539, lon: -84.3916, area: 'Downtown',
    blurb: 'Where all MARTA rail lines meet. Change trains here to get almost anywhere.',
    transit: 'All MARTA rail lines', tags: ['near_transit'] },
  { id: 't-decatur', name: 'Decatur station', kind: 'transit', sample: false, lat: 33.7747, lon: -84.2955, area: 'Decatur',
    blurb: 'Under Decatur Square. Emory shuttles connect nearby.',
    transit: 'MARTA Blue Line', tags: ['near_transit'] },

  { id: 's-gtlib', name: 'Georgia Tech Library', kind: 'study', sample: false, lat: 33.7743, lon: -84.3958, area: 'Georgia Tech campus',
    blurb: 'Two connected buildings with quiet floors and group rooms. Check the library website for hours and who can enter.',
    transit: 'Short walk from North Avenue station', tags: ['quiet', 'near_transit'] },
  { id: 's-central', name: 'Central Library (Atlanta-Fulton)', kind: 'study', sample: false, lat: 33.7575, lon: -84.3883, area: 'Downtown',
    blurb: 'The city’s main public library. Free to visit; ask at the desk what you need for a library card.',
    transit: 'Near Peachtree Center and Five Points', tags: ['quiet', 'near_transit', 'budget'] },
  { id: 's-sample-cafe', name: 'Sample: late-night study café', kind: 'study', sample: true, lat: 33.7795, lon: -84.3895, area: 'Midtown',
    blurb: 'Example of a café students use for evening study: long tables, outlets, open past midnight.',
    transit: 'Near Midtown station', tags: ['late', 'near_transit'] },

  { id: 'f-ponce', name: 'Ponce City Market', kind: 'food', sample: false, lat: 33.7726, lon: -84.3655, area: 'Old Fourth Ward',
    blurb: 'A large food hall in a historic building, on the BeltLine Eastside Trail. Many cuisines under one roof.',
    transit: 'Bus, bike or the BeltLine on foot', tags: ['vegetarian', 'late'] },
  { id: 'f-sample-grocery', name: 'Sample: international grocery', kind: 'food', sample: true, lat: 33.8600, lon: -84.3000, area: 'Buford Highway',
    blurb: 'Example of a large international supermarket: spices, rice in bulk, produce and snacks from home.',
    transit: 'Easiest by car or bus', tags: ['groceries', 'budget', 'halal'] },
  { id: 'f-sample-thali', name: 'Sample: vegetarian thali spot', kind: 'food', sample: true, lat: 33.7790, lon: -84.4060, area: 'Home Park',
    blurb: 'Example of a small family-run restaurant with a filling lunch plate under $15.',
    transit: 'Walk from Georgia Tech', tags: ['vegetarian', 'budget'] },
  { id: 'f-sample-halal', name: 'Sample: halal cart', kind: 'food', sample: true, lat: 33.7560, lon: -84.3860, area: 'Downtown',
    blurb: 'Example of a lunch cart near Georgia State: rice plates, quick and cheap.',
    transit: 'Near Five Points', tags: ['halal', 'budget', 'near_transit'] },

  { id: 'e-sample-phone', name: 'Sample: phone store', kind: 'essentials', sample: true, lat: 33.7770, lon: -84.3890, area: 'Midtown',
    blurb: 'Example of a carrier store where you can buy a prepaid SIM. Prepaid plans usually don’t need a US credit history.',
    transit: 'Near North Avenue station', tags: ['near_transit'] },
  { id: 'e-sample-pharmacy', name: 'Sample: 24-hour pharmacy', kind: 'essentials', sample: true, lat: 33.7840, lon: -84.3830, area: 'Midtown',
    blurb: 'Example of a pharmacy open all night for medicine, toiletries and basic groceries.',
    transit: 'Near Midtown station', tags: ['late', 'near_transit'] },
];

/** Simplified MARTA lines between the stations above, drawn straight. Not route-accurate. */
export const TRANSIT_LINES: { id: string; label: string; stops: string[] }[] = [
  { id: 'red-gold', label: 'Red and Gold lines', stops: ['t-fivepoints', 't-northave', 't-midtown'] },
  { id: 'blue', label: 'Blue Line', stops: ['t-fivepoints', 't-decatur'] },
];
