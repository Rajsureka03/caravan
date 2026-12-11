/* Venue card model (Pass 284, Dec 10, 2026, Raj): Google Places (New) + Tripadvisor Content API -> one VenueCardData.
 * Pure functions, no network: the route (venues.ts) fetches, this file normalizes. Both sources are optional; a card
 * with only one source (or neither, if the route found nothing) still renders. Required attribution travels with the
 * data: Google review authors + "Google" label + Maps link; Tripadvisor's rating image, review links and "Tripadvisor"
 * label + location link. Nothing here is stored. */
export type Source = 'google' | 'tripadvisor';
export type DishTag = 'Mains' | 'Shareables' | 'Drinks' | 'Desserts' | 'Coffee' | 'Dish';   // short: they sit on a small photo
export type DishMediaItem = { src: string; source: Source; tag: DishTag; alt: string; credit: string; creditUrl: string | null };
export type ReviewSnippet = { text: string; author: string; authorUrl: string | null; rating: number | null; when: string | null; url: string | null };
export type SourceReviewSummary = { source: Source; label: 'Google' | 'Tripadvisor'; rating: number | null; count: number | null; url: string | null;
  ratingImage: string | null; snippets: ReviewSnippet[] };
export type VenueCardData = { key: string; googleId: string | null; taId: string | null; name: string; vibe: string | null; price: string | null;
  area: string | null; address: string | null; lat: number | null; lng: number | null; mapsUrl: string | null;
  dishes: DishMediaItem[]; reviews: SourceReviewSummary[]; serves: string[];
  /** Pass 308: Google's live opening state, fetched with this request (never cached). null when Google has no hours. */
  hours: VenueHours | null };
export type VenueHours = { status: 'open' | 'closed' | 'temp_closed' | 'perm_closed'; nextChange: string | null };

// ---- raw shapes (only the fields we ask for) ----
export type GPlace = { id?: string; displayName?: { text?: string }; formattedAddress?: string; location?: { latitude?: number; longitude?: number };
  primaryTypeDisplayName?: { text?: string }; googleMapsUri?: string; rating?: number; userRatingCount?: number; priceLevel?: string;
  addressComponents?: { longText?: string; types?: string[] }[];
  reviews?: { rating?: number; text?: { text?: string }; originalText?: { text?: string }; relativePublishTimeDescription?: string; googleMapsUri?: string;
    authorAttribution?: { displayName?: string; uri?: string } }[];
  photos?: { name?: string; authorAttributions?: { displayName?: string; uri?: string }[] }[];
  servesVegetarianFood?: boolean; servesCocktails?: boolean; servesBeer?: boolean; servesWine?: boolean; servesDessert?: boolean; servesCoffee?: boolean;
  businessStatus?: string; currentOpeningHours?: { openNow?: boolean; nextOpenTime?: string; nextCloseTime?: string } };

/** Open / closed from Google's live fields. Closed-for-good and temporarily-closed win over the hours. */
export function venueHours(g: GPlace | null): VenueHours | null {
  if (!g) return null;
  if (g.businessStatus === 'CLOSED_PERMANENTLY') return { status: 'perm_closed', nextChange: null };
  if (g.businessStatus === 'CLOSED_TEMPORARILY') return { status: 'temp_closed', nextChange: null };
  const h = g.currentOpeningHours; if (!h || typeof h.openNow !== 'boolean') return null;
  const t = h.openNow ? h.nextCloseTime : h.nextOpenTime;
  return { status: h.openNow ? 'open' : 'closed', nextChange: t && !isNaN(Date.parse(t)) ? new Date(t).toISOString() : null };
}
export type TaDetails = { location_id?: string; name?: string; rating?: string | number; num_reviews?: string | number; rating_image_url?: string; web_url?: string;
  price_level?: string; cuisine?: { localized_name?: string }[]; address_obj?: { address_string?: string }; latitude?: string; longitude?: string; neighborhood_info?: { name?: string }[] };
