'use client';
import { useEffect, useId, useMemo, useState } from 'react';
import { ASK_FILTER_EVENT, readAskParams, type AskFilterDetail } from '@/lib/askFilter';
import { publishResults } from '@/lib/askResults';
import { ArrowUp, CheckCircle2, Link2, MessageCircle, Sparkles, Trash2 } from 'lucide-react';
import { HUB_ANSWERS, HUB_RANK, hubOf, sourceHost, useHub, type HubAnswer } from '@/lib/hubs';
import { HubChips } from '@/components/community/HubChips';
import { useSocialFeedV2 } from '@/lib/rollout';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { UniversalResults } from '@/components/search/UniversalResults';
import { useShell } from '@/components/shell/Shell';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, PageHeader, SearchField } from '@/components/features/common';
import { useSession } from '@/lib/auth';
import { universalSearch, type SearchResponse } from '@/lib/search';
import { caravanStore, useCaravan, type ThreadReply } from '@/lib/caravanStore';
import { PREVIEW_PERSONA } from '@/lib/samples/social';
import { useListMotion } from '@/components/motion/useListMotion';

/** Topics, each with the hashtag shown on posts. Older posts tagged 'o1' file under H-1B & O-1. */
export const TOPICS = [
  { k: 'f1', label: 'F-1 & SEVIS', tag: '#F1Visa' }, { k: 'opt', label: 'OPT / STEM OPT', tag: '#OPT' },
  { k: 'h1b', label: 'H-1B & O-1', tag: '#H1B' }, { k: 'admissions', label: 'US Admissions', tag: '#USAdmissions' },
] as const;
type Topic = (typeof TOPICS)[number]['k'];
const topicKey = (k: string): Topic => k === 'o1' ? 'h1b' : (TOPICS.find(t => t.k === k)?.k ?? 'f1');
const topicOf = (k: string) => TOPICS.find(t => t.k === topicKey(k))!;

/** Structured composer tags: where the asker is with their visa and their degree. Both optional. */
export const VISA_TAGS = ['F-1', 'OPT', 'STEM OPT', 'H-1B', 'O-1', 'Not on a visa yet'] as const;
export const DEGREE_TAGS = ['Applying', 'Admitted', "Bachelor's", "Master's", 'PhD', 'Graduated'] as const;

/** Starter questions: tapping one fills the composer. These are prompts, not posts. */
const STARTERS: { topic: Topic; q: string }[] = [
  { topic: 'f1', q: 'What should I bring to my F-1 visa interview?' },
  { topic: 'opt', q: 'When can I apply for the STEM OPT extension?' },
  { topic: 'h1b', q: 'Which employers are exempt from the H-1B cap?' },
  { topic: 'admissions', q: 'What financial documents do I need for an I-20?' },
];

/** One thread on the board: a question this member posted (this device only until the shared board exists). */
interface Thread {
  id: string; topic: string; question: string; context: string; visa: string; degree: string; who: string; when: string; mins: number;
  anon: boolean; replies: { id: string; who: string; text: string; mine: boolean; anon?: boolean }[];
}

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const TAG = 'inline-flex h-6 items-center rounded-md px-2 text-[12px]';

function UpBtn({ id, label }: { id: string; label: string }) {
  const up = useCaravan().upvotes.includes(id);
  return (
    <button type="button" aria-pressed={up} aria-label={`${up ? 'Remove upvote from' : 'Upvote'} ${label}`} onClick={() => caravanStore.upvoteAnswer(id)}
      className={`inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-[13px] font-semibold tabular-nums transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${up ? 'border-white/40 bg-white/[0.12] text-ink' : 'border-white/10 text-ink-soft hover:text-ink'}`}>
      <ArrowUp size={15} aria-hidden />{up ? 1 : 0}
    </button>
  );
}

