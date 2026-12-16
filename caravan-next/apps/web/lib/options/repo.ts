import { rpc, SbError } from '@/lib/sb';
import { CATEGORIES, SAMPLE_OPTIONS } from './seed';
import { DOC_LABEL, TAG_LABEL, type CategoryId, type MarketplaceOption, type OptionCategory, type OptionFilters } from './types';

/** Total for the first year: what lands on the student, upfront and recurring. Unknowns count as 0 but stay "Not listed". */
export function firstYearCost(o: MarketplaceOption): number {
  const c = o.cost;
  return (c.upfront ?? 0) + (c.deposit ?? 0) + 12 * (c.monthly ?? 0) + c.fees.reduce((a, f) => a + (f.recurring ? 12 * f.amount : 0), 0);
}

/** Neutral order: lowest first-year cost first, then provider name. The commercial relationship never enters it. */
export function sortOptions(list: MarketplaceOption[]): MarketplaceOption[] {
  return [...list].sort((a, b) => firstYearCost(a) - firstYearCost(b) || a.provider.localeCompare(b.provider));
}

export function filterOptions(list: MarketplaceOption[], f: OptionFilters): MarketplaceOption[] {
  return list.filter(o =>
    (f.budgetMax === null || (o.cost.monthly ?? 0) + o.cost.fees.reduce((a, x) => a + (x.recurring ? x.amount : 0), 0) <= f.budgetMax) &&
    (!f.noSsn || o.eligibility.ssn !== 'required') &&
    (!f.noGuarantor || o.eligibility.guarantor !== 'required') &&
    (!f.noCredit || !o.eligibility.credit_history) &&
    f.tags.every(t => o.tags.includes(t)));
}

/** Free-text search over what a student would type: provider, summary, visa notes, fees, documents and quick tags. */
export function searchOptions(list: MarketplaceOption[], q: string): MarketplaceOption[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter(o => {
    const hay = [o.provider, o.summary, o.eligibility.visa_notes, ...o.cost.fees.map(f => f.label), ...o.documents.map(d => DOC_LABEL[d] ?? d),
      ...o.tags.map(t => TAG_LABEL[t] ?? t), ...o.reviews.highlights.map(h => h.text)].join(' ').toLowerCase();
    return words.every(w => hay.includes(w));
  });
}

export const activeFilterCount = (f: OptionFilters) => (f.budgetMax === null ? 0 : 1) + +f.noSsn + +f.noGuarantor + +f.noCredit + f.tags.length;

export interface OptionsSource { list: (category: CategoryId) => Promise<MarketplaceOption[]>; categories: () => OptionCategory[] }

/** The bundled Sample catalog: used in tests, in previews without Supabase, and whenever the database side isn't installed. */
export const optionsRepo: OptionsSource = {
  async list(category) { return SAMPLE_OPTIONS.filter(o => o.category === category); },
  categories: () => CATEGORIES.filter(c => SAMPLE_OPTIONS.some(o => o.category === c.id)),
};

interface Catalog { categories: { id: string; label: string }[]; options: MarketplaceOption[] }

/** True when the failure means "not installed here" (no Supabase in this build, or the SQL hasn't been run), not "broken". */
export const notInstalled = (e: unknown) => e instanceof SbError && (e.code === 'off' || e.status === 404 || /PGRST202|could not find the function|schema cache/i.test(e.code));

/**
 * Reads `options_catalog()` (supabase/migrations/20261216_options_discover.sql). Falls back to the Sample catalog when the
 * function isn't installed yet or returns no listings, so the page is never empty. Other errors reach the page's
 * "Try again" state. One request per visit; Try again asks once more.
 */
export function supabaseOptions(call: () => Promise<Catalog> = () => rpc<Catalog>('options_catalog', {}, false)): OptionsSource & { live: () => boolean } {
  let pending: Promise<Catalog | null> | null = null, got: Catalog | null = null;
  const load = () => pending ??= call().then(c => (got = c && Array.isArray(c.options) && c.options.length ? c : null),
    e => { if (notInstalled(e)) return null; pending = null; throw e; });
  return {
    async list(category) { const c = await load(); return c ? c.options.filter(o => o.category === category) : optionsRepo.list(category); },
    categories() {
      if (!got) return optionsRepo.categories();
      return got.categories.map(x => CATEGORIES.find(c => c.id === x.id) ?? ({ id: x.id, label: x.label, unit: 'cost' } as unknown as OptionCategory));
    },
    live: () => !!got,
  };
}
