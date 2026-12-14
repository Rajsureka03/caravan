/** Sample Market listings for the preview. Every one is labelled "Sample" on screen; none are real people or items. */
export type ListingCategory = 'furniture' | 'electronics' | 'books' | 'kitchen' | 'bikes' | 'clothing' | 'housing';
export type ListingStatus = 'available' | 'pending' | 'sold';

export interface Listing {
  id: string; title: string; price: number; per?: 'month'; category: ListingCategory; condition: string;
  status: ListingStatus; seller: string; campus: string; verified: boolean; area: string; postedDaysAgo: number;
  description: string; pickup: string;
}

export const LISTING_CATEGORY_LABEL: Record<ListingCategory, string> = {
  furniture: 'Furniture', electronics: 'Electronics', books: 'Books', kitchen: 'Kitchen', bikes: 'Bikes', clothing: 'Clothing', housing: 'Housing',
};
export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = { available: 'Available', pending: 'On hold', sold: 'Sold' };

export const LISTINGS: Listing[] = [
  { id: 'l-desk', title: 'Desk with drawer, white', price: 40, category: 'furniture', condition: 'Good', status: 'available', seller: 'Priya', campus: 'Georgia Tech', verified: true, area: 'Home Park', postedDaysAgo: 1,
    description: 'Sturdy desk, 120 × 60 cm. A few marks on the top. Fits under a loft bed.', pickup: 'Pickup in Home Park; I can help carry it to a car.' },
  { id: 'l-ricecooker', title: 'Rice cooker, 5 cups', price: 15, category: 'kitchen', condition: 'Like new', status: 'available', seller: 'Minh', campus: 'Georgia State', verified: true, area: 'Downtown', postedDaysAgo: 2,
    description: 'Used for one semester. Comes with the measuring cup and spatula.', pickup: 'Meet at the Georgia State student center.' },
  { id: 'l-bike', title: 'City bike with lock and lights', price: 90, category: 'bikes', condition: 'Good', status: 'pending', seller: 'Tomás', campus: 'Georgia Tech', verified: true, area: 'Midtown', postedDaysAgo: 3,
    description: 'Seven gears, new brake pads last month. Lock and front/back lights included.', pickup: 'Test ride near the campus green.' },
  { id: 'l-monitor', title: '24-inch monitor', price: 70, category: 'electronics', condition: 'Good', status: 'available', seller: 'Aisha', campus: 'Emory', verified: true, area: 'Decatur', postedDaysAgo: 4,
    description: '1080p with HDMI cable. No dead pixels. Stand tilts but doesn’t rotate.', pickup: 'Pickup near Decatur station.' },
  { id: 'l-calc', title: 'Calculus textbook (used in first-year math)', price: 25, category: 'books', condition: 'Fair', status: 'available', seller: 'Wei', campus: 'Georgia Tech', verified: false, area: 'Georgia Tech', postedDaysAgo: 6,
    description: 'Some highlighting in early chapters. Check your course page for the edition you need before buying.', pickup: 'Meet at the library entrance.' },
  { id: 'l-fridge', title: 'Mini fridge', price: 50, category: 'kitchen', condition: 'Good', status: 'available', seller: 'Daniel', campus: 'Georgia State', verified: true, area: 'Downtown', postedDaysAgo: 5,
    description: 'Fits under a desk. Cleaned and defrosted. Quiet enough for a bedroom.', pickup: 'Pickup downtown; you’ll need a car.' },
  { id: 'l-coat', title: 'Winter coat, size M', price: 30, category: 'clothing', condition: 'Like new', status: 'available', seller: 'Lucía', campus: 'Emory', verified: true, area: 'Decatur', postedDaysAgo: 8,
    description: 'Warm padded coat with a hood. Atlanta winters are short, but you’ll want it in January.', pickup: 'Meet on Decatur Square.' },
  { id: 'l-boxes', title: 'Moving boxes and tape', price: 0, category: 'furniture', condition: 'Used', status: 'available', seller: 'Omar', campus: 'Georgia State', verified: true, area: 'Downtown', postedDaysAgo: 1,
    description: 'About 15 flat boxes in different sizes and half a roll of tape. Free to anyone moving in.', pickup: 'Pickup from my building lobby downtown.' },
  { id: 'l-sublease', title: 'Room in a shared house, Spring term', price: 850, per: 'month', category: 'housing', condition: 'Furnished', status: 'available', seller: 'Ananya', campus: 'Georgia Tech', verified: true, area: 'Home Park', postedDaysAgo: 2,
    description: 'Private bedroom, shared kitchen and bathroom with two students. Utilities split. January to May.', pickup: 'Video call or in-person viewing first. Never pay a deposit before you’ve seen the room and signed something.' },
  { id: 'l-lamp', title: 'Desk lamp, warm light', price: 10, category: 'furniture', condition: 'Good', status: 'sold', seller: 'Kofi', campus: 'Georgia Tech', verified: true, area: 'Midtown', postedDaysAgo: 9,
    description: 'Adjustable arm, LED bulb included.', pickup: 'Sold. Kept here so you can see what things go for.' },
];
