// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, circlesFor, route, studentsFor } from '../components/chat/agents';
import { hubById } from '../lib/samples/hubs';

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
  it('uses the hub topic when the question has no keywords', () => {
    expect(route('What’s happening here?', hubById('nyc'))).toBe('housing');
    expect(route('What’s happening here?', hubById('lon'))).toBe('community');
  });
  it('visa answers point to the DSO and never promise dates', () => {
    const a = answer('when can I apply for OPT');
    expect(a.intro).toMatch(/DSO/);
    expect(a.intro).not.toMatch(/\d+ days/);
  });
  it('community answers only count circles that are really in the hub', () => {
    const a = answer('meetups', 'lon'), inLondon = circlesFor(hubById('lon')).filter(c => c.hub === 'lon').length;
    expect(a.intro).toContain(`${inLondon} circle${inLondon === 1 ? '' : 's'} in London`);
    expect(a.intro).toMatch(/more on the same topic elsewhere/);
  });
  it('puts students on the current topic first', () => {
    expect(studentsFor('housing')[0]!.topic).toBe('housing');
    expect(studentsFor('housing')).toHaveLength(4);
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

  it('switches circle messages to English and shows the cultural note', async () => {
    vi.useRealTimers();   // the language swap waits for an exit animation, which runs on real animation frames
    await load();
    fireEvent.change(screen.getByLabelText('Ask Caravan'), { target: { value: 'My circles' } });
    fireEvent.submit(screen.getByLabelText('Ask Caravan').closest('form')!);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Show in English' }, { timeout: 3000 }))[0]!);
    expect(await screen.findByText('Is anyone going together to Diwali night on Saturday?', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Show Hindi/ })[0]!.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getAllByRole('button', { name: /Cultural note/ })[0]!);
    expect(screen.getByRole('note').textContent).toMatch(/festival of lights/);
  });

  it('folds the side panel into an accordion on phones that opens and closes', async () => {
    vi.useRealTimers();   // the collapse waits for its exit animation
    await load();
    expect(screen.queryByRole('button', { name: /Around you/ })).toBeNull();   // the landing view is the search bar alone
    fireEvent.change(screen.getByLabelText('Ask Caravan'), { target: { value: 'How does OPT work?' } });
    fireEvent.submit(screen.getByLabelText('Ask Caravan').closest('form')!);
    const toggle = await screen.findByRole('button', { name: /Around you/ }, { timeout: 3000 });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('heading', { level: 3, name: /Live pulses/ })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('heading', { level: 3, name: /Live pulses/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Active now' })).toBeTruthy();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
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
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toContain('Every listing here is a sample');
  });

  it('classifies a search and answers with the matching cards and a Connect flow', async () => {
    await load();
    await send('students from Nigeria in Atlanta');
    const convo = screen.getByRole('region', { name: 'Conversation' });
    expect(within(convo).getByRole('heading', { name: 'International students' })).toBeTruthy();
    expect(within(convo).getByText('U.S. • Atlanta')).toBeTruthy();
    const connect = within(convo).getByRole('button', { name: /Connect/ });
    fireEvent.click(connect);
    expect(within(convo).getByRole('button', { name: /Requested/ }).getAttribute('aria-pressed')).toBe('true');   // a request, never auto-accepted
    expect(within(convo).getByRole('heading', { name: 'Groups' })).toBeTruthy();
  });

  it('answers a marketplace search with listings and a message button, and blends vague queries', async () => {
    await load();
    await send('cheap desk under $50');
    expect(screen.getByRole('article', { name: /Desk with drawer/ })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Message seller/ }).length).toBeGreaterThan(0);
    await send('hello there');
    expect(screen.getAllByText(/Top matches across/).length).toBe(1);
  });

  it('answers Marketplace inside the conversation, short first, all listings in place', async () => {
    await load();
    await send('Marketplace');
    const convo = screen.getByRole('region', { name: 'Conversation' });
    const list = () => convo.querySelectorAll('ul[aria-label="Listings"] > li').length;
    expect(list()).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: /Show all \d+ listings/ }));
    expect(list()).toBeGreaterThan(3);
    expect(convo.textContent).toContain('Every listing here is a sample');
  });

  it('routes screen questions to their answer and keeps visa and housing with their agents', async () => {
    const { moduleFor } = await import('../components/chat/ChatModules');
    expect(moduleFor('Marketplace')).toBe('market');
    expect(moduleFor('any events this weekend?')).toBe('events');
    expect(moduleFor('halal food near campus')).toBe('places');
    expect(moduleFor('Arrival checklist')).toBe('checklist');
    expect(moduleFor('any meetups happening?')).toBe('events');
    expect(moduleFor('my circles')).toBe('circles');
    expect(moduleFor('small groups for new arrivals')).toBe('people');
    expect(moduleFor('How does OPT work?')).toBeNull();
    expect(moduleFor('Find people from home near me')).toBeNull();
  });

  it('opens an old link (#market with an item) as the first answer', async () => {
    window.history.replaceState(null, '', '/chat/#market');
    await load();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toContain('Every listing here is a sample');
    window.history.replaceState(null, '', '/');
  });

  it('labels sample data on the items', async () => {
    await load();
    await send('Live hubs');
    expect(screen.getAllByText('Sample').length).toBeGreaterThan(0);
  });
});
