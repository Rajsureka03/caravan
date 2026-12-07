// School icon (Pass 197). Run: npm test (in preview-site/)
import { describe, it, expect } from 'vitest';
import { eduDomain, pickIcon, handleSchoolIcon } from '../src/routes/schoolIcon';

describe('eduDomain', () => {
  it('accepts plain .edu hosts only', () => {
    expect(eduDomain('www.ASU.edu/')).toBe('asu.edu');
    expect(eduDomain('https://gatech.edu')).toBe('gatech.edu');
    expect(eduDomain('evil.com')).toBe('');
    expect(eduDomain('a.edu.evil.com')).toBe('');
    expect(eduDomain('localhost')).toBe('');
  });
});
describe('pickIcon', () => {
  it('prefers apple-touch-icon, then larger icons, then /favicon.ico', () => {
    const base = 'https://www.asu.edu/';
    expect(pickIcon('<link rel="icon" href="/f16.png" sizes="16x16"><link rel="apple-touch-icon" href="/at.png">', base)).toBe('https://www.asu.edu/at.png');
    expect(pickIcon('<link rel="icon" href="/a.png" sizes="16x16"><link rel="icon" href="/b.png" sizes="192x192">', base)).toBe('https://www.asu.edu/b.png');
    expect(pickIcon('<link rel="mask-icon" href="/m.svg"><title>x</title>', base)).toBe('https://www.asu.edu/favicon.ico');
  });
});
describe('handleSchoolIcon', () => {
  const PNG = new Uint8Array([137, 80, 78, 71]);
  const fake = async (u: string) => {
    if (u === 'https://www.asu.edu/') return new Response('<link rel="apple-touch-icon" href="/at.png">', { headers: { 'content-type': 'text/html' } });
    if (u === 'https://www.asu.edu/at.png') return new Response(PNG, { headers: { 'content-type': 'image/png' } });
    return new Response('nope', { status: 404 });
  };
  it('serves the image with safe headers', async () => {
    const r = await handleSchoolIcon(new Request('https://c.test/api/school-icon?d=asu.edu'), {}, new URL('https://c.test/api/school-icon?d=asu.edu'), fake as any);
    expect(r.status).toBe(200); expect(r.headers.get('content-type')).toBe('image/png'); expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('404s for unknown sites and rejects non-.edu', async () => {
    expect((await handleSchoolIcon(new Request('https://c.test/x'), {}, new URL('https://c.test/x?d=nowhere.edu'), fake as any)).status).toBe(404);
    expect((await handleSchoolIcon(new Request('https://c.test/x'), {}, new URL('https://c.test/x?d=google.com'), fake as any)).status).toBe(400);
  });
});
