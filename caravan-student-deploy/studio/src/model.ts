// Caravan Studio: what a post or story is, and how drafts are cleaned before they are shown or saved.

export type Kind = 'post' | 'story';
export type Anim = 'rise' | 'stamp' | 'confetti' | 'drift' | 'zoom' | 'typewriter' | 'flip' | 'none';
export type Font = 'display' | 'grotesk' | 'serif' | 'hand';
export type Pattern = 'none' | 'airmail' | 'dots' | 'grid' | 'waves';
export type Place = 'top' | 'center' | 'bottom';

export type Sticker = { id: string; emoji: string; x: number; y: number; size: number };
export type Draft = {
  id: string;
  kind: Kind;
  from: string;        // background gradient start (hex)
  to: string;          // background gradient end (hex)
  angle: number;       // gradient angle in degrees
  pattern: Pattern;
  photoId: string | null;
  kicker: string;      // small line above the headline
  headline: string;
  caption: string;     // under the post / at the bottom of the story
  hashtags: string[];
  font: Font;
  textColor: string;
  place: Place;
  align: 'left' | 'center';
  animation: Anim;
  stickers: Sticker[];
  postmark: { from: string; to: string } | null;   // airmail postmark, e.g. Lagos -> Atlanta
};
export type Item = Draft & { postedAt: string; liked?: boolean; saved?: boolean };

export const ANIMS: { id: Anim; label: string }[] = [
  { id: 'rise', label: 'Rise' }, { id: 'stamp', label: 'Stamp' }, { id: 'confetti', label: 'Confetti' },
  { id: 'drift', label: 'Drift' }, { id: 'zoom', label: 'Zoom' }, { id: 'typewriter', label: 'Typewriter' },
  { id: 'flip', label: 'Flip' }, { id: 'none', label: 'None' },
];
export const FONTS: { id: Font; label: string }[] = [
  { id: 'display', label: 'Poster' }, { id: 'grotesk', label: 'Clean' }, { id: 'serif', label: 'Classic' }, { id: 'hand', label: 'Handwritten' },
];
export const PATTERNS: { id: Pattern; label: string }[] = [
  { id: 'none', label: 'Plain' }, { id: 'airmail', label: 'Airmail' }, { id: 'dots', label: 'Dots' }, { id: 'grid', label: 'Grid' }, { id: 'waves', label: 'Waves' },
];
export const PALETTES: [string, string][] = [
  ['#1F3D8C', '#D7262E'], ['#F6C342', '#D7262E'], ['#0E1F4D', '#3E6FD8'], ['#FDE7C8', '#F08A5D'],
  ['#0B6E4F', '#F6C342'], ['#6B2D8F', '#F25F8C'], ['#111827', '#374151'], ['#F7F9FC', '#C9D3E3'],
];
export const QUICK_STICKERS = ['✈️', '🎓', '🌍', '🎉', '🍲', '❤️', '✨', '📍', '🪔', '🏮', '⚽', '📚'];

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const HEX = /^#[0-9a-fA-F]{6}$/;
const clamp = (n: unknown, lo: number, hi: number, d: number) => { const v = Number(n); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list as readonly string[]).includes(String(v)) ? (v as T) : d;
// Not trimmed here: the hand editor sends every keystroke, and trimming would eat the space being typed. finish() trims.
const txt = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/\s+/g, ' ').replace(/^ /, '').slice(0, max) : '';
const hex = (v: unknown, d: string) => typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toUpperCase() : d;

