'use client';
import { useEffect, useRef, useState } from 'react';
import { Heart, ImagePlus, MessageCircle, X } from 'lucide-react';
import { Segmented } from '@/components/ui/Segmented';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useToast } from '@/components/shell/Toast';
import { useAsync } from '@/lib/hooks';
import { useSession } from '@/lib/auth';
import { ago, rpc, sayError, select, shrinkPhoto, upload } from '@/lib/sb';
import { Empty, LinkBtn, PageHeader, SignInCard } from './common';
import { CampusScopePill } from './CampusScopePill';
import { atCampus, showAllCampuses, useCampusScope } from '@/lib/campusScope';
import { campusLabel } from '@/lib/campuses';

/** One row of feed_checkins(): the main app's member posts (photo, tip, check-in, event), as the database returns them. */
interface Post {
  id: string; user_id: string; author: string; avatar_url: string | null; kind: string; body: string | null; activity: string | null;
  media: { url: string; type?: string; role?: string }[] | null; place_name: string | null; neighborhood: string | null; city: string | null; lat_r?: number | null; lng_r?: number | null;
  event_title: string | null; tags: string[] | null; created_at: string; likes: number; liked: boolean; comments: number; mine: boolean; school: string | null;
}
interface Comment { id: string; parent_id: string | null; author: string; body: string; created_at: string }

type Scope = 'all' | 'following';

/**
 * Feed (Dec 14, 2026 migration): members' posts from the main Caravan app, in the database's own order (newest first) and
 * with its visibility rules (everyone, or followers only). Likes, comments and new posts go through the same functions.
 * Members only: the database answers nothing to signed-out visitors.
 */
