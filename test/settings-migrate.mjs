// test/settings-migrate.mjs — settings saved by older versions are upgraded correctly. Rev 2 turned the
// join outlines off by default: old saved settings lose them once, choices saved after the change
// keep them, and every other setting is kept.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/settings-migrate.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// Settings saved before rev 2 lose the fit outlines (now off by default); later choices are kept.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
let pass = 0, fail = 0;
const ok = (n, c, x = '') => { (c ? pass++ : fail++); console.log(c ? 'PASS' : 'FAIL', n, x); };
// Open a fresh browser profile whose saved settings are 'saved' (written before the page loads, on the
// first load only), read the settings the game ends up with, reload once and read them again.
async function run(saved) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('piecework:settings:v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(saved));
  const page = await ctx.newPage();
  await page.goto((process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html'));
  await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden, null, { timeout: 60000 });
  const s = await page.evaluate(() => { const s = window.__piecework.settings(); return { snapPreview: s.snapPreview, joinFlash: s.joinFlash, theme: s.theme, snap: s.snap, rev: s.settingsRev }; });
  await page.reload();
  await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden, null, { timeout: 60000 });
  const s2 = await page.evaluate(() => window.__piecework.settings().snapPreview);
  await ctx.close();
  return { ...s, afterReload: s2 };
}
// 1. Settings from before the change (no settingsRev).
let r = await run({ snapPreview: true, snap: 'loose', theme: 'dark' });
ok('old saved settings: outlines switch off once, other choices kept', r.snapPreview === false && r.joinFlash === false && r.theme === 'dark' && r.snap === 'loose' && r.rev === 2, JSON.stringify(r));
// 2. Settings saved after the change keep the outlines on.
r = await run({ snapPreview: true, joinFlash: true, settingsRev: 2 });
ok('outlines chosen after the change stay on', r.snapPreview === true && r.joinFlash === true, JSON.stringify(r));
// 3. A first visit gets the defaults.
r = await run({});
ok('fresh install: outlines off, Normal snap', r.snapPreview === false && r.joinFlash === false && r.snap === 'normal', JSON.stringify(r));
await browser.close();
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
