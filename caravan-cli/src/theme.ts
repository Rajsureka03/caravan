// Palette: warm, muted, on the terminal's own dark background.
import chalk from 'chalk';

export const C = {
  coral: '#DA7756',   // headers, section titles, errors' edge
  text: '#CCCCCC',    // assistant output
  bright: '#EDEDED',  // bold / emphasis inside answers
  border: '#333333',  // box borders, rules
  ochre: '#D9A74A',   // the input prompt, active steps, list markers
  dim: '#8A8A8A',     // meta: legends, sources, counters
  green: '#7FB685',   // success / connected
  red: '#E06C5C',     // errors
} as const;

export const t = {
  coral: chalk.hex(C.coral),
  text: chalk.hex(C.text),
  bright: chalk.hex(C.bright).bold,
  border: chalk.hex(C.border),
  ochre: chalk.hex(C.ochre),
  dim: chalk.hex(C.dim),
  green: chalk.hex(C.green),
  red: chalk.hex(C.red),
};
