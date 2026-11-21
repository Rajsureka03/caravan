// Builds Caravan Studio into ../site/studio/ (index.html, studio.js, studio.css, launcher.js). Run by ../build.sh.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

const out = new URL('../site/studio/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
await build({
  entryPoints: { studio: 'src/main.tsx' },
  bundle: true, minify: true, format: 'esm', splitting: true, chunkNames: 'chunks/[name]-[hash]', target: ['es2022'], jsx: 'automatic',
  outdir: out, assetNames: 'assets/[name]-[hash]', sourcemap: false, legalComments: 'linked', logLevel: 'warning',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file', '.eot': 'file', '.svg': 'dataurl', '.png': 'dataurl' },
});
copyFileSync('index.html', out + 'index.html');
copyFileSync('src/launcher.js', new URL('../site/studio-launcher.js', import.meta.url).pathname);
console.log('studio: built into site/studio/');
