import { describe, it, expect } from 'vitest';
import { commonsFile } from '../src/routes/placeMedia';

describe('commonsFile (Pass 332)', () => {
  it('reads the file name out of the new thumbnail-style originalimage URL', () => {
    expect(commonsFile('https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Pizza-3007395.jpg/3840px-Pizza-3007395.jpg?utm_source=en.wikipedia.org')).toBe('Pizza-3007395.jpg');
  });
  it('still reads the old direct upload URL', () => {
    expect(commonsFile('https://upload.wikimedia.org/wikipedia/commons/9/91/Pizza-3007395.jpg')).toBe('Pizza-3007395.jpg');
  });
  it('decodes escaped names', () => {
    expect(commonsFile('https://upload.wikimedia.org/wikipedia/commons/a/ab/Caf%C3%A9_au_lait.jpg')).toBe('Café_au_lait.jpg');
  });
});
