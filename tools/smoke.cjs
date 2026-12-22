/** Starts the packaged page in the real desktop shell and exercises project files, export and restart. Usage: node tools/smoke.cjs (needs a display or xvfb, and Playwright) */
const { _electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const t0 = Date.now(), step = s => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', s);
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'avatarlab-')), run = () => _electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), '--smoke', '--no-sandbox', '--enable-unsafe-swiftshader', '--user-data-dir=' + path.join(tmp, 'profile')] });
  const boot = async app => { const p = await app.firstWindow(); step('window'); p.on('pageerror', e => { console.error('PAGE', e.message); process.exitCode = 1; }); await p.waitForSelector('.stage canvas', { timeout: 40000 }); await p.keyboard.press('Space'); await p.waitForTimeout(500); return p; };
  const stub = (app, open, save) => app.evaluate(({ dialog }, [o, s]) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [o] }); dialog.showSaveDialog = async () => ({ canceled: false, filePath: s }); }, [open, save]);
  let app = await run(), p = await boot(app); assert.equal(await p.evaluate(() => typeof require), 'undefined', 'page must not see Node');
  step('started'); await stub(app, tmp, path.join(tmp, 'demo.avatarlab')); await p.fill('.insp input', 'Smoke Test'); await p.keyboard.press('Tab'); await p.keyboard.press('Control+s'); await p.waitForSelector('text=Project saved');
  const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'demo.avatarlab'), 'utf8')); assert.equal(saved.doc.cast[0].recipe.name, 'Smoke Test');
  step('saved'); await p.keyboard.press('Control+e'); await p.click('.modal footer .primary'); await p.waitForSelector('.modal .ok:has-text("file")', { timeout: 90000 }); const glb = fs.readFileSync(path.join(tmp, 'Smoke_Test.glb')); assert.equal(glb.toString('latin1', 0, 4), 'glTF');
  step('exported'); if (process.argv[2]) await p.screenshot({ path: process.argv[2] }); await p.click('text=Done'); await app.close(); step('closed');
  app = await run(); p = await boot(app); assert.equal(await p.inputValue('.insp input'), 'Smoke Test', 'autosave restores the last project'); await app.close(); fs.rmSync(tmp, { recursive: true }); console.log('desktop smoke test passed, GLB', glb.length, 'bytes');
})().catch(e => { console.error(e); process.exit(1); });
