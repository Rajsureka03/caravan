// Caravan Studio: make a post or story with the assistant (or by hand), then see it in an Instagram-style feed and profile.
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ANIMS, FONTS, PALETTES, PATTERNS, QUICK_STICKERS, applyChange, blankDraft, cleanSticker, finish, isEmpty, isLiveStory, uid, type Draft, type Item } from './model';
import { addPhoto, loadDraft, loadItems, member, photoList, removePhoto, saveDraft, saveItems, type Photo } from './store';
import { Canvas } from './Canvas';
const AssistantPanel = lazy(() => import('./ai'));

type View = 'create' | 'feed' | 'profile';
type AI = 'checking' | 'on' | 'off';
const VIEWS: [View, string][] = [['create', 'Create'], ['feed', 'Feed'], ['profile', 'Profile']];
const viewFromHash = (): View => { const h = location.hash.slice(1); return h === 'feed' || h === 'profile' ? h : 'create'; };
const when = (iso: string) => { const s = (Date.now() - new Date(iso).getTime()) / 1000; return s < 60 ? 'Just now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };

export function App() {
  const [view, setView] = useState<View>(viewFromHash);
  const [ai, setAi] = useState<AI>('checking');
  const [draft, setDraftState] = useState<Draft>(() => loadDraft() || blankDraft('post'));
  const [items, setItems] = useState<Item[]>(loadItems);
  const [photos, setPhotos] = useState<Photo[]>(photoList);
  const [play, setPlay] = useState(0);
  const [toast, setToast] = useState<{ t: string; view?: View } | null>(null);
  const [story, setStory] = useState<number | null>(null);   // open story viewer at index (of live stories)
  const [post, setPost] = useState<string | null>(null);     // open post viewer by id
  const me = member();

  useEffect(() => { const f = () => setView(viewFromHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => {   // is the assistant switched on? (503 = no ANTHROPIC_API_KEY yet; a network error = not on the Caravan site)
    fetch('/api/copilotkit/info', { headers: { accept: 'application/json' } }).then(r => setAi(r.ok ? 'on' : 'off')).catch(() => setAi('off'));
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);

  const setDraft = useCallback((d: Draft) => { setDraftState(d); saveDraft(d); }, []);
  const replay = useCallback(() => setPlay(p => p + 1), []);
  const change = (c: Record<string, unknown>, again = false) => { setDraft(applyChange(draft, c)); if (again) replay(); };
  const go = (v: View) => { location.hash = v === 'create' ? '' : v; setView(v); scrollTo({ top: 0 }); };

  const itemsRef = useRef(items); itemsRef.current = items;
  const draftRef = useRef(draft); draftRef.current = draft;
  const publish = useCallback(() => {
    const d = draftRef.current; if (isEmpty(d)) return;
    const it: Item = { ...finish(d), id: uid(), postedAt: new Date().toISOString() };
    const next = [it, ...itemsRef.current]; setItems(next); saveItems(next);
    setDraft(blankDraft(d.kind));
    setToast({ t: d.kind === 'story' ? 'Your story is up for 24 hours.' : 'Posted to your profile.', view: d.kind === 'story' ? undefined : 'profile' });
    if (d.kind === 'story') setStory(0);
  }, [setDraft]);
  const updateItem = (id: string, c: Partial<Item>) => { const next = items.map(i => i.id === id ? { ...i, ...c } : i); setItems(next); saveItems(next); };
  const removeItem = (id: string) => { const next = items.filter(i => i.id !== id); setItems(next); saveItems(next); setPost(null); setToast({ t: 'Deleted.' }); };

  const onPhoto = async (f: File | undefined) => {
    if (!f || !f.type.startsWith('image/')) return;
    const p = await addPhoto(f); setPhotos(photoList()); change({ photoId: p.id }, true);
    setToast({ t: ai === 'on' ? `Added "${p.name}". Tell the assistant what it's about.` : `Added "${p.name}".` });
  };

  const live = items.filter(isLiveStory);
  const posts = items.filter(i => i.kind === 'post');

  const body = (
    <div className="st">
      <header className="st-head">
        <div className="st-bar">
          <a className="st-back" href="/" aria-label="Back to Caravan">‹<span> Caravan</span></a>
          <span className="st-word">Studio<span>.</span></span>
          <nav className="st-tabs" aria-label="Studio">
            {VIEWS.map(([v, l]) => <a key={v} href={v === 'create' ? '#' : '#' + v} aria-current={view === v ? 'page' : undefined} onClick={e => { e.preventDefault(); go(v); }}>{l}</a>)}
          </nav>
        </div>
        <div className="st-chevrons" aria-hidden="true" />
      </header>

      <main id="main" className={`st-main st-v-${view}`}>
        <Stories live={live} me={me.name} onOpen={i => setStory(i)} onNew={() => { setDraft(applyChange(draft, { kind: 'story' })); go('create'); replay(); }} />

        {view === 'create' && (
          <section className="st-create" aria-label="Create">
            <div className="st-stage">
              <div className="st-kind" role="radiogroup" aria-label="Format">
                {(['post', 'story'] as const).map(k => <button key={k} type="button" role="radio" aria-checked={draft.kind === k} onClick={() => change({ kind: k }, true)}>{k === 'post' ? 'Post 4:5' : 'Story 9:16'}</button>)}
              </div>
              <div className={`st-frame st-frame-${draft.kind}`}>
                <Canvas d={draft} play={play} />
                {isEmpty(draft) && <div className="st-empty"><b>Your canvas</b><span>{ai === 'on' ? 'Tell the assistant what you want to share, or edit by hand below.' : 'Write a headline below to start.'}</span></div>}
              </div>
              {draft.kind === 'post' && (draft.caption || draft.hashtags.length > 0) && (
                <p className="st-caption"><b>{me.name || 'You'}</b> {draft.caption} {draft.hashtags.map(h => <span key={h} className="tag">#{h}</span>)}</p>
              )}
              <div className="st-actions">
                <label className="btn btn-line"><input type="file" accept="image/*" hidden onChange={e => { onPhoto(e.target.files?.[0]); e.target.value = ''; }} />{draft.photoId ? 'Change photo' : 'Add photo'}</label>
                <button type="button" className="btn btn-line" onClick={replay} disabled={draft.animation === 'none'}>Replay</button>
                <button type="button" className="btn btn-line" onClick={() => { setDraft(blankDraft(draft.kind)); replay(); }} disabled={isEmpty(draft)}>Start over</button>
                <button type="button" className="btn btn-red" onClick={publish} disabled={isEmpty(draft)}>{draft.kind === 'story' ? 'Share story' : 'Post'}</button>
              </div>
            </div>

            <aside className="st-ai" aria-label="Studio assistant">
              <div className="st-ai-head"><span className="st-ai-dot" aria-hidden="true">✦</span><div><b>Studio assistant</b><small>Describe it, it builds it. You decide what gets posted.</small></div></div>
              {ai === 'on' && <Suspense fallback={<p className="st-ai-note">Opening the assistant…</p>}><AssistantPanel draft={draft} setDraft={setDraft} replay={replay} publish={publish} photos={photos} me={me} /></Suspense>}
              {ai === 'checking' && <p className="st-ai-note">Connecting…</p>}
              {ai === 'off' && <p className="st-ai-note">The assistant isn't switched on for this site yet. You can still make posts and stories by hand with the controls under the canvas.</p>}
            </aside>
            <div className="st-edit"><Editor draft={draft} change={change} photos={photos} onRemovePhoto={async id => { await removePhoto(id); setPhotos(photoList()); if (draft.photoId === id) change({ photoId: null }, true); }} pickPhoto={id => change({ photoId: id }, true)} /></div>
          </section>
        )}

        {view === 'feed' && (
          <section className="st-feed" aria-label="Feed">
            <p className="st-note">Only you can see these for now: they're saved on this device.</p>
            {posts.length === 0 && <Empty onMake={() => go('create')} />}
            {posts.map(p => <FeedCard key={p.id} p={p} name={me.name} onLike={v => updateItem(p.id, { liked: v })} onSave={v => updateItem(p.id, { saved: v })} onOpen={() => setPost(p.id)} />)}
          </section>
        )}

        {view === 'profile' && (
          <section className="st-profile" aria-label="Your profile">
            <div className="pf-top">
              <div className="pf-av" aria-hidden="true">{(me.name || '✦').slice(0, 1).toUpperCase()}</div>
              <div className="pf-who">
                <h1>{me.name || 'Your studio'}</h1>
                <p>{[me.from && `From ${me.from}`, me.school || me.city].filter(Boolean).join(' · ') || 'Make your first post to fill your grid.'}</p>
                <ul className="pf-counts"><li><b>{posts.length}</b> {posts.length === 1 ? 'post' : 'posts'}</li><li><b>{live.length}</b> live {live.length === 1 ? 'story' : 'stories'}</li><li><b>{items.filter(i => i.saved).length}</b> saved</li></ul>
              </div>
            </div>
            {posts.length === 0 ? <Empty onMake={() => go('create')} /> : (
              <ul className="pf-grid">
                {posts.map(p => <li key={p.id}><button type="button" onClick={() => setPost(p.id)} aria-label={`Open post: ${p.headline || p.caption || 'untitled'}`}><Canvas d={p} size="thumb" /></button></li>)}
              </ul>
            )}
          </section>
        )}
      </main>

      {story !== null && live.length > 0 && <StoryViewer stories={live} start={Math.min(story, live.length - 1)} name={me.name} onClose={() => setStory(null)} />}
      {post && (() => { const p = items.find(i => i.id === post); return p ? <PostViewer p={p} name={me.name} onClose={() => setPost(null)} onLike={v => updateItem(p.id, { liked: v })} onSave={v => updateItem(p.id, { saved: v })} onDelete={() => removeItem(p.id)} onEdit={() => { setDraft({ ...p, id: uid() }); setPost(null); go('create'); replay(); }} /> : null; })()}
      {toast && <div className="st-toast" role="status">{toast.t}{toast.view && <button type="button" onClick={() => { go(toast.view!); setToast(null); }}>View</button>}</div>}
    </div>
  );

  return body;
}

function Empty({ onMake }: { onMake: () => void }) {
  return <div className="st-none"><p>No posts yet.</p><button type="button" className="btn btn-red" onClick={onMake}>Make your first post</button></div>;
}

function Stories({ live, me, onOpen, onNew }: { live: Item[]; me: string; onOpen: (i: number) => void; onNew: () => void }) {
  return (
    <div className="sr" aria-label="Stories">
      <button type="button" className="sr-item" onClick={onNew}><span className="sr-ring sr-new"><span className="sr-plus" aria-hidden="true">+</span></span><span className="sr-n">New story</span></button>
      {live.length > 0 && <button type="button" className="sr-item" onClick={() => onOpen(0)}><span className="sr-ring"><span className="sr-face"><Canvas d={live[0]} size="thumb" /></span></span><span className="sr-n">{me || 'Your story'}{live.length > 1 ? ` · ${live.length}` : ''}</span></button>}
    </div>
  );
}

function Heart({ on }: { on: boolean }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.5.7-1.3 2.2-2.5 4.3-2.5 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill={on ? '#D7262E' : 'none'} stroke={on ? '#D7262E' : 'currentColor'} strokeWidth="1.9" strokeLinejoin="round" /></svg>;
}
function Bookmark({ on }: { on: boolean }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4.2-6 4.2z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>;
}

// Double-tap (or double-click) the picture to like it, like Instagram; a heart pops once.
function useDoubleTap(onDouble: () => void) {
  const last = useRef(0); const [burst, setBurst] = useState(0);
  const onClick = () => { const t = Date.now(); if (t - last.current < 320) { onDouble(); setBurst(b => b + 1); last.current = 0; } else last.current = t; };
  return { onClick, burst };
}

function FeedCard({ p, name, onLike, onSave, onOpen }: { p: Item; name: string; onLike: (v: boolean) => void; onSave: (v: boolean) => void; onOpen: () => void }) {
  const dt = useDoubleTap(() => onLike(true));
  const [play, setPlay] = useState(0);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {   // the entrance animation plays when the post scrolls into view
    const el = ref.current; if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { setPlay(x => x + 1); io.disconnect(); } }), { threshold: 0.5 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return (
    <article className="fc" ref={ref}>
      <header className="fc-h"><span className="fc-av" aria-hidden="true">{(name || '✦').slice(0, 1).toUpperCase()}</span><b>{name || 'You'}</b><span className="fc-t">{when(p.postedAt)}</span><button type="button" className="fc-more" onClick={onOpen} aria-label="Open post">⋯</button></header>
      <div className="fc-pic" onClick={dt.onClick}>
        <Canvas d={p} play={play} />
        {dt.burst > 0 && <span key={dt.burst} className="fc-burst" aria-hidden="true"><Heart on /></span>}
      </div>
      <div className="fc-acts">
        <button type="button" className={`ib${p.liked ? ' on' : ''}`} aria-pressed={!!p.liked} aria-label="Like" onClick={() => onLike(!p.liked)}><Heart on={!!p.liked} /></button>
        <button type="button" className="ib" aria-label="Replay animation" onClick={() => setPlay(x => x + 1)} disabled={p.animation === 'none'}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
        <button type="button" className={`ib fc-save${p.saved ? ' on' : ''}`} aria-pressed={!!p.saved} aria-label="Save" onClick={() => onSave(!p.saved)}><Bookmark on={!!p.saved} /></button>
      </div>
      {(p.caption || p.hashtags.length > 0) && <p className="fc-cap"><b>{name || 'You'}</b> {p.caption} {p.hashtags.map(h => <span key={h} className="tag">#{h}</span>)}</p>}
    </article>
  );
}

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[data-first]')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {   // keep focus inside
        const f = [...ref.current.querySelectorAll<HTMLElement>('button, a[href], input, [tabindex="0"]')].filter(x => !x.hasAttribute('disabled'));
        if (!f.length) return; const a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    addEventListener('keydown', key); document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', key); document.body.style.overflow = ''; back?.focus?.(); };
  }, [onClose]);
  return ref;
}

function PostViewer({ p, name, onClose, onLike, onSave, onDelete, onEdit }: { p: Item; name: string; onClose: () => void; onLike: (v: boolean) => void; onSave: (v: boolean) => void; onDelete: () => void; onEdit: () => void }) {
  const ref = useDialog(onClose);
  const dt = useDoubleTap(() => onLike(true));
  const [play, setPlay] = useState(1);
  return (
    <div className="dlg-bg" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg pv" role="dialog" aria-modal="true" aria-label="Post" ref={ref}>
        <div className="pv-pic" onClick={dt.onClick}><Canvas d={p} play={play} />{dt.burst > 0 && <span key={dt.burst} className="fc-burst" aria-hidden="true"><Heart on /></span>}</div>
        <div className="pv-side">
          <header className="fc-h"><span className="fc-av" aria-hidden="true">{(name || '✦').slice(0, 1).toUpperCase()}</span><b>{name || 'You'}</b><span className="fc-t">{when(p.postedAt)}</span><button type="button" className="fc-more" data-first onClick={onClose} aria-label="Close">✕</button></header>
          <p className="fc-cap">{p.caption || <i>No caption</i>} {p.hashtags.map(h => <span key={h} className="tag">#{h}</span>)}</p>
          <div className="fc-acts">
            <button type="button" className={`ib${p.liked ? ' on' : ''}`} aria-pressed={!!p.liked} aria-label="Like" onClick={() => onLike(!p.liked)}><Heart on={!!p.liked} /></button>
            <button type="button" className="ib" aria-label="Replay animation" onClick={() => setPlay(x => x + 1)}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
            <button type="button" className={`ib fc-save${p.saved ? ' on' : ''}`} aria-pressed={!!p.saved} aria-label="Save" onClick={() => onSave(!p.saved)}><Bookmark on={!!p.saved} /></button>
          </div>
          <div className="ck-row"><button type="button" className="btn btn-line" onClick={onEdit}>Make a copy to edit</button><button type="button" className="btn btn-line btn-danger" onClick={() => { if (confirm('Delete this post? This can’t be undone.')) onDelete(); }}>Delete</button></div>
        </div>
      </div>
    </div>
  );
}

const STORY_MS = 5500;
function StoryViewer({ stories, start, name, onClose }: { stories: Item[]; start: number; name: string; onClose: () => void }) {
  const ref = useDialog(onClose);
  const [i, setI] = useState(start);
  const [paused, setPaused] = useState(false);
  const s = stories[i];
  const next = useCallback(() => setI(x => { if (x + 1 >= stories.length) { onClose(); return x; } return x + 1; }), [stories.length, onClose]);
  const prev = () => setI(x => Math.max(0, x - 1));
  useEffect(() => { if (paused) return; const t = setTimeout(next, STORY_MS); return () => clearTimeout(t); }, [i, paused, next]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); if (e.key === ' ') { e.preventDefault(); setPaused(p => !p); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [next]);
  if (!s) return null;
  return (
    <div className="dlg-bg sv-bg">
      <div className="sv" role="dialog" aria-modal="true" aria-label={`Story ${i + 1} of ${stories.length}`} ref={ref}>
        <div className="sv-bars" aria-hidden="true">{stories.map((_, k) => <span key={k}><i className={k < i ? 'full' : k === i ? (paused ? 'run paused' : 'run') : ''} style={{ animationDuration: STORY_MS + 'ms' }} key={k === i ? `${i}` : k} /></span>)}</div>
        <header className="sv-h"><span className="fc-av" aria-hidden="true">{(name || '✦').slice(0, 1).toUpperCase()}</span><b>{name || 'You'}</b><span className="fc-t">{when(s.postedAt)}</span>
          <button type="button" className="sv-x" onClick={() => setPaused(p => !p)} aria-label={paused ? 'Play' : 'Pause'}>{paused ? '▶' : '❚❚'}</button>
          <button type="button" className="sv-x" data-first onClick={onClose} aria-label="Close">✕</button></header>
        <Canvas d={s} play={i} />
        <button type="button" className="sv-tap sv-prev" onClick={prev} aria-label="Previous story" />
        <button type="button" className="sv-tap sv-next" onClick={next} aria-label="Next story" />
      </div>
    </div>
  );
}

function Editor({ draft, change, photos, pickPhoto, onRemovePhoto }: { draft: Draft; change: (c: Record<string, unknown>, again?: boolean) => void; photos: Photo[]; pickPhoto: (id: string) => void; onRemovePhoto: (id: string) => void }) {
  return (
    <details className="ed">
      <summary>Edit by hand</summary>
      <div className="ed-grid">
        <label>Headline<input value={draft.headline} maxLength={60} onChange={e => change({ headline: e.target.value })} placeholder="First day in Atlanta" /></label>
        <label>Small line above<input value={draft.kicker} maxLength={40} onChange={e => change({ kicker: e.target.value })} placeholder="Day 1" /></label>
        <label className="ed-wide">Caption<textarea value={draft.caption} maxLength={400} rows={2} onChange={e => change({ caption: e.target.value })} /></label>
        <label className="ed-wide">Hashtags<input value={draft.hashtags.map(h => '#' + h).join(' ')} onChange={e => change({ hashtags: e.target.value.split(/[\s,]+/) })} placeholder="#caravan #firstday" /></label>
        <fieldset className="ed-wide"><legend>Colors</legend>
          <div className="ed-swatches">{PALETTES.map(([a, b]) => <button key={a + b} type="button" aria-label={`Colors ${a} and ${b}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} aria-pressed={draft.from === a && draft.to === b} onClick={() => change({ from: a, to: b })} />)}
            <input type="color" aria-label="First color" value={draft.from.toLowerCase()} onChange={e => change({ from: e.target.value })} />
            <input type="color" aria-label="Second color" value={draft.to.toLowerCase()} onChange={e => change({ to: e.target.value })} />
            <input type="color" aria-label="Text color" value={draft.textColor.toLowerCase()} onChange={e => change({ textColor: e.target.value })} title="Text color" />
          </div></fieldset>
        <label>Texture<select value={draft.pattern} onChange={e => change({ pattern: e.target.value })}>{PATTERNS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <label>Lettering<select value={draft.font} onChange={e => change({ font: e.target.value })}>{FONTS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <label>Text position<select value={draft.place} onChange={e => change({ place: e.target.value })}><option value="top">Top</option><option value="center">Middle</option><option value="bottom">Bottom</option></select></label>
        <label>Align<select value={draft.align} onChange={e => change({ align: e.target.value })}><option value="center">Center</option><option value="left">Left</option></select></label>
        <fieldset className="ed-wide"><legend>Animation</legend><div className="ed-chips">{ANIMS.map(a => <button key={a.id} type="button" aria-pressed={draft.animation === a.id} onClick={() => change({ animation: a.id }, true)}>{a.label}</button>)}</div></fieldset>
        <fieldset className="ed-wide"><legend>Stickers</legend><div className="ed-chips">
          {QUICK_STICKERS.map((e, i) => <button key={e} type="button" aria-label={`Add ${e}`} disabled={draft.stickers.length >= 8} onClick={() => { const s = cleanSticker({ emoji: e, x: [14, 84, 20, 80, 50, 12, 88][(draft.stickers.length + i) % 7], y: [14, 16, 82, 84, 10, 50, 50][(draft.stickers.length + i) % 7], size: 56 }); if (s) change({ stickers: [...draft.stickers, s] }, true); }}>{e}</button>)}
          {draft.stickers.length > 0 && <button type="button" onClick={() => change({ stickers: [] })}>Clear</button>}
        </div></fieldset>
        <label>Postmark from<input value={draft.postmark?.from || ''} maxLength={24} onChange={e => change({ postmark: { from: e.target.value, to: draft.postmark?.to || '' } })} placeholder="Lagos" /></label>
        <label>Postmark to<input value={draft.postmark?.to || ''} maxLength={24} onChange={e => change({ postmark: { from: draft.postmark?.from || '', to: e.target.value } })} placeholder="Atlanta" /></label>
        {photos.length > 0 && <fieldset className="ed-wide"><legend>Your photos</legend><div className="ed-photos">
          {draft.photoId && <button type="button" onClick={() => change({ photoId: null }, true)}>No photo</button>}
          {photos.slice(0, 12).map(p => <span key={p.id} className="ed-ph"><button type="button" aria-pressed={draft.photoId === p.id} onClick={() => pickPhoto(p.id)}>{p.name}</button><button type="button" className="ed-ph-x" aria-label={`Remove ${p.name}`} onClick={() => onRemovePhoto(p.id)}>✕</button></span>)}
        </div></fieldset>}
      </div>
    </details>
  );
}
