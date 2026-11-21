// The CopilotKit side of the Studio: what the assistant can see (context), what it can do (frontend tools), and the chat.
// Every tool runs here in the browser. Posting always needs the member's own tap on "Post it" (confirm_post).
import { useRef } from 'react';
import { z } from 'zod';
import { CopilotChat, useAgentContext, useConfigureSuggestions, useFrontendTool, useHumanInTheLoop } from '@copilotkit/react-core/v2';
import { ANIMS, FONTS, PATTERNS, applyChange, blankDraft, cleanSticker, isEmpty, type Draft } from './model';
import { Canvas } from './Canvas';
import type { Member, Photo } from './store';

const hexS = z.string().describe('Hex color like #1F3D8C');
const fields = {
  kicker: z.string().describe('Small line above the headline, 0-5 words (e.g. "Day 1", "From Lagos with love")'),
  headline: z.string().describe('Big text on the image, 2-6 words'),
  caption: z.string().describe('Caption: at most 2 short sentences, no hashtags here'),
  hashtags: z.array(z.string()).describe('0-5 hashtags without #'),
  from: hexS.describe('Background gradient start color (hex)'),
  to: hexS.describe('Background gradient end color (hex)'),
  angle: z.number().describe('Gradient angle in degrees, 0-360'),
  pattern: z.enum(PATTERNS.map(p => p.id) as [string, ...string[]]).describe('Texture: airmail stripes, dots, grid, waves, or none'),
  font: z.enum(FONTS.map(f => f.id) as [string, ...string[]]).describe('display = bold poster, grotesk = clean, serif = classic, hand = handwritten'),
  textColor: hexS.describe('Text color; must contrast with the background'),
  place: z.enum(['top', 'center', 'bottom']).describe('Where the text sits'),
  align: z.enum(['left', 'center']),
  animation: z.enum(ANIMS.map(a => a.id) as [string, ...string[]]).describe('Entrance animation, plays once: rise, stamp (drops like a postage stamp), confetti, drift, zoom, typewriter, flip, none'),
  stickers: z.array(z.object({ emoji: z.string(), x: z.number().describe('0-100 % from left'), y: z.number().describe('0-100 % from top'), size: z.number().describe('24-140') })).describe('Emoji stickers placed around the edges, not over the headline'),
  postmark: z.object({ from: z.string(), to: z.string() }).describe('Airmail postmark, e.g. home city -> US city; only places the member mentioned'),
  photoId: z.string().describe('Id of one of the member\'s photos (from context) to use as the background, or "" for none'),
};
const createSchema = z.object({ kind: z.enum(['post', 'story']).describe('post = 4:5 feed post, story = 9:16 full-screen story'), ...fields }).partial().required({ kind: true, headline: true });
const updateSchema = z.object({ kind: z.enum(['post', 'story']), ...fields }).partial();

type Props = {
  draft: Draft; setDraft: (d: Draft) => void; replay: () => void; publish: () => void;
  photos: Photo[]; me: Member;
};

const summary = (d: Draft) => `${d.kind} on screen: headline "${d.headline}", caption "${d.caption}", ${d.stickers.length} stickers, animation ${d.animation}.`;

function Chip({ text, done }: { text: string; done: boolean }) {
  return <div className={`ck-chip${done ? ' done' : ''}`}><span aria-hidden="true">{done ? '✓' : '✎'}</span> {text}</div>;
}