function ThreadCard({ t, onOpen }: { t: Thread; onOpen: (ai: boolean) => void }) {
  const tp = topicOf(t.topic);
  return (
    <article aria-label={t.question} className="glass-card grid gap-3 rounded-xl2 p-4 pr-14">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-faint">
        <span className="font-semibold text-ink">{t.who}</span><span className="tabular-nums">· {t.when}</span>{!t.anon && <span className="text-ink-soft">· you</span>}
      </p>
      <button type="button" onClick={() => onOpen(false)} className="block text-left text-[16px] font-semibold leading-snug text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{t.question}</button>
      <p className="flex flex-wrap gap-1.5">
        <span className={`${TAG} bg-white/[0.1] font-semibold text-ink`}>{tp.tag}</span>
        {t.visa && <span className={`${TAG} border border-white/15 text-ink-soft`}>{t.visa}</span>}
        {t.degree && <span className={`${TAG} border border-white/15 text-ink-soft`}>{t.degree}</span>}
        {t.context && <span className={`${TAG} border border-white/15 text-ink-soft`}>{t.context}</span>}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onOpen(true)} aria-haspopup="dialog" className="btn-primary h-11 px-4">
          <Sparkles size={16} aria-hidden />Caravan’s answer
        </button>
        <button type="button" onClick={() => onOpen(false)} aria-haspopup="dialog" className="btn-secondary h-11 px-4 font-medium">
          <MessageCircle size={16} aria-hidden /><span className="tabular-nums">{t.replies.length}</span> {t.replies.length === 1 ? 'reply' : 'replies'}
        </button>
      </div>
    </article>
  );
}

