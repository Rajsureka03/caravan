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
    /* Dec 19, 2026 (violet glass shell): the app is one centred column no wider than 430px on every screen, so the
       viewport-width breakpoints would switch on desktop layouts inside a phone-width column. They are set out of reach:
       every screen uses the phone layout (and max-sm: etc. always apply). The column's own width never reaches 640px. */
    screens: { sm: '100000px', md: '100001px', lg: '100002px', xl: '100003px', '2xl': '100004px' },
    extend: {
      colors: {
        // Monochrome charcoal (Dec 14, 2026). Text: zinc-100 primary, zinc-400 secondary; "faint" is #9F9FA8, one step
        // lighter than zinc-500, so 12-13px metadata keeps 4.5:1 on charcoal glass (zinc-500 is placeholders only).
        // Dec 18, 2026: ink and brand read CSS variables (defaults in globals.css = the values above), so the `indigoGlass`
        // look (html[data-look="indigo"]) can swap them without touching ~150 class names.
        ink: { DEFAULT: 'rgb(var(--ink-rgb) / <alpha-value>)', soft: 'rgb(var(--ink-soft-rgb) / <alpha-value>)', faint: 'rgb(var(--ink-faint-rgb) / <alpha-value>)' },
        paper: { DEFAULT: '#08080A', card: 'rgb(24 24 27 / 0.50)', line: '#27272A' },
        // The accent is value, not hue: near-white for links, focus rings and the one primary action; "soft" is the
        // selected-pill charcoal.
        brand: { DEFAULT: 'rgb(var(--brand-rgb) / <alpha-value>)', soft: 'var(--brand-soft)', ink: 'rgb(var(--brand-ink-rgb) / <alpha-value>)', fill: 'rgb(var(--brand-rgb) / <alpha-value>)', hover: 'rgb(var(--brand-hover-rgb) / <alpha-value>)' },
        // Warnings keep a muted amber so "remove that card number" still reads as a warning, not by colour alone (icon + words).
        warm: { DEFAULT: '#FCD34D', soft: 'rgb(69 26 3 / 0.55)' },
        glass: { DEFAULT: 'rgb(24 24 27 / 0.50)', strong: 'rgb(9 9 11 / 0.78)', edge: 'rgb(255 255 255 / 0.10)' },
      },
      // SF-style system stack (apple-spatial-glass skill). No webfont download: SF on Apple devices, the platform UI font elsewhere.
      fontFamily: { display: ['var(--font-display)', '"Barlow Condensed"', '"Arial Narrow"', 'sans-serif'], sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      letterSpacing: { display: '-0.02em' },
      transitionTimingFunction: { snap: 'cubic-bezier(.22,1,.36,1)' }, // same curve as `snap` in motion/primitives.tsx
      // Concentric radii: a nested surface uses (outer radius - inset), floored at 12px (rows/tiles 12-16px).
      borderRadius: { xl2: '1.25rem', nested: 'max(12px, calc(var(--sg-r, 20px) - var(--sg-pad, 16px)))' },
    },
  },
  plugins: [],
} satisfies Config;