export type TaReview = { text?: string; title?: string; rating?: number; published_date?: string; url?: string; user?: { username?: string } };
export type TaPhoto = { caption?: string; images?: { medium?: { url?: string }; large?: { url?: string }; original?: { url?: string } }; user?: { username?: string } };
/** a photo the route checked: index into the source's photo list + the tag from the image classifier */
export type DishPick = { source: Source; index: number; tag: DishTag };

const PRICE: Record<string, string> = { PRICE_LEVEL_FREE: 'Free', PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$', PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$' };
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
/** A review cut to about 160 characters at a sentence end, with contact details removed. */
export function snippet(s: unknown, max = 160): string {
  let t = clean(s).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '').replace(/\bhttps?:\/\/\S+/gi, '').replace(/(?:\+?\d[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return i > 60 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, '') + '…';
}
/** Pick review snippets: in the source's own order, long enough to say something, at most 3. */
const pickSnips = (L: ReviewSnippet[]) => L.filter(r => r.text.length >= 40).slice(0, 3);

export function normalizeVenueSources(key: string, g: GPlace | null, ta: { details: TaDetails | null; reviews: TaReview[]; photos: TaPhoto[] } | null,
  o: { picks?: DishPick[]; photoUrl: (googlePhotoName: string, w: number) => string }): VenueCardData {
  const gName = clean(g?.displayName?.text), taName = clean(ta?.details?.name);
  const reviews: SourceReviewSummary[] = [];
  if (g && (g.rating != null || g.reviews?.length)) reviews.push({ source: 'google', label: 'Google', rating: num(g.rating), count: num(g.userRatingCount), url: g.googleMapsUri || null, ratingImage: null,
    snippets: pickSnips((g.reviews || []).map(r => ({ text: snippet(r.text?.text || r.originalText?.text), author: clean(r.authorAttribution?.displayName) || 'A Google user',
      authorUrl: r.authorAttribution?.uri || null, rating: num(r.rating), when: r.relativePublishTimeDescription || null, url: r.googleMapsUri || null }))) });
  const d = ta?.details;
  if (d && (d.rating != null || ta!.reviews.length)) reviews.push({ source: 'tripadvisor', label: 'Tripadvisor', rating: num(d.rating), count: num(d.num_reviews), url: d.web_url || null,
    ratingImage: d.rating_image_url || null, snippets: pickSnips(ta!.reviews.map(r => ({ text: snippet(r.text || r.title), author: clean(r.user?.username) || 'A Tripadvisor member',
      authorUrl: null, rating: num(r.rating), when: r.published_date ? r.published_date.slice(0, 10) : null, url: r.url || null }))) });

  // dish strip: classified picks first (one per tag before repeating a tag), at most 3
  const dishes: DishMediaItem[] = [], picks = (o.picks || []).slice();
  const ordered: DishPick[] = []; const seenTag = new Set<string>();
  for (const p of picks) if (!seenTag.has(p.tag)) { seenTag.add(p.tag); ordered.push(p); }
  for (const p of picks) if (!ordered.includes(p)) ordered.push(p);
  const name = gName || taName;
  for (const p of ordered) {
    if (dishes.length >= 3) break;
    if (p.source === 'google') { const ph = g?.photos?.[p.index]; if (!ph?.name) continue; const a = ph.authorAttributions?.[0];
      dishes.push({ src: o.photoUrl(ph.name, 480), source: 'google', tag: p.tag, alt: `${p.tag === 'Dish' ? 'A dish' : p.tag} at ${name}`, credit: clean(a?.displayName) || 'Google user', creditUrl: a?.uri || null }); }
    else { const ph = ta?.photos?.[p.index], u = ph?.images?.medium?.url || ph?.images?.large?.url; if (!u) continue;
      dishes.push({ src: u, source: 'tripadvisor', tag: p.tag, alt: clean(ph?.caption) || `${p.tag === 'Dish' ? 'A dish' : p.tag} at ${name}`, credit: clean(ph?.user?.username) || 'Tripadvisor member', creditUrl: d?.web_url || null }); }
  }
  const comp = (t: string) => g?.addressComponents?.find(c => c.types?.includes(t))?.longText || null;
  const serves = [g?.servesVegetarianFood && 'Vegetarian', g?.servesCocktails && 'Cocktails', g?.servesBeer && 'Beer', g?.servesWine && 'Wine', g?.servesDessert && 'Dessert', g?.servesCoffee && 'Coffee'].filter(Boolean) as string[];
  const taCuisine = (d?.cuisine || []).map(c => clean(c.localized_name)).filter(Boolean).slice(0, 2).join(' · ');
  return { key, googleId: g?.id || null, taId: d?.location_id ? String(d.location_id) : null, name: name || '',
    vibe: clean(g?.primaryTypeDisplayName?.text) || taCuisine || null,
    price: (g?.priceLevel && PRICE[g.priceLevel]) || (d?.price_level ? clean(d.price_level).replace(/\s+/g, '') : null),
    area: comp('neighborhood') || comp('sublocality') || clean(d?.neighborhood_info?.[0]?.name) || null,
    address: clean(g?.formattedAddress) || clean(d?.address_obj?.address_string) || null,
    lat: num(g?.location?.latitude) ?? num(d?.latitude), lng: num(g?.location?.longitude) ?? num(d?.longitude), mapsUrl: g?.googleMapsUri || null,
    dishes, reviews, serves, hours: venueHours(g) };
}

// ---- image classifier labels (ImageNet, @cf/microsoft/resnet-50) -> dish tags ----
const L_DRINK = ['espresso', 'eggnog', 'red wine', 'beer glass', 'cocktail shaker', 'wine bottle', 'beer bottle', 'goblet', 'pop bottle', 'cup'];
const L_COFFEE = ['espresso', 'cup', 'coffee mug', 'coffeepot', 'teapot'];
const L_DESSERT = ['ice cream', 'ice lolly', 'trifle', 'chocolate sauce', 'custard apple'];
const L_SHARE = ['guacamole', 'pretzel', 'bagel', 'dough', 'mashed potato', 'french loaf', 'head cabbage', 'broccoli', 'cucumber', 'bell pepper', 'mushroom'];
const L_MAIN = ['pizza', 'cheeseburger', 'hotdog', 'hot dog', 'burrito', 'carbonara', 'meat loaf', 'potpie', 'hot pot', 'consomme', 'plate', 'spaghetti squash', 'butternut squash', 'acorn squash', 'soup bowl', 'wok', 'frying pan'];
const has = (L: string[], lab: string) => lab.split(/,\s*/).some(x => L.includes(x.trim()));
/** Classifier output -> a dish tag, or null when it doesn't look like food or drink. Coffee vs drinks follows the venue kind. */
export function tagFromLabels(out: { label?: string; score?: number }[], kind: 'food' | 'night' = 'food'): DishTag | null {
  for (const x of (out || []).slice(0, 3)) {
    const lab = String(x.label || '').toLowerCase(); if (Number(x.score || 0) < 0.08) continue;
    if (has(L_DESSERT, lab)) return 'Desserts';
    if (kind === 'food' && has(L_COFFEE, lab)) return 'Coffee';
    if (has(L_DRINK, lab)) return 'Drinks';
    if (has(L_SHARE, lab)) return 'Shareables';
    if (has(L_MAIN, lab)) return 'Mains';
  }
  return null;
}
/** Tripadvisor captions as a hint when the classifier is unavailable. */
export function tagFromCaption(c: string): DishTag | null {
  const t = String(c || '').toLowerCase();
  if (/cocktail|margarita|martini|wine|beer|drink|mocktail|sake|soju/.test(t)) return 'Drinks';
  if (/dessert|cake|ice cream|gelato|tiramisu|churro|pastry|baklava/.test(t)) return 'Desserts';
  if (/coffee|latte|espresso|boba|tea\b|matcha/.test(t)) return 'Coffee';
  if (/appetizer|starter|tapas|small plate|share|dumpling|wings|nachos|fries|samosa/.test(t)) return 'Shareables';
  if (/entree|main|burger|pizza|pasta|steak|curry|biryani|taco|ramen|noodle|rice|bowl|sushi|chicken|fish/.test(t)) return 'Mains';
  return null;
}