/** Caravan's real answer for a thread (official pages, sources, not-legal-advice note), fetched when asked for. */
function CaravanAnswer({ t, auto }: { t: Thread; auto: boolean }) {
  const shell = useShell(), uid = useId();
  const [state, setState] = useState<{ busy: boolean; err: Error | null; r: SearchResponse | null }>({ busy: false, err: null, r: null });
  const run = async () => {
    setState({ busy: true, err: null, r: null });
    try { setState({ busy: false, err: null, r: await universalSearch(((ctx: string) => ctx ? `${t.question} (${ctx})` : t.question)([t.visa, t.degree, t.context].filter(Boolean).join(', ')), null, []) }); }
    catch (e) { setState({ busy: false, err: e as Error, r: null }); }
  };
  useEffect(() => { if (auto) void run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section aria-label="Caravan’s answer" aria-live="polite" className="grid gap-2">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink"><Sparkles size={16} aria-hidden />Caravan’s answer</h3>
      {state.busy ? <Skeleton rows={3} /> : state.err ? <ErrorBox error={state.err} retry={run} /> : state.r ? (
        <UniversalResults r={state.r} uid={uid} onClear={() => setState({ busy: false, err: null, r: null })} onSignIn={() => shell.openSignIn()} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[14px] text-ink-soft">Answers come from official government and school pages, with sources.</p>
          <button type="button" onClick={() => void run()} className="btn-secondary h-11 px-4 font-medium">Get Caravan’s answer</button>
        </div>
      )}
    </section>
  );
}

function ThreadSheet({ t, ai, me, onClose }: { t: Thread | null; ai: boolean; me: string; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState(''), [anon, setAnon] = useState(false);
  const close = () => { setText(''); onClose(); };
  return (
    <GlassSheet open={!!t} onClose={close} title={t?.question ?? 'Question'} description={t ? `${topicOf(t.topic).tag} · asked by ${t.who}` : undefined}>
      {t && (
        <div className="grid gap-5">
          {[t.visa, t.degree, t.context].some(Boolean) && <p className="text-[14px] text-ink-soft">Situation: {[t.visa, t.degree, t.context].filter(Boolean).join(' · ')}</p>}
          <CaravanAnswer key={t.id} t={t} auto={ai} />
          <section aria-label="Replies" className="grid gap-2">
            <h3 className="text-[15px] font-semibold text-ink">Replies <span className="font-normal tabular-nums text-ink-faint">{t.replies.length}</span></h3>
            {t.replies.length ? (
              <ul className="grid gap-2">
                {t.replies.map(r => (
                  <li key={r.id} className="glass-card flex gap-3 rounded-xl2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-ink">{r.who}{r.mine && !r.anon && <span className="font-normal text-ink-faint"> · you</span>}</p>
                      <p className="text-[14px] text-ink">{r.text}</p>
                    </div>
                    {!r.mine && <UpBtn id={r.id} label="this reply" />}
                  </li>
                ))}
              </ul>
            ) : <p className="text-[14px] text-ink-soft">No replies yet. Know the answer? Be the first.</p>}
          </section>
          <form className="grid gap-2" onSubmit={async e => {
            e.preventDefault(); if (text.trim().length < 2) return;
            await caravanStore.replyToThread(t.id, text, anon); setText('');
            toast('Reply saved on this device.');
          }}>
            <label className="grid gap-1 text-[13px] text-ink-faint">Your reply
              <textarea value={text} onChange={e => setText(e.target.value)} rows={2} maxLength={1000} placeholder="Share what worked for you"
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                className="field min-h-11 rounded-xl px-3 py-2.5 text-base text-ink" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex min-h-11 items-center gap-2 text-[14px] text-ink-soft"><input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} className="h-4 w-4" />Reply without my name</label>
              <button type="submit" disabled={text.trim().length < 2} className="btn-primary h-11 px-5">Reply as {anon ? 'Anonymous' : me}</button>
            </div>
          </form>
          <p className="text-[12px] text-ink-faint">Not legal advice. Check with your school’s international student office (DSO) or an immigration attorney.</p>
        </div>
      )}
    </GlassSheet>
  );
}

/** Dec 18, 2026 (socialFeedV2): one question answered by the Caravan team from an official page. Compact: status, topic,
 *  hub and reply count on one line; tapping anywhere on it opens the answer. */
function TeamThreadCard({ a, replies, onOpen }: { a: HubAnswer; replies: number; onOpen: () => void }) {
  const tp = topicOf(a.topic), hub = hubOf(a.hub);
  return (
    <article aria-label={a.question} className="glass-card relative grid gap-2 rounded-xl2 p-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-faint">
        <span data-tone="emerald" className={`${TAG} cat-pill gap-1 font-semibold`}><CheckCircle2 size={13} aria-hidden />Answered</span>
        <span className="font-semibold text-ink">Caravan team</span>{hub && <span>· {hub.label}</span>}
      </p>
      <h3 className="text-[16px] font-semibold leading-snug text-ink">
        <button type="button" onClick={onOpen} aria-haspopup="dialog" className="rounded text-left after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{a.question}</button>
      </h3>
      <p className="line-clamp-2 text-[14px] text-ink-soft">{a.answer}</p>
      <p className="flex flex-wrap items-center gap-2 text-[13px] text-ink-faint">
        <span className={`${TAG} bg-white/[0.1] font-semibold text-ink`}>{tp.tag}</span>
        <span className="inline-flex items-center gap-1 tabular-nums"><MessageCircle size={14} aria-hidden />{replies} {replies === 1 ? 'reply' : 'replies'}</span>
        <span>· from {sourceHost(a.source.url)}</span>
      </p>
    </article>
  );
}

function TeamThreadSheet({ a, me, onClose }: { a: HubAnswer | null; me: string; onClose: () => void }) {
  const toast = useToast(), state = useCaravan();
  const [text, setText] = useState(''), [anon, setAnon] = useState(false);
  const replies = a ? state.threadReplies[a.id] ?? [] : [];
  return (
    <GlassSheet open={!!a} onClose={() => { setText(''); onClose(); }} title={a?.question ?? 'Question'} description={a ? `${topicOf(a.topic).tag} · ${hubOf(a.hub)?.label ?? ''} · answered by the Caravan team` : undefined}>
      {a && (
        <div className="grid gap-5">
          <section aria-label="Caravan team’s answer" className="grid gap-3">
            <p className="text-[15px] leading-relaxed text-ink">{a.answer}</p>
            <a href={a.source.url} target="_blank" rel="noopener noreferrer" className="btn-primary h-11 justify-center px-5"><Link2 size={16} aria-hidden />Read on {sourceHost(a.source.url)}</a>
            <p className="text-[12px] text-ink-faint">From {a.source.title}. Not legal advice: check with your school’s international student office (DSO).</p>
          </section>
          <section aria-label="Replies" className="grid gap-2">
            <h3 className="text-[15px] font-semibold text-ink">Replies <span className="font-normal tabular-nums text-ink-faint">{replies.length}</span></h3>
            {replies.length ? (
              <ul className="grid gap-2">{replies.map(r => (
                <li key={r.id} className="glass-card rounded-xl2 p-3"><p className="text-[13px] font-semibold text-ink">{r.anon ? 'Anonymous' : me}<span className="font-normal text-ink-faint"> · you</span></p><p className="text-[14px] text-ink">{r.text}</p></li>
              ))}</ul>
            ) : <p className="text-[14px] text-ink-soft">No replies yet. Add what worked for you.</p>}
          </section>
          <form className="grid gap-2" onSubmit={async e => {
            e.preventDefault(); if (text.trim().length < 2) return;
            await caravanStore.replyToThread(a.id, text, anon); setText(''); toast('Reply saved on this device.');
          }}>
            <label className="grid gap-1 text-[13px] text-ink-faint">Your reply
              <textarea value={text} onChange={e => setText(e.target.value)} rows={2} maxLength={1000} placeholder="Share what worked for you"
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                className="field min-h-11 rounded-xl px-3 py-2.5 text-base text-ink" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex min-h-11 items-center gap-2 text-[14px] text-ink-soft"><input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} className="h-4 w-4" />Reply without my name</label>
              <button type="submit" disabled={text.trim().length < 2} className="btn-secondary h-11 px-5">Reply as {anon ? 'Anonymous' : me}</button>
            </div>
          </form>
        </div>
      )}
    </GlassSheet>
  );
}

type Sort = 'new' | 'top';

/**
 * Ask (Dec 16, 2026): the Q&A hub at /ask. Members ask about F-1, OPT, H-1B, O-1 and US admissions with structured visa and
 * degree tags; "Caravan's answer" runs Caravan's real answer search (official pages, sources, not-legal-advice note).
 * There are no example threads: the board shows only what this member posted, kept in caravanStore (caravan_v3_state)
 * on this device until the shared board moves to Workers / D1.
 */
export function QuestionsHub() {
  const questionsRef = useListMotion();
  const toast = useToast(), state = useCaravan(), session = useSession();
  const me = session ? (session.profile?.first_name ?? 'You') : PREVIEW_PERSONA.handle;
  const [topic, setTopic] = useState<Topic>('f1'), [context, setContext] = useState(''), [question, setQuestion] = useState(''), [anon, setAnon] = useState(false);
  const [visa, setVisa] = useState(''), [degree, setDegree] = useState('');
  const [feedTopic, setFeedTopic] = useState<'' | Topic>(''), [sort, setSort] = useState<Sort>('new'), [q, setQ] = useState('');
  const [open, setOpen] = useState<{ id: string; ai: boolean } | null>(null);
  const [focused, setFocused] = useState(false);
  const v2 = useSocialFeedV2(), [hub, setHub] = useHub(), [teamOpen, setTeamOpen] = useState<string | null>(null);
  const team = useMemo(() => HUB_ANSWERS.filter(a => hub === 'all' || a.hub === hub)
    .filter(a => !feedTopic || a.topic === feedTopic)
    .sort((a, b) => HUB_RANK[a.hub] - HUB_RANK[b.hub]), [hub, feedTopic]);
  /** The composer opens on first use (focus, a starter, or typing) and stays open. */
  const expanded = focused || !!question.trim() || !!context || !!visa || !!degree;

  const threads = useMemo<Thread[]>(() => state.questions.map(p => ({
    id: p.id, topic: topicKey(p.topic), question: p.question, context: p.context, visa: p.visa ?? '', degree: p.degree ?? '',
    who: p.anon ? 'Anonymous' : me, when: ago(p.at), mins: (Date.now() - new Date(p.at).getTime()) / 60000, anon: !!p.anon,
    replies: (state.threadReplies[p.id] ?? []).map((r: ThreadReply) => ({ id: r.id, who: r.anon ? 'Anonymous' : me, text: r.text, mine: true, anon: r.anon })),
  })), [state.questions, state.threadReplies, me]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = threads.filter(t => (!feedTopic || t.topic === feedTopic) &&
      words.every(w => `${t.question} ${t.context} ${t.visa} ${t.degree} ${topicOf(t.topic).tag}`.toLowerCase().includes(w)));
    const score = (t: Thread) => (state.upvotes.includes(t.id) ? 1 : 0) + t.replies.length * 2;
    return [...list].sort((a, b) => sort === 'top' ? score(b) - score(a) || a.mins - b.mins : a.mins - b.mins);
  }, [threads, feedTopic, q, sort, state.upvotes]);
  const openThread = threads.find(t => t.id === open?.id) ?? null;
  const filtered = !!(feedTopic || q || sort === 'top');
  const reset = () => { setFeedTopic(''); setQ(''); setSort('new'); };
  // Dec 16, 2026: no topic row or sort switch on the board; Ask Caravan sets them (?topic, ?sort, ?q).
  useEffect(() => {
    const apply = (p: Record<string, string>) => { setQ(p.q ?? ''); setFeedTopic(TOPICS.some(t => t.k === p.topic) ? p.topic as Topic : ''); setSort(p.sort === 'top' ? 'top' : 'new'); };
    const init = readAskParams('questions'); if (Object.keys(init).length) apply(init);
    const on = (e: Event) => { const d = (e as CustomEvent<AskFilterDetail>).detail; if (d?.section === 'questions') apply(d.params); };
    window.addEventListener(ASK_FILTER_EVENT, on);
    return () => window.removeEventListener(ASK_FILTER_EVENT, on);
  }, []);
  useEffect(() => {
    publishResults({ section: 'questions', loading: false, count: shown.length, total: threads.length,
      items: shown.slice(0, 5).map(t => ({ id: t.id, title: t.question, sub: [topicOf(t.topic).label, `${t.replies.length} repl${t.replies.length === 1 ? 'y' : 'ies'}`].join(' · ') })) });
  }, [shown, threads.length]);

  const post = async () => {
    const text = question.trim();
    if (text.length < 8) { toast('Write a full question (at least a few words).'); return; }
    if (/\b([A-Z]{3}\d{10}|N\d{10})\b/.test(text + context)) { toast('Remove case or SEVIS numbers before posting.'); return; }
    const p = await caravanStore.submitAskQuestion({ topic, context: context.trim(), question: text, ...(visa ? { visa } : {}), ...(degree ? { degree } : {}), ...(anon ? { anon } : {}) });
    setQuestion(''); setContext(''); setVisa(''); setDegree(''); setFocused(false); reset(); setSort('new');
    toast(session ? 'Posted on this device. The community board isn’t shared between members yet.' : 'Posted with the preview profile, on this device only.');
    setOpen({ id: p.id, ai: true });
  };

  const Row = ({ label, items, value, set }: { label: string; items: readonly string[]; value: string; set: (v: string) => void }) => (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <span className="text-[13px] text-ink-faint">{label} <span className="text-ink-faint/80">(optional)</span></span>
      <div className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map(v => <Chip key={v} on={value === v} onClick={() => set(value === v ? '' : v)}>{v}</Chip>)}
      </div>
    </div>
  );

  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader title="Q&A" intro="Ask about F-1, OPT, H-1B, O-1 and US admissions. Caravan answers from official pages, with sources, and students can reply." />
      {v2 && <HubChips hub={hub} setHub={setHub} />}

      <form className="glass-card grid gap-3 rounded-xl2 p-4" onSubmit={e => { e.preventDefault(); void post(); }} aria-label="Ask a question">
        <label className="grid gap-1 text-[13px] text-ink-faint">Your question
          <textarea value={question} onChange={e => setQuestion(e.target.value)} maxLength={400} rows={expanded ? 3 : 1} placeholder="What do you want to know?"
            onFocus={() => setFocused(true)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void post(); } }}
            className="field min-h-11 rounded-xl px-3 py-2.5 text-base text-ink" />
        </label>
        {expanded && <>
        <div role="group" aria-label="Topic" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TOPICS.map(t => <Chip key={t.k} on={topic === t.k} onClick={() => setTopic(t.k)}>{t.label}</Chip>)}
        </div>
        <Row label="Visa stage" items={VISA_TAGS} value={visa} set={setVisa} />
        <Row label="Degree stage" items={DEGREE_TAGS} value={degree} set={setDegree} />
        <label className="grid gap-1 text-[13px] text-ink-faint">Anything else about your situation (optional)
          <input value={context} onChange={e => setContext(e.target.value)} maxLength={80} placeholder="e.g. graduating May ’27, CS" className="field h-11 rounded-xl px-3 text-base text-ink" />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-11 items-center gap-2 text-[14px] text-ink-soft"><input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} className="h-4 w-4" />Post without my name</label>
          <button type="submit" className="btn-primary h-11 px-5">Post as {anon ? 'Anonymous' : me}</button>
        </div>
        <p className="text-[12px] text-ink-faint">Don’t include passport, SEVIS or case numbers.</p>
        </>}
      </form>

      <section aria-label="Starter questions" className="grid gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Need a start?</h2>
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          {STARTERS.map(s => (
            <li key={s.q} className="shrink-0"><button type="button" onClick={() => { setTopic(s.topic); setQuestion(s.q); }}
              className="glass-pill min-h-11 rounded-full px-4 text-left text-[14px] text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{s.q}</button></li>
          ))}
        </ul>
      </section>

      {v2 && <section aria-labelledby="team-h" className="grid gap-3">
        <h2 id="team-h" className="text-[17px] font-semibold tracking-display text-ink">Answered by the Caravan team</h2>
        {team.length ? <ul className="grid gap-3" aria-label="Answered questions">{team.map(a => (
          <li key={a.id}><TeamThreadCard a={a} replies={(state.threadReplies[a.id] ?? []).length} onOpen={() => setTeamOpen(a.id)} /></li>
        ))}</ul> : <Empty action={<LinkBtn onClick={() => { setHub('all'); setFeedTopic(''); }}>Show all hubs</LinkBtn>}>No answered questions here yet.</Empty>}
      </section>}

      <section aria-labelledby="board-h" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="board-h" className="text-[17px] font-semibold tracking-display text-ink">Your questions</h2>
          {filtered && <p className="text-[13px] text-ink-soft">{[feedTopic && topicOf(feedTopic).label, sort === 'top' && 'Most replies first'].filter(Boolean).join(' · ')}{' '}
            <button type="button" onClick={reset} className="min-h-11 font-medium text-ink underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear</button></p>}
        </div>
        {threads.length > 0 && <>
          <SearchField value={q} onChange={setQ} label="Search questions" placeholder="Search your questions" />
        </>}
        <p className="text-[13px] text-ink-faint">The shared board isn’t live yet, so questions and replies stay on this device.</p>
        {shown.length ? (
          <ul ref={questionsRef} className="grid gap-3" aria-label="Questions">
            {shown.map(t => (
              <li key={t.id} className="relative">
                <ThreadCard t={t} onOpen={ai => setOpen({ id: t.id, ai })} />
                <button type="button" aria-label="Delete your question" onClick={async () => { await caravanStore.deleteQuestion(t.id); toast('Question deleted.'); }}
                  className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-ink-faint hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                  <Trash2 size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : <Empty action={filtered ? <LinkBtn onClick={reset}>Show all questions</LinkBtn> : undefined}>{filtered ? 'No questions match.' : 'No questions yet. Ask the first one above.'}</Empty>}
      </section>

      <ThreadSheet t={openThread} ai={!!open?.ai} me={me} onClose={() => setOpen(null)} />
      <TeamThreadSheet a={HUB_ANSWERS.find(a => a.id === teamOpen) ?? null} me={me} onClose={() => setTeamOpen(null)} />
    </div>
  );
}
