'use client';
import { useEffect, useId, useMemo, useState } from 'react';
import { ArrowUp, MessageCircle, Sparkles, Trash2 } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { Segmented } from '@/components/ui/Segmented';
import { UniversalResults } from '@/components/search/UniversalResults';
import { useShell } from '@/components/shell/Shell';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, PageHeader, SearchField } from '@/components/features/common';
import { useSession } from '@/lib/auth';
import { universalSearch, type SearchResponse } from '@/lib/search';
import { caravanStore, useCaravan, type ThreadReply } from '@/lib/caravanStore';
import { PREVIEW_PERSONA, SAMPLE_PEER_ANSWERS, SAMPLE_THREADS } from '@/lib/samples/social';
import { SampleTag } from '../SampleTag';
import { SHOW_FILTER_PILLS } from '@/lib/uiFlags';

/** Topics, each with the hashtag shown on posts. */
export const TOPICS = [
  { k: 'admissions', label: 'US admissions', tag: '#USAdmissions' }, { k: 'f1', label: 'F-1 & SEVIS', tag: '#F1Visa' },
  { k: 'opt', label: 'OPT / STEM OPT', tag: '#OPT' }, { k: 'h1b', label: 'H-1B & cap-exempt', tag: '#H1B' },
  { k: 'o1', label: 'O-1 pathways', tag: '#O1' },
] as const;
type Topic = (typeof TOPICS)[number]['k'];
const topicOf = (k: string) => TOPICS.find(t => t.k === k) ?? TOPICS[0];

/** Starter questions (not trends: Caravan doesn't count questions yet). Tapping one fills the composer. */
const STARTERS: { topic: Topic; q: string }[] = [
  { topic: 'f1', q: 'What should I bring to my F-1 visa interview?' },
  { topic: 'opt', q: 'When can I apply for the STEM OPT extension?' },
  { topic: 'h1b', q: 'Which employers are exempt from the H-1B cap?' },
  { topic: 'admissions', q: 'What financial documents do I need for an I-20?' },
  { topic: 'o1', q: 'What are the criteria for an O-1A visa?' },
];

/** One thread on the board: the member's own post or a sample thread. */
interface Thread {
  id: string; topic: string; question: string; context: string; who: string; school: string; when: string; mins: number;
  votes: number; sample: boolean; mine: boolean; anon: boolean;
  /** Sample replies (labelled Sample) followed by this member's own replies. */
  replies: { id: string; who: string; school: string; text: string; votes: number; sample: boolean; anon?: boolean }[];
}

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
/** "@rohan_m" -> "RM", "Ana" -> "AN". */
const initials = (h: string) => { const parts = h.replace(/^@/, '').split(/[_\s.]+/).filter(Boolean); return (parts.length > 1 ? parts[0]![0]! + parts[1]![0]! : (parts[0] ?? '?').slice(0, 2)).toUpperCase(); };

function Avatar({ who }: { who: string }) {
  return <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.1] text-[12px] font-semibold text-ink">{who === 'Anonymous' ? '?' : initials(who)}</span>;
}

function UpBtn({ id, base, label }: { id: string; base: number; label: string }) {
  const up = useCaravan().upvotes.includes(id);
  return (
    <button type="button" aria-pressed={up} aria-label={`${up ? 'Remove upvote from' : 'Upvote'} ${label}`} onClick={() => caravanStore.upvoteAnswer(id)}
      className={`inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-[13px] font-semibold tabular-nums transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${up ? 'border-white/40 bg-white/[0.12] text-ink' : 'border-white/10 text-ink-soft hover:text-ink'}`}>
      <ArrowUp size={15} aria-hidden />{base + (up ? 1 : 0)}
    </button>
  );
}

