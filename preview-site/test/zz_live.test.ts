import { it } from 'vitest';
import { handleFoodFeed } from '../src/routes/foodFeed';
it.skip('live rss (manual)', async () => {
  const r = await handleFoodFeed(new Request('https://x/api/food-feed?city=Atlanta%2C%20GA'), {} as any, new URL('https://x/api/food-feed?city=Atlanta%2C%20GA'));
  const j: any = await r.json(); console.log('N', j.items.length, j.mode, j.notes, j.items.slice(0, 5).map((i: any) => i.source + ' ' + i.title));
});
