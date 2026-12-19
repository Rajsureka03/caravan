'use client';
/**
 * Ask Caravan answers for the five intents (Dec 15, 2026): Discover, Marketplace (buy / sell), Feed and People.
 * Events go to universal search. Each answer is the action itself, with no intro paragraph or helper copy at rest:
 * a buy or sell question gets a few focused questions, then listings or a listing to post; Feed gets the posts (and a
 * box to share when asked); People gets members with what you have in common and a Connect button.
 * Everything reads and writes Caravan's live data through the same database functions the full pages use.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BadgeCheck, Check, ImagePlus, MessageCircle, UserPlus, X } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { useShell } from '@/components/shell/Shell';
import { useToast } from '@/components/shell/Toast';
import { useAsync } from '@/lib/hooks';
import { MAIN_APP, useSession } from '@/lib/auth';
import { rpc, sayError, select } from '@/lib/sb';
import { missingForWant, rankPeople, type Facts } from '@/lib/commonality';
import { CATS, CONDS, catLabel, loadListings, photo, price, sellProblem, submitListing, type Listing, type SellFields } from '@/components/features/MarketPage';
import { FeedPage } from '@/components/features/FeedPage';
import { ConnectSheet, name as memberName, type Member } from '@/components/features/PeoplePage';
import { MessageSheet } from '@/components/features/common';
import { Places } from './ChatModules';
import type { Intent, PeopleWant } from './intents';
import { MapAnswer } from '@/components/map/MapAnswer';
import { PLACE_KIND_LABEL } from '@/lib/samples/places';

export function IntentBlock({ intent, uid }: { intent: Intent; uid: string }) {
  switch (intent.kind) {
    case 'discover': return <Places uid={uid} seed={false} preset={{ place: intent.place, tags: intent.tags }} controls={false} />;
    case 'market': return <MarketChoice />;
    case 'buy': return <BuyFlow item={intent.item} />;
    case 'sell': return <SellFlow item={intent.item} />;
    case 'feed': return <FeedPage compact scope={intent.mode === 'following' ? 'following' : 'all'} share={intent.mode === 'share'} author={intent.who} />;
    case 'people': return <PeopleMatches want={intent.want} />;
    case 'map': return <MapAnswer intent={intent} />;
    default: return null;
  }
}

/** The one line Ask Caravan says above an answer. Short, and only where it says something the cards don't. */
export function intentLine(i: Intent): string | null {
  switch (i.kind) {
    case 'buy': return i.item ? `Let’s find you ${/^(a|an|some)\s/i.test(i.item) || /s$/.test(i.item) ? '' : 'a '}${i.item}.` : 'What are you shopping for?';
    case 'sell': return i.item ? `Let’s list your ${i.item}.` : 'Let’s list it.';
    case 'market': return 'Buying or selling?';
    case 'discover': return i.place ? `${PLACE_KIND_LABEL[i.place]} near Georgia Tech.` : 'Places near Georgia Tech.';
    case 'people': return i.want.name ? `Members named ${i.want.name}.` : 'Members you have things in common with.';
    case 'map': {
      const t = i.target ? i.target.replace(/\b\p{L}/gu, c => c.toUpperCase()) : '';
      if (i.show === 'food' && i.near) {
        const what = i.placeKind === 'bakery' ? 'Bakeries' : i.placeKind === 'bar' ? 'Bars' : 'Restaurants';
        return `${what} near ${i.near.replace(/\b\p{L}/gu, c => c.toUpperCase()).replace(/^Gatech$/, 'Georgia Tech')}.`;
      }
      if (i.show === 'food') return i.travel === 'walk' ? 'Restaurants near you, with walking times.' : 'Restaurants near you.';
      if (i.show === 'events') return 'Events near you on the map.';
      if (i.show === 'circle') return 'Your circle on the map.';
      if (t) return i.travel === 'walk' ? `Walking to ${t}.` : i.travel === 'transit' ? `Bus or train to ${t}.` : `${t} on the map.`;
      return 'Here’s the map.';
    }
    case 'feed': return i.mode === 'share' ? null : i.who ? `What ${i.who} is up to.` : i.mode === 'following' ? 'From people you follow.' : 'What members are up to.';
    default: return null;
  }
}

