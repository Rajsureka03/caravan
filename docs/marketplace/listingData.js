/**
 * Caravan Marketplace: shared data + helpers for MarketplaceGrid.jsx and ListingDetailModal.jsx (Nov 11, 2026).
 *
 * Listing shape
 *   { id, title, price (USD, 0 = free), category, campus, condition: "New"|"Like New"|"Good"|"Fair",
 *     images: [url, ...] (first one is the cover), description, payments: ["venmo"|"zelle"|"card"],
 *     venmo?, zelle? (shown only after the safety notice), logistics: [string],
 *     seller: { id, firstName, school, verified } }
 *
 * Photos: real photos of real items (Unsplash licence) used as placeholders. Replace with sellers' uploads.
 * In the Caravan app the same eight photos are self-hosted under market-samples/.
 */

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const formatPrice = (price) => (price <= 0 ? "Free" : money.format(price));

/** Payment pills: the brand colour sits in the dot, tint and border; the label stays high-contrast. */
export const PAY_META = {
  venmo: { label: "Venmo", dot: "bg-[#008CFF]", pill: "border-[#008CFF]/40 bg-[#008CFF]/10" },
  zelle: { label: "Zelle", dot: "bg-[#7414CA]", pill: "border-[#7414CA]/50 bg-[#7414CA]/15" },
  card: { label: "Card · Stripe", dot: "bg-[#635BFF]", pill: "border-[#635BFF]/40 bg-[#635BFF]/15" },
};

/**
 * The price pill's one and only look. No prop or state is ever combined with it, so hovering, clicking or selecting
 * a card cannot change its background or text colour.
 */
export const PRICE_PILL = "rounded-full border border-white/10 bg-slate-900/90 px-3 py-1 text-sm font-bold tabular-nums text-white";

const photo = (id) => `https://images.unsplash.com/photo-${id}?w=900&h=900&fit=crop&q=70`;

export const SAMPLE_LISTINGS = [
  { id: "l1", title: "White desk + grey office chair, moving out", price: 60, category: "Furniture", campus: "Georgia Tech", condition: "Good",
    images: [photo("1518455027359-f3f8164ba6bd")], description: "IKEA trestle desk (120 × 60 cm) and a height-adjustable chair. Small scuff on one leg, otherwise solid. One flight of stairs to carry it down.",
    payments: ["venmo", "zelle"], venmo: "@arjun-k", zelle: "arjun.k@gatech.edu", logistics: ["Dorm pickup", "Leaving Dec 15"], seller: { id: "s1", firstName: "Arjun", school: "Georgia Tech", verified: true } },
  { id: "l2", title: "Grey floor lamp, adjustable head", price: 15, category: "Lighting", campus: "Emory University", condition: "Like New",
    images: [photo("1507473885765-e6ed057f782c")], description: "Bought in August, bulb included. Perfect for a dark dorm corner.",
    payments: ["venmo"], venmo: "@mei-lin", logistics: ["Campus meetup"], seller: { id: "s2", firstName: "Mei", school: "Emory University", verified: true } },
  { id: "l3", title: "Reading bundle: 4 paperbacks", price: 12, category: "Books", campus: "Georgia State University", condition: "Good",
    images: [photo("1544947950-fa07a98d237f")], description: "Four paperbacks, light pencil notes in one. Happy to hand over at the library.",
    payments: ["zelle"], zelle: "(404) 555-0144", logistics: ["Library handoff"], seller: { id: "s3", firstName: "Sara", school: "Georgia State University", verified: true } },
  { id: "l4", title: "Yellow accent armchair, very comfy", price: 85, category: "Furniture", campus: "Georgia Tech", condition: "Like New",
    images: [photo("1586023492125-27b2c045efd7")], description: "Velvet armchair, no stains, from a smoke-free apartment. Fits in a hatchback with the seats down.",
    payments: ["venmo", "zelle", "card"], venmo: "@diego-r", zelle: "diego.r@gatech.edu", logistics: ["Need a car"], seller: { id: "s4", firstName: "Diego", school: "Georgia Tech", verified: true } },
  { id: "l5", title: "Winter jacket bundle (size M)", price: 40, category: "Clothing", campus: "Emory University", condition: "Good",
    images: [photo("1495121605193-b116b5b9c5fe")], description: "Two jackets and a denim layer, size M. Try them on before you pay.",
    payments: ["venmo"], venmo: "@noor-a", logistics: ["Dorm pickup", "Try on first"], seller: { id: "s5", firstName: "Noor", school: "Emory University", verified: true } },
  { id: "l6", title: "Mint retro fridge, works perfectly", price: 120, category: "Appliances", campus: "Georgia Tech", condition: "Fair",
    images: [photo("1571175443880-49e1d25b2bc5")], description: "Full-size retro fridge, cold and quiet. A few marks on the door. Two people needed to move it.",
    payments: ["zelle", "card"], zelle: "kofi.m@gatech.edu", logistics: ["Need a car", "Leaving Dec 12"], seller: { id: "s6", firstName: "Kofi", school: "Georgia Tech", verified: true } },
  { id: "l7", title: "Blender, smoothies only", price: 0, category: "Kitchen", campus: "Georgia State University", condition: "Good",
    images: [photo("1585515320310-259814833e62")], description: "Free to a student. Works fine; I'm flying home and can't take it.",
    payments: [], logistics: ["Dorm pickup", "Free to a student"], seller: { id: "s7", firstName: "Lena", school: "Georgia State University", verified: true } },
  { id: "l8", title: "Green velvet 3-seat sofa", price: 150, category: "Furniture", campus: "Georgia Tech", condition: "Like New",
    images: [photo("1555041469-a586c61ea9bc")], description: "Two years old, no pets. Legs unscrew for moving. Pickup from an off-campus apartment near Home Park.",
    payments: ["venmo", "zelle"], venmo: "@sam-o", zelle: "sam.o@gatech.edu", logistics: ["Need a car", "Pickup by Dec 18", "Off-campus apt"], seller: { id: "s8", firstName: "Sam", school: "Georgia Tech", verified: true } },
];
