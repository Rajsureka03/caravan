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

describe('indigoGlass switch', () => {
  it('is off by default: no data-look, the old look stays', async () => {
    const { FLAGS } = await import('../lib/flags');
    expect(FLAGS.indigoGlass).toBe(false);
    await runScript();
    expect(document.documentElement.dataset.look).toBeUndefined();
  });

  it('?flags=indigoGlass turns it on before paint', async () => {
    window.history.replaceState(null, '', '/?flags=welcomeOrb,indigoGlass');
    await runScript();
    expect(document.documentElement.dataset.look).toBe('indigo');
  });

  it('a saved switch turns it on; another saved flag does not', async () => {
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ welcomeOrb: true }));
    await runScript();
    expect(document.documentElement.dataset.look).toBeUndefined();
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ indigoGlass: true }));
    await runScript();
    expect(document.documentElement.dataset.look).toBe('indigo');
  });

  it('bad saved data never breaks the page', async () => {
    window.localStorage.setItem('caravan-next.flags', '{not json');
    await expect(runScript()).resolves.toBeUndefined();
    expect(document.documentElement.dataset.look).toBeUndefined();
  });

  it('LookSync follows the switch after load and removes the look when it is off', async () => {
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({ indigoGlass: true }));
    const { LookSync } = await import('../components/shell/LookSync');
    const a = render(<LookSync />);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(document.documentElement.dataset.look).toBe('indigo');
    a.unmount();
    window.localStorage.setItem('caravan-next.flags', JSON.stringify({}));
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
