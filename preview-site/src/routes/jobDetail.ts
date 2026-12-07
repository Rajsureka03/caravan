/* Pass 116 (Dec 4, 2026, Raj): the full job posting, loaded inside Caravan.
 *
 * GET /api/job-detail?url=<the role's apply URL>
 *   → { ok: true, source, title, location, comp, blocks: [{ t: 'h' | 'p' | 'li', x: 'plain text' }] }
 *   → { ok: false, error } when the board has no public API or the role is gone
 *
 * Uses each board's own public endpoint (no keys, read-only): Greenhouse boards-api, Lever postings API, Ashby
 * posting API, Workday's careers-site JSON (wday/cxs), Oracle Recruiting Cloud's CE REST, Eightfold's careers API.
 * The posting's HTML never reaches the page: it is reduced here to headings, paragraphs and bullet points as plain text,
 * which the app escapes. Answers are cached at the edge for 12 hours. */

type Block = { t: 'h' | 'p' | 'li'; x: string };
type Detail = { ok: true; source: string; title: string; location: string; comp: string; blocks: Block[] };
const out = (b: unknown, status = 200, cache = true) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': cache ? 'public, max-age=43200' : 'no-store' } });
const UA = 'Mozilla/5.0 (compatible; CaravanJobs/1.0; +https://caravan.rajsureka03.workers.dev)';

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', bull: '•', middot: '·', trade: '™', reg: '®', copy: '©' };
function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
    return ENT[e.toLowerCase()] ?? m;
  });
}
// HTML → plain-text blocks (headings, paragraphs, bullets). Everything else is dropped.
export function toBlocks(html: string): Block[] {
  let s = String(html || '');
  if (/&lt;\s*\w/.test(s) && !/<\s*\w/.test(s)) s = decode(s);                 // Greenhouse sends its HTML entity-encoded
  s = s.replace(/<(script|style|noscript|iframe|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<li[^>]*>/gi, '\n• ').replace(/<\/li>/gi, '\n')
    .replace(/<h[1-6][^>]*>/gi, '\n§ ').replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<(br|p|div|ul|ol|tr|section|article|table)\b[^>]*\/?>/gi, '\n').replace(/<\/(p|div|ul|ol|tr|section|article|table)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  s = decode(s).replace(/ /g, ' ');
  const B: Block[] = [];
  for (let line of s.split(/\n+/)) {
    line = line.replace(/\s+/g, ' ').trim(); if (!line || /^[•§]\s*$/.test(line)) continue;
    let b: Block;
    if (line.startsWith('§')) b = { t: 'h', x: line.slice(1).trim() };
    else if (line.startsWith('•')) b = { t: 'li', x: line.slice(1).trim() };
    else if (/^[-*•·]\s+/.test(line)) b = { t: 'li', x: line.replace(/^[-*•·]\s+/, '') };
    else if (line.length <= 70 && /:$/.test(line)) b = { t: 'h', x: line.replace(/:$/, '') };
    else b = { t: 'p', x: line };
    b.x = b.x.slice(0, 1500); if (b.x) B.push(b);
    if (B.length >= 140) break;
  }
  return B;
}
async function get(u: string, init?: RequestInit): Promise<any> {
  const r = await fetch(u, Object.assign({ headers: { 'user-agent': UA, accept: 'application/json' } }, init || {}));
  if (!r.ok) throw new Error('http_' + r.status); return r.json();
}

async function load(u: URL): Promise<Detail | null> {
  const h = u.hostname.toLowerCase(), p = u.pathname; let m: RegExpMatchArray | null;
  // Greenhouse: boards.greenhouse.io/<slug>/jobs/<id> or job-boards.greenhouse.io/<slug>/jobs/<id>
  if (/greenhouse\.io$/.test(h) && (m = p.match(/^\/([\w-]+)\/jobs\/(\d+)/))) {
    const d = await get(`https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}?pay_transparency=true`);
    const pay = (d.pay_input_ranges || [])[0]; const comp = pay ? `${pay.currency_type || ''} ${Math.round(pay.min_cents / 100).toLocaleString('en-US')}–${Math.round(pay.max_cents / 100).toLocaleString('en-US')}`.trim() : '';
    return { ok: true, source: 'Greenhouse', title: d.title || '', location: (d.location && d.location.name) || '', comp, blocks: toBlocks(d.content || '') };
  }
  // Lever: jobs.lever.co/<site>/<uuid>[/apply]
  if (h === 'jobs.lever.co' && (m = p.match(/^\/([\w.-]+)\/([0-9a-f-]{36})/))) {
    const d = await get(`https://api.lever.co/v0/postings/${m[1]}/${m[2]}`);
    const html = (d.description || '') + (d.lists || []).map((l: any) => `<h3>${l.text || ''}</h3><ul>${l.content || ''}</ul>`).join('') + (d.additional || '');
    const sr = d.salaryRange; const comp = sr && sr.min ? `${sr.currency || ''} ${Number(sr.min).toLocaleString('en-US')}–${Number(sr.max).toLocaleString('en-US')} ${sr.interval || ''}`.trim() : '';
    return { ok: true, source: 'Lever', title: d.text || '', location: (d.categories && d.categories.location) || '', comp, blocks: toBlocks(html) };
  }
  // Ashby: jobs.ashbyhq.com/<org>/<uuid>[/application]
  if (h === 'jobs.ashbyhq.com' && (m = p.match(/^\/([^/]+)\/([0-9a-f-]{36})/))) {
    const d = await get(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(decodeURIComponent(m[1]))}?includeCompensation=true`);
    const job = (d.jobs || []).find((x: any) => x.id === m![2]); if (!job) return null;
    const comp = (job.compensation && (job.compensation.compensationTierSummary || job.compensation.scrapeableCompensationSalarySummary)) || '';
    return { ok: true, source: 'Ashby', title: job.title || '', location: job.location || '', comp, blocks: toBlocks(job.descriptionHtml || job.descriptionPlain || '') };
  }
  // Workday: <tenant>.wdN.myworkdayjobs.com[/<locale>]/<site>/job/<path>
  if (/\.myworkdayjobs\.com$|\.myworkdaysite\.com$/.test(h) && (m = p.match(/^\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)\/job\/(.+)$/))) {
    const tenant = h.split('.')[0];
    const d = await get(`https://${h}/wday/cxs/${tenant}/${m[1]}/job/${m[2]}`);
    const i = d.jobPostingInfo || {}; if (!i.jobDescription) return null;
    return { ok: true, source: 'Workday', title: i.title || '', location: i.location || '', comp: '', blocks: toBlocks(i.jobDescription) };
  }
  // Oracle Recruiting Cloud: <host>/hcmUI/CandidateExperience/<lang>/sites/<site>/job/<id>
  if (/oraclecloud\.com$/.test(h) && (m = p.match(/\/sites\/([^/]+)\/job\/(\d+)/))) {
    const q = `finder=ById;Id=%22${m[2]}%22,siteNumber=${encodeURIComponent(m[1])}`;
    const d = await get(`https://${h}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&${q}`);
    const i = (d.items || [])[0]; if (!i) return null;
    const html = [i.ExternalDescriptionStr, i.ExternalResponsibilitiesStr && '<h3>Responsibilities</h3>' + i.ExternalResponsibilitiesStr, i.ExternalQualificationsStr && '<h3>Qualifications</h3>' + i.ExternalQualificationsStr].filter(Boolean).join('');
    return { ok: true, source: 'Oracle', title: i.Title || '', location: i.PrimaryLocation || '', comp: '', blocks: toBlocks(html) };
  }
  // Eightfold: careers.<company>.com/careers/job/<id>
  if ((m = p.match(/^\/careers\/job\/(\d+)/))) {
    const domain = h.replace(/^careers\./, '');
    const d = await get(`https://${h}/api/apply/v2/jobs/${m[1]}?domain=${encodeURIComponent(domain)}`);
    if (!d || !d.job_description) return null;
    return { ok: true, source: 'Eightfold', title: d.name || '', location: d.location || '', comp: '', blocks: toBlocks(d.job_description) };
  }
  return null;
}

export async function handleJobDetail(req: Request, _env: unknown, url: URL): Promise<Response> {
  if (req.method !== 'GET') return out({ ok: false, error: 'method' }, 405, false);
  let u: URL; try { u = new URL(url.searchParams.get('url') || ''); } catch { return out({ ok: false, error: 'bad_url' }, 400, false); }
  if (u.protocol !== 'https:' || /^(\d+\.){3}\d+$|localhost$|\.local$|\.internal$/i.test(u.hostname)) return out({ ok: false, error: 'bad_url' }, 400, false);
  const cache = (globalThis as any).caches ? (caches as any).default as Cache : null, key = new Request('https://cache.caravan/job-detail/v1?u=' + encodeURIComponent(u.toString()));
  if (cache) { const c = await cache.match(key).catch(() => null); if (c) return c; }
  let d: Detail | null = null, err = 'unsupported';
  try { d = await load(u); if (!d) err = 'not_found'; } catch (e: any) { err = /http_404|http_410/.test(String(e && e.message)) ? 'closed' : 'unavailable'; }
  const res = d && d.blocks.length ? out(d) : out({ ok: false, error: d ? 'empty' : err }, 200, err !== 'unavailable');
  if (cache && res.headers.get('cache-control')!.includes('max-age')) await cache.put(key, res.clone()).catch(() => {});
  return res;
}

// Pass 195: the same loader, for /api/job-brief
export async function loadJobDetail(u: URL): Promise<Detail | null> { return load(u); }
export type JobDetail = Detail;
