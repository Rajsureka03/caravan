// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, route } from '../components/chat/agents';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => '/chat/' }));

describe('chat agents', () => {
  it('routes visa words to the visa navigator, never "options" or "optical"', () => {
    expect(route('How does OPT work?')).toBe('visa');
    expect(route('what about my F-1 status')).toBe('visa');
    expect(route('housing options near campus')).toBe('housing');
    expect(route('optical engineering jobs')).not.toBe('visa');
  });
  it('routes housing, community and guide questions', () => {
    expect(route('Where should I live near campus?')).toBe('housing');
    expect(route('Find people from home near me')).toBe('community');
    expect(route('Any cultural meetups this month?')).toBe('community');
    expect(route('Bank account and credit basics')).toBe('guide');
    expect(route('zzz qqq')).toBe('none');
  });
  it('visa answers point to the DSO and never promise dates', () => {
    const a = answer('when can I apply for OPT');
    expect(a.intro).toMatch(/DSO/);
    expect(a.intro).not.toMatch(/\d+ days/);
  });
  it('housing answers name no invented roommates', () => {
    expect(answer('Where should I live near campus?').intro).toBe('Here are three areas students compare near Georgia Tech.');
  });
});

describe('chat page', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
    Element.prototype.scrollIntoView = vi.fn();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
    const mem = new Map<string, string>();
    Object.defineProperty(window, 'localStorage', { configurable: true, value: {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)),
      removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  const load = async () => {
    const { AskSection: ChatPage } = await import('../components/sections/AskSection');
    const { ToastProvider } = await import('../components/shell/Toast');
    render(<ToastProvider><ChatPage /></ToastProvider>);
  };
  const send = async (text: string) => {
    fireEvent.change(screen.getByLabelText('Ask Caravan'), { target: { value: text } });
    fireEvent.submit(screen.getByLabelText('Ask Caravan').closest('form')!);
    await act(async () => { vi.advanceTimersByTime(5000); });
  };

  it('answers a visa question with the step card and the DSO note', async () => {
    await load();
    await send('How does OPT work?');
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toContain('How does OPT work?');
    expect(screen.getByRole('region', { name: 'Visa and status steps' })).toBeTruthy();
    expect(screen.getAllByText(/international student office/).length).toBeGreaterThan(0);
  });

  it('blocks text that looks like a card number and never shows it back', async () => {
    await load();
    await send('my card is 4111 1111 1111 1111');
    expect(screen.getByRole('alert').textContent).toMatch(/card or account number/);
    expect(screen.getByRole('alert').textContent).not.toMatch(/4111/);
    expect(screen.queryByRole('region', { name: 'Conversation' })).toBeNull();   // nothing was sent, so nothing is shown
    expect([...document.body.querySelectorAll('p, li, span')].some(e => /4111/.test(e.textContent ?? ''))).toBe(false);   // only the user's own text box holds it
  });

  it('shows no side panel, live pulses or invented students next to an answer', async () => {
    await load();
    await send('How does OPT work?');
    expect(screen.queryByRole('button', { name: /Around you/ })).toBeNull();
    expect(screen.queryByText(/Live pulses|Active now|Roommate matches/)).toBeNull();
    expect(screen.getByRole('region', { name: 'Conversation' })).toBeTruthy();
  });

  it('opens on the search bar alone: no tabs, no suggestion pills, no helper copy', async () => {
    await load();
    expect(screen.queryByRole('radio', { name: /My Circles|Live Hubs/ })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Ask about' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Quick replies' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Conversation' })).toBeNull();
    expect(screen.queryByText(/Don’t include ID/)).toBeNull();
    expect(screen.getByLabelText('Ask Caravan').getAttribute('placeholder')).toMatch(/ask anything…$/);   // short form on phones
  });

  it('reaches every screen by asking, with no pills after the first answer either', async () => {
    await load();
    await send('How does OPT work?');
    expect(screen.queryByRole('list', { name: 'Quick replies' })).toBeNull();
    expect(screen.getByText(/not legal, immigration or financial advice/)).toBeTruthy();   // the disclaimer sits with the answer
    await send('show me the marketplace');
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toContain('No listings yet.');
  });

  it('classifies a search into people and groups from the API, never invented profiles', async () => {
    await load();
    await send('students from Nigeria in Atlanta');
    const convo = screen.getByRole('region', { name: 'Conversation' });
    expect(within(convo).getByRole('heading', { name: 'International students' })).toBeTruthy();
    expect(within(convo).getByText('U.S. · Atlanta')).toBeTruthy();
    expect(within(convo).getByRole('heading', { name: 'Groups' })).toBeTruthy();
    expect(convo.textContent).not.toMatch(/Chiamaka|Brazilian students network/);
  });

  it('answers a marketplace search in one line while there are no listings, and blends vague queries', async () => {
    await load();
    await send('cheap desk under $50');
    expect(screen.getByText('No listings yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Message seller/ })).toBeNull();
    await send('hello there');
    expect(screen.getAllByText(/Top matches across/).length).toBe(1);
  });

  it('answers Marketplace inside the conversation with a plain empty state', async () => {
    await load();
    await send('Marketplace');
    const convo = screen.getByRole('region', { name: 'Conversation' });
    expect(convo.textContent).toContain('No listings yet.');
    expect(convo.querySelector('ul[aria-label="Listings"]')).toBeNull();
  });

  it('routes screen questions to their answer and keeps visa and housing with their agents', async () => {
    const { moduleFor } = await import('../components/chat/ChatModules');
    expect(moduleFor('Marketplace')).toBe('market');
    expect(moduleFor('any events this weekend?')).toBe('events');
    expect(moduleFor('halal food near campus')).toBe('places');
    expect(moduleFor('Arrival checklist')).toBe('checklist');
    expect(moduleFor('any meetups happening?')).toBe('events');
    expect(moduleFor('my circles')).toBe('people');
    expect(moduleFor('Live hubs')).toBe('people');
    expect(moduleFor('small groups for new arrivals')).toBe('people');
    expect(moduleFor('How does OPT work?')).toBeNull();
    expect(moduleFor('Find people from home near me')).toBeNull();
  });

  it('opens old links as answers: #market as Marketplace, #circles as People & groups', async () => {
    window.history.replaceState(null, '', '/chat/#market');
    await load();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toContain('No listings yet.');
    cleanup();
    window.history.replaceState(null, '', '/chat/#circles');
    await load();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toContain('People & groups');
    window.history.replaceState(null, '', '/');
  });
});
