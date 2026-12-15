import type { Config } from 'tailwindcss';

/**
 * Caravan "White spatial glass" theme (Dec 14, 2026: replaces the dark-only Navy theme at the founder's request).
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
        ink: { DEFAULT: '#0F172A', soft: '#334155', faint: '#475569' },          // headings+body / secondary / metadata (AA on glass over the wash)
        paper: { DEFAULT: '#EEF2FF', card: 'rgb(255 255 255 / 0.15)', line: '#E2E8F0' }, // canvas / glass card / 1px hairline
        brand: { DEFAULT: '#1D4ED8', soft: 'rgb(219 234 254 / 0.55)', ink: '#1E3A8A', fill: '#1D4ED8', hover: '#1E40AF' }, // one accent: text, links, focus, primary fill (white text)
        warm: { DEFAULT: '#9A3412', soft: '#FFF4EC' },
        glass: { DEFAULT: 'rgb(255 255 255 / 0.15)', strong: 'rgb(255 255 255 / 0.25)', edge: 'rgb(255 255 255 / 0.45)' },
      },
      // SF-style system stack (apple-spatial-glass skill). No webfont download: SF on Apple devices, the platform UI font elsewhere.
      fontFamily: { sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      letterSpacing: { display: '-0.02em' },
      transitionTimingFunction: { snap: 'cubic-bezier(.2,.8,.2,1)' },
      // Concentric radii: a nested surface uses (outer radius - inset), floored at 12px (rows/tiles 12-16px).
      borderRadius: { xl2: '1.25rem', nested: 'max(12px, calc(var(--sg-r, 20px) - var(--sg-pad, 16px)))' },
    },
  },
  plugins: [],
} satisfies Config;