// Light text on dark backgrounds, dark text on light ones (relative luminance of the gradient's average).
export function readableOn(a: string, b: string) {
  const lum = (h: string) => { const n = parseInt(h.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  return (lum(a) + lum(b)) / 2 > 0.4 ? '#16181D' : '#FFFFFF';
}

export function blankDraft(kind: Kind = 'post'): Draft {
  return { id: uid(), kind, from: '#1F3D8C', to: '#D7262E', angle: 135, pattern: 'airmail', photoId: null, kicker: '', headline: '', caption: '',
    hashtags: [], font: 'display', textColor: '#FFFFFF', place: 'center', align: 'center', animation: 'rise', stickers: [], postmark: null };
}

const ALL_ANIMS = ANIMS.map(a => a.id), ALL_FONTS = FONTS.map(f => f.id), ALL_PATTERNS = PATTERNS.map(p => p.id);

export function cleanSticker(s: Partial<Sticker> & { emoji?: unknown }): Sticker | null {
  const emoji = txt(s.emoji, 8); if (!emoji) return null;
  return { id: typeof s.id === 'string' ? s.id : uid(), emoji, x: clamp(s.x, 4, 96, 80), y: clamp(s.y, 4, 96, 18), size: clamp(s.size, 24, 140, 56) };
}

// Merge a partial change (from the assistant or the hand controls) into a draft, keeping every field valid.
export function applyChange(d: Draft, c: Record<string, unknown>): Draft {
  const n: Draft = { ...d };
  if ('kind' in c) n.kind = pick(c.kind, ['post', 'story'] as const, d.kind);
  if ('from' in c) n.from = hex(c.from, d.from);
  if ('to' in c) n.to = hex(c.to, d.to);
  if ('angle' in c) n.angle = clamp(c.angle, 0, 360, d.angle);
  if ('pattern' in c) n.pattern = pick(c.pattern, ALL_PATTERNS, d.pattern);
  if ('photoId' in c) n.photoId = typeof c.photoId === 'string' && c.photoId ? c.photoId : null;
  if ('kicker' in c) n.kicker = txt(c.kicker, 40);
  if ('headline' in c) n.headline = txt(c.headline, 60);
  if ('caption' in c) n.caption = txt(c.caption, 400);
  if ('hashtags' in c) n.hashtags = (Array.isArray(c.hashtags) ? c.hashtags : []).map(h => txt(h, 30).replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean).slice(0, 8);
  if ('font' in c) n.font = pick(c.font, ALL_FONTS, d.font);
  if ('textColor' in c) n.textColor = hex(c.textColor, d.textColor);
  if ('place' in c) n.place = pick(c.place, ['top', 'center', 'bottom'] as const, d.place);
  if ('align' in c) n.align = pick(c.align, ['left', 'center'] as const, d.align);
  if ('animation' in c) n.animation = pick(c.animation, ALL_ANIMS, d.animation);
  if ('stickers' in c) n.stickers = (Array.isArray(c.stickers) ? c.stickers : []).map(s => cleanSticker(s as Partial<Sticker>)).filter((s): s is Sticker => !!s).slice(0, 8);
  if ('postmark' in c) {
    const p = c.postmark as { from?: unknown; to?: unknown } | null;
    n.postmark = p && (txt(p.from, 24) || txt(p.to, 24)) ? { from: txt(p.from, 24), to: txt(p.to, 24) } : null;
  }
  // keep text readable when only the colors changed
  if (('from' in c || 'to' in c) && !('textColor' in c) && !n.photoId) n.textColor = readableOn(n.from, n.to);
  return n;
}

// Tidy text before a draft is posted.
export const finish = (d: Draft): Draft => ({ ...d, kicker: d.kicker.trim(), headline: d.headline.trim(), caption: d.caption.trim(),
  postmark: d.postmark && (d.postmark.from.trim() || d.postmark.to.trim()) ? { from: d.postmark.from.trim(), to: d.postmark.to.trim() } : null });
export const isEmpty = (d: Draft) => !d.headline.trim() && !d.caption.trim() && !d.kicker.trim() && !d.photoId && !d.stickers.length;
export const DAY = 24 * 60 * 60 * 1000;
export const isLiveStory = (i: Item) => i.kind === 'story' && Date.now() - new Date(i.postedAt).getTime() < DAY;
