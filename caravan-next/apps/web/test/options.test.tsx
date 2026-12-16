// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filterOptions, firstYearCost, sortOptions } from '@/lib/options/repo';
import { SAMPLE_OPTIONS } from '@/lib/options/seed';
import { NO_FILTERS, type MarketplaceOption } from '@/lib/options/types';

let store: Record<string, string> = {};
beforeEach(() => {
  store = {};
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; }, clear: () => { store = {}; },
  } });
});
afterEach(cleanup);

async function mount(source?: unknown) {
  cleanup(); vi.resetModules();
  const { OptionsHub } = await import('@/components/options/OptionsHub');
  render(<OptionsHub {...(source ? { source: source as never } : {})} />);
  await act(async () => {});
}
const cards = () => within(screen.getByRole('list', { name: 'Options' })).getAllByRole('article');
const names = () => cards().map(c => c.getAttribute('aria-label'));

describe('Options: the comparison schema and neutral order', () => {
  it('every sample listing fills every comparison field and is labelled Sample, with no real brand names', () => {
    for (const o of SAMPLE_OPTIONS) {
      expect(o.sample).toBe(true);
      expect(o.provider.startsWith('Sample ')).toBe(true);
      expect(o.cost.fees).toBeInstanceOf(Array);
      expect(o.eligibility.visa_notes.length).toBeGreaterThan(10);
      expect(o.reviews.highlights[0]).toMatchObject({ major: expect.any(String), home_country: expect.any(String), term: expect.any(String) });
      expect(['none', 'partner', 'sponsored']).toContain(o.disclosure.relationship);
    }
  });
  it('order is by first-year cost and ignores the commercial relationship', () => {
    const housing = SAMPLE_OPTIONS.filter(o => o.category === 'housing');
    const sorted = sortOptions(housing).map(firstYearCost);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
    const asNone = housing.map(o => ({ ...o, disclosure: { relationship: 'none' } })) as MarketplaceOption[];
    expect(sortOptions(asNone).map(o => o.id)).toEqual(sortOptions(housing).map(o => o.id));
  });
  it('filters: budget counts recurring fees; No SSN keeps ITIN-ok; tags must all match', () => {
    const h = SAMPLE_OPTIONS.filter(o => o.category === 'housing');
    expect(filterOptions(h, { ...NO_FILTERS, budgetMax: 900 }).map(o => o.id)).toEqual(['h2']); // 820 + 70 utilities
    const banks = SAMPLE_OPTIONS.filter(o => o.category === 'banking');
    expect(filterOptions(banks, { ...NO_FILTERS, noSsn: true })).toHaveLength(3);
    expect(filterOptions(h, { ...NO_FILTERS, tags: ['no-ssn', 'no-deposit'] }).map(o => o.id)).toEqual(['h4']);
  });
});

describe('Options page', () => {
  it('shows guidance apart from listings; every card has the four sections and a disclosure label', async () => {
    await mount();
    expect(screen.getByRole('heading', { level: 1, name: 'Options' })).toBeTruthy();
    expect(screen.getByText('Caravan guidance')).toBeTruthy();
    expect(screen.getByText(/never profit from their confusion/)).toBeTruthy();
    expect(cards()).toHaveLength(4);
    for (const c of cards()) {
      expect(within(c).getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Cost & fees', 'Eligibility', 'Documents', 'Student reviews']);
      expect(within(c).getByText(/No commercial relationship|Caravan partner · paid|Sponsored/)).toBeTruthy();
      expect(within(c).getByText('Sample')).toBeTruthy();
    }
    const homestay = cards().find(c => c.getAttribute('aria-label') === 'Sample Homestay Network')!;
    expect(within(homestay).getByText('Not listed')).toBeTruthy(); // a missing deposit reads "Not listed", never $0
  });
  it('categories switch; filters narrow, zero matches offers Reset, and filters persist per category', async () => {
    await mount();
    expect(screen.getAllByRole('radio').map(r => r.textContent)).toEqual(['Housing', 'Banking', 'Phone Plans', 'Insurance', 'Transit']);
    fireEvent.click(screen.getByRole('button', { name: 'No SSN' }));
    expect(names()).not.toContain('Sample Studio Lofts');
    fireEvent.change(screen.getByLabelText('Budget per month'), { target: { value: '900' } });
    expect(names()).toEqual(['Sample Shared House']);
    fireEvent.click(screen.getByRole('button', { name: 'Student-friendly' }));
    expect(screen.getByText('No options match')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset filters' })[0]!);
    expect(cards()).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'No credit check' }));
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'Phone Plans' })); });
    expect(names()).toEqual(['Sample Prepaid Mobile', 'Sample Family Line', 'Sample Unlimited']);
    expect(JSON.parse(store.caravan_options_filters_v1!).housing.noCredit).toBe(true);
  });
  it('Compare: pick two, the sheet shows the same rows for both', async () => {
    await mount();
    const [a, b] = cards();
    fireEvent.click(within(a!).getByRole('button', { name: 'Compare' }));
    expect(screen.queryByRole('button', { name: /Compare \(/ })).toBeNull();
    fireEvent.click(within(b!).getByRole('button', { name: 'Compare' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Compare \(2\)/ })); });
    const table = within(screen.getByRole('dialog')).getByRole('table');
    expect(within(table).getAllByRole('rowheader').map(r => r.textContent)).toEqual(
      ['Monthly', 'Upfront', 'Deposit', 'First year', 'SSN', 'Credit history', 'Guarantor', 'Documents', 'Reviews', 'Relationship']);
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
  });
  it('loading, then an error with Try again that recovers', async () => {
    let fail = true;
    const source = { categories: () => [{ id: 'housing', label: 'Housing', unit: 'rent' }],
      list: vi.fn(async () => { if (fail) throw new Error('offline'); return SAMPLE_OPTIONS.filter(o => o.category === 'housing'); }) };
    await mount(source);
    expect(screen.getByRole('alert').textContent).toMatch(/Couldn’t load options/);
    fail = false;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
    expect(cards()).toHaveLength(4);
    expect(source.list).toHaveBeenCalledTimes(2);
  });
});

