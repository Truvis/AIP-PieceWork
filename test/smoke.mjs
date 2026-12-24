// test/smoke.mjs — the quickest check: the page loads, a puzzle is cut and on the table, and nothing is
// logged as an error or a warning. Exits with 1 if anything was logged.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/smoke.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// First-load smoke test: no console errors, a puzzle is on the table, screenshot.
import { chromium } from 'playwright';
const url = (process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
const page = await ctx.newPage();
// Every console error or warning, and every uncaught exception, counts as a failure.
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => errs.push('pageerror: ' + e.stack));
const t0 = Date.now();
await page.goto(url);
// Ready = the game object exists, a puzzle has been built and the busy card has gone.
await page.waitForFunction(() => window.__piecework && window.__piecework.Game.pz && document.getElementById('busy').hidden, null, { timeout: 30000 });
console.log('ready in', Date.now() - t0, 'ms');
// What was cut (name, piece count, cut style, rotation), for the log.
const info = await page.evaluate(() => { const g = window.__piecework.Game; return { name: g.rec.name, N: g.pz.N, groups: g.pz.groups.size, W: g.pz.W, H: g.pz.H, cut: g.pz.p.cut, rot: g.pz.p.rotation }; });
console.log(info);
await page.waitForTimeout(600);
await page.screenshot({ path: 'test/out/smoke-desktop.png' });
console.log('errors:', errs.length ? errs.join('\n') : 'none');
// A browser that is too old must say so instead of showing an empty table: once for one that cannot even read
// the script (a line of nonsense stands in for syntax it does not know), once for one that lacks a feature.
const html = await (await fetch(url)).text();
for (const [what, body, init] of [
  ['cannot read the script', html.replace('<script type="module">', '<script type="module">\n@@ syntax of the future;'), null],
  ['has no <dialog>', html, () => { delete window.HTMLDialogElement; }],
  ['can do everything', html, null],
]) {
  const c = await browser.newContext(); if (init) await c.addInitScript(init);
  const p = await c.newPage(); await p.route('**/index.html', r => r.fulfill({ contentType: 'text/html', body })); await p.goto(url); await p.waitForTimeout(600);
  const said = await p.isVisible('#tooOld'), right = said === (what !== 'can do everything');
  console.log(right ? 'PASS' : 'FAIL', `a browser that ${what} is ${said ? 'told that it is too old' : 'left alone'}`);
  if (!right) process.exitCode = 1;
  await c.close();
}
await browser.close();
process.exitCode = errs.length || process.exitCode ? 1 : 0;
