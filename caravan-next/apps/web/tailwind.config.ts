import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#16181D', soft: '#4A4F5C', faint: '#8A8F9C' },
        paper: { DEFAULT: '#FAF8F5', card: '#FFFFFF', line: '#E7E3DC' },
        brand: { DEFAULT: '#1F3D8C', soft: '#E8EDFA', ink: '#152B66' },
        warm: { DEFAULT: '#C2410C', soft: '#FDEEE4' },
      },
      fontFamily: { sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      borderRadius: { xl2: '1.25rem' },
    },
  },
  plugins: [],
} satisfies Config;
