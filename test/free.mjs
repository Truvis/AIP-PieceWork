// test/free.mjs — free rotation and frameless puzzles: the turn key steps on multiples of 15° and
// reaches upright; turning in a puzzle cut without rotation explains why it cannot; a frameless puzzle
// solved by auto-finish ends upright and shows the finish card.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/free.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push(String(e)));
// Count failures so the exit code can report them.
let fails = 0;
const report = (pass, ...rest) => { if (!pass) fails++; console.log(pass ? 'PASS' : 'FAIL', ...rest); };
await page.goto((process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html'));
await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites);
// 1. An organic, any-angle puzzle: press E 26 times on one piece and record its angle after each press.
let prev = await page.evaluate(() => window.__piecework.Game.rec.id);
await page.evaluate(() => window.__piecework.Game.create({ cut: 'organic', N: 48, cols: 8, rows: 6, tab: 0.1, irregular: 0.8, rotation: 'free', frame: true, seed: 99, aspect: 4 / 3, source: { kind: 'sample', id: 'glass-4' }, name: 'Free test' }));
await page.waitForFunction(id => window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden, prev);
const res = await page.evaluate(async () => {
  const { Game, Input } = window.__piecework, pz = Game.pz, g = pz.singles()[0];
  const out = [g.r];
  Input.hover = null; Input.sel.clear(); Input.focus = g.id; Game.lastTouch = Date.now();
  for (let i = 0; i < 26; i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })); await new Promise(r => setTimeout(r, 15)); const id = pz.resolveId(g.id); out.push(id == null ? null : Math.round(pz.groups.get(id).r * 1000) / 1000); }
  return out;
});
const after = res.slice(1).filter(v => v != null);
const onGrid = after.every(v => Math.abs(v / 15 - Math.round(v / 15)) < 1e-6);
report(onGrid && after.includes(0), 'any-angle E steps land on 15° multiples and reach 0°', res.slice(0, 8).join(' → '), '…');
// 2. A square cut without rotation: pressing E shows the 'cut without rotation' message.
prev = await page.evaluate(() => window.__piecework.Game.rec.id);
await page.evaluate(() => window.__piecework.Game.create({ cut: 'square', N: 12, cols: 4, rows: 3, tab: 0.1, irregular: 0.5, rotation: 'none', frame: false, seed: 3, aspect: 4 / 3, source: { kind: 'sample', id: 'map-2' }, name: 'No-rot test' }));
await page.waitForFunction(id => window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden, prev);
await page.evaluate(() => { const { Game, Input } = window.__piecework; Input.focus = Game.pz.singles()[0].id; Game.lastTouch = Date.now(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })); });
await page.waitForTimeout(200);
const t = await page.evaluate(() => Array.from(document.querySelectorAll('.toast span')).map(s => s.textContent).join(' | '));
report(/without rotation/.test(t), 'turning in a no-rotation puzzle explains why', '');
// 3. Auto-finish the frameless puzzle; it must end upright with the finish card showing.
await page.evaluate(() => window.__piecework.Tools.finish('all'));
await page.waitForFunction(() => window.__piecework.Game.pz.complete && !window.__piecework.Tools.finishing, null, { timeout: 30000 });
await page.waitForTimeout(1500);
const done = await page.evaluate(() => { const p = window.__piecework.Game.pz, g = p.groups.values().next().value; return { r: g.r, done: !document.getElementById('done').hidden }; });
report(done.done && Math.abs(done.r) < 0.01, 'frameless puzzle solves upright and shows the finish card', JSON.stringify(done));
await page.screenshot({ path: 'test/out/f-1-frameless-done.png' });
report(!errs.length, 'no page errors', errs.join(' | '));
await browser.close();
process.exitCode = fails ? 1 : 0;
