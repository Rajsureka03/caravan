/**
 * Peer guidance for the Ask drawer: plain-language, general information for students arriving from abroad.
 * Never legal, immigration, tax or financial advice. Visa and status questions always point to the school's
 * international student office (DSO), because only they can answer for a student's own case.
 */
export interface Guide {
  id: string; title: string; keywords: string[]; summary: string; steps: string[];
  related?: { label: string; href: string }[];
}

export const GUIDE_DISCLAIMER = 'Peer guidance from Caravan, not legal, immigration or financial advice.';
export const DSO_NOTE = 'For anything about your visa or status, ask your school’s international student office (your DSO). They can answer for your own case.';

export const GUIDES: Guide[] = [
  { id: 'housing', title: 'Finding housing near campus', keywords: ['housing', 'apartment', 'room', 'rent', 'roommate', 'sublease', 'lease', 'live', 'flat', 'dorm'],
    summary: 'Most students start with campus housing, a shared house or a sublease. Decide your budget and how far you’re happy to travel before you look.',
    steps: [
      'Check your school’s housing office first: some hold places for new international students.',
      'Compare neighborhoods by travel time to campus, not just rent. Home Park and Midtown are close to Georgia Tech.',
      'View the room (in person or on a video call) before paying anything. Never wire a deposit to someone you haven’t met.',
      'Read the lease for the dates, who pays utilities and what happens if you leave early.',
    ],
    related: [{ label: 'Neighborhoods on the map', href: '/chat/?kind=neighborhood#discover' }, { label: 'Rooms in Market', href: '/chat/?m_category=housing#market' }] },
  { id: 'banking', title: 'Bank accounts and credit basics', keywords: ['bank', 'banking', 'account', 'credit', 'card', 'money', 'debit', 'score', 'cash', 'pay'],
    summary: 'A checking account and a debit card cover most daily needs. A credit history in the US starts from zero, so it takes time to build.',
    steps: [
      'Ask the bank which documents it needs to open an account. Many accept your passport and school documents.',
      'Look for student accounts without a monthly fee.',
      'If you want to build credit, a secured card or a student card used lightly and paid in full each month is a common start.',
      'Never share your card number, PIN or online banking password in a message, including here.',
    ] },
  { id: 'transit', title: 'Getting around without a car', keywords: ['transit', 'marta', 'bus', 'train', 'metro', 'subway', 'commute', 'travel', 'get around', 'breeze', 'bike', 'car', 'uber'],
    summary: 'MARTA trains and buses connect the main campuses and the airport. Many students mix MARTA, campus buses, bikes and walking.',
    steps: [
      'Get a Breeze card at any MARTA station, or use the Breeze mobile app, to pay fares.',
      'Ask your school whether it offers a discounted or free transit pass.',
      'Your campus probably runs free shuttles between buildings and nearby stations.',
      'Five Points is where every rail line meets, so it’s the place to change trains.',
    ],
    related: [{ label: 'Stations on the map', href: '/chat/?kind=transit#discover' }, { label: 'Bikes in Market', href: '/chat/?m_category=bikes#market' }] },
  { id: 'arrival', title: 'Your first week', keywords: ['arrive', 'arrival', 'first week', 'checklist', 'new', 'landing', 'airport', 'start', 'orientation', 'settle'],
    summary: 'The first week is mostly small errands. Doing them in order saves trips.',
    steps: [
      'Tell your international student office you’ve arrived and ask what check-in involves.',
      'Get a phone plan so banks, landlords and classmates can reach you.',
      'Open a bank account, then get a transit card.',
      'Find your nearest grocery store and pharmacy, and save 911 and your campus police number.',
    ],
    related: [{ label: 'Arrival checklist', href: '/chat/#arrival' }] },
  { id: 'phone', title: 'Getting a US phone number', keywords: ['phone', 'sim', 'esim', 'mobile', 'cell', 'number', 'carrier', 'plan', 'data'],
    summary: 'A prepaid plan is the quickest start: it usually needs no US credit history and you can switch later.',
    steps: [
      'Check that your phone is unlocked and supports US networks (or eSIM).',
      'Compare prepaid plans by data and price; many offer a month at a time.',
      'Keep your home number for banking codes if you need them, on a second SIM or eSIM.',
    ] },
  { id: 'food', title: 'Food and groceries from home', keywords: ['food', 'grocery', 'groceries', 'halal', 'vegetarian', 'vegan', 'spices', 'cook', 'restaurant', 'eat', 'rice'],
    summary: 'International supermarkets carry spices, rice in bulk and snacks from home. In Atlanta many are along Buford Highway.',
    steps: [
      'Ask classmates from your country where they shop: it’s the fastest way to find the good stores.',
      'Bulk rice, lentils and spices are usually cheaper at international stores than at big chains.',
      'Food halls like Ponce City Market are good for trying many cuisines at once.',
    ],
    related: [{ label: 'Food spots on the map', href: '/chat/?kind=food#discover' }] },
  { id: 'visa', title: 'Visa, status and work questions', keywords: ['visa', 'opt', 'cpt', 'h1b', 'h-1b', 'f-1', 'f1', 'i-20', 'status', 'work permit', 'sevis', 'immigration', 'stem'],
    summary: 'These depend on your own case, so Caravan won’t guess. Your school’s international student office is the right place to ask.',
    steps: [
      'Write down your question and the dates involved before you contact them.',
      'Use your school email so they can find your record.',
      'Peers can share what the process felt like, but your DSO decides what applies to you.',
    ],
    related: [{ label: 'Questions in the feed', href: '/chat/?f_topics=immigration#feed' }] },
];

export const SUGGESTED_PROMPTS = [
  'How do I find housing near campus?',
  'Bank account and credit basics',
  'Getting around without a car',
  'What should I do in my first week?',
  'Getting a US phone number',
  'Where can I buy groceries from home?',
];

export interface ChecklistItem { id: string; title: string; detail: string }
export const ARRIVAL_CHECKLIST: ChecklistItem[] = [
  { id: 'office', title: 'Check in with your international student office', detail: 'Ask what check-in involves and when orientation is.' },
  { id: 'phone', title: 'Get a US phone plan', detail: 'Prepaid is fine to start and usually needs no credit history.' },
  { id: 'bank', title: 'Open a bank account', detail: 'Ask the bank which documents to bring before you go.' },
  { id: 'transit', title: 'Get a Breeze card for MARTA', detail: 'Sold at stations, or use the Breeze app.' },
  { id: 'grocery', title: 'Find a grocery store and pharmacy', detail: 'Pick the nearest ones to where you live.' },
  { id: 'emergency', title: 'Save emergency numbers', detail: '911, plus your campus police and health center.' },
  { id: 'insurance', title: 'Learn how your health insurance works', detail: 'Your school can explain the plan and where to go when you’re sick.' },
];

/** Best guide for a question: keyword hits, longer keywords count more. */
export function matchGuide(q: string): Guide | null {
  const t = ' ' + q.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ') + ' ';
  let best: Guide | null = null, top = 0;
  for (const g of GUIDES) {
    // Whole word or phrase, with an optional plural ending: "opt" never matches "options".
    const s = g.keywords.reduce((n, k) => n + (t.includes(` ${k} `) || t.includes(` ${k}s `) || t.includes(` ${k}es `) ? 1 + k.length / 10 : 0), 0);
    if (s > top) { top = s; best = g; }
  }
  return best;
}
