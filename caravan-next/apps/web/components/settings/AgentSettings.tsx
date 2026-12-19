'use client';
/**
 * Settings › Privacy: what Caravan may do for you (Dec 18, 2026). Auto-RSVP (off by default, by tag, daily cap) behind the
 * `autoRsvp` flag; intro tier, per-community privacy and blocked / muted people behind `introTiers`. Paid, waitlist and
 * outside-sign-up events always ask, whatever is set here; that line is shown so nobody expects otherwise.
 */
import { useEffect, useState } from 'react';
import { useFlag } from '@/lib/flags';
import { useSession } from '@/lib/auth';
import { AUTO_RSVP_CAP_MAX, CONSENT_TIERS, DEFAULT_PREFS, type ConsentTier } from '@/lib/agentPolicy';
import { blocksAndMutes, loadAgentSettings, saveAgentSettings, setBlocked, setCommunityPrivacy, setMuted, type AgentSettings } from '@/lib/agentApi';
import { sayError } from '@/lib/sb';

const CARD = 'glass rounded-xl2 p-4 sm:p-5 [--sg-r:1.25rem] [--sg-pad:1rem] sm:[--sg-pad:1.25rem]';
/** Event tags members can opt into (the same words the events data uses). */
export const RSVP_TAGS = ['social', 'cultural', 'career', 'networking', 'workshop', 'study', 'sports', 'music', 'food', 'volunteering'];

