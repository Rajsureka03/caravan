'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, CalendarPlus, Check, Heart, MapPin, MessageCircle, Send, ShieldCheck, Users, X } from 'lucide-react';
import { apple } from '@/components/motion/primitives';
import { findSensitive } from '@/lib/sensitive';
import { LISTING_CATEGORY_LABEL, type Listing } from '@/lib/samples/listings';
import { PLACE_KIND_ONE, type Place } from '@/lib/samples/places';
import { activityStore } from './activity';
import { ago, eventDate, fmtDay, type CvEvent, type Person, type Post } from './data';
import type { Chip, ListingDraft, PostDraft } from './engine';

const card = 'glass rounded-2xl p-4';
const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold';
const ghost = 'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-soft transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
export const Sample = () => <span className={`${pill} border border-dashed border-ink/25 text-ink-soft`}>Sample</span>;
const Reveal = ({ show, children }: { show: boolean; children: React.ReactNode }) => (
  <AnimatePresence initial={false}>
    {show && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={apple} className="overflow-hidden">{children}</motion.div>}
  </AnimatePresence>
);
const money = (n: number, per?: 'month') => (n === 0 ? 'Free' : `$${n.toLocaleString('en-US')}${per ? '/mo' : ''}`);

function ics(e: CvEvent) {
  const d = eventDate(e), [h = '0', rest = '0'] = e.time.split(':'), m = +rest.slice(0, 2), pm = /PM/.test(e.time);
  d.setHours((+h % 12) + (pm ? 12 : 0), m);
  const end = new Date(d.getTime() + e.hours * 3600e3), f = (x: Date) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Caravan//AskCaravan//EN', 'BEGIN:VEVENT', `UID:${e.id}@caravan`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(d)}`, `DTEND:${f(end)}`,
    `SUMMARY:${e.title} (Sample)`, `LOCATION:${e.place}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
}

export function EventCard({ e }: { e: CvEvent }) {
  const a = activityStore.use(), on = a.registered.includes(e.id);
  const left = e.capacity - e.going - (on ? 1 : 0), full = e.capacity - e.going <= 0;
  const toggle = () => activityStore.set(p => ({ ...p, registered: on ? p.registered.filter(x => x !== e.id) : [...p.registered, e.id] }));
  return (
    <article className={card} aria-label={e.title}>
      <div className="flex items-start gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink" aria-hidden>
          <span className="text-center text-[11px] font-semibold leading-tight">{eventDate(e).toLocaleDateString('en-US', { month: 'short' })}<br /><span className="text-lg tabular-nums">{eventDate(e).getDate()}</span></span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5"><h4 className="font-semibold text-ink">{e.title}</h4><Sample /></div>
          <p className="text-sm text-ink-soft">{fmtDay(e)} · {e.format === 'Online' ? 'Online' : `${e.place}, ${e.area}`}</p>
          <p className="mt-0.5 text-xs text-ink-faint">{e.host}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`${pill} ${full && !on ? 'bg-warm-soft text-warm' : 'bg-ink/[0.05] text-ink-soft'} tabular-nums`}><Users className="h-3 w-3" aria-hidden />{full && !on ? 'Full' : `${Math.max(left, 0)} spots left`}</span>
        <div className="ml-auto flex items-center gap-1">
          {on ? (
            <motion.span key="done" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={apple}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-50 px-4 text-sm font-semibold text-emerald-800" role="status">
              <Check className="h-4 w-4" aria-hidden />Registered
            </motion.span>
          ) : full ? (
            <button type="button" className="btn-secondary" disabled aria-disabled>Full</button>
          ) : (
            <button type="button" className="btn-primary" onClick={toggle}>Register</button>
          )}
        </div>
      </div>
      <Reveal show={on}>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-ink/[0.03] px-3 py-2 text-sm text-ink-soft">
          <span>{fmtDay(e)} · {e.hours} h · {e.place}</span>
          <a href={ics(e)} download={`${e.id}.ics`} className={`${ghost} -my-1 text-brand`}><CalendarPlus className="h-4 w-4" aria-hidden />Add to calendar</a>
          <button type="button" className={`${ghost} -my-1 ml-auto`} onClick={toggle}>Cancel registration</button>
        </div>
      </Reveal>
    </article>
  );
}

export function PersonCard({ p, why, area }: { p: Person; why: string; area?: string }) {
  const a = activityStore.use(), req = a.requests[p.id];
  const [open, setOpen] = useState(false), [intro, setIntro] = useState(false), [err, setErr] = useState('');
  const [note, setNote] = useState(`Hi ${p.name}! I’m new${area ? ` in ${area}` : ''} too. ${why.startsWith('Also into') ? `Saw we’re both into ${why.replace(/^Also into /, '').split(' · ')[0]}. ` : ''}Up for coffee sometime?`);
  const [msg, setMsg] = useState('');
  const send = () => {
    const bad = findSensitive(note); if (bad) return setErr(`This looks like it has ${bad}. Take it out before sending.`);
    activityStore.set(s => ({ ...s, requests: { ...s.requests, [p.id]: { note: note.trim() } } })); setOpen(false); setErr('');
  };
  const withdraw = () => activityStore.set(s => { const r = { ...s.requests }; delete r[p.id]; return { ...s, requests: r }; });
  const saveIntro = () => {
    const bad = findSensitive(msg); if (bad) return setErr(`This looks like it has ${bad}. Take it out before saving.`);
    activityStore.set(s => ({ ...s, requests: { ...s.requests, [p.id]: { note: s.requests[p.id]?.note ?? '', intro: msg.trim() } } })); setIntro(false); setErr('');
  };
  return (
    <article className={card} aria-label={p.name}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-soft text-xl" aria-hidden>{p.flag}</div>
        <div className="min-w-0 flex-1 basis-[calc(100%-3.75rem)] sm:basis-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4 className="font-semibold text-ink">{p.name}</h4>
            {p.verified && <ShieldCheck className="h-4 w-4 text-brand" aria-label="School email checked" />}
            <Sample />
          </div>
          <p className="text-sm text-ink-soft">{p.role} · {p.campus}</p>
          <p className="mt-1 text-sm font-medium text-brand-ink">{why}</p>
        </div>
        <div className="ml-auto shrink-0">
          {req ? (
            <span role="status" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-soft px-4 text-sm font-semibold text-brand-ink"><Check className="h-4 w-4" aria-hidden />Request sent</span>
          ) : (
            <button type="button" className="btn-primary" aria-expanded={open} onClick={() => setOpen(o => !o)}>Connect</button>
          )}
        </div>
      </div>
      <Reveal show={open && !req}>
        <div className="mt-3 rounded-xl border border-white/45 bg-white/15 p-3">
          <label htmlFor={`note-${p.id}`} className="text-xs font-semibold text-ink-soft">Your note to {p.name} (optional)</label>
          <textarea id={`note-${p.id}`} value={note} onChange={e => setNote(e.target.value.slice(0, 250))} rows={2} className="field mt-1 w-full resize-none px-3 py-2 text-sm" />
          <p className="mt-1 text-xs text-ink-faint">{p.name} will see your first name, school and this note. They can accept or ignore it.</p>
          {err && <p role="alert" className="mt-1 text-xs font-semibold text-warm">{err}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" className={ghost} onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={send}><Send className="h-4 w-4" aria-hidden />Send request</button>
          </div>
        </div>
      </Reveal>
      <Reveal show={!!req}>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-ink/[0.03] px-3 py-2 text-sm text-ink-soft">
          <span className="min-w-0 flex-1">{req?.intro ? `Intro saved: “${req.intro}”` : `Waiting for ${p.name} to accept.`}</span>
          {!intro && <button type="button" className={`${ghost} -my-1 text-brand`} onClick={() => { setMsg(req?.intro ?? ''); setIntro(true); }}><MessageCircle className="h-4 w-4" aria-hidden />{req?.intro ? 'Edit intro' : 'Write an intro'}</button>}
          <button type="button" className={`${ghost} -my-1`} onClick={withdraw}>Withdraw</button>
        </div>
        <Reveal show={intro}>
          <div className="mt-2 flex gap-2">
            <label htmlFor={`intro-${p.id}`} className="sr-only">Intro message to {p.name}</label>
            <input id={`intro-${p.id}`} value={msg} onChange={e => setMsg(e.target.value.slice(0, 300))} onKeyDown={e => e.key === 'Enter' && msg.trim() && saveIntro()}
              placeholder={`Sent to ${p.name} if they accept`} className="field h-11 min-w-0 flex-1 px-3 text-sm" />
            <button type="button" className="btn-primary" disabled={!msg.trim()} onClick={saveIntro}>Save</button>
          </div>
          {err && <p role="alert" className="mt-1 text-xs font-semibold text-warm">{err}</p>}
        </Reveal>
      </Reveal>
    </article>
  );
}

export function ListingRow({ l }: { l: Listing }) {
  const a = activityStore.use(), saved = a.saved.includes(l.id), sent = a.inquiries[l.id];
  const [open, setOpen] = useState(false), [err, setErr] = useState('');
  const [msg, setMsg] = useState(`Hi ${l.seller}, is the ${l.title.toLowerCase()} still available? I could ${l.category === 'housing' ? 'do a video tour' : 'pick it up'} this week.`);
  const send = () => {
    const bad = findSensitive(msg); if (bad) return setErr(`This looks like it has ${bad}. Take it out before sending.`);
    activityStore.set(s => ({ ...s, inquiries: { ...s.inquiries, [l.id]: msg.trim() } })); setOpen(false); setErr('');
  };
  return (
    <article className={card} aria-label={l.title}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4 className="font-semibold text-ink">{l.title}</h4><Sample />
            {l.status === 'pending' && <span className={`${pill} bg-warm-soft text-warm`}>On hold</span>}
          </div>
          <p className="text-sm text-ink-soft">{LISTING_CATEGORY_LABEL[l.category]} · {l.condition} · {l.area}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-faint">{l.seller}, {l.campus}{l.verified && <ShieldCheck className="h-3.5 w-3.5 text-brand" aria-label="School email checked" />} · {l.postedDaysAgo === 0 ? 'today' : `${l.postedDaysAgo} d ago`}</p>
        </div>
        <p className="shrink-0 text-lg font-semibold tabular-nums text-ink">{money(l.price, l.per)}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
        <button type="button" className={ghost} aria-pressed={saved} onClick={() => activityStore.set(s => ({ ...s, saved: saved ? s.saved.filter(x => x !== l.id) : [...s.saved, l.id] }))}>
          <Bookmark className={`h-4 w-4 ${saved ? 'fill-brand text-brand' : ''}`} aria-hidden />{saved ? 'Saved' : 'Save'}
        </button>
        {sent ? (
          <span role="status" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-soft px-4 text-sm font-semibold text-brand-ink"><Check className="h-4 w-4" aria-hidden />Message sent</span>
        ) : (
          <button type="button" className="btn-secondary" aria-expanded={open} onClick={() => setOpen(o => !o)}><MessageCircle className="h-4 w-4" aria-hidden />{l.category === 'housing' ? 'Inquire' : 'Message'}</button>
        )}
      </div>
      <Reveal show={open && !sent}>
        <div className="mt-2 rounded-xl border border-white/45 bg-white/15 p-3">
          <label htmlFor={`msg-${l.id}`} className="text-xs font-semibold text-ink-soft">Message to {l.seller}</label>
          <textarea id={`msg-${l.id}`} value={msg} onChange={e => setMsg(e.target.value.slice(0, 400))} rows={2} className="field mt-1 w-full resize-none px-3 py-2 text-sm" />
          {err && <p role="alert" className="mt-1 text-xs font-semibold text-warm">{err}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" className={ghost} onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" disabled={!msg.trim()} onClick={send}><Send className="h-4 w-4" aria-hidden />Send</button>
          </div>
        </div>
      </Reveal>
      {sent && <p className="mt-2 rounded-xl bg-ink/[0.03] px-3 py-2 text-sm text-ink-soft">You: “{sent}”</p>}
    </article>
  );
}

export function FeedRow({ p }: { p: Post }) {
  const a = activityStore.use(), liked = a.liked.includes(p.id), mine = a.replies[p.id] ?? [];
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [err, setErr] = useState('');
  const reply = () => {
    const bad = findSensitive(text); if (bad) return setErr(`This looks like it has ${bad}. Take it out before posting.`);
    activityStore.set(s => ({ ...s, replies: { ...s.replies, [p.id]: [...(s.replies[p.id] ?? []), text.trim()] } })); setText(''); setOpen(false); setErr('');
  };
  return (
    <article className={card} aria-label={`${p.kind} from ${p.author}`}>
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-sm" aria-hidden>{p.flag}</span>
        <p className="min-w-0 flex-1 text-sm"><span className="font-semibold text-ink">{p.author}</span> <span className="text-ink-faint">· {p.role} · {ago(p.minsAgo)}</span></p>
        <span className={`${pill} ${p.kind === 'Announcement' ? 'bg-brand-soft text-brand-ink' : 'bg-ink/[0.05] text-ink-soft'}`}>{p.kind}</span>
        <Sample />
      </div>
      <p className="mt-2 text-[15px] leading-relaxed text-ink">{p.text}</p>
      <div className="-mb-2 mt-1 flex items-center gap-1">
        <button type="button" className={ghost} aria-pressed={liked} aria-label={`Like, ${p.likes + (liked ? 1 : 0)} likes`}
          onClick={() => activityStore.set(s => ({ ...s, liked: liked ? s.liked.filter(x => x !== p.id) : [...s.liked, p.id] }))}>
          <motion.span key={String(liked)} initial={{ scale: liked ? 0.7 : 1 }} animate={{ scale: 1 }} transition={apple}><Heart className={`h-4 w-4 ${liked ? 'fill-rose-600 text-rose-600' : ''}`} aria-hidden /></motion.span>
          <span className="tabular-nums">{p.likes + (liked ? 1 : 0)}</span>
        </button>
        <button type="button" className={ghost} aria-expanded={open} onClick={() => setOpen(o => !o)}><MessageCircle className="h-4 w-4" aria-hidden />Reply <span className="tabular-nums">{p.replies + mine.length}</span></button>
      </div>
      {mine.map((r, i) => <p key={i} className="mt-2 rounded-xl bg-ink/[0.03] px-3 py-2 text-sm text-ink"><span className="font-semibold">You</span> · {r}</p>)}
      <Reveal show={open}>
        <div className="mt-2 flex gap-2">
          <label htmlFor={`reply-${p.id}`} className="sr-only">Reply to {p.author}</label>
          <input id={`reply-${p.id}`} value={text} onChange={e => setText(e.target.value.slice(0, 280))} onKeyDown={e => e.key === 'Enter' && text.trim() && reply()}
            placeholder={`Reply to ${p.author}`} className="field h-11 min-w-0 flex-1 px-3 text-sm" />
          <button type="button" className="btn-primary" disabled={!text.trim()} onClick={reply}>Reply</button>
        </div>
        {err && <p role="alert" className="mt-1 text-xs font-semibold text-warm">{err}</p>}
      </Reveal>
    </article>
  );
}

export function SpotRow({ place, why }: { place: Place; why: string }) {
  return (
    <article className="glass flex items-start gap-3 rounded-2xl p-4" aria-label={place.name}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink" aria-hidden><MapPin className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5"><h4 className="font-semibold text-ink">{place.name.replace(/^Sample:\s*/, '')}</h4>{place.sample && <Sample />}</div>
        <p className="text-xs text-ink-faint">{PLACE_KIND_ONE[place.kind]} · {place.area}</p>
        <p className="mt-1 text-sm font-medium text-brand-ink">{why}</p>
        <p className="mt-0.5 text-sm text-ink-soft">{place.blurb}</p>
      </div>
    </article>
  );
}

export function ChipRow({ chips, onChip, label }: { chips: Chip[]; onChip: (c: Chip) => void; label: string }) {
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label={label}>
      {chips.map(c => <li key={c.label}><button type="button" onClick={() => onChip(c)}
        className="inline-flex min-h-11 items-center rounded-full border border-brand/25 bg-white/[0.18] px-4 text-sm font-semibold text-brand transition-colors duration-150 hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{c.label}</button></li>)}
    </ul>
  );
}

export function DraftListingCard({ draft, onDone }: { draft: ListingDraft; onDone?: () => void }) {
  const [d, setD] = useState(draft), [state, setState] = useState<'draft' | 'published' | 'discarded'>('draft'), [err, setErr] = useState('');
  const publish = () => {
    if (d.title.trim().length < 3) return setErr('Give it a title of at least 3 letters.');
    const bad = findSensitive(d.title); if (bad) return setErr(`The title looks like it has ${bad}. Take it out first.`);
    activityStore.set(s => ({ ...s, myListings: [{ id: `my-${Date.now()}`, ...d, title: d.title.trim() }, ...s.myListings] })); setState('published'); setErr(''); onDone?.();
  };
  if (state === 'discarded') return <p className="text-sm text-ink-faint">Listing discarded.</p>;
  return (
    <article className="glass rounded-2xl p-4 ring-1 ring-brand/20" aria-label="Your listing preview">
      <p className="text-xs font-semibold text-ink-soft">{state === 'published' ? 'Published to the Market' : 'Preview: how buyers will see it'}</p>
      <div className="mt-2 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-full min-[420px]:basis-0">
          {state === 'draft' ? (
            <>
              <label htmlFor="dl-title" className="sr-only">Title</label>
              <input id="dl-title" value={d.title} onChange={e => setD({ ...d, title: e.target.value.slice(0, 70) })} className="field h-11 w-full px-3 font-semibold" />
            </>
          ) : <h4 className="font-semibold text-ink">{d.title}</h4>}
          <p className="mt-1 text-sm text-ink-soft">{LISTING_CATEGORY_LABEL[d.category]} · {d.area} · You</p>
        </div>
        {state === 'draft' ? (
          <label className="flex shrink-0 items-center gap-1 text-lg font-semibold text-ink"><span aria-hidden>$</span><span className="sr-only">Price in dollars</span>
            <input inputMode="numeric" value={d.price} onChange={e => setD({ ...d, price: +e.target.value.replace(/\D/g, '').slice(0, 5) || 0 })} className="field h-11 w-24 px-2 text-right tabular-nums" />{d.per && <span className="text-sm font-normal text-ink-soft">/mo</span>}
          </label>
        ) : <p className="shrink-0 text-lg font-semibold tabular-nums text-ink">{money(d.price, d.per)}</p>}
      </div>
      {err && <p role="alert" className="mt-2 text-xs font-semibold text-warm">{err}</p>}
      {state === 'draft' ? (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto basis-full text-xs text-ink-faint min-[420px]:basis-auto">Shown with your first name and school.</p>
          <button type="button" className={ghost} onClick={() => setState('discarded')}><X className="h-4 w-4" aria-hidden />Discard</button>
          <button type="button" className="btn-primary" onClick={publish}>Publish listing</button>
        </div>
      ) : <p role="status" className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-emerald-800"><Check className="h-4 w-4" aria-hidden />Published. In this preview it stays on this device.</p>}
    </article>
  );
}

export function DraftPostCard({ draft, onDone }: { draft: PostDraft; onDone?: () => void }) {
  const [text, setText] = useState(draft.text), [state, setState] = useState<'draft' | 'published' | 'discarded'>('draft'), [err, setErr] = useState('');
  const publish = () => {
    if (text.trim().length < 3) return setErr('Write a little more first.');
    const bad = findSensitive(text); if (bad) return setErr(`This looks like it has ${bad}. Take it out before posting.`);
    activityStore.set(s => ({ ...s, myPosts: [{ id: `mp-${Date.now()}`, text: text.trim(), tags: draft.tags }, ...s.myPosts] })); setState('published'); setErr(''); onDone?.();
  };
  if (state === 'discarded') return <p className="text-sm text-ink-faint">Post discarded.</p>;
  return (
    <article className="glass rounded-2xl p-4 ring-1 ring-brand/20" aria-label="Your post preview">
      <p className="text-xs font-semibold text-ink-soft">{state === 'published' ? 'Posted to the feed' : 'Preview: how it will look in the feed'}</p>
      <div className="mt-2 flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-fill text-xs font-semibold text-white" aria-hidden>You</span>
        <p className="text-sm"><span className="font-semibold text-ink">You</span> <span className="text-ink-faint">· just now</span></p>
      </div>
      {state === 'draft' ? (
        <><label htmlFor="dp-text" className="sr-only">Post text</label>
          <textarea id="dp-text" value={text} onChange={e => setText(e.target.value.slice(0, 280))} rows={3} className="field mt-2 w-full resize-none px-3 py-2 text-[15px]" /></>
      ) : <p className="mt-2 text-[15px] leading-relaxed text-ink">{text}</p>}
      {err && <p role="alert" className="mt-1 text-xs font-semibold text-warm">{err}</p>}
      {state === 'draft' ? (
        <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto basis-full text-xs tabular-nums text-ink-faint min-[420px]:basis-auto">{text.length}/280 · Everyone on Caravan can see it</p>
          <button type="button" className={ghost} onClick={() => setState('discarded')}><X className="h-4 w-4" aria-hidden />Discard</button>
          <button type="button" className="btn-primary" onClick={publish}>Post</button>
        </div>
      ) : <p role="status" className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-emerald-800"><Check className="h-4 w-4" aria-hidden />Posted. In this preview it stays on this device.</p>}
    </article>
  );
}

