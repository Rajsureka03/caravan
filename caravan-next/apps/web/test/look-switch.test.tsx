// @vitest-environment jsdom
// Light look + aura (Dec 19, 2026, on for everyone): the page renders html[data-look="light"]; a device with `lightTheme`
// saved off gets the black grid look (data-look="dark") before paint (LOOK_SCRIPT) and after load (LookSync), and no aura.
// Category pills carry a tone and a label.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOCUS_CATEGORIES, FOCUS_LABEL } from '@caravan/shared';

beforeEach(() => {
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  window.history.replaceState(null, '', '/');
  document.documentElement.dataset.look = 'light'; // what app/layout.tsx renders
});
afterEach(() => { cleanup(); vi.resetModules(); });

const runScript = async () => { const { LOOK_SCRIPT } = await import('../lib/look'); new Function(LOOK_SCRIPT)(); };
const look = () => document.documentElement.dataset.look;

describe('lightTheme switch (on for everyone)', () => {
  it('ships on and the page keeps the light look', async () => {
    const { FLAGS } = await import('../lib/flags');
    expect(FLAGS.lightTheme).toBe(true);
    await runScript();
    expect(look()).toBe('light');
  });

  it('other saved flags leave it on', async () => {
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ welcomeOrb: true }));
    await runScript();
    expect(look()).toBe('light');
  });

  it('a device that saved it off gets the black look before paint', async () => {
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ lightTheme: false }));
    await runScript();
    expect(look()).toBe('dark');
  });

  it('bad saved data never breaks the page', async () => {
    window.localStorage.setItem('caravan-next.flags', '{not json');
    await expect(runScript()).resolves.toBeUndefined();
    expect(look()).toBe('light');
  });

  it('LookSync keeps the light look by default and applies the black look when saved off', async () => {
    const { LookSync } = await import('../components/shell/LookSync');
    const a = render(<LookSync />);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(look()).toBe('light');
    a.unmount();
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ lightTheme: false }));
    render(<LookSync />);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(look()).toBe('dark');
  });
});

describe('aura background', () => {
  const mq = (reduce: boolean) => Object.defineProperty(window, 'matchMedia', { configurable: true, value: (q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }) });

  it('is present by default (three ribbons, hidden from assistive tech) and absent when the black look is saved', async () => {
    mq(false);
    const { AmbientMesh } = await import('../components/glass/AmbientMesh');
    const a = render(<AmbientMesh />);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    const aura = document.querySelector('.aura')!;
    expect(aura).toBeTruthy();
    expect(aura.closest('[aria-hidden]')).toBeTruthy();
    expect(aura.querySelectorAll('.aura-ribbon')).toHaveLength(3);
    a.unmount();
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ lightTheme: false }));
    render(<AmbientMesh />);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(document.querySelector('.aura')).toBeNull();
  });

  it('pauses while the tab is hidden and resumes when it comes back', async () => {
    mq(false);
    const { AuraBackground } = await import('../components/glass/AuraBackground');
    render(<AuraBackground />);
    const aura = () => document.querySelector('.aura')!;
    expect(aura().hasAttribute('data-paused')).toBe(false);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(aura().hasAttribute('data-paused')).toBe(true);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(aura().hasAttribute('data-paused')).toBe(false);
  });

  it('goes idle after 30s without input and wakes on the next pointer move', async () => {
    mq(false);
    vi.useFakeTimers();
    try {
      const { AuraBackground } = await import('../components/glass/AuraBackground');
      render(<AuraBackground />);
      const aura = () => document.querySelector('.aura')!;
      await act(async () => { vi.advanceTimersByTime(30_500); });
      expect(aura().hasAttribute('data-paused')).toBe(true);
      await act(async () => { window.dispatchEvent(new Event('pointermove')); });
      expect(aura().hasAttribute('data-paused')).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('with Reduce motion it is still: no scroll-driven transform, no idle timer', async () => {
    mq(true);
    const { AuraBackground } = await import('../components/glass/AuraBackground');
    render(<AuraBackground />);
    const field = document.querySelector('.aura-field') as HTMLElement;
    expect(['', 'none']).toContain(field.style.transform);
    expect(document.querySelector('.aura')!.hasAttribute('data-paused')).toBe(false);
  });
});

describe('category pill tones', () => {
  it('every category has a tone from the brief palette', async () => {
    const { CATEGORY_TONE } = await import('../components/focus/CategoryPills');
    for (const c of FOCUS_CATEGORIES) expect(['blue', 'coral', 'emerald', 'amber']).toContain(CATEGORY_TONE[c]);
  });

  it('pills carry the tone and always show their label (never colour alone)', async () => {
    const { CategoryPills, CATEGORY_TONE } = await import('../components/focus/CategoryPills');
    const ranked = FOCUS_CATEGORIES.slice(0, 3).map(category => ({ category, count: 4, nearby: false, score: 1 }));
    render(<CategoryPills ranked={ranked as never} selected={null} onSelect={() => {}} />);
    for (const r of ranked) {
      const tab = screen.getByRole('tab', { name: new RegExp(FOCUS_LABEL[r.category]) });
      expect(tab.getAttribute('data-tone')).toBe(CATEGORY_TONE[r.category]);
      expect(tab.className).toContain('cat-pill');
    }
  });
});
