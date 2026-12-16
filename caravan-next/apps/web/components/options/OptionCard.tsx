'use client';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { BadgeDollarSign, Check, Minus, ShieldCheck, Star, X } from 'lucide-react';
import { SampleTag } from '@/components/social/SampleTag';
import { firstYearCost } from '@/lib/options/repo';
import { DOC_LABEL, RELATIONSHIP_LABEL, type MarketplaceOption } from '@/lib/options/types';

export const money = (n: number | null) => (n === null ? 'Not listed' : n === 0 ? '$0' : `$${n.toLocaleString('en-US')}`);
export const SSN_LABEL = { 'not-required': 'No SSN needed', 'itin-ok': 'ITIN accepted', required: 'SSN required' } as const;
export const GUARANTOR_LABEL = { none: 'Not needed', optional: 'Optional', required: 'Required' } as const;

/** The four comparison dimensions, in the same order on every card. Tests and the Compare sheet use these names. */
export const SECTIONS = ['Cost & fees', 'Eligibility', 'Documents', 'Student reviews'] as const;

function Section({ title, children }: { title: (typeof SECTIONS)[number]; children: ReactNode }) {
  return (
    <section className="grid content-start gap-1.5">
      <h3 className="pf-ink2 text-[12px] font-semibold uppercase tracking-[0.04em]">{title}</h3>
      {children}
    </section>
  );
}

/** Good / neutral / blocking, said in words with an icon, never by colour alone. */
function Fact({ tone, children }: { tone: 'ok' | 'meh' | 'no'; children: ReactNode }) {
  const I = tone === 'ok' ? Check : tone === 'meh' ? Minus : X;
  return <li className="pf-ink flex items-start gap-1.5 text-[14px] leading-snug"><I size={15} aria-hidden className="mt-0.5 shrink-0 opacity-70" />{children}</li>;
}

export function Disclosure({ o }: { o: MarketplaceOption }) {
  const paid = o.disclosure.relationship !== 'none', I = paid ? BadgeDollarSign : ShieldCheck;
  return (
    <p className="pf-ink2 flex items-start gap-1.5 text-[13px] leading-snug">
      <I size={15} aria-hidden className="mt-px shrink-0" />
      <span><span className="pf-ink font-semibold">{RELATIONSHIP_LABEL[o.disclosure.relationship]}</span>{o.disclosure.note ? ` · ${o.disclosure.note}` : ''}</span>
    </p>
  );
}

export function OptionCard({ o, comparing, canCompare, onCompare }: { o: MarketplaceOption; comparing: boolean; canCompare: boolean; onCompare: () => void }) {
  const e = o.eligibility, c = o.cost, h = o.reviews.highlights[0];
  const once = c.fees.filter(f => !f.recurring), monthly = c.fees.filter(f => f.recurring);
  return (
    <article aria-label={o.provider} className="pf-group grid gap-4 rounded-2xl p-4">
      <header className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="pf-ink min-w-0 text-[17px] font-semibold leading-snug tracking-[-0.01em]">{o.provider}</h2>
          {o.sample && <SampleTag />}
        </div>
        <p className="pf-ink2 text-[14px] leading-snug">{o.summary}</p>
        <Disclosure o={o} />
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Section title="Cost & fees">
          <dl className="grid grid-cols-3 gap-2">
            {([['Monthly', c.monthly], ['Upfront', c.upfront], ['Deposit', c.deposit]] as const).map(([k, v]) => (
              <div key={k} className="pf-chip grid gap-0.5 rounded-xl px-2.5 py-2">
                <dt className="pf-ink2 text-[12px]">{k}</dt>
                <dd className={`text-[15px] font-semibold tabular-nums ${v === null ? 'pf-ink3' : 'pf-ink'}`}>{v === null ? 'Not listed' : money(v)}</dd>
              </div>
            ))}
          </dl>
          {(monthly.length > 0 || once.length > 0) && (
            <ul className="pf-ink2 grid gap-0.5 text-[13px] leading-snug">
              {monthly.map(f => <li key={f.label}>{f.label}: <span className="tabular-nums">{money(f.amount)}/mo</span></li>)}
              {once.map(f => <li key={f.label}>{f.label}: <span className="tabular-nums">{money(f.amount)}</span> once</li>)}
            </ul>
          )}
          <p className="pf-ink text-[13px]">First year ≈ <span className="font-semibold tabular-nums">{money(firstYearCost(o))}</span></p>
        </Section>

        <Section title="Eligibility">
          <ul className="grid gap-1">
            <Fact tone={e.ssn === 'required' ? 'no' : 'ok'}>{SSN_LABEL[e.ssn]}</Fact>
            <Fact tone={e.credit_history ? 'no' : 'ok'}>{e.credit_history ? 'US credit history needed' : 'No credit history needed'}</Fact>
            <Fact tone={e.guarantor === 'required' ? 'no' : e.guarantor === 'optional' ? 'meh' : 'ok'}>Guarantor: {GUARANTOR_LABEL[e.guarantor].toLowerCase()}</Fact>
          </ul>
          <p className="pf-ink2 text-[13px] leading-snug">{e.visa_notes}</p>
        </Section>

        <Section title="Documents">
          {o.documents.length
            ? <ul className="flex flex-wrap gap-1.5">{o.documents.map(d => <li key={d} className="pf-chip inline-flex h-7 items-center rounded-full px-2.5 text-[13px]">{DOC_LABEL[d]}</li>)}</ul>
            : <p className="pf-ink2 text-[14px]">None listed</p>}
        </Section>

        <Section title="Student reviews">
          <p className="pf-ink flex items-center gap-1.5 text-[14px]">
            <Star size={15} aria-hidden className="fill-current" />
            {o.reviews.rating === null ? <span className="pf-ink3">No rating yet</span>
              : <><span className="font-semibold tabular-nums">{o.reviews.rating.toFixed(1)}</span><span className="pf-ink2 tabular-nums">· {o.reviews.count} verified</span></>}
          </p>
          {h && (
            <figure className="grid gap-1">
              <blockquote className="pf-ink text-[14px] leading-snug">“{h.text}”</blockquote>
              <figcaption className="pf-ink2 text-[12px]">{h.major} · {h.home_country} · {h.term}</figcaption>
            </figure>
          )}
        </Section>
      </div>

      <motion.button type="button" whileTap={{ scale: 0.97 }} aria-pressed={comparing} disabled={!comparing && !canCompare} onClick={onCompare}
        className="pf-chip pf-focus inline-flex min-h-11 items-center justify-center gap-1.5 justify-self-start rounded-full px-4 text-[14px] font-semibold disabled:opacity-40">
        {comparing && <Check size={15} aria-hidden />}{comparing ? 'Comparing' : 'Compare'}
      </motion.button>
    </article>
  );
}
