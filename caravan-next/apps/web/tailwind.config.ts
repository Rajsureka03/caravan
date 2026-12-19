import type { Config } from 'tailwindcss';

/**
 * Caravan monochrome charcoal Liquid Glass (Dec 14, 2026 founder brief; replaces the white spatial glass theme).
 * #FFFFFF canvas, translucent white glass with a 1px directional rim and soft elevation shadows. Spec:
 * components/glass/SpatialGlassCard.md. Token names are unchanged so every component keeps its classes.
 * Layout, type and motion discipline follow DESIGN-apple.md (Apple) and the Ramp reference: one accent, tight display
 * tracking, 600 for headings, 8px rhythm, no decorative gradients.
 */
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Monochrome charcoal (Dec 14, 2026). Text: zinc-100 primary, zinc-400 secondary; "faint" is #9F9FA8, one step
        // lighter than zinc-500, so 12-13px metadata keeps 4.5:1 on charcoal glass (zinc-500 is placeholders only).
        // Dec 18, 2026: ink and brand read CSS variables (defaults in globals.css = the values above), so the light and
        // dark looks (html[data-look]) can swap them without touching ~150 class names.
        ink: { DEFAULT: 'rgb(var(--ink-rgb) / <alpha-value>)', soft: 'rgb(var(--ink-soft-rgb) / <alpha-value>)', faint: 'rgb(var(--ink-faint-rgb) / <alpha-value>)' },
        paper: { DEFAULT: '#08080A', card: 'rgb(24 24 27 / 0.50)', line: '#27272A' },
        // The accent is value, not hue: near-white for links, focus rings and the one primary action; "soft" is the
        // selected-pill charcoal.
        brand: { DEFAULT: 'rgb(var(--brand-rgb) / <alpha-value>)', soft: 'var(--brand-soft)', ink: 'rgb(var(--brand-ink-rgb) / <alpha-value>)', fill: 'rgb(var(--brand-rgb) / <alpha-value>)', hover: 'rgb(var(--brand-hover-rgb) / <alpha-value>)' },
        // Dec 18, 2026 surface contract (light theme, data-look="light"; dark rollback data-look="dark"). Every value is a CSS
        // variable in globals.css, so one class works in both looks:
        //   canvas < surface (cards) < surface-2 (inset panels, hover) · tint = the contrasting overlay (white on dark,
        //   slate on light) for hairlines, hover washes and quiet fills · accent / on-accent = the one solid action
        //   (white on dark, blue on light) · well = text-field backing.
        canvas: 'rgb(var(--canvas-rgb) / <alpha-value>)',
        surface: { DEFAULT: 'rgb(var(--surface-rgb) / <alpha-value>)', 2: 'rgb(var(--surface-2-rgb) / <alpha-value>)' },
        tint: 'rgb(var(--tint-rgb) / <alpha-value>)',
        accent: { DEFAULT: 'rgb(var(--accent-rgb) / <alpha-value>)', hover: 'rgb(var(--accent-hover-rgb) / <alpha-value>)' },
        'on-accent': 'rgb(var(--on-accent-rgb) / <alpha-value>)',
        well: 'rgb(var(--well-rgb) / <alpha-value>)',
        danger: 'rgb(var(--danger-rgb) / <alpha-value>)', // error text: #FF8A80 on dark, #B42318 on light (both AA)
        // Warnings keep a muted amber so "remove that card number" still reads as a warning, not by colour alone (icon + words).
        warm: { DEFAULT: 'rgb(var(--warm-rgb) / <alpha-value>)', soft: 'var(--warm-soft)' }, // #FCD34D on dark, #B54708 on #FFFAEB light
        glass: { DEFAULT: 'rgb(24 24 27 / 0.50)', strong: 'rgb(9 9 11 / 0.78)', edge: 'rgb(255 255 255 / 0.10)' },
      },
      // SF-style system stack (apple-spatial-glass skill). No webfont download: SF on Apple devices, the platform UI font elsewhere.
      fontFamily: { sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      letterSpacing: { display: '-0.02em' },
      transitionTimingFunction: { snap: 'cubic-bezier(.22,1,.36,1)' }, // same curve as `snap` in motion/primitives.tsx
      // Concentric radii: a nested surface uses (outer radius - inset), floored at 12px (rows/tiles 12-16px).
      borderRadius: { xl2: '1.25rem', nested: 'max(12px, calc(var(--sg-r, 20px) - var(--sg-pad, 16px)))' },
    },
  },
  plugins: [],
} satisfies Config;
