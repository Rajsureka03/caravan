// ats-submit — Pass 268 (Dec 10, 2026, Raj): sends a Caravan Easy Apply application into the employer's own hiring
// system, using that employer's own API key (saved in Supabase Vault through employer_ats_connect) and the vendor's
// official application endpoint:
//   Greenhouse  POST https://boards-api.greenhouse.io/v1/boards/{board}/jobs/{id}         (Job Board API key, Basic auth)
//   Lever       POST https://api.lever.co/v0/postings/{site}/{postingId}?key={key}         (postings apply key)
//   Ashby       POST https://api.ashbyhq.com/applicationForm.submit                        (API key with candidatesWrite)
// Only roles the employer posted on Caravan and linked to a job in their system. Never scraped listings.
// Actions: submit {app} (the student, signed in, right after Send application) · sweep {key} (pg_cron, every 5 min)
//          test {employer} and job {employer, job_id} (an employer member checking the link).
import { createClient } from 'jsr:@supabase/supabase-js@2';
const SB_URL = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const db = createClient(SB_URL, SRK, { auth: { persistSession: false } });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });
const APP = 'https://caravan.rajsureka03.workers.dev/#jobs';
const NAMES: Record<string, string> = { greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby' };
type Sec = { provider: string; board: string | null; eu: boolean; api_key: string };
type Res = { ok: boolean; ref?: string; err?: string; permanent?: boolean };
const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const basic = (k: string) => 'Basic ' + btoa(k + ':');
const short = async (r: Response) => (r.status + ' ' + (await r.text().catch(() => '')).replace(/\s+/g, ' ')).slice(0, 300);
const transient = (s: number) => s === 408 || s === 429 || s >= 500;

async function who(req: Request) {
  const a = req.headers.get('authorization') || ''; if (!a.startsWith('Bearer ')) return null;
  const u = createClient(SB_URL, ANON, { global: { headers: { authorization: a } }, auth: { persistSession: false } });
  const { data } = await u.auth.getUser(); return data.user ? { id: data.user.id, c: u } : null;
}
async function secret(emp: string): Promise<Sec | null> { const { data } = await db.rpc('ats_secret', { p_employer: emp }); return (data && data[0]) || null; }
async function member(u: { c: ReturnType<typeof createClient> }, emp: string) { const { data } = await u.c.rpc('is_employer_member', { p_employer: emp }); return data === true; }

// Caravan answer for an outside question: same wording, or the obvious profile field
function answerFor(label: string, p: Record<string, any>, ans: { q: string; a: string }[]) {
  const n = norm(label); const hit = ans.find(x => norm(x.q) === n); if (hit) return hit.a;
  if (/linkedin/.test(n)) return p.linkedin || null;
  if (/website|portfolio|github/.test(n)) return p.website || null;
  if (/school|university|college/.test(n)) return p.school || null;
  if (/degree/.test(n)) return p.degree || null;
  if (/graduat/.test(n)) return p.graduation || null;
  if (/location|city|where.*based/.test(n)) return p.location || null;
  if (/authori[sz]ed.*work|legally.*work/.test(n)) return p.visa?.authorized || null;
  if (/sponsor/.test(n)) return p.visa?.sponsorNow || null;
  return null;
}
const yesno = (v: string | null) => v == null ? null : /^(y|yes|true)$/i.test(String(v)) ? true : /^(n|no|false)$/i.test(String(v)) ? false : null;

// ---------- Greenhouse ----------
async function ghSend(s: Sec, jobId: string, p: any, ans: any[], cover: string | null, cv: { bytes: Uint8Array; name: string } | null): Promise<Res> {
  const q = await fetch(`https://boards-api.greenhouse.io/v1/boards/${s.board}/jobs/${jobId}?questions=true`, { signal: AbortSignal.timeout(15000) });
  if (q.status === 404) return { ok: false, permanent: true, err: 'Greenhouse has no open job ' + jobId + ' on board ' + s.board };
  if (!q.ok) return { ok: false, permanent: !transient(q.status), err: 'Greenhouse job lookup ' + await short(q) };
  const job = await q.json(); const [first, ...rest] = String(p.name || '').trim().split(/\s+/);
  const body: Record<string, unknown> = { first_name: first || '', last_name: rest.join(' ') || first || '', email: p.email, phone: p.phone || undefined };
  if (cv) { body.resume_content = b64(cv.bytes); body.resume_content_filename = cv.name; }
  if (cover) body.cover_letter_text = cover;
  const STD = new Set(['first_name', 'last_name', 'email', 'phone', 'resume', 'resume_text', 'cover_letter', 'cover_letter_text']);
  const missing: string[] = [];
  for (const qu of job.questions || []) {
    for (const f of qu.fields || []) {
      if (STD.has(f.name)) { if (qu.required && /resume/.test(f.name) && !cv) missing.push(qu.label); continue; }
      if (f.type === 'input_file') { if (qu.required) missing.push(qu.label); continue; }
      const a = answerFor(qu.label, p, ans);
      if (a == null || a === '') { if (qu.required) missing.push(qu.label); continue; }
      if (f.type === 'multi_value_single_select' || f.type === 'multi_value_multi_select') {
        const vals = f.values || []; let v = vals.find((x: any) => norm(x.label) === norm(a));
        if (!v && yesno(a) != null) v = vals.find((x: any) => norm(x.label) === (yesno(a) ? 'yes' : 'no'));
        if (!v) { if (qu.required) missing.push(qu.label); continue; }
        body[f.name] = f.type === 'multi_value_multi_select' ? [v.value] : v.value;
      } else body[f.name] = String(a).slice(0, 10000);
    }
  }
  if (missing.length) return { ok: false, permanent: true, err: 'Required in Greenhouse but not answered on Caravan: ' + [...new Set(missing)].slice(0, 5).join('; ') + '. Add the same question to this role in Caravan.' };
  const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${s.board}/jobs/${jobId}`, { method: 'POST', signal: AbortSignal.timeout(30000),
    headers: { authorization: basic(s.api_key), 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.ok) { const t = await r.json().catch(() => ({})); return { ok: true, ref: t.id ? String(t.id) : 'accepted' }; }
  if (r.status === 401 || r.status === 403) return { ok: false, permanent: true, err: 'Greenhouse rejected the Job Board API key (' + r.status + '). Reconnect it in Caravan.' };
  return { ok: false, permanent: !transient(r.status), err: 'Greenhouse ' + await short(r) };
}

// ---------- Lever ----------
async function lvSend(s: Sec, postingId: string, p: any, cover: string | null, cv: { bytes: Uint8Array; name: string; type: string } | null): Promise<Res> {
  const base = s.eu ? 'https://api.eu.lever.co' : 'https://api.lever.co';
  const fd = new FormData(); fd.append('name', String(p.name || '')); fd.append('email', String(p.email || ''));
  if (p.phone) fd.append('phone', String(p.phone)); if (cover) fd.append('comments', cover); fd.append('source', 'Caravan');
  if (p.linkedin) fd.append('urls[LinkedIn]', String(p.linkedin)); if (p.website) fd.append('urls[Portfolio]', String(p.website));
  if (cv) fd.append('resume', new Blob([cv.bytes], { type: cv.type }), cv.name);
  const r = await fetch(`${base}/v0/postings/${encodeURIComponent(s.board || '')}/${encodeURIComponent(postingId)}?key=${encodeURIComponent(s.api_key)}`, { method: 'POST', body: fd, signal: AbortSignal.timeout(30000) });
  const t = await r.json().catch(() => null);
  if (r.ok && t && t.ok !== false) return { ok: true, ref: t.applicationId ? String(t.applicationId) : 'accepted' };
  if (r.status === 401 || r.status === 403) return { ok: false, permanent: true, err: 'Lever rejected the postings API key (' + r.status + '). Reconnect it in Caravan.' };
  return { ok: false, permanent: !transient(r.status), err: 'Lever ' + r.status + ' ' + JSON.stringify(t || {}).slice(0, 250) };
}

// ---------- Ashby ----------
async function ashInfo(s: Sec, id: string) {
  const r = await fetch('https://api.ashbyhq.com/jobPosting.info', { method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { authorization: basic(s.api_key), 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ jobPostingId: id }) });
  return { r, t: await r.json().catch(() => null) };
}
async function ashSend(s: Sec, postingId: string, p: any, ans: any[], cover: string | null, cv: { bytes: Uint8Array; name: string; type: string } | null): Promise<Res> {
  const { r: ir, t: info } = await ashInfo(s, postingId);
  if (ir.status === 401 || ir.status === 403) return { ok: false, permanent: true, err: 'Ashby rejected the API key (' + ir.status + '). It needs the candidatesWrite and job posting read permissions.' };
  if (!ir.ok || !info?.success) return { ok: false, permanent: !!info && !transient(ir.status), err: 'Ashby job lookup ' + ir.status + ' ' + JSON.stringify(info?.errors || info || '').slice(0, 200) };
  const sections = info.results?.applicationFormDefinition?.sections || [];
  const subs: { path: string; value: unknown }[] = [], missing: string[] = [];
  for (const sec of sections) for (const it of sec.fields || []) {
    const f = it.field || it, path = f.path, type = f.type, title = f.title || path, req = !!it.isRequired;
    let v: unknown = null;
    if (path === '_systemfield_name') v = p.name; else if (path === '_systemfield_email') v = p.email;
    else if (path === '_systemfield_resume') v = cv ? 'resume_1' : null;
    else if (type === 'Phone' || /phone/i.test(path)) v = p.phone || null;
    else if (type === 'File') v = null;
    else {
      const a = answerFor(title, p, ans);
      if (a != null && a !== '') {
        if (type === 'ValueSelect' || type === 'MultiValueSelect') { const o = (f.selectableValues || []).find((x: any) => norm(x.label) === norm(a) || (yesno(a) != null && norm(x.label) === (yesno(a) ? 'yes' : 'no'))); v = o ? (type === 'MultiValueSelect' ? [o.value] : o.value) : null; }
        else if (type === 'Boolean') v = yesno(a);
        else if (type === 'RichText') v = { type: 'PlainText', value: String(a) };
        else v = String(a);
      } else if (/cover/i.test(title) && cover) v = type === 'RichText' ? { type: 'PlainText', value: cover } : cover;
    }
    if (v == null || v === '') { if (req) missing.push(title); continue; }
    subs.push({ path, value: v });
  }
  if (missing.length) return { ok: false, permanent: true, err: 'Required in Ashby but not answered on Caravan: ' + missing.slice(0, 5).join('; ') + '. Add the same question to this role in Caravan.' };
  const fd = new FormData(); fd.append('jobPostingId', postingId); fd.append('applicationForm', JSON.stringify({ fieldSubmissions: subs }));
  if (cv) fd.append('resume_1', new Blob([cv.bytes], { type: cv.type }), cv.name);
  const r = await fetch('https://api.ashbyhq.com/applicationForm.submit', { method: 'POST', body: fd, signal: AbortSignal.timeout(30000), headers: { authorization: basic(s.api_key), accept: 'application/json' } });
  const t = await r.json().catch(() => null);
  if (r.ok && t?.success) {
    if (t.results?.blocked) return { ok: false, permanent: true, err: 'Ashby held this application back (the employer’s application limits).' };
    return { ok: true, ref: t.results?.submittedFormInstance?.id ? String(t.results.submittedFormInstance.id) : 'accepted' };
  }
  return { ok: false, permanent: !transient(r.status), err: 'Ashby ' + r.status + ' ' + JSON.stringify(t?.errors || t || '').slice(0, 250) };
}

async function processApp(id: string) {
  const now = new Date().toISOString();
  const { data: a } = await db.from('job_applications').update({ ats_next_at: new Date(Date.now() + 10 * 60e3).toISOString() })
    .eq('id', id).eq('ats_status', 'pending').eq('status', 'submitted').lte('ats_next_at', now).select('*').maybeSingle();
  if (!a) return { id, skipped: true };
  const { data: j } = await db.from('job_posts').select('id,title,employer_id,ats_job_id,employer:employers(name)').eq('id', a.job_id).maybeSingle();
  const s = j ? await secret(j.employer_id) : null;
  let res: Res;
  if (!j || !j.ats_job_id || !s) res = { ok: false, permanent: true, err: 'This role is no longer linked to a hiring system.' };
  else {
    let cv: { bytes: Uint8Array; name: string; type: string } | null = null;
    if (a.resume_path) { const d = await db.storage.from('resumes').download(a.resume_path);
      if (d.data) { const ext = (/\.(pdf|docx?)$/i.exec(a.resume_path) || ['.pdf'])[0].toLowerCase();
        cv = { bytes: new Uint8Array(await d.data.arrayBuffer()), name: (String(a.profile?.name || 'Resume').replace(/[^\w]+/g, '_') + ext), type: ext === '.pdf' ? 'application/pdf' : ext === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/msword' }; } }
    try {
      res = s.provider === 'greenhouse' ? await ghSend(s, j.ats_job_id, a.profile || {}, a.answers || [], a.cover_note, cv)
        : s.provider === 'lever' ? await lvSend(s, j.ats_job_id, a.profile || {}, a.cover_note, cv)
        : await ashSend(s, j.ats_job_id, a.profile || {}, a.answers || [], a.cover_note, cv);
    } catch (e) { res = { ok: false, err: String((e as Error).message || e).slice(0, 250) }; }
  }
  const n = (a.ats_attempts || 0) + 1, emp = (j as any)?.employer?.name || 'the employer', sys = NAMES[s?.provider || ''] || 'their hiring system';
  if (res.ok) {
    await db.from('job_applications').update({ ats_status: 'sent', ats_ref: res.ref || null, ats_error: null, ats_attempts: n, ats_sent_at: new Date().toISOString(), ats_next_at: null }).eq('id', id);
    if (j) await db.from('employer_ats').update({ last_ok_at: new Date().toISOString(), last_error: null }).eq('employer_id', j.employer_id);
    const to = String(a.profile?.email || '').toLowerCase();
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) await db.from('email_outbox').upsert({ user_id: a.user_id, kind: 'job_ats_delivered', ref: 'ats:' + id, to_email: to,
      subject: ('Delivered to ' + emp + ': ' + (j?.title || 'your application')).slice(0, 200),
      body_text: (`Your application for ${j?.title || 'the role'} at ${emp} is now in ${emp}'s hiring system (${sys}), the same place their recruiters review every applicant.` +
        `\n\n${res.ref && res.ref !== 'accepted' ? 'Their reference: ' + res.ref + '\n' : ''}Caravan reference: JA-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}` +
        `\n\n${emp} may also email you from their own system. Track or withdraw it in Caravan: ${APP}`).slice(0, 4000) }, { onConflict: 'user_id,kind,ref', ignoreDuplicates: true });
    return { id, ok: true };
  }
  const dead = res.permanent || n >= 5;
  await db.from('job_applications').update(dead ? { ats_status: 'failed', ats_error: res.err || 'failed', ats_attempts: n, ats_next_at: null }
    : { ats_error: res.err || 'retrying', ats_attempts: n, ats_next_at: new Date(Date.now() + 5 * 60e3 * 2 ** (n - 1)).toISOString() }).eq('id', id);
  if (j) await db.from('employer_ats').update({ last_error: res.err || 'failed' }).eq('employer_id', j.employer_id);
  return { id, ok: false, final: dead, err: res.err };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  let b: Record<string, any> = {}; try { b = await req.json(); } catch { /* empty */ }
  if (b.action === 'sweep') {
    const { data: c } = await db.from('ats_config').select('token').eq('id', 1).maybeSingle();
    if (!c || typeof b.key !== 'string' || b.key !== c.token) return json({ error: 'forbidden' }, 403);
    const { data: due } = await db.from('job_applications').select('id').eq('ats_status', 'pending').lte('ats_next_at', new Date().toISOString()).order('ats_next_at').limit(20);
    const out = []; for (const d of due || []) out.push(await processApp(d.id)); return json({ ok: true, n: out.length, out });
  }
  const u = await who(req); if (!u) return json({ error: 'not_signed_in' }, 401);
  if (b.action === 'submit') {
    const { data: a } = await db.from('job_applications').select('id,user_id').eq('id', String(b.app || '')).maybeSingle();
    if (!a || a.user_id !== u.id) return json({ error: 'not_found' }, 404);
    return json(await processApp(a.id));
  }
  if (b.action === 'test' || b.action === 'job') {
    const emp = String(b.employer || ''); if (!(await member(u, emp))) return json({ error: 'not_allowed' }, 403);
    const s = await secret(emp); if (!s) return json({ error: 'not_connected' }, 404);
    const set = (ok: boolean, err: string | null) => db.from('employer_ats').update(ok ? { last_ok_at: new Date().toISOString(), last_error: null } : { last_error: err }).eq('employer_id', emp);
    try {
      if (b.action === 'test') {
        if (s.provider === 'greenhouse') { const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${s.board}/jobs`, { signal: AbortSignal.timeout(15000) });
          if (!r.ok) { await set(false, 'Greenhouse board "' + s.board + '" not found'); return json({ ok: false, msg: 'Greenhouse has no public job board called "' + s.board + '". Check the board token (the part after boards.greenhouse.io/).' }); }
          const t = await r.json(); return json({ ok: true, msg: `Found your Greenhouse board with ${(t.jobs || []).length} open jobs. Greenhouse checks the API key itself on the first application.` }); }
        if (s.provider === 'lever') { const r = await fetch(`${s.eu ? 'https://api.eu.lever.co' : 'https://api.lever.co'}/v0/postings/${encodeURIComponent(s.board || '')}?mode=json&limit=200`, { signal: AbortSignal.timeout(15000) });
          if (!r.ok) { await set(false, 'Lever site "' + s.board + '" not found'); return json({ ok: false, msg: 'Lever has no site called "' + s.board + '"' + (s.eu ? ' in the EU region' : '') + '. Check the name after jobs.lever.co/.' }); }
          const t = await r.json(); return json({ ok: true, msg: `Found your Lever site with ${Array.isArray(t) ? t.length : 0} open postings. Lever checks the API key itself on the first application.` }); }
        const r = await fetch('https://api.ashbyhq.com/apiKey.info', { method: 'POST', signal: AbortSignal.timeout(15000), headers: { authorization: basic(s.api_key), 'content-type': 'application/json', accept: 'application/json' }, body: '{}' });
        const t = await r.json().catch(() => null);
        if (!r.ok || !t?.success) { await set(false, 'Ashby rejected the API key'); return json({ ok: false, msg: 'Ashby rejected this API key. Create one with the candidatesWrite and jobs read permissions.' }); }
        await set(true, null); return json({ ok: true, msg: 'Ashby accepted the API key.' });
      }
      const id = String(b.job_id || ''); if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) return json({ ok: false, msg: 'That job ID doesn’t look right.' });
      if (s.provider === 'greenhouse') { const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${s.board}/jobs/${id}?questions=true`, { signal: AbortSignal.timeout(15000) });
        if (!r.ok) return json({ ok: false, msg: 'Greenhouse has no open job ' + id + ' on your board.' }); const t = await r.json();
        const STD = /^(first_name|last_name|email|phone|resume|resume_text|cover_letter|cover_letter_text)$/;
        const req2 = (t.questions || []).filter((q: any) => q.required && !(q.fields || []).every((f: any) => STD.test(f.name))).map((q: any) => q.label);
        return json({ ok: true, title: t.title, required: req2 }); }
      if (s.provider === 'lever') { const r = await fetch(`${s.eu ? 'https://api.eu.lever.co' : 'https://api.lever.co'}/v0/postings/${encodeURIComponent(s.board || '')}/${encodeURIComponent(id)}?mode=json`, { signal: AbortSignal.timeout(15000) });
        if (!r.ok) return json({ ok: false, msg: 'Lever has no open posting ' + id + '.' }); const t = await r.json(); return json({ ok: true, title: t.text, required: [] }); }
      const { r, t } = await ashInfo(s, id); if (!r.ok || !t?.success) return json({ ok: false, msg: 'Ashby has no job posting ' + id + ' this key can see.' });
      const req2: string[] = []; for (const sec of t.results?.applicationFormDefinition?.sections || []) for (const it of sec.fields || []) { const f = it.field || it;
        if (it.isRequired && !/^_systemfield_(name|email|resume|phone)$/.test(f.path) && f.type !== 'Phone') req2.push(f.title || f.path); }
      return json({ ok: true, title: t.results?.title, required: req2 });
    } catch (e) { return json({ ok: false, msg: 'Couldn’t reach ' + (NAMES[s.provider] || 'the hiring system') + ' right now. Try again in a minute.' }); }
  }
  return json({ error: 'unknown_action' }, 400);
});
