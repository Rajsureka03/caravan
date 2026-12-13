import type { Config } from 'tailwindcss';

/**
 * Caravan "Navy glass" theme (dark only, per Raj's Navy system: no white surfaces).
 * Token names are unchanged so every component keeps its classes; only the values moved from the old light palette.
 * Layout, type and motion discipline follow DESIGN-apple.md (Apple) and the Ramp reference: one accent, tight display
 * tracking, 600 for headings, 8px rhythm, no decorative gradients.
 */
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#F4F4F5', soft: '#B4BCCB', faint: '#8F9AB0' },          // primary / secondary / tertiary text on navy
        paper: { DEFAULT: '#080E1E', card: '#0F1B33', line: '#243453' },         // canvas / card / 1px hairline
        brand: { DEFAULT: '#93C5FD', soft: '#132342', ink: '#DCE8FF', fill: '#1E3A6E', hover: '#25467F' }, // one accent
        warm: { DEFAULT: '#FDBA74', soft: '#2A1C16' },
        glass: { DEFAULT: 'rgb(15 27 51 / 0.72)', strong: 'rgb(8 14 30 / 0.82)', edge: 'rgb(255 255 255 / 0.10)' },
      },
      fontFamily: { sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      borderRadius: { xl2: '1.25rem' },
      letterSpacing: { display: '-0.022em' },
      transitionTimingFunction: { snap: 'cubic-bezier(.2,.8,.2,1)' },
    },
  },
  plugins: [],
} satisfies Config;
