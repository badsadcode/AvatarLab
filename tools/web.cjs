/** dist → dist-web: a handful of files for hosting on a web page (built for claude.ai's sandbox). Run through `npm run build:web`. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), from = path.join(root, 'dist'), to = path.join(root, 'dist-web');
fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to);
const assets = fs.readdirSync(path.join(from, 'assets')), js = assets.find(f => f.endsWith('.js')), css = assets.find(f => f.endsWith('.css'));
fs.writeFileSync(path.join(to, 'app.js'), fs.readFileSync(path.join(from, 'assets', js), 'utf8').replaceAll('human.bin.gz', 'human.bin'));
fs.copyFileSync(path.join(from, 'assets', css), path.join(to, 'app.css'));
fs.mkdirSync(path.join(to, 'data')); fs.copyFileSync(path.join(from, 'data/human.json'), path.join(to, 'data/human.json'));
fs.copyFileSync(path.join(from, 'data/human.bin.gz'), path.join(to, 'data/human.bin')); // still gzipped, but some hosts refuse or unpack .gz
// thumbnails: one blob, plus [name, length] in order
const list = [], parts = []; for (const k of fs.readdirSync(path.join(from, 'thumbs'))) for (const f of fs.readdirSync(path.join(from, 'thumbs', k))) { const b = fs.readFileSync(path.join(from, 'thumbs', k, f)); list.push([`${k}/${f}`, b.length]); parts.push(b); }
fs.writeFileSync(path.join(to, 'data/thumbs.bin'), Buffer.concat(parts)); fs.writeFileSync(path.join(to, 'data/thumbs.json'), JSON.stringify(list));
fs.writeFileSync(path.join(to, 'index.html'), `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AvatarLab</title>
<meta name="claude:search" content="AvatarLab, a 3D character creator for games. Pick a character type, randomise it, change body, face, hair, clothes and gear, preview animations, and export GLB or FBX files for game engines. Dark desktop-style interface with a 3D viewport; chunky low-poly figures by default.">
<link rel="stylesheet" href="./app.css"></head>
<body><div id="app"><p id="boot" style="margin:0;height:100vh;display:grid;place-items:center;background:#1b1c1f;color:#cfcac0;font:16px system-ui">Loading AvatarLab…</p></div>
<script type="module">
try {
  const [list, bin] = await Promise.all([fetch('./data/thumbs.json').then(r => r.json()), fetch('./data/thumbs.bin').then(r => r.arrayBuffer())]);
  let at = 0; globalThis.THUMBS = Object.fromEntries(list.map(([name, n]) => [name, URL.createObjectURL(new Blob([bin.slice(at, at += n)], { type: 'image/webp' }))]));
  await import('./app.js');
} catch (e) { document.getElementById('boot')?.replaceChildren('AvatarLab could not start: ' + e.message); }
</script></body>
</html>
`);
console.log('dist-web ready'); for (const f of fs.readdirSync(to, { recursive: true })) { const s = fs.statSync(path.join(to, f)); if (s.isFile()) console.log(String(s.size).padStart(10), f); }