export function FeedPage({ compact = false, scope: firstScope = 'all', author, share = false }: { compact?: boolean; scope?: Scope; author?: string; share?: boolean }) {
  const session = useSession();
  const [scope, setScope] = useState<Scope>(firstScope);
  const res = useAsync(() => session ? rpc<Post[]>('feed_checkins', { p_scope: scope, p_lat: null, p_lng: null, p_miles: 25, p_limit: 60 }) : Promise.resolve([] as Post[]), [session?.user.id, scope]);
  const [posts, setPosts] = useState<Post[]>([]);
  useEffect(() => { if (res.data) setPosts(res.data); }, [res.data]);
  const [comments, setComments] = useState<Post | null>(null), [compose, setCompose] = useState(false);
  const toast = useToast();
  // Dec 15, 2026: the full Feed shows one campus (profile, or location after a tap); the small copies in chat answers don't.
  const cscope = useCampusScope(), campus = compact || author ? null : cscope.campus;

  const like = async (p: Post) => {
    setPosts(ps => ps.map(x => x.id === p.id ? { ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) } : x));
    try { const n = await rpc<number>('toggle_feed_like', { p_id: p.id }); setPosts(ps => ps.map(x => x.id === p.id ? { ...x, likes: n } : x)); }
    catch (e) { setPosts(ps => ps.map(x => x.id === p.id ? p : x)); toast(sayError(e)); }
  };

  const who = author?.toLowerCase();
  const byAuthor = who ? posts.filter(p => p.author.toLowerCase().split(' ')[0] === who || p.author.toLowerCase().startsWith(who)) : posts;
  const shown = campus ? byAuthor.filter(p => atCampus(campus, { school: p.school, lat: p.lat_r, lng: p.lng_r })) : byAuthor;
  const body = !session ? <SignInCard text={share ? 'Sign in to share what you’re up to.' : 'Sign in to see what members are up to.'} />
    : res.loading && !res.data ? <Skeleton rows={3} /> : res.error ? <ErrorBox error={res.error} retry={res.reload} />
    : shown.length ? (
      <ul aria-label="Posts" className="grid gap-3">
        {shown.slice(0, compact ? 3 : 60).map(p => (
          <li key={p.id}>
            <article className="glass-card grid gap-2.5 rounded-xl2 p-4">
              <header className="flex items-center gap-3">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-white/[0.08] text-sm font-semibold text-ink">
                  {p.avatar_url ? <img src={p.avatar_url} alt="" className="h-full w-full object-cover" /> : p.author.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ink">{p.author}{p.mine ? <span className="font-normal text-ink-faint"> · you</span> : null}</p>
                  <p className="text-[13px] text-ink-faint">{[ago(p.created_at), p.place_name || p.neighborhood || p.city, p.school].filter(Boolean).join(' · ')}</p>
                </div>
              </header>
              {p.event_title && <p className="text-[13px] font-medium text-ink-soft">At {p.event_title}</p>}
              {p.body && <p dir="auto" className="whitespace-pre-line text-[15px] leading-relaxed text-ink [overflow-wrap:anywhere]">{p.body}</p>}
              {(p.media ?? []).filter(m => m.role !== 'selfie' && m.type !== 'video').length > 0 && (
                <div className="flex snap-x gap-2 overflow-x-auto">
                  {(p.media ?? []).filter(m => m.role !== 'selfie' && m.type !== 'video').map((m, i) => <img key={i} src={m.url} alt="" loading="lazy" className="max-h-80 w-auto max-w-full snap-start rounded-xl object-cover" />)}
                </div>
              )}
              {p.tags?.length ? <p className="text-[13px] text-ink-faint">{p.tags.join(' · ')}</p> : null}
              <div className="-mb-1 flex gap-1 border-t border-white/[0.06] pt-1.5">
                <LinkBtn onClick={() => like(p)} pressed={p.liked}><Heart size={16} aria-hidden fill={p.liked ? 'currentColor' : 'none'} /><span className="tabular-nums">{p.likes || ''}</span> {p.liked ? 'Liked' : 'Like'}</LinkBtn>
                <LinkBtn onClick={() => setComments(p)}><MessageCircle size={16} aria-hidden /><span className="tabular-nums">{p.comments || ''}</span> Comment{p.comments === 1 ? '' : 's'}</LinkBtn>
              </div>
            </article>
          </li>
        ))}
      </ul>
    ) : share ? null : campus && byAuthor.length ? <Empty action={<LinkBtn onClick={showAllCampuses}>Show all campuses</LinkBtn>}>No posts from {campusLabel(campus)} yet.</Empty>
    : <Empty action={<LinkBtn onClick={() => setCompose(true)}>Write the first post</LinkBtn>}>{author ? `No recent posts from ${author}.` : scope === 'following' ? 'No posts yet from people you follow.' : 'No posts yet.'}</Empty>;

  return (
    <div className={compact ? 'grid min-w-0 gap-3' : 'mx-auto grid w-full max-w-2xl gap-4'}>
      {!compact && (
        <PageHeader title="Feed" intro="Photos, tips and check-ins from Caravan members, newest first.">
          {session && <button type="button" onClick={() => setCompose(true)} className="btn-primary h-11 px-5">New post</button>}
        </PageHeader>
      )}
      {session && share && <InlineCompose onDone={res.reload} />}
      {session && !compact && !author && <CampusScopePill scope={cscope} />}
      {session && !compact && <Segmented label="Whose posts" value={scope} onChange={v => setScope(v as Scope)} options={[{ value: 'all', label: 'Everyone' }, { value: 'following', label: 'Following' }]} />}
      {body}
      <CommentsSheet post={comments} onClose={() => setComments(null)} onCount={(id, n) => setPosts(ps => ps.map(x => x.id === id ? { ...x, comments: n } : x))} />
      <ComposeSheet open={compose} onClose={() => setCompose(false)} onDone={() => { setCompose(false); res.reload(); }} />
    </div>
  );
}

