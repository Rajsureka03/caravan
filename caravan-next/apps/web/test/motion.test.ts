// @vitest-environment jsdom
// Dec 16, 2026 motion pass: list choreography animates only transform/opacity, and nothing moves under reduced motion.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

class FakeEffect { constructor(public el: Element, public frames: Keyframe[], public opts: KeyframeEffectOptions) {} }
let reduce = false;
beforeEach(() => {
  vi.stubGlobal('KeyframeEffect', FakeEffect);
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce') && reduce, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => { vi.unstubAllGlobals(); reduce = false; });

const props = (e: FakeEffect) => [...new Set(e.frames.flatMap(f => Object.keys(f)))].sort();
const box = (left: number, top: number) => ({ left, top, width: 300, height: 80 });

describe('listMotion', () => {
  it('arrive, leave and move use only transform and opacity, within the UI time budget', async () => {
    const { listMotion } = await import('../components/motion/useListMotion');
    const el = document.createElement('li');
    const add = listMotion(el, 'add', box(0, 0) as never) as unknown as FakeEffect;
    const rem = listMotion(el, 'remove', box(0, 0) as never) as unknown as FakeEffect;
    const move = listMotion(el, 'remain', box(0, 100) as never, box(0, 20) as never) as unknown as FakeEffect;
    for (const e of [add, rem, move]) {
      expect(props(e).every(p => p === 'opacity' || p === 'transform')).toBe(true);
      expect(Number(e.opts.duration)).toBeLessThanOrEqual(300);
    }
    expect(move.frames[0]).toEqual({ transform: 'translate(0px, 80px)' }); // starts where it was, glides to its new place
    expect(add.opts.easing).toBe('cubic-bezier(0.23, 1, 0.32, 1)');
  });

  it('with reduced motion items only fade, and nothing moves', async () => {
    reduce = true;
    const { listMotion } = await import('../components/motion/useListMotion');
    const el = document.createElement('li');
    expect(props(listMotion(el, 'add', box(0, 0) as never) as unknown as FakeEffect)).toEqual(['opacity']);
    expect(props(listMotion(el, 'remove', box(0, 0) as never) as unknown as FakeEffect)).toEqual(['opacity']);
    const move = listMotion(el, 'remain', box(0, 100) as never, box(0, 20) as never) as unknown as FakeEffect;
    expect(move.opts.duration).toBe(0);
  });
});

describe('page entry and press', () => {
  it('every route group re-mounts a template that fades pages in; CSS animates only opacity/transform/scale', () => {
    const app = path.resolve(__dirname, '../app');
    for (const g of ['(social)', '(main)']) expect(readFileSync(path.join(app, g, 'template.tsx'), 'utf8')).toMatch(/className="route-in"/);
    const css = readFileSync(path.join(app, 'globals.css'), 'utf8');
    const block = css.slice(css.indexOf('/* ---- Motion (Dec 16, 2026)'), css.indexOf('/* ---- SpatialGlassCard'));
    expect(block).toMatch(/@keyframes route-in \{ from \{ opacity: 0; transform: translateY\(8px\); \} \}/);
    expect(block).toMatch(/:active \{ scale: 0\.97; \}/);
    expect(block).not.toMatch(/\b(width|height|top|left|margin)\s*:/);
  });
});
