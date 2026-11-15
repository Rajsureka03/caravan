// Render each country flag (flag-icons 4x3 SVG) to a small WebP; keep whichever is smaller (SVG data URI or WebP).
const P = require('puppeteer-core'), fs = require('fs'), path = require('path');
// usage: node make_flags.cjs <flag-icons>/flags/4x3   (needs puppeteer-core + local Chrome)
const SRC = process.argv[2];
const want = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, 'geo.json'), 'utf8')).countries).map(c => c.a2.toLowerCase()).concat(['us']));
(async () => {
  const b = await P.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const pg = await b.newPage(); await pg.setContent('<canvas id=c width=160 height=120></canvas>');
  const out = {}; let total = 0, nw = 0;
  for (const f of fs.readdirSync(SRC).sort()) {
    const code = f.slice(0, -4); if (!want.has(code)) continue;
    const svg = fs.readFileSync(path.join(SRC, f), 'utf8').replace(/<\?xml[^>]*>|<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').replace(/> </g, '><').trim();
    const svgUri = 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%3A/g, ':').replace(/%2F/g, '/').replace(/%22/g, "'");
    const webp = await pg.evaluate(async src => { const img = new Image(); img.src = src; await img.decode(); const c = document.getElementById('c'), x = c.getContext('2d'); x.clearRect(0, 0, 160, 120); x.drawImage(img, 0, 0, 160, 120); return c.toDataURL('image/webp', .82); }, 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'));
    const pick = svgUri.length <= webp.length ? svgUri : webp; if (pick === webp) nw++;
    out[code] = pick; total += pick.length;
  }
  fs.writeFileSync(path.join(__dirname, 'flags.json'), JSON.stringify({ source: 'flag-icons 7.2.3 (MIT), github.com/lipis/flag-icons', f: out }));
  console.log(Object.keys(out).length, 'flags,', total, 'bytes,', nw, 'as WebP'); await b.close();
})();