function CommentsSheet({ post, onClose, onCount }: { post: Post | null; onClose: () => void; onCount: (id: string, n: number) => void }) {
  const [rows, setRows] = useState<Comment[] | null>(null), [text, setText] = useState(''), [parent, setParent] = useState<Comment | null>(null), [err, setErr] = useState('');
  const key = post ? 'fp:' + post.id : '';
  const load = async () => { if (!key) return; const r = await select<Comment[]>(`feed_comments?post_key=eq.${encodeURIComponent(key)}&select=id,parent_id,author,body,created_at&order=created_at&limit=200`, true); setRows(r); onCount(post!.id, r.length); };
  useEffect(() => { setRows(null); setParent(null); setText(''); setErr(''); if (key) load().catch(() => setRows([])); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    const v = text.trim(); if (!v || !post) return;
    if (/(https?:\/\/|www\.)/i.test(v)) { setErr('Links can’t be posted in comments.'); return; }
    try { await rpc('feed_comment_add', { p_post: key, p_parent: parent?.id ?? null, p_body: v }); setText(''); setParent(null); setErr(''); await load(); }
    catch (e) { setErr(sayError(e, 'Couldn’t send that. Try again.')); }
  };
  const top = (rows ?? []).filter(r => !r.parent_id), kids = (id: string) => (rows ?? []).filter(r => r.parent_id === id);
  const Item = ({ r, sub }: { r: Comment; sub?: boolean }) => (
    <li className={`grid gap-0.5 ${sub ? 'ml-6' : ''}`}>
      <p className="text-[14px]"><b className="font-semibold text-ink">{r.author}</b> <span className="text-ink-faint">{ago(r.created_at)}</span></p>
      <p dir="auto" className="text-[15px] text-ink [overflow-wrap:anywhere]">{r.body}</p>
      {!sub && <button type="button" onClick={() => setParent(r)} className="justify-self-start text-[13px] font-semibold text-brand hover:underline">Reply</button>}
    </li>
  );
  return (
    <GlassSheet open={!!post} onClose={onClose} title="Comments" initialFocus="#cm-in"
      footer={<form onSubmit={e => { e.preventDefault(); send(); }} className="grid gap-2">
        {parent && <p className="flex items-center gap-2 text-[13px] text-ink-soft">Replying to {parent.author}<button type="button" onClick={() => setParent(null)} className="font-semibold text-brand">Cancel</button></p>}
        {err && <p role="alert" className="text-sm text-warm">{err}</p>}
        <div className="flex gap-2"><label htmlFor="cm-in" className="sr-only">Write a comment</label>
          <input id="cm-in" value={text} onChange={e => setText(e.target.value)} maxLength={400} placeholder="Add a comment…" className="field h-11 min-w-0 flex-1 rounded-full px-4 text-base" />
          <button type="submit" disabled={!text.trim()} className="btn-primary h-11 px-5">Send</button></div>
      </form>}>
      {rows === null ? <p className="text-[15px] text-ink-soft">Loading…</p> : top.length ? (
        <ul className="grid gap-4" aria-live="polite">{top.map(r => [<Item key={r.id} r={r} />, ...kids(r.id).map(k => <Item key={k.id} r={k} sub />)])}</ul>
      ) : <p className="text-[15px] text-ink-soft">No comments yet.</p>}
    </GlassSheet>
  );
}

/** A tip (text) or a photo post, everyone or followers only, through feed_checkin_create. No links (the database refuses them). */
function ComposeSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const session = useSession(), toast = useToast();
  const [text, setText] = useState(''), [files, setFiles] = useState<File[]>([]), [vis, setVis] = useState<'everyone' | 'followers'>('everyone');
  const [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const pick = useRef<HTMLInputElement>(null);
  const post = async () => {
    if (!session) return;
    const body = text.trim();
    if (!body && !files.length) { setErr('Write something or add a photo.'); return; }
    if (/(https?:\/\/|www\.)/i.test(body)) { setErr('Links can’t be posted here.'); return; }
    setErr('');
    try {
      const media: { url: string; role: string; type: string }[] = [];
      for (let i = 0; i < files.length; i++) {
        setBusy(`Uploading photo ${i + 1} of ${files.length}…`);
        media.push({ url: await upload('feed-media', `${session.user.id}/${Date.now().toString(36)}-${i}.jpg`, await shrinkPhoto(files[i]!)), role: 'main', type: 'image' });
      }
      setBusy('Posting…');
      await rpc('feed_checkin_create', { p: { kind: media.length ? 'photo' : 'tip', body, media, visibility: vis, precision: 'city', city: session.profile?.current_city ?? '' } });
      toast('Posted.'); setText(''); setFiles([]); onDone();
    } catch (e) { setErr(sayError(e, 'Couldn’t post right now. Try again.')); }
    finally { setBusy(''); }
  };
  return (
    <GlassSheet open={open} onClose={onClose} title="New post" initialFocus="#post-body"
      footer={<div className="grid gap-2">
        {err && <p role="alert" className="text-sm text-warm">{err}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm text-ink-soft">Who can see it
            <select value={vis} onChange={e => setVis(e.target.value as 'everyone' | 'followers')} className="field h-11 rounded-full px-3 text-sm"><option value="everyone">Everyone</option><option value="followers">Followers</option></select>
          </label>
          <button type="button" onClick={post} disabled={!!busy} className="btn-primary h-11 px-5">{busy || 'Post'}</button>
        </div>
      </div>}>
      <label htmlFor="post-body" className="sr-only">What’s happening</label>
      <textarea id="post-body" value={text} onChange={e => setText(e.target.value)} maxLength={600} rows={4} placeholder="Share a tip, a photo or what you’re up to."
        className="field w-full rounded-2xl px-4 py-3 text-base" />
      <div className="mt-3 flex flex-wrap gap-2">
        {files.map((f, i) => (
          <span key={i} className="relative h-20 w-20 overflow-hidden rounded-xl">
            <img src={URL.createObjectURL(f)} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setFiles(x => x.filter((_, j) => j !== i))} className="absolute right-0.5 top-0.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"><X size={14} aria-hidden /></button>
          </span>
        ))}
        {files.length < 4 && <button type="button" onClick={() => pick.current?.click()} className="btn-secondary h-20 w-20 flex-col justify-center gap-1 text-[13px]"><ImagePlus size={20} aria-hidden />Photo</button>}
      </div>
      <input ref={pick} type="file" accept="image/*" multiple hidden onChange={e => { setFiles(x => [...x, ...Array.from(e.target.files ?? [])].slice(0, 4)); e.target.value = ''; }} />
    </GlassSheet>
  );
}

/** Share what you're up to, right in the conversation: one box, an optional photo, who sees it, Post. */
function InlineCompose({ onDone }: { onDone: () => void }) {
  const session = useSession(), toast = useToast();
  const [text, setText] = useState(''), [file, setFile] = useState<File | null>(null), [vis, setVis] = useState<'everyone' | 'followers'>('everyone');
  const [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const pick = useRef<HTMLInputElement>(null);
  const post = async () => {
    if (!session) return;
    const body = text.trim();
    if (!body && !file) { setErr('Write something or add a photo.'); return; }
    if (/(https?:\/\/|www\.)/i.test(body)) { setErr('Links can’t be posted here.'); return; }
    setErr('');
    try {
      const media: { url: string; role: string; type: string }[] = [];
      if (file) { setBusy('Uploading photo…'); media.push({ url: await upload('feed-media', `${session.user.id}/${Date.now().toString(36)}-0.jpg`, await shrinkPhoto(file)), role: 'main', type: 'image' }); }
      setBusy('Posting…');
      await rpc('feed_checkin_create', { p: { kind: media.length ? 'photo' : 'tip', body, media, visibility: vis, precision: 'city', city: session.profile?.current_city ?? '' } });
      toast('Posted.'); setText(''); setFile(null); onDone();
    } catch (e) { setErr(sayError(e, 'Couldn’t post right now. Try again.')); }
    finally { setBusy(''); }
  };
  return (
    <form onSubmit={e => { e.preventDefault(); post(); }} className="glass-card grid gap-3 rounded-xl2 p-3">
      <label htmlFor="ic-body" className="sr-only">What are you up to?</label>
      <textarea id="ic-body" value={text} onChange={e => setText(e.target.value)} maxLength={600} rows={2} placeholder="What are you up to?"
        className="field w-full rounded-2xl px-4 py-3 text-base" />
      {file && (
        <span className="relative h-20 w-20 overflow-hidden rounded-xl">
          <img src={URL.createObjectURL(file)} alt="Your photo" className="h-full w-full object-cover" />
          <button type="button" aria-label="Remove photo" onClick={() => setFile(null)} className="absolute right-0.5 top-0.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"><X size={14} aria-hidden /></button>
        </span>
      )}
      {err && <p role="alert" className="text-sm text-warm">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => pick.current?.click()} aria-label="Add a photo" className="btn-icon"><ImagePlus size={20} aria-hidden /></button>
        <input ref={pick} type="file" accept="image/*" hidden onChange={e => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        <label className="sr-only" htmlFor="ic-vis">Who can see it</label>
        <select id="ic-vis" value={vis} onChange={e => setVis(e.target.value as 'everyone' | 'followers')} className="field h-11 rounded-full px-3 text-sm"><option value="everyone">Everyone</option><option value="followers">Followers</option></select>
        <button type="submit" disabled={!!busy || (!text.trim() && !file)} className="btn-primary ml-auto h-11 px-5">{busy || 'Post'}</button>
      </div>
    </form>
  );
}
