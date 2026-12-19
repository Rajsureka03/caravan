// @vitest-environment jsdom
// "Indigo glass" look (Dec 18, 2026): the `indigoGlass` switch sets html[data-look="indigo"] before paint (LOOK_SCRIPT) and
// keeps it in step after load (LookSync); with the switch off nothing changes. Category pills carry a tone and always a label.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOCUS_CATEGORIES, FOCUS_LABEL } from '@caravan/shared';

beforeEach(() => {
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  window.history.replaceState(null, '', '/');
  delete document.documentElement.dataset.look;
});
afterEach(() => { cleanup(); vi.resetModules(); });

const runScript = async () => { const { LOOK_SCRIPT } = await import('../lib/look'); new Function(LOOK_SCRIPT)(); };

describe('indigoGlass switch (on for everyone since Dec 18)', () => {
  const on = () => { document.documentElement.dataset.look = 'indigo'; }; // what app/layout.tsx renders

  it('is on by default and the page keeps it', async () => {
    const { FLAGS } = await import('../lib/flags');
    expect(FLAGS.indigoGlass).toBe(true);
    on(); await runScript();
    expect(document.documentElement.dataset.look).toBe('indigo');
  });

  it('other saved flags leave it on', async () => {
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ welcomeOrb: true }));
    on(); await runScript();
    expect(document.documentElement.dataset.look).toBe('indigo');
  });

  it('a device that saved it off gets the old look before paint', async () => {
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ indigoGlass: false }));
    on(); await runScript();
    expect(document.documentElement.dataset.look).toBeUndefined();
  });

  it('bad saved data never breaks the page', async () => {
    window.localStorage.setItem('caravan-next.flags', '{not json');
    on(); await expect(runScript()).resolves.toBeUndefined();
    expect(document.documentElement.dataset.look).toBe('indigo');
  });

  it('LookSync applies the look by default and removes it when saved off', async () => {
    const { LookSync } = await import('../components/shell/LookSync');
    const a = render(<LookSync />);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(document.documentElement.dataset.look).toBe('indigo');
    a.unmount();
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ indigoGlass: false }));
    render(<LookSync />);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(document.documentElement.dataset.look).toBeUndefined();
  });
});

describe('category pill tones', () => {
  it('every category has a tone from the brief palette', async () => {
    const { CATEGORY_TONE } = await import('../components/focus/CategoryPills');
    for (const c of FOCUS_CATEGORIES) expect(['indigo', 'coral', 'emerald', 'amber']).toContain(CATEGORY_TONE[c]);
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