function ThreadCard({ t, onOpen }: { t: Thread; onOpen: (ai: boolean) => void }) {
  const tp = topicOf(t.topic);
  return (
    <article aria-label={t.question} className={`glass-card grid gap-3 rounded-xl2 p-4 ${t.mine ? 'pr-14' : ''}`}>
      <header className="flex items-start gap-3">
        <Avatar who={t.who} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-faint">
            <span className="font-semibold text-ink">{t.who}</span>{t.school && <span>{t.school}</span>}<span className="tabular-nums">· {t.when}</span>
            {t.sample && <SampleTag />}{t.mine && !t.anon && !t.sample && <span className="text-ink-soft">· you</span>}
          </p>
          <button type="button" onClick={() => onOpen(false)} className="mt-1 block text-left text-[16px] font-semibold leading-snug text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{t.question}</button>
        </div>
      </header>
      <p className="flex flex-wrap gap-1.5">
        <span className="inline-flex h-6 items-center rounded-md bg-white/[0.1] px-2 text-[12px] font-semibold text-ink">{tp.tag}</span>
        {t.context && <span className="inline-flex h-6 items-center rounded-md border border-white/15 px-2 text-[12px] text-ink-soft">{t.context}</span>}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <UpBtn id={t.id} base={t.votes} label="this question" />
        <button type="button" onClick={() => onOpen(false)} aria-haspopup="dialog" className="btn-secondary h-11 px-4 font-medium">
          <MessageCircle size={16} aria-hidden /><span className="tabular-nums">{t.replies.length}</span> {t.replies.length === 1 ? 'reply' : 'replies'}
        </button>
        <button type="button" onClick={() => onOpen(true)} aria-haspopup="dialog" className="btn-secondary h-11 px-4 font-medium">
          <Sparkles size={16} aria-hidden />Caravan’s answer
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
    try { setState({ busy: false, err: null, r: await universalSearch(t.context ? `${t.question} (${t.context})` : t.question, null, []) }); }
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
          {t.context && <p className="text-[14px] text-ink-soft">Their situation: {t.context}</p>}
          <CaravanAnswer key={t.id} t={t} auto={ai} />
          <section aria-label="Replies" className="grid gap-2">
            <h3 className="text-[15px] font-semibold text-ink">Replies <span className="font-normal tabular-nums text-ink-faint">{t.replies.length}</span></h3>
            {t.replies.length ? (
              <ul className="grid gap-2">
                {t.replies.map(r => (
                  <li key={r.id} className="glass-card flex gap-3 rounded-xl2 p-3">
                    <Avatar who={r.who} />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-[13px] text-ink-faint"><span className="font-semibold text-ink">{r.who}</span>{r.school}{r.sample && <SampleTag />}</p>
                      <p className="text-[14px] text-ink">{r.text}</p>
                    </div>
                    {r.sample && <UpBtn id={r.id} base={r.votes} label="this reply" />}
                  </li>
                ))}
              </ul>
            ) : <p className="text-[14px] text-ink-soft">No replies yet. Know the answer? Be the first.</p>}
          </section>
          <form className="grid gap-2" onSubmit={async e => {
            e.preventDefault(); if (text.trim().length < 2) return;
            await caravanStore.replyToThread(t.id, text, anon); setText('');
            toast(t.sample ? 'Reply saved on this device. This is a sample thread, so nobody is notified.' : 'Reply saved on this device.');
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

type Sort = 'new' | 'top';

/**
 * Questions (Dec 16, 2026, Caravan v3): a Q&A board for immigration (F-1, OPT, H-1B, O-1) and US admissions, separate
 * from Chat. Members post questions (with their name or anonymously), reply and upvote; every post, reply and vote is kept
 * in caravanStore (caravan_v3_state), ready to move to Workers / D1. Sample threads are labelled Sample. "Caravan's
 * answer" runs Caravan's real answer search (official pages, sources, not-legal-advice note).
 */
export function QuestionsHub() {
  const toast = useToast(), state = useCaravan(), session = useSession();
  const me = session ? (session.profile?.first_name ?? 'You') : PREVIEW_PERSONA.handle;
  const [topic, setTopic] = useState<Topic>('f1'), [context, setContext] = useState(''), [question, setQuestion] = useState(''), [anon, setAnon] = useState(false);
  const [feedTopic, setFeedTopic] = useState<'' | Topic>(''), [sort, setSort] = useState<Sort>('new'), [q, setQ] = useState(''), [mineOnly, setMineOnly] = useState(false);
  const [open, setOpen] = useState<{ id: string; ai: boolean } | null>(null);
  const [focused, setFocused] = useState(false);
  /** The composer opens on first use (focus, a starter, or typing) and stays open. */
  const expanded = focused || !!question.trim() || !!context;

  const threads = useMemo<Thread[]>(() => {
    const mineReplies = (id: string) => (state.threadReplies[id] ?? []).map((r: ThreadReply) => ({ id: r.id, who: r.anon ? 'Anonymous' : me, school: '', text: r.text, votes: 0, sample: false, anon: r.anon }));
    const mine: Thread[] = state.questions.map(p => ({
      id: p.id, topic: p.topic, question: p.question, context: p.context, who: p.anon ? 'Anonymous' : me, school: session ? '' : 'NYU Tandon',
      when: ago(p.at), mins: (Date.now() - new Date(p.at).getTime()) / 60000, votes: 0, sample: false, mine: true, anon: !!p.anon, replies: mineReplies(p.id),
    }));
    const samples: Thread[] = SAMPLE_THREADS.map(s => ({
      id: s.id, topic: s.topic, question: s.question, context: s.context, who: s.handle, school: s.school, when: s.ago, mins: s.mins, votes: s.votes,
      sample: true, mine: false, anon: false,
      replies: [...s.replies.map(rid => SAMPLE_PEER_ANSWERS.find(a => a.id === rid)!).map(a => ({ id: a.id, who: a.handle, school: a.school, text: a.text, votes: a.votes, sample: true })), ...mineReplies(s.id)],
    }));
    return [...mine, ...samples];
  }, [state.questions, state.threadReplies, me, session]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = threads.filter(t => (!feedTopic || t.topic === feedTopic) && (!mineOnly || t.mine) &&
      words.every(w => `${t.question} ${t.context} ${topicOf(t.topic).tag}`.toLowerCase().includes(w)));
    const score = (t: Thread) => t.votes + (state.upvotes.includes(t.id) ? 1 : 0) + t.replies.length * 2;
    return [...list].sort((a, b) => sort === 'top' ? score(b) - score(a) : a.mins - b.mins);
  }, [threads, feedTopic, mineOnly, q, sort, state.upvotes]);
  const counts = useMemo(() => Object.fromEntries(TOPICS.map(t => [t.k, threads.filter(x => x.topic === t.k).length])) as Record<Topic, number>, [threads]);
  const openThread = threads.find(t => t.id === open?.id) ?? null;
  const filtered = !!(feedTopic || q || mineOnly);
  const reset = () => { setFeedTopic(''); setQ(''); setMineOnly(false); };

  const post = async () => {
    const text = question.trim();
    if (text.length < 8) { toast('Write a full question (at least a few words).'); return; }
    if (/\b([A-Z]{3}\d{10}|N\d{10})\b/.test(text + context)) { toast('Remove case or SEVIS numbers before posting.'); return; }
    const p = await caravanStore.submitAskQuestion({ topic, context: context.trim(), question: text, ...(anon ? { anon } : {}) });
    setQuestion(''); setContext(''); setFocused(false); reset(); setSort('new');
    toast(session ? 'Posted on this device. The community board isn’t shared between members yet.' : 'Posted with the preview profile, on this device only.');
    setOpen({ id: p.id, ai: true });
  };

  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader title="Questions" intro="Ask about F-1, OPT, H-1B, O-1 and US university admissions. Students reply, and Caravan answers from official pages, with sources." />

      <form className="glass-card grid gap-3 rounded-xl2 p-4" onSubmit={e => { e.preventDefault(); void post(); }} aria-label="Ask a question">
        <div className="flex items-center gap-3">
          <Avatar who={anon ? 'Anonymous' : me} />
          <p className="text-[14px] text-ink-soft">Asking as <span className="font-semibold text-ink">{anon ? 'Anonymous' : me}</span>{!session && !anon && <> · <SampleTag /></>}</p>
        </div>
        <label className="grid gap-1 text-[13px] text-ink-faint">Question
          <textarea value={question} onChange={e => setQuestion(e.target.value)} maxLength={400} rows={expanded ? 3 : 1} placeholder="What do you want to know?"
            onFocus={() => setFocused(true)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void post(); } }}
            className="field min-h-11 rounded-xl px-3 py-2.5 text-base text-ink" />
        </label>
        {expanded && <>
        <div role="group" aria-label="Topic" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TOPICS.map(t => <Chip key={t.k} on={topic === t.k} onClick={() => setTopic(t.k)}>{t.label}</Chip>)}
        </div>
        <label className="grid gap-1 text-[13px] text-ink-faint">Your situation (optional)
          <input value={context} onChange={e => setContext(e.target.value)} maxLength={80} placeholder="e.g. F-1, applying for Fall ’27 MS" className="field h-11 rounded-xl px-3 text-base text-ink" />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-11 items-center gap-2 text-[14px] text-ink-soft"><input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} className="h-4 w-4" />Post without my name</label>
          <button type="submit" className="btn-primary h-11 px-5">Post question</button>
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

      <section aria-labelledby="board-h" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="board-h" className="text-[17px] font-semibold tracking-display text-ink">The board</h2>
          <Segmented label="Sort" value={sort} onChange={setSort} options={[{ value: 'new', label: 'New' }, { value: 'top', label: 'Top' }]} />
        </div>
        <SearchField value={q} onChange={setQ} label="Search questions" placeholder="Search questions" />
        {SHOW_FILTER_PILLS && (
          <div role="group" aria-label="Filter by topic" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Chip on={!feedTopic} onClick={() => setFeedTopic('')}>All</Chip>
            {TOPICS.map(t => <Chip key={t.k} on={feedTopic === t.k} onClick={() => setFeedTopic(feedTopic === t.k ? '' : t.k)}>{t.tag} <span className="tabular-nums text-ink-faint">{counts[t.k]}</span></Chip>)}
            <Chip on={mineOnly} onClick={() => setMineOnly(!mineOnly)}>Your questions ({state.questions.length})</Chip>
          </div>
        )}
        <p className="text-[13px] text-ink-faint">Threads marked Sample are examples while the shared community board is built. Your posts stay on this device.</p>
        {shown.length ? (
          <ul className="grid gap-3" aria-label="Questions">
            {shown.map(t => (
              <li key={t.id} className="relative">
                <ThreadCard t={t} onOpen={ai => setOpen({ id: t.id, ai })} />
                {t.mine && (
                  <button type="button" aria-label="Delete your question" onClick={async () => { await caravanStore.deleteQuestion(t.id); toast('Question deleted.'); }}
                    className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-ink-faint hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                    <Trash2 size={16} aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : <Empty action={filtered ? <LinkBtn onClick={reset}>Show all questions</LinkBtn> : undefined}>{mineOnly ? 'You haven’t posted a question yet.' : 'No questions match.'}</Empty>}
      </section>

      <ThreadSheet t={openThread} ai={!!open?.ai} me={me} onClose={() => setOpen(null)} />
    </div>
  );
}
