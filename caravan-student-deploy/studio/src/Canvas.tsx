// Draws one post (4:5) or story (9:16). Entrance animations play once each time `play` changes; nothing loops.
import { useEffect, useMemo, useState } from 'react';
import type { Draft } from './model';
import { photoURL } from './store';

export function usePhoto(id: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let on = true; photoURL(id).then(u => { if (on) setUrl(u); }); return () => { on = false; }; }, [id]);
  return url;
}

const CONFETTI = ['#F6C342', '#D7262E', '#3E6FD8', '#FFFFFF', '#0B6E4F'];

export function Canvas({ d, play = 0, size = 'full', label }: { d: Draft; play?: number; size?: 'full' | 'thumb'; label?: string }) {
  const photo = usePhoto(d.photoId);
  const anim = size === 'thumb' ? 'none' : d.animation;
  const bits = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ l: (i * 37) % 100, dl: (i % 9) * 0.07, c: CONFETTI[i % CONFETTI.length], r: (i * 53) % 360, w: 6 + (i % 3) * 3 })), []);
  const words = d.headline.split(/(\s+)/);
  const thumb = size === 'thumb';
  return (
    <div
      key={play}
      className={`cv cv-${d.kind} cv-anim-${anim} cv-font-${d.font} cv-place-${d.place} cv-align-${d.align}${thumb ? ' cv-thumb' : ''}`}
      style={{ ['--from' as string]: d.from, ['--to' as string]: d.to, ['--angle' as string]: d.angle + 'deg', ['--ink' as string]: d.textColor }}
      role="img"
      aria-label={label || [d.kind === 'story' ? 'Story' : 'Post', d.kicker, d.headline, d.caption].filter(Boolean).join('. ')}
    >
      <div className="cv-bg" />
      {photo && <img className="cv-photo" src={photo} alt="" />}
      {photo && <div className="cv-scrim" />}
      {d.pattern !== 'none' && <div className={`cv-pat cv-pat-${d.pattern}`} />}
      {d.postmark && (d.postmark.from || d.postmark.to) && (
        <div className="cv-postmark" aria-hidden="true">
          <span className="pm-air">PAR AVION</span>
          <span className="pm-route">{d.postmark.from}{d.postmark.from && d.postmark.to ? ' → ' : ''}{d.postmark.to}</span>
        </div>
      )}
      <div className="cv-text">
        {d.kicker && <div className="cv-kicker">{d.kicker}</div>}
        {d.headline && (
          <div className="cv-headline">
            {anim === 'typewriter'
              ? [...d.headline].map((ch, i) => <span key={i} className="tw" style={{ animationDelay: `${0.15 + i * 0.045}s` }}>{ch}</span>)
              : words.map((w, i) => /\s+/.test(w) ? w : <span key={i} className="wd" style={{ animationDelay: `${0.1 + i * 0.06}s` }}>{w}</span>)}
          </div>
        )}
        {d.kind === 'story' && d.caption && <div className="cv-cap">{d.caption}</div>}
      </div>
      {d.stickers.map((s, i) => (
        <span key={s.id} className="cv-stk" aria-hidden="true"
          style={{ left: s.x + '%', top: s.y + '%', fontSize: thumb ? s.size / 3 : `calc(${s.size} * var(--u))`, animationDelay: `${0.45 + i * 0.12}s` }}>{s.emoji}</span>
      ))}
      {anim === 'confetti' && <div className="cv-confetti" aria-hidden="true">{bits.map((b, i) => (
        <i key={i} style={{ left: b.l + '%', background: b.c, animationDelay: b.dl + 's', width: b.w, ['--r' as string]: b.r + 'deg' }} />
      ))}</div>}
    </div>
  );
}