/* ------------------------------------------------------------------ small parts */

/** One focused question with its answers as choices. Answered, it folds into a line you can tap to change. */
function Ask({ q, answer, onEdit, children }: { q: string; answer?: string; onEdit?: () => void; children?: ReactNode }) {
  if (answer != null) return (
    <button type="button" onClick={onEdit} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl px-1 text-left text-[15px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
      <span className="text-ink-soft">{q}</span>
      <span className="truncate font-medium text-ink">{answer}</span>
    </button>
  );
  return (
    <fieldset className="grid min-w-0 gap-2.5">
      <legend className="pb-2.5 text-[16px] font-semibold tracking-tight text-ink">{q}</legend>
      {children}
    </fieldset>
  );
}
const Choices = ({ children }: { children: ReactNode }) => <div className="flex min-w-0 flex-wrap gap-2">{children}</div>;
const Steps = ({ children }: { children: ReactNode }) => <div className="glass-card grid min-w-0 gap-1 rounded-xl2 p-4">{children}</div>;

function SignInFirst({ text }: { text: string }) {
  const shell = useShell();
  return (
    <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl2 px-4 py-3">
      <p className="text-[15px] text-ink-soft">{text}</p>
      <button type="button" className="btn-secondary h-11 px-5 font-medium" onClick={shell.openSignIn}>Sign in</button>
    </div>
  );
}

/* ------------------------------------------------------------------ marketplace */

function MarketChoice() {
  const [pick, setPick] = useState<'buy' | 'sell' | null>(null);
  if (pick === 'buy') return <BuyFlow item="" />;
  if (pick === 'sell') return <SellFlow item="" />;
  return <Choices><Chip on={false} onClick={() => setPick('buy')}>Buy something</Chip><Chip on={false} onClick={() => setPick('sell')}>Sell something</Chip></Choices>;
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !['and', 'the', 'for', 'with', 'some', 'any', 'one'].includes(w)).map(w => w.replace(/(es|s)$/, ''));
const text = (l: Listing) => `${l.title} ${l.description ?? ''} ${catLabel(l.details?.cat)} ${l.details?.cat ?? ''}`.toLowerCase();
const BUDGETS: [number | null, string][] = [[25, 'Under $25'], [50, 'Under $50'], [100, 'Under $100'], [250, 'Under $250'], [null, 'Any price']];
type Cond = 'any' | 'good' | 'likenew';
const COND_Q: [Cond, string][] = [['any', 'Any condition'], ['good', 'Good or better'], ['likenew', 'Like new or new']];
const condOk = (l: Listing, c: Cond) => c === 'any' || (() => { const i = CONDS.indexOf(l.details?.cond ?? ''); return i >= 0 && i <= (c === 'likenew' ? 1 : 2); })();
const budgetOk = (l: Listing, b: number | null) => b == null || l.price_cents <= 0 || !!l.details?.free || l.price_cents <= b * 100;

/** Buying: what (if the question didn't say), budget, condition, pickup or delivery; then the listings that fit. */
export function BuyFlow({ item: first }: { item: string }) {
  const session = useSession(), shell = useShell();
  const res = useAsync(() => loadListings(null), []);
  const live = res.data?.live ?? [];
  const [want, setWant] = useState<{ text: string; cat: string } | null>(first ? { text: first, cat: '' } : null);
  const [typed, setTyped] = useState('');
  const [budget, setBudget] = useState<number | null | undefined>(undefined), [cond, setCond] = useState<Cond | undefined>(undefined);
  const [handoff, setHandoff] = useState<'pickup' | 'delivery' | undefined>(undefined);
  const [msg, setMsg] = useState<Listing | null>(null), [all, setAll] = useState(false);

  const ofItem = useMemo(() => !want ? live : live.filter(l => want.cat ? (l.details?.cat ?? 'other') === want.cat : words(want.text).every(w => text(l).includes(w))), [live, want]);
  const fit = ofItem.filter(l => budgetOk(l, budget ?? null) && condOk(l, cond ?? 'any'));
  const cats = CATS.filter(c => live.some(l => (l.details?.cat ?? 'other') === c[0]));
  const label = want ? (want.cat ? catLabel(want.cat) : want.text || 'Anything') : '';
  const done = want && budget !== undefined && cond !== undefined && handoff !== undefined;

  if (res.loading && !res.data) return <Skeleton rows={2} />;
  if (res.error) return <ErrorBox error={res.error} retry={res.reload} />;
  const none = want && !ofItem.length;
  const draft = (l: Listing) => `Hi! Is your “${l.title}” (${price(l)}) still available? ${handoff === 'delivery' ? 'Could you deliver it?' : 'I could pick it up.'}`;

  return (
    <div className="grid min-w-0 gap-3">
      <Steps>
        <Ask q="Looking for" answer={want ? label : undefined} onEdit={() => { setWant(null); setTyped(''); }}>
          <form className="flex min-w-0 gap-2" onSubmit={e => { e.preventDefault(); if (typed.trim()) setWant({ text: typed.trim(), cat: '' }); }}>
            <label className="sr-only" htmlFor="buy-what">What are you looking for?</label>
            <input id="buy-what" value={typed} onChange={e => setTyped(e.target.value)} maxLength={60} placeholder="A desk, a bike, a winter coat…" className="field h-11 min-w-0 flex-1 rounded-full px-4 text-base" />
            <button type="submit" disabled={!typed.trim()} className="btn-primary h-11 px-5">Next</button>
          </form>
          {cats.length > 0 && <Choices>{cats.map(([k, l]) => <Chip key={k} on={false} onClick={() => setWant({ text: '', cat: k })}>{l}</Chip>)}</Choices>}
        </Ask>
        {want && !none && (
          <Ask q="Budget" answer={budget === undefined ? undefined : BUDGETS.find(b => b[0] === budget)![1]} onEdit={() => setBudget(undefined)}>
            <Choices>{BUDGETS.map(([v, l]) => { const n = ofItem.filter(x => budgetOk(x, v)).length; return <Chip key={l} on={false} onClick={() => setBudget(v)}>{l} <span className="tabular-nums text-ink-faint">{n}</span></Chip>; })}</Choices>
          </Ask>
        )}
        {want && !none && budget !== undefined && (
          <Ask q="Condition" answer={cond ? COND_Q.find(c => c[0] === cond)![1] : undefined} onEdit={() => setCond(undefined)}>
            <Choices>{COND_Q.map(([v, l]) => { const n = ofItem.filter(x => budgetOk(x, budget) && condOk(x, v)).length; return <Chip key={v} on={false} onClick={() => setCond(v)}>{l} <span className="tabular-nums text-ink-faint">{n}</span></Chip>; })}</Choices>
          </Ask>
        )}
        {want && !none && cond !== undefined && (
          <Ask q="Getting it" answer={handoff ? (handoff === 'pickup' ? 'Pick up or meet' : 'Delivery') : undefined} onEdit={() => setHandoff(undefined)}>
            <Choices><Chip on={false} onClick={() => setHandoff('pickup')}>Pick up or meet</Chip><Chip on={false} onClick={() => setHandoff('delivery')}>Ask for delivery</Chip></Choices>
          </Ask>
        )}
      </Steps>

      {none && (
        <div className="grid gap-2">
          <p className="text-[15px] text-ink-soft">No listings for “{label}” right now.</p>
          <Choices>
            {live.length > 0 && <Chip on={false} onClick={() => setWant({ text: '', cat: '' })}>See all {live.length} listed</Chip>}
            <Chip on={false} onClick={() => setWant(null)}>Look for something else</Chip>
          </Choices>
        </div>
      )}
      {done && (fit.length ? (
        <>
          <p className="text-sm tabular-nums text-ink-soft" aria-live="polite">{fit.length} listing{fit.length === 1 ? '' : 's'}</p>
          <ul aria-label="Listings" className="grid gap-3">
            {fit.slice(0, all ? 60 : 3).map(l => (
              <li key={l.id} className="glass-card grid grid-cols-[72px_1fr] items-center gap-3 rounded-xl2 p-3">
                <span className="aspect-square overflow-hidden rounded-xl bg-white/[0.04]">{photo(l) ? <img src={photo(l)} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}</span>
                <div className="grid min-w-0 gap-1">
                  <p className="flex min-w-0 items-baseline gap-2"><span className="text-[17px] font-semibold tabular-nums text-ink">{price(l)}</span><span className="truncate text-[15px] text-ink">{l.title}</span></p>
                  <p className="truncate text-[13px] text-ink-faint">{[l.details?.cond, l.details?.area, l.seller_first].filter(Boolean).join(' · ')}</p>
                  {l.seller_id !== session?.user.id && (
                    <button type="button" className="btn-secondary h-11 justify-self-start px-4" onClick={() => session ? setMsg(l) : shell.openSignIn()}>
                      <MessageCircle size={16} aria-hidden />Message {l.seller_first || 'seller'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {fit.length > 3 && <button type="button" onClick={() => setAll(a => !a)} aria-expanded={all} className="btn-secondary h-11 w-full justify-center font-medium">{all ? 'Show fewer' : `Show all ${fit.length}`}</button>}
        </>
      ) : (
        <div className="grid gap-2">
          <p className="text-[15px] text-ink-soft">Nothing fits all of that yet.</p>
          <Choices>
            {budget != null && <Chip on={false} onClick={() => setBudget(null)}>Any price</Chip>}
            {cond !== 'any' && <Chip on={false} onClick={() => setCond('any')}>Any condition</Chip>}
          </Choices>
        </div>
      ))}
      <MessageSheet open={!!msg} onClose={() => setMsg(null)} to={msg ? { id: msg.seller_id, name: msg.seller_first || 'the seller' } : null} draft={msg ? draft(msg) : ''} />
    </div>
  );
}

const GUESS: [string, RegExp][] = [['furniture', /desk|chair|table|sofa|couch|bed frame|dresser|shelf|bookcase|lamp|mattress/], ['kitchen', /pan|pot|kettle|microwave|rice cooker|plates|utensil|toaster|blender|air fryer/],
  ['bedding', /bedding|sheet|duvet|pillow|comforter|blanket/], ['clothes', /coat|jacket|boots|clothes|shirt|dress|shoes|sweater/], ['bikes', /bike|bicycle|scooter|helmet/],
  ['electronics', /laptop|monitor|phone|ipad|tablet|keyboard|mouse|tv|headphones|printer|charger|camera/], ['books', /book|textbook|calculator|notes/], ['housing', /room|sublet|sublease|apartment|lease/]];
const guessCat = (s: string) => GUESS.find(([, r]) => r.test(s.toLowerCase()))?.[0] ?? '';

type SellStep = 'title' | 'cat' | 'cond' | 'price' | 'area' | 'desc' | 'photos';
const ORDER: SellStep[] = ['title', 'cat', 'cond', 'price', 'area', 'desc', 'photos'];

/** Selling: what it is, category, condition, price, pickup, a line about it and photos; then it goes to review. */
export function SellFlow({ item }: { item: string }) {
  const session = useSession(), toast = useToast();
  const clean = item.replace(/^./, c => c.toUpperCase());
  const [f, setF] = useState<SellFields>({ title: clean, price: '', free: false, cat: guessCat(item), cond: '', desc: '', area: session?.profile?.current_city ?? '' });
  const [step, setStep] = useState<SellStep>(clean.length >= 3 ? 'cat' : 'title');
  const [files, setFiles] = useState<File[]>([]), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [sent, setSent] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const urls = useMemo(() => files.map(x => URL.createObjectURL(x)), [files]);
  useEffect(() => () => urls.forEach(u => URL.revokeObjectURL(u)), [urls]);
  if (!session) return <SignInFirst text="Sign in to list something." />;
  if (sent) return (
    <div className="glass-card flex items-start gap-3 rounded-xl2 p-4">
      <Check size={20} aria-hidden className="mt-0.5 shrink-0 text-ink" />
      <p className="text-[15px] text-ink">“{f.title}” is in review. It goes live once the Caravan team approves it.</p>
    </div>
  );
  const set = (k: keyof SellFields, v: string | boolean) => { setF(x => ({ ...x, [k]: v })); setErr(''); };
  const at = ORDER.indexOf(step), past = (s: SellStep) => ORDER.indexOf(s) < at;
  const next = (check?: string) => { if (check) { setErr(check); return; } setErr(''); setStep(ORDER[at + 1] ?? 'photos'); };
  const edit = (s: SellStep) => () => { setErr(''); setStep(s); };
  const fld = 'field h-11 min-w-0 flex-1 rounded-full px-4 text-base';
  const Next = ({ check, label = 'Next' }: { check?: string; label?: string }) => <button type="submit" className="btn-primary h-11 px-5" onClick={e => { e.preventDefault(); next(check); }}>{label}</button>;
  const submit = async () => {
    const problem = sellProblem(files, f); if (problem) { setErr(problem); return; }
    try { await submitListing(session, files, f, setBusy); toast('Submitted for review.'); setSent(true); }
    catch (e) { setErr(sayError(e, 'Couldn’t submit that. Try again.')); }
    finally { setBusy(''); }
  };
  return (
    <Steps>
      {(step === 'title' || past('title')) && (
        <Ask q="What are you selling?" answer={past('title') ? f.title : undefined} onEdit={edit('title')}>
          <form className="flex min-w-0 gap-2"><label className="sr-only" htmlFor="sl-title">Item</label>
            <input id="sl-title" autoFocus value={f.title} onChange={e => set('title', e.target.value)} maxLength={80} placeholder="IKEA desk, white" className={fld} />
            <Next check={f.title.trim().length < 3 ? 'Give it a name (3 or more letters).' : ''} /></form>
        </Ask>
      )}
      {(step === 'cat' || past('cat')) && (
        <Ask q="Category" answer={past('cat') ? catLabel(f.cat) : undefined} onEdit={edit('cat')}>
          <Choices>{[...CATS].sort((a, b) => (b[0] === f.cat ? 1 : 0) - (a[0] === f.cat ? 1 : 0)).map(([k, l]) => <Chip key={k} on={f.cat === k} onClick={() => { set('cat', k); setStep('cond'); }}>{l}</Chip>)}</Choices>
        </Ask>
      )}
      {(step === 'cond' || past('cond')) && (
        <Ask q="Condition" answer={past('cond') ? f.cond : undefined} onEdit={edit('cond')}>
          <Choices>{CONDS.map(c => <Chip key={c} on={f.cond === c} onClick={() => { set('cond', c); setStep('price'); }}>{c}</Chip>)}</Choices>
        </Ask>
      )}
      {(step === 'price' || past('price')) && (
        <Ask q="Price" answer={past('price') ? (f.free ? 'Free' : `$${f.price}`) : undefined} onEdit={edit('price')}>
          <form className="flex min-w-0 flex-wrap gap-2"><label className="sr-only" htmlFor="sl-price">Price in dollars</label>
            <input id="sl-price" inputMode="decimal" value={f.price} onChange={e => { set('price', e.target.value.replace(/[^\d.]/g, '')); set('free', false); }} placeholder="$40" className={`${fld} max-w-[10rem]`} />
            <Next check={!(Number(f.price) > 0) ? 'Add a price, or choose Free.' : ''} />
            <Chip on={false} onClick={() => { setF(x => ({ ...x, free: true, price: '' })); setStep('area'); }}>It’s free</Chip></form>
        </Ask>
      )}
      {(step === 'area' || past('area')) && (
        <Ask q="Pickup" answer={past('area') ? (f.area || 'Ask me') : undefined} onEdit={edit('area')}>
          <form className="flex min-w-0 gap-2"><label className="sr-only" htmlFor="sl-area">Where and when buyers can pick it up</label>
            <input id="sl-area" value={f.area} onChange={e => set('area', e.target.value)} maxLength={60} placeholder="Midtown, weekday evenings" className={fld} /><Next /></form>
        </Ask>
      )}
      {(step === 'desc' || past('desc')) && (
        <Ask q="About it" answer={past('desc') ? f.desc : undefined} onEdit={edit('desc')}>
          <form className="grid gap-2"><label className="sr-only" htmlFor="sl-desc">Describe it</label>
            <textarea id="sl-desc" value={f.desc} onChange={e => set('desc', e.target.value)} maxLength={1000} rows={2} placeholder="Size, age, anything a buyer should know" className="field w-full rounded-2xl px-4 py-3 text-base" />
            <div className="flex justify-end"><Next check={f.desc.trim().length < 15 ? 'A sentence or two, please (15 or more letters).' : ''} /></div></form>
        </Ask>
      )}
      {step === 'photos' && (
        <Ask q="Photos">
          <div className="flex flex-wrap gap-2">
            {files.map((_, i) => (
              <span key={i} className="relative h-20 w-20 overflow-hidden rounded-xl">
                <img src={urls[i]} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setFiles(x => x.filter((_, j) => j !== i))} className="absolute right-0.5 top-0.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"><X size={14} aria-hidden /></button>
              </span>
            ))}
            {files.length < 8 && <button type="button" onClick={() => pick.current?.click()} className="btn-secondary h-20 w-20 flex-col justify-center gap-1 text-[13px]"><ImagePlus size={20} aria-hidden />Add</button>}
          </div>
          <input ref={pick} type="file" accept="image/*" multiple hidden onChange={e => { setFiles(x => [...x, ...Array.from(e.target.files ?? [])].slice(0, 8)); e.target.value = ''; setErr(''); }} />
          <button type="button" onClick={submit} disabled={!!busy || !files.length} className="btn-primary h-11 justify-self-end px-5">{busy || 'Submit for review'}</button>
        </Ask>
      )}
      {err && <p role="alert" className="pt-1 text-sm text-warm">{err}</p>}
    </Steps>
  );
}

/* ------------------------------------------------------------------ people */

type Row = Member & Facts & { hobbies?: string[] | null };

/** Members who meet the question, most in common first, each with a direct Connect. */
export function PeopleMatches({ want }: { want: PeopleWant }) {
  const session = useSession(), toast = useToast();
  const res = useAsync(async () => {
    if (!session) return null;
    const [rows, me] = await Promise.all([
      rpc<Row[]>('student_directory'),
      select<Facts[]>(`profiles?id=eq.${session.user.id}&select=country,school,school_unitid,major,field,languages,interests,hobbies,open_to`, true).then(r => r[0] ?? null).catch(() => null),
    ]);
    return { rows: rows.filter(r => !r.hidden && r.id !== session.user.id), me };
  }, [session?.user.id]);
  const [state, setState] = useState<Record<string, Member['state']>>({});
  const [connect, setConnect] = useState<Member | null>(null), [msg, setMsg] = useState<Member | null>(null), [all, setAll] = useState(false);
  if (!session) return <SignInFirst text="Sign in to find people you have things in common with." />;
  if (res.loading && !res.data) return <Skeleton rows={2} />;
  if (res.error) return <ErrorBox error={res.error} retry={res.reload} />;
  const me = res.data?.me ?? null, missing = missingForWant(me, want);
  if (missing) return (
    <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl2 px-4 py-3">
      <p className="text-[15px] text-ink-soft">Add your {missing} to your profile to match on it.</p>
      <a href={`${MAIN_APP}/#profile`} target="_blank" rel="noopener" className="btn-secondary h-11 px-5 font-medium">Edit profile</a>
    </div>
  );
  const list = rankPeople(res.data?.rows ?? [], me, want);
  const st = (m: Member) => state[m.id] ?? m.state;
  const respond = async (m: Member, accept: boolean) => {
    if (!m.request_id) return;
    setState(s => ({ ...s, [m.id]: accept ? 'connected' : 'none' }));
    try { await rpc('respond_connection_request', { p_id: m.request_id, p_accept: accept }); toast(accept ? `You’re connected with ${m.first_name ?? 'them'}.` : 'Request declined.'); }
    catch (e) { setState(s => ({ ...s, [m.id]: 'incoming' })); toast(sayError(e)); }
  };
  if (!list.length) return <p className="text-[15px] text-ink-soft">{want.name ? `No member named ${want.name} is shown on Caravan yet.` : 'No members match that yet.'}</p>;
  return (
    <div className="grid min-w-0 gap-3">
      <ul aria-label="Members" className="grid gap-3 sm:grid-cols-2">
        {list.slice(0, all ? 60 : 4).map(({ m, common }) => {
          const s = st(m);
          return (
            <li key={m.id} className="glass-card grid min-w-0 content-start gap-2.5 rounded-xl2 p-4">
              <div className="flex min-w-0 items-start gap-3">
                {m.avatar_url ? <img src={m.avatar_url} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
                  : <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-[15px] font-semibold text-ink">{memberName(m).slice(0, 1)}</span>}
                <div className="min-w-0">
                  <p className="flex items-center gap-1 font-semibold text-ink"><span className="truncate">{memberName(m)}</span>{m.verified && <BadgeCheck size={16} className="shrink-0 text-ink-soft" aria-label="School email verified" />}</p>
                  <p className="truncate text-[14px] text-ink-soft">{[m.major, m.school].filter(Boolean).join(' · ') || 'Caravan member'}</p>
                </div>
              </div>
              {common.length > 0 && (
                <ul aria-label="In common" className="flex flex-wrap gap-1.5">
                  {common.slice(0, 5).map(c => <li key={c} className="rounded-lg bg-white/[0.07] px-2 py-1 text-[13px] font-medium text-ink">{c}</li>)}
                </ul>
              )}
              <div className="pt-0.5">
                {s === 'connected' ? <button type="button" className="btn-secondary h-11 px-4" onClick={() => setMsg(m)}><MessageCircle size={16} aria-hidden />Message</button>
                  : s === 'incoming' ? <span className="flex gap-2"><button type="button" className="btn-primary h-11 px-4" onClick={() => respond(m, true)}>Accept</button><button type="button" className="btn-secondary h-11 px-4" onClick={() => respond(m, false)}>Decline</button></span>
                  : s === 'pending' ? <span className="inline-flex min-h-11 items-center gap-1 text-[14px] text-ink-faint"><Check size={16} aria-hidden />Request sent</span>
                  : <button type="button" className="btn-primary h-11 px-4" onClick={() => setConnect(m)}><UserPlus size={16} aria-hidden />Connect</button>}
              </div>
            </li>
          );
        })}
      </ul>
      {list.length > 4 && <button type="button" onClick={() => setAll(a => !a)} aria-expanded={all} className="btn-secondary h-11 w-full justify-center font-medium">{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
      <ConnectSheet m={connect} onClose={() => setConnect(null)} onSent={(id, connected) => { setState(s => ({ ...s, [id]: connected ? 'connected' : 'pending' })); setConnect(null); }} />
      <MessageSheet open={!!msg} onClose={() => setMsg(null)} to={msg ? { id: msg.id, name: msg.first_name || 'them' } : null} />
    </div>
  );
}

