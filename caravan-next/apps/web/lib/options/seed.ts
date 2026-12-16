import type { MarketplaceOption, OptionCategory } from './types';

/** Switcher order. Categories without listings are hidden, so new ones (taxes, essentials) appear as soon as data exists. */
export const CATEGORIES: OptionCategory[] = [
  { id: 'housing', label: 'Housing', unit: 'rent' },
  { id: 'banking', label: 'Banking', unit: 'fees' },
  { id: 'phone', label: 'Phone Plans', unit: 'plan' },
  { id: 'insurance', label: 'Insurance', unit: 'premium' },
  { id: 'transit', label: 'Transit', unit: 'pass' },
  { id: 'taxes', label: 'Taxes', unit: 'fee' },
  { id: 'essentials', label: 'Essentials', unit: 'cost' },
];

type Seed = Omit<MarketplaceOption, 'sample'>;
const r = (text: string, major: string, home_country: string, term: string) => ({ text, major, home_country, term });

/**
 * Invented providers for the preview (Dec 16, 2026). Every name starts with "Sample" so none can be mistaken for a real
 * company, and every figure and review is made up. Real listings replace these through optionsRepo.
 */
const SEED: Seed[] = [
  // Housing
  { id: 'h1', category: 'housing', provider: 'Sample Commons Residence', summary: 'Furnished room in a student building, 12-month lease',
    cost: { upfront: 250, monthly: 1180, deposit: 500, fees: [{ label: 'Application fee', amount: 50, recurring: false }, { label: 'Utilities bundle', amount: 60, recurring: true }] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'optional', visa_notes: 'Accepts I-20 in place of a US credit check; a guarantor waives the larger deposit.' },
    documents: ['passport', 'i20', 'admission'], reviews: { rating: 4.3, count: 86, highlights: [r('Signed the lease from Mumbai before my visa interview. Move-in was smooth.', 'MS CS', 'India', 'Fall ’25')] },
    tags: ['no-ssn', 'student-friendly'], disclosure: { relationship: 'partner', note: 'Pays Caravan a flat listing fee. Ranked the same as everyone else.' } },
  { id: 'h2', category: 'housing', provider: 'Sample Shared House', summary: 'Room in a 4-bed house, 15 min by bus, month-to-month',
    cost: { upfront: 0, monthly: 820, deposit: 820, fees: [{ label: 'Utilities (split)', amount: 70, recurring: true }] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Landlord asks for 3 months of bank statements instead of credit history.' },
    documents: ['passport', 'enrollment', 'bank-statement'], reviews: { rating: 4.0, count: 31, highlights: [r('Cheapest I found. Ask for the bus schedule before you sign.', 'BS ECE', 'Vietnam', 'Spring ’26')] },
    tags: ['no-ssn', 'no-guarantor', 'no-credit-check'], disclosure: { relationship: 'none' } },
  { id: 'h3', category: 'housing', provider: 'Sample Studio Lofts', summary: 'Private studio near campus, 12-month lease',
    cost: { upfront: 100, monthly: 1650, deposit: 1650, fees: [{ label: 'Amenity fee', amount: 45, recurring: true }, { label: 'Admin fee', amount: 200, recurring: false }] },
    eligibility: { ssn: 'required', credit_history: true, guarantor: 'required', visa_notes: 'Needs a US guarantor or a third-party guarantor service when there is no SSN.' },
    documents: ['passport', 'visa', 'ssn', 'address'], reviews: { rating: 3.6, count: 54, highlights: [r('Nice place, but the guarantor rule cost me an extra month of rent.', 'MBA', 'Nigeria', 'Fall ’25')] },
    tags: [], disclosure: { relationship: 'none' } },
  { id: 'h4', category: 'housing', provider: 'Sample Homestay Network', summary: 'Room with a local family, meals included',
    cost: { upfront: 150, monthly: 1050, deposit: null, fees: [{ label: 'Placement fee', amount: 150, recurring: false }] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Open to F-1 and J-1 students; minimum stay of one semester.' },
    documents: ['passport', 'i20', 'ds2019'], reviews: { rating: 4.6, count: 22, highlights: [r('Great first semester while I learned the city. Dinner every night helped.', 'MS Data Science', 'Brazil', 'Fall ’25')] },
    tags: ['no-ssn', 'no-guarantor', 'student-friendly', 'no-deposit'], disclosure: { relationship: 'none' } },

  // Banking
  { id: 'b1', category: 'banking', provider: 'Sample Credit Union', summary: 'Student checking with a debit card, open in person',
    cost: { upfront: 5, monthly: 0, deposit: null, fees: [{ label: 'Membership share (refundable)', amount: 5, recurring: false }, { label: 'International wire in', amount: 10, recurring: false }] },
    eligibility: { ssn: 'itin-ok', credit_history: false, guarantor: 'none', visa_notes: 'Opens with a passport and I-20; SSN can be added later.' },
    documents: ['passport', 'i20', 'address'], reviews: { rating: 4.4, count: 140, highlights: [r('Opened in 20 minutes with my passport and I-20. No SSN asked.', 'PhD EECS', 'South Korea', 'Fall ’24')] },
    tags: ['no-ssn', 'student-friendly', 'no-credit-check'], disclosure: { relationship: 'none' } },
  { id: 'b2', category: 'banking', provider: 'Sample Digital Bank', summary: 'App-only account, open before you arrive',
    cost: { upfront: 0, monthly: 0, deposit: null, fees: [{ label: 'Foreign card top-up', amount: 3, recurring: false }] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Can be opened from abroad with a US address on the I-20.' },
    documents: ['passport', 'i20'], reviews: { rating: 4.1, count: 210, highlights: [r('Had a card waiting when I landed. Customer support is chat only.', 'MS Robotics', 'Japan', 'Fall ’25')] },
    tags: ['no-ssn', 'no-deposit', 'student-friendly', 'no-credit-check'], disclosure: { relationship: 'sponsored', note: 'Paid to appear in this list. Order is still by cost.' } },
  { id: 'b3', category: 'banking', provider: 'Sample National Bank', summary: 'Big-branch checking, fee waived with a direct deposit',
    cost: { upfront: 0, monthly: 12, deposit: null, fees: [{ label: 'Monthly fee (waived with $500 deposits)', amount: 12, recurring: true }, { label: 'Out-of-network ATM', amount: 3, recurring: false }] },
    eligibility: { ssn: 'itin-ok', credit_history: false, guarantor: 'none', visa_notes: 'Branch staff may ask for an SSN; ask for the non-resident account form.' },
    documents: ['passport', 'visa', 'i20', 'address'], reviews: { rating: 3.8, count: 175, highlights: [r('Branches everywhere, but the monthly fee hit me before my TA pay started.', 'MS Industrial Eng.', 'Mexico', 'Fall ’24')] },
    tags: ['student-friendly'], disclosure: { relationship: 'none' } },

  // Phone plans
  { id: 'p1', category: 'phone', provider: 'Sample Prepaid Mobile', summary: '5 GB data, unlimited talk and text, eSIM',
    cost: { upfront: 0, monthly: 20, deposit: null, fees: [] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Prepaid: works with any foreign card. Activate before the flight.' },
    documents: ['passport'], reviews: { rating: 4.2, count: 320, highlights: [r('Activated the eSIM at the gate in Doha. Had a number when I landed.', 'MPA', 'Germany', 'Fall ’25')] },
    tags: ['no-ssn', 'no-deposit', 'student-friendly', 'no-credit-check'], disclosure: { relationship: 'none' } },
  { id: 'p2', category: 'phone', provider: 'Sample Unlimited', summary: 'Unlimited data, 10 GB hotspot, 1-year contract',
    cost: { upfront: 35, monthly: 55, deposit: 200, fees: [{ label: 'Activation', amount: 35, recurring: false }] },
    eligibility: { ssn: 'required', credit_history: true, guarantor: 'none', visa_notes: 'Without an SSN they ask for the $200 deposit, refunded after 12 months.' },
    documents: ['passport', 'ssn', 'address'], reviews: { rating: 3.5, count: 98, highlights: [r('Coverage is great; the deposit surprise was not.', 'MS Business Analytics', 'Jordan', 'Spring ’26')] },
    tags: [], disclosure: { relationship: 'partner', note: 'Caravan gets a referral fee if you sign up. Ranked the same as everyone else.' } },
  { id: 'p3', category: 'phone', provider: 'Sample Family Line', summary: 'Join a shared plan with up to 5 friends',
    cost: { upfront: 0, monthly: 30, deposit: null, fees: [] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'The plan owner needs a US account; members don’t.' },
    documents: ['passport'], reviews: { rating: 4.0, count: 64, highlights: [r('Split with roommates. Cheap, but you depend on whoever owns the plan.', 'MS CS', 'India', 'Fall ’25')] },
    tags: ['no-ssn', 'no-deposit', 'no-credit-check'], disclosure: { relationship: 'none' } },

  // Insurance
  { id: 'i1', category: 'insurance', provider: 'Sample University Plan', summary: 'School-sponsored health plan, billed per semester',
    cost: { upfront: null, monthly: 230, deposit: null, fees: [{ label: 'Deductible', amount: 250, recurring: false }] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Meets most schools’ F-1/J-1 insurance requirement by default.' },
    documents: ['i20', 'enrollment'], reviews: { rating: 4.1, count: 260, highlights: [r('Pricey, but the campus clinic visits were free.', 'PhD Chemistry', 'Nigeria', 'Fall ’24')] },
    tags: ['no-ssn', 'student-friendly', 'no-credit-check'], disclosure: { relationship: 'none' } },
  { id: 'i2', category: 'insurance', provider: 'Sample Student Health', summary: 'International student plan, waiver-eligible at many schools',
    cost: { upfront: 0, monthly: 120, deposit: null, fees: [{ label: 'Deductible', amount: 500, recurring: false }] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Check your school’s waiver rules before you buy; J-1 minimums differ.' },
    documents: ['passport', 'i20', 'ds2019'], reviews: { rating: 3.9, count: 118, highlights: [r('Half the price of my school’s plan, but the waiver form took two tries.', 'MS Data Science', 'Brazil', 'Fall ’25')] },
    tags: ['no-ssn', 'no-deposit', 'student-friendly', 'no-credit-check'], disclosure: { relationship: 'sponsored', note: 'Paid to appear in this list. Order is still by cost.' } },
  { id: 'i3', category: 'insurance', provider: 'Sample Renters Cover', summary: 'Renters insurance for your belongings',
    cost: { upfront: 0, monthly: 12, deposit: null, fees: [] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Many leases require it; covers theft and water damage.' },
    documents: ['passport', 'address'], reviews: { rating: 4.5, count: 40, highlights: [r('My laptop was stolen in week 6. Paid out in 10 days.', 'BS ECE', 'Vietnam', 'Spring ’26')] },
    tags: ['no-ssn', 'no-deposit', 'no-credit-check'], disclosure: { relationship: 'none' } },

  // Transit (shows the category list growing)
  { id: 't1', category: 'transit', provider: 'Sample Student Transit Pass', summary: 'Unlimited bus and train, discounted for students',
    cost: { upfront: 10, monthly: 45, deposit: null, fees: [{ label: 'Card fee', amount: 10, recurring: false }] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Needs a current student ID; renew each semester.' },
    documents: ['enrollment'], reviews: { rating: 4.3, count: 75, highlights: [r('Paid for itself in two weeks.', 'MS CS', 'India', 'Fall ’25')] },
    tags: ['no-ssn', 'student-friendly', 'no-credit-check'], disclosure: { relationship: 'none' } },
  { id: 't2', category: 'transit', provider: 'Sample Bike Share', summary: 'Annual membership, 45-minute rides',
    cost: { upfront: 0, monthly: 9, deposit: null, fees: [{ label: 'Over 45 min, per 15 min', amount: 3, recurring: false }] },
    eligibility: { ssn: 'not-required', credit_history: false, guarantor: 'none', visa_notes: 'Any card works; student rate needs a .edu email.' },
    documents: [], reviews: { rating: 4.0, count: 28, highlights: [r('Great in fall, useless in February.', 'MPA', 'Germany', 'Fall ’25')] },
    tags: ['no-ssn', 'no-deposit', 'no-credit-check'], disclosure: { relationship: 'none' } },
];

export const SAMPLE_OPTIONS: MarketplaceOption[] = SEED.map(o => ({ ...o, sample: true }));
