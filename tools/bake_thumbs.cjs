/**
 * Renders the library thumbnails shipped in public/thumbs. Needs the dev server (npm run dev:web) and any Playwright install.
 *   node tools/bake_thumbs.cjs [kind] [filter] [shard/of]
 * CHROMIUM=<path to a browser> uses that one instead of Playwright's own.
 */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const [, , kind = 'all', filter = '', shard = '0/1'] = process.argv, [s, n] = shard.split('/').map(Number);
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 400, height: 400 } });
  p.on('pageerror', e => console.log(e.message)); await p.goto('http://localhost:5199/lab.html?tex=256'); await p.waitForFunction(() => window.lab?.LIST, { timeout: 60000 });
  const all = await p.evaluate(() => lab.LIST), jobs = Object.entries(all).filter(([k]) => kind === 'all' || kind.split(',').includes(k)).flatMap(([k, ids]) => ids.filter(i => new RegExp(filter).test(i)).map(i => [k, i])).filter((_, i) => i % n === s);
  for (const [k, id] of jobs) { try { const u = await p.evaluate(([k, i]) => lab.thumb(k, i), [k, id]), f = path.join(__dirname, '../public/thumbs', k, id + '.webp'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); } catch (e) { console.log(k, id, e.message.slice(0, 200)); } }
  console.log(jobs.length, 'thumbnails'); await b.close();
})();