export function Assistant({ draft, setDraft, replay, publish, photos, me }: Props) {
  const ref = useRef(draft); ref.current = draft;   // handlers always see the latest draft
  const set = (d: Draft) => { ref.current = d; setDraft(d); replay(); };

  useAgentContext({ description: 'The draft currently on screen in the Studio (what the member sees)', value: { ...draft, id: undefined } as never });
  useAgentContext({ description: 'The member (from their Caravan profile; empty fields are unknown)', value: me as never });
  useAgentContext({ description: 'The member\'s photos in the Studio (use an id as photoId; you cannot see the images, only their names)', value: photos.slice(0, 20).map(p => ({ id: p.id, name: p.name })) as never });
  useAgentContext({ description: 'Today', value: new Date().toDateString() });

  useConfigureSuggestions({
    available: 'before-first-message',
    suggestions: [
      { title: 'First day on campus', message: 'Make a story about my first day on campus. Make it feel exciting.' },
      { title: 'Festival from home', message: 'Make a post inviting friends to celebrate a festival from my home country with me.' },
      { title: 'Introduce myself', message: 'Make a post introducing me: where I\'m from and where I study.' },
      { title: 'Missing home food', message: 'Make a cozy story about cooking food from home in my tiny kitchen.' },
    ],
  }, []);

  useFrontendTool({
    name: 'create_draft',
    description: 'Start a new post or story on screen (replaces the current draft). Fill every field you can.',
    parameters: createSchema,
    handler: async (a) => {
      const base = blankDraft(a.kind as 'post' | 'story');
      if (ref.current.photoId && !('photoId' in a)) base.photoId = ref.current.photoId;   // keep a photo the member already chose
      const d = applyChange(base, a as Record<string, unknown>);
      set(d);
      return 'Shown. ' + summary(d);
    },
    render: ({ status, args }) => <Chip done={status === 'complete'} text={`${status === 'complete' ? 'Drafted' : 'Drafting'} your ${args?.kind === 'story' ? 'story' : 'post'}${args?.headline ? `: “${args.headline}”` : ''}`} />,
  }, []);

  useFrontendTool({
    name: 'update_draft',
    description: 'Change parts of the draft on screen. Only send the fields that change. Sending stickers replaces all stickers.',
    parameters: updateSchema,
    handler: async (a) => { const d = applyChange(ref.current, a as Record<string, unknown>); set(d); return 'Updated. ' + summary(d); },
    render: ({ status, args }) => <Chip done={status === 'complete'} text={`${status === 'complete' ? 'Changed' : 'Changing'} ${Object.keys(args || {}).filter(k => k !== 'kind').slice(0, 3).join(', ') || 'the draft'}`} />,
  }, []);

  useFrontendTool({
    name: 'add_sticker',
    description: 'Add one emoji sticker to the draft (max 8).',
    parameters: z.object({ emoji: z.string(), x: z.number().describe('0-100'), y: z.number().describe('0-100'), size: z.number().describe('24-140') }),
    handler: async (a) => {
      const s = cleanSticker(a); if (!s) return 'Not added: no emoji.';
      if (ref.current.stickers.length >= 8) return 'Not added: the draft already has 8 stickers.';
      set({ ...ref.current, stickers: [...ref.current.stickers, s] }); return `Added ${s.emoji}.`;
    },
    render: ({ status, args }) => <Chip done={status === 'complete'} text={`Sticker ${args?.emoji || ''}`} />,
  }, []);

  useHumanInTheLoop({
    name: 'offer_captions',
    description: 'Show the member exactly three caption options to pick from. Waits for their choice.',
    parameters: z.object({ options: z.array(z.string()).describe('Three distinct captions, each at most 2 short sentences') }),
    render: ({ args, status, respond, result }) => {
      const opts = (args?.options || []).slice(0, 3);
      if (status === 'complete') return <div className="ck-card"><p className="ck-card-t">Caption</p><p className="ck-picked">{String(result || '').replace(/^Picked: /, '')}</p></div>;
      return (
        <div className="ck-card" role="group" aria-label="Pick a caption">
          <p className="ck-card-t">Pick a caption</p>
          {opts.map((o, i) => (
            <button key={i} type="button" className="ck-opt" disabled={!respond}
              onClick={() => { set(applyChange(ref.current, { caption: o })); respond?.('Picked: ' + o); }}>{o}</button>
          ))}
          <button type="button" className="ck-opt ck-ghost" disabled={!respond} onClick={() => respond?.('None picked: the member will write their own caption.')}>I'll write my own</button>
        </div>
      );
    },
  }, []);

  useHumanInTheLoop({
    name: 'confirm_post',
    description: 'Ask the member to post the draft on screen. It is posted only if they tap "Post it". Returns "posted" or "not posted".',
    parameters: z.object({ note: z.string().describe('One short line, e.g. "Ready to share your first-day story?"') }),
    render: ({ args, status, respond, result }) => {
      if (status === 'complete') return <div className="ck-card"><p className="ck-card-t">{String(result).startsWith('posted') ? 'Posted ✓' : 'Kept as a draft'}</p></div>;
      const d = ref.current;
      return (
        <div className="ck-card ck-confirm">
          <div className="ck-mini"><Canvas d={d} size="thumb" /></div>
          <div>
            <p className="ck-card-t">{args?.note || 'Post this?'}</p>
            <p className="ck-small">Your {d.kind} goes to your profile on this device.</p>
            <div className="ck-row">
              <button type="button" className="btn btn-red" disabled={!respond || isEmpty(d)} onClick={() => { publish(); respond?.('posted'); }}>Post it</button>
              <button type="button" className="btn btn-line" disabled={!respond} onClick={() => respond?.('not posted: the member wants to keep editing')}>Not yet</button>
            </div>
          </div>
        </div>
      );
    },
  }, []);

  return (
    <CopilotChat
      className="ck-chat"
      labels={{ chatInputPlaceholder: draft.headline ? 'Ask for a change: colors, stickers, a caption…' : 'Describe a post or story…' }}
    />
  );
}
