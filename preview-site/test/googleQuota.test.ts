import { describe, it, expect } from 'vitest';
import { gSpend, GQ } from '../src/routes/placeMedia';
const mem = () => { const m = new Map<string, string>(); return { m, get: async (k: string) => m.has(k) ? { text: async () => m.get(k)! } : null, put: async (k: string, v: string) => { m.set(k, v); } }; };
describe('Google free-tier guard (Pass 338)', () => {
  it('refuses without counter storage', async () => { expect(await gSpend({}, 'photo')).toBe(false); });
  it('stops at the daily photo cap', async () => {
    const b = mem(), env = { SHARE_BUCKET: b }, d = new Date('2026-12-11T12:00:00Z');
    let n = 0; for (let i = 0; i < 50; i++) if (await gSpend(env, 'photo', d)) n++;
    expect(n).toBe(GQ.photo.day);
    expect(await gSpend(env, 'photo', new Date('2026-12-12T00:00:01Z'))).toBe(true);   // next day resets
  });
  it('stops at the monthly cap even on a fresh day', async () => {
    const b = mem(); b.m.set('quota/google/2026-12/search', String(GQ.search.month));
    expect(await gSpend({ SHARE_BUCKET: b }, 'search', new Date('2026-12-20T00:00:00Z'))).toBe(false);
  });
  it('caps stay under Google free usage in a 31-day month', () => {
    expect(GQ.photo.day * 31).toBeLessThan(1000); expect(GQ.search.day * 31).toBeLessThan(5000);
    expect(GQ.photo.month).toBeLessThan(1000); expect(GQ.search.month).toBeLessThan(5000);
  });
});