describe('Options: search and the Supabase catalog', () => {
  it('search matches provider, visa notes, documents and tags; every word must match', async () => {
    const { searchOptions } = await import('@/lib/options/repo');
    const housing = SAMPLE_OPTIONS.filter(o => o.category === 'housing');
    expect(searchOptions(housing, '')).toHaveLength(housing.length);
    expect(searchOptions(housing, 'homestay').map(o => o.id)).toEqual(['h4']);
    expect(searchOptions(SAMPLE_OPTIONS, 'zzzz nothing')).toHaveLength(0);
    expect(searchOptions(SAMPLE_OPTIONS, 'passport').length).toBeGreaterThan(0);
  });

  it('uses the live catalog when installed, falls back to Sample when not, and surfaces other errors', async () => {
    const { supabaseOptions } = await import('@/lib/options/repo');
    const { SbError } = await import('@/lib/sb');
    const real = { ...SAMPLE_OPTIONS[0]!, id: 'db1', provider: 'Sample From Database', sample: true };
    const live = supabaseOptions(async () => ({ categories: [{ id: 'housing', label: 'Housing' }], options: [real] }));
    expect((await live.list('housing')).map(o => o.id)).toEqual(['db1']);
    expect(live.categories().map(c => c.id)).toEqual(['housing']); expect(live.live()).toBe(true);
    const missing = supabaseOptions(async () => { throw new SbError(404, 'PGRST202: Could not find the function'); });
    expect((await missing.list('banking')).length).toBe(SAMPLE_OPTIONS.filter(o => o.category === 'banking').length);
    expect(missing.live()).toBe(false);
    const empty = supabaseOptions(async () => ({ categories: [], options: [] }));
    expect((await empty.list('phone')).length).toBeGreaterThan(0);
    let n = 0;
    const flaky = supabaseOptions(async () => { if (n++ === 0) throw new SbError(500, 'boom'); return { categories: [{ id: 'housing', label: 'Housing' }], options: [real] }; });
    await expect(flaky.list('housing')).rejects.toThrow('boom');
    expect((await flaky.list('housing')).map(o => o.id)).toEqual(['db1']);
  });

  it('the page search narrows the list, explains zero matches and Reset clears it', async () => {
    await mount();
    const box = await screen.findByRole('searchbox', { name: 'Search options' });
    fireEvent.change(box, { target: { value: 'homestay' } });
    expect(within(screen.getByRole('list', { name: 'Options' })).getAllByRole('article')).toHaveLength(1);
    fireEvent.change(box, { target: { value: 'qqqq' } });
    expect(screen.getByText(/Nothing matches “qqqq”/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset filters' })[0]!);
    expect((box as HTMLInputElement).value).toBe('');
    expect(within(screen.getByRole('list', { name: 'Options' })).getAllByRole('article').length).toBe(4);
  });
});
