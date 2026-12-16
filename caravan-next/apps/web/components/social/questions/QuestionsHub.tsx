'use client';
import { useId, useMemo, useState } from 'react';
import { ArrowUp, Send } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { UniversalResults } from '@/components/search/UniversalResults';
import { useShell } from '@/components/shell/Shell';
import { useToast } from '@/components/shell/Toast';
import { PageHeader } from '@/components/features/common';
import { universalSearch, type SearchResponse } from '@/lib/search';
import { caravanStore, useCaravan } from '@/lib/caravanStore';
import { SAMPLE_PEER_ANSWERS } from '@/lib/samples/social';
import { SampleTag } from '../SampleTag';

export const TOPICS = [
  { k: 'admissions', label: 'US admissions' }, { k: 'f1', label: 'F-1 & SEVIS' }, { k: 'opt', label: 'OPT / STEM OPT' },
  { k: 'h1b', label: 'H-1B & cap-exempt' }, { k: 'o1', label: 'O-1 pathways' },
] as const;
type Topic = (typeof TOPICS)[number]['k'];

/** Starter questions (not trends: Caravan doesn't count questions yet). Tapping one fills the box. */
const STARTERS: { topic: Topic; q: string }[] = [
  { topic: 'f1', q: 'What should I bring to my F-1 visa interview?' },
  { topic: 'opt', q: 'When can I apply for the STEM OPT extension?' },
  { topic: 'h1b', q: 'Which employers are exempt from the H-1B cap?' },
  { topic: 'admissions', q: 'What financial documents do I need for an I-20?' },
  { topic: 'o1', q: 'What are the criteria for an O-1A visa?' },
];

/**
 * Questions (Dec 16, 2026, Caravan v3): immigration and US admissions questions, separate from Chat. Asking runs Caravan's
 * real answer search (official government and school pages, with sources and the not-legal-advice note). Asked questions
 * are kept on this device; community answers are sample answers, labelled Sample, until the community board is live.
 */
export function QuestionsHub() {
  const shell = useShell(), toast = useToast(), state = useCaravan(), uid = useId();
  const [topic, setTopic] = useState<Topic>('f1'), [context, setContext] = useState(''), [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<Error | null>(null), [answer, setAnswer] = useState<SearchResponse | null>(null);
  const [asked, setAsked] = useState('');
  const peers = useMemo(() => SAMPLE_PEER_ANSWERS.filter(a => a.topic === topic), [topic]);

  const ask = async (text = question, t: Topic = topic) => {
    const q = text.trim();
    if (q.length < 8) { toast('Write a full question (at least a few words).'); return; }
    setBusy(true); setErr(null); setAsked(q);
    void caravanStore.submitAskQuestion({ topic: t, context: context.trim(), question: q });
    try { setAnswer(await universalSearch(context.trim() ? `${q} (${context.trim()})` : q, null, [])); }
    catch (e) { setErr(e as Error); setAnswer(null); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid gap-5">
      <PageHeader title="Questions" intro="Ask about F-1, OPT, H-1B, O-1 and US university admissions. Answers come from official pages, with sources." />
      <form className="glass-card grid gap-3 rounded-xl2 p-4" onSubmit={e => { e.preventDefault(); void ask(); }} aria-label="Ask a question">
        <div role="group" aria-label="Topic" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TOPICS.map(t => <Chip key={t.k} on={topic === t.k} onClick={() => setTopic(t.k)}>{t.label}</Chip>)}
        </div>
        <label className="grid gap-1 text-[13px] text-ink-faint">Your situation (optional)
          <input value={context} onChange={e => setContext(e.target.value)} maxLength={80} placeholder="e.g. F-1, applying for Fall ’27 MS" className="field h-11 rounded-xl px-3 text-base text-ink" />
        </label>
        <label className="grid gap-1 text-[13px] text-ink-faint">Question
          <textarea value={question} onChange={e => setQuestion(e.target.value)} maxLength={400} rows={3} placeholder="What do you want to know?"
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void ask(); } }}
            className="field rounded-xl px-3 py-2 text-base text-ink" />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-ink-faint">Don’t include passport, SEVIS or case numbers.</p>
          <button type="submit" disabled={busy} className="btn-primary h-11 px-5"><Send size={16} aria-hidden />{busy ? 'Asking…' : 'Ask'}</button>
        </div>
      </form>

      <section aria-label="Starter questions" className="grid gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Common questions</h2>
        <ul className="flex flex-wrap gap-2">
          {STARTERS.map(s => (
            <li key={s.q}><button type="button" onClick={() => { setTopic(s.topic); setQuestion(s.q); void ask(s.q, s.topic); }}
              className="glass-pill min-h-11 rounded-full px-4 text-left text-[14px] text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{s.q}</button></li>
          ))}
        </ul>
      </section>

      {(busy || err || answer) && (
        <section aria-live="polite" aria-label="Caravan’s answer" className="grid gap-3">
          <h2 className="text-[17px] font-semibold tracking-tight text-ink">Caravan’s answer{asked ? <span className="block text-[14px] font-normal text-ink-soft">{asked}</span> : null}</h2>
          {busy ? <Skeleton rows={3} /> : err ? <ErrorBox error={err} retry={() => ask(asked)} /> : answer && (
            <UniversalResults r={answer} uid={uid} onClear={() => setAnswer(null)} onSignIn={() => shell.openSignIn()} />
          )}
        </section>
      )}

      <section aria-labelledby="peer-h" className="grid gap-3">
        <h2 id="peer-h" className="flex flex-wrap items-center gap-2 text-[17px] font-semibold tracking-tight text-ink">From students <SampleTag /></h2>
        <p className="text-[13px] text-ink-faint">Example answers while Caravan’s community board is built. Always check with your school’s international office.</p>
        {peers.length ? (
          <ul className="grid gap-2">
            {peers.map(a => {
              const up = state.upvotes.includes(a.id);
              return (
                <li key={a.id} className="glass-card flex gap-3 rounded-xl2 p-3">
                  <button type="button" aria-pressed={up} aria-label={up ? 'Remove upvote' : 'Upvote'} onClick={() => caravanStore.upvoteAnswer(a.id)}
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border text-[12px] font-semibold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${up ? 'border-white/40 bg-white/[0.12] text-ink' : 'border-white/10 text-ink-soft'}`}>
                    <ArrowUp size={14} aria-hidden />{a.votes + (up ? 1 : 0)}
                  </button>
                  <div className="min-w-0">
                    <p className="text-[13px] text-ink-faint">{a.handle} · {a.school}</p>
                    <p className="text-[14px] text-ink">{a.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-[14px] text-ink-soft">No example answers for this topic yet.</p>}
      </section>

      {state.questions.length > 0 && (
        <section aria-labelledby="mine-h" className="grid gap-2">
          <h2 id="mine-h" className="text-[15px] font-semibold text-ink">Your questions <span className="font-normal text-ink-faint">(on this device)</span></h2>
          <ul className="grid gap-1">
            {state.questions.slice(0, 8).map(p => (
              <li key={p.id}><button type="button" onClick={() => { setQuestion(p.question); setContext(p.context); setTopic(p.topic as Topic); void ask(p.question, p.topic as Topic); }}
                className="min-h-11 w-full rounded-xl px-2 text-left text-[14px] text-ink-soft hover:bg-white/[0.05] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{p.question}</button></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
