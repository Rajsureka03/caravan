/**
 * Options (Dec 16, 2026): one comparison schema for every newcomer service a student has to pick (housing, banking, phone
 * plans, insurance, and more later). Every listing carries the same four dimensions, so students compare like with like:
 * Cost & fees, International student eligibility, Documents required, Verified student reviews. Shaped for an API later:
 *
 *   create table market_options (id text primary key, category text, provider text, summary text, cost jsonb,
 *     eligibility jsonb, documents text[], reviews jsonb, tags text[], disclosure jsonb);
 */

/** Core categories plus room to grow: a category shows in the switcher only once it has listings. */
export type CategoryId = 'housing' | 'banking' | 'phone' | 'insurance' | 'transit' | 'taxes' | 'essentials';
export interface OptionCategory { id: CategoryId; label: string; unit: string /* what "monthly" means here */ }

export type DocId = 'passport' | 'i20' | 'ds2019' | 'admission' | 'enrollment' | 'address' | 'visa' | 'ssn' | 'itin' | 'bank-statement';
export const DOC_LABEL: Record<DocId, string> = {
  passport: 'Passport', i20: 'I-20', ds2019: 'DS-2019', admission: 'Admission letter', enrollment: 'Proof of enrollment',
  address: 'Proof of address', visa: 'Visa', ssn: 'SSN', itin: 'ITIN', 'bank-statement': 'Bank statement',
};

export type QuickTag = 'no-ssn' | 'student-friendly' | 'no-deposit' | 'no-guarantor' | 'no-credit-check';
export const TAG_LABEL: Record<QuickTag, string> = {
  'no-ssn': 'No SSN needed', 'student-friendly': 'Student-friendly', 'no-deposit': 'No deposit', 'no-guarantor': 'No guarantor', 'no-credit-check': 'No credit check',
};

/** Whether Caravan earns anything from this provider. Always shown; never changes the order. */
export type Relationship = 'none' | 'partner' | 'sponsored';
export const RELATIONSHIP_LABEL: Record<Relationship, string> = { none: 'No commercial relationship', partner: 'Caravan partner · paid', sponsored: 'Sponsored' };

export interface Fee { label: string; amount: number; recurring: boolean }
export interface ReviewHighlight { text: string; major: string; home_country: string; term: string }

export interface MarketplaceOption {
  id: string;
  category: CategoryId;
  provider: string;
  /** One line on what it is, e.g. "Furnished room, 12-month lease". */
  summary: string;
  /** USD. null means the provider doesn't list it: shown as "Not listed", never as 0. */
  cost: { upfront: number | null; monthly: number | null; deposit: number | null; fees: Fee[] };
  eligibility: {
    ssn: 'not-required' | 'itin-ok' | 'required';
    credit_history: boolean;
    guarantor: 'none' | 'optional' | 'required';
    visa_notes: string;
  };
  documents: DocId[];
  /** Verified = reviewed by students with a confirmed .edu email (Sample here). */
  reviews: { rating: number | null; count: number; highlights: ReviewHighlight[] };
  tags: QuickTag[];
  disclosure: { relationship: Relationship; note?: string };
  /** Caravan rule: invented listings are labelled Sample. */
  sample: boolean;
}

export interface OptionFilters { budgetMax: number | null; noSsn: boolean; noGuarantor: boolean; noCredit: boolean; tags: QuickTag[] }
export const NO_FILTERS: OptionFilters = { budgetMax: null, noSsn: false, noGuarantor: false, noCredit: false, tags: [] };