export function AgentSettings() {
  const rsvpOn = useFlag('autoRsvp'), introOn = useFlag('introTiers'), s = useSession();
  const [set, setSet] = useState<AgentSettings | null>(null), [msg, setMsg] = useState('');
  const [people, setPeople] = useState<{ blocked: string[]; muted: string[] } | null>(null);
  const [community, setCommunity] = useState('');
  useEffect(() => {
    if (!rsvpOn && !introOn) return;
    loadAgentSettings().then(setSet, () => setSet({ ...DEFAULT_PREFS, communities: [], stored: 'device' }));
    if (introOn && s) blocksAndMutes().then(setPeople, () => setPeople(null));
  }, [rsvpOn, introOn, s?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if ((!rsvpOn && !introOn) || !set) return null;

  const save = async (p: Partial<AgentSettings>) => {
    setSet({ ...set, ...p });                                           // optimistic
    try { setSet(await saveAgentSettings(p)); setMsg('Saved'); } catch (e) { setMsg(sayError(e)); }
  };
  const toggleTag = (t: string) => save({ autoRsvpTags: set.autoRsvpTags.includes(t) ? set.autoRsvpTags.filter(x => x !== t) : [...set.autoRsvpTags, t] });

  return <>
    {rsvpOn && <section className={`mt-4 ${CARD}`} aria-labelledby="arsvp-h">
      <div className="flex items-center justify-between gap-3">
        <h2 id="arsvp-h" className="text-[17px] font-semibold">Auto-RSVP</h2>
        <button type="button" role="switch" aria-checked={set.autoRsvpEnabled} aria-labelledby="arsvp-h"
          onClick={() => save({ autoRsvpEnabled: !set.autoRsvpEnabled })}
          className={`relative h-11 w-[64px] shrink-0 rounded-full border transition-colors ${set.autoRsvpEnabled ? 'border-brand bg-brand' : 'border-white/20 bg-white/10'}`}>
          <span aria-hidden className={`absolute top-1/2 size-7 -translate-y-1/2 rounded-full bg-white transition-transform ${set.autoRsvpEnabled ? 'translate-x-[30px]' : 'translate-x-1.5'}`} />
        </button>
      </div>
      <p className="mt-1 text-[14px] text-ink-soft">Marks you going to free Caravan events with the tags you pick. Paid, waitlist and outside-sign-up events always ask you first.</p>
      <fieldset className="mt-3" disabled={!set.autoRsvpEnabled}>
        <legend className="text-[14px] font-medium">Tags</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {RSVP_TAGS.map(t => <button key={t} type="button" aria-pressed={set.autoRsvpTags.includes(t)} onClick={() => toggleTag(t)}
            className={`min-h-11 rounded-full border px-3.5 text-[14px] capitalize disabled:opacity-50 ${set.autoRsvpTags.includes(t) ? 'border-brand bg-brand-soft text-ink' : 'border-white/15 text-ink-soft'}`}>{t}</button>)}
        </div>
        <label className="mt-3 flex min-h-11 items-center justify-between gap-3 text-[14px]">At most per day
          <select className="field h-11 w-24" value={set.autoRsvpDailyCap} onChange={e => save({ autoRsvpDailyCap: Number(e.target.value) })}>
            {Array.from({ length: AUTO_RSVP_CAP_MAX }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </fieldset>
    </section>}

    {introOn && <section className={`mt-4 ${CARD}`} aria-labelledby="intro-h">
      <h2 id="intro-h" className="text-[17px] font-semibold">Intros</h2>
      <div role="radiogroup" aria-labelledby="intro-h" className="mt-2 grid gap-2">
        {CONSENT_TIERS.map(t => (
          <label key={t.k} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 ${set.introTier === t.k ? 'border-brand' : 'border-white/10'}`}>
            <input type="radio" name="intro-tier" className="mt-1" checked={set.introTier === t.k} onChange={() => save({ introTier: t.k })} />
            <span><span className="block text-[15px] font-medium">{t.label}</span><span className="text-[13px] text-ink-soft">{t.desc}</span></span>
          </label>
        ))}
      </div>
      {s && set.stored === 'server' && <div className="mt-4">
        <h3 className="text-[15px] font-medium">By community</h3>
        <ul className="mt-2 grid gap-2">
          {set.communities.map(c => <CommunityRow key={c.community} c={c} onChange={async (visible, tier) => {
            try { await setCommunityPrivacy(c.community, visible, tier); setSet(await loadAgentSettings()); } catch (e) { setMsg(sayError(e)); }
          }} />)}
        </ul>
        <form className="mt-2 flex gap-2" onSubmit={async e => { e.preventDefault(); const n = community.trim(); if (!n) return;
          try { await setCommunityPrivacy(n, true, null); setCommunity(''); setSet(await loadAgentSettings()); } catch (er) { setMsg(sayError(er)); } }}>
          <label className="sr-only" htmlFor="comm-add">Community name</label>
          <input id="comm-add" className="field h-11 min-w-0 flex-1" placeholder={s.profile?.school ?? 'A campus or group'} value={community} onChange={e => setCommunity(e.target.value)} />
          <button className="btn-secondary h-11 px-4">Add</button>
        </form>
      </div>}
      {people && (people.blocked.length + people.muted.length > 0) && <div className="mt-4">
        <h3 className="text-[15px] font-medium">Blocked and muted</h3>
        <ul className="mt-2 grid gap-1 text-[14px]">
          {people.blocked.map(id => <PersonRow key={`b${id}`} id={id} label="Blocked" undo={() => setBlocked(id, false).then(() => blocksAndMutes().then(setPeople))} />)}
          {people.muted.map(id => <PersonRow key={`m${id}`} id={id} label="Muted" undo={() => setMuted(id, false).then(() => blocksAndMutes().then(setPeople))} />)}
        </ul>
      </div>}
    </section>}
    <p aria-live="polite" className="sr-only">{msg}</p>
  </>;
}

function CommunityRow({ c, onChange }: { c: { community: string; visible: boolean; tier: ConsentTier | null }; onChange: (visible: boolean, tier: ConsentTier | null) => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-2.5">
      <span className="min-w-0 text-[14px] capitalize [overflow-wrap:anywhere]">{c.community}</span>
      <span className="flex gap-2">
        <label className="flex min-h-11 items-center gap-2 text-[13px]"><input type="checkbox" checked={c.visible} onChange={e => onChange(e.target.checked, c.tier)} />Show me here</label>
        <select aria-label={`Intro setting in ${c.community}`} className="field h-11" value={c.tier ?? ''} onChange={e => onChange(c.visible, (e.target.value || null) as ConsentTier | null)}>
          <option value="">Same as default</option>
          {CONSENT_TIERS.map(t => <option key={t.k} value={t.k}>{t.label}</option>)}
        </select>
      </span>
    </li>
  );
}

function PersonRow({ id, label, undo }: { id: string; label: string; undo: () => Promise<unknown> }) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-2">
      <span className="text-ink-soft">{label} · member {id.slice(0, 8)}</span>
      <button type="button" className="btn-secondary h-11 px-3" onClick={() => { void undo(); }}>{label === 'Blocked' ? 'Unblock' : 'Unmute'}</button>
    </li>
  );
}
