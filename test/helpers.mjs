// test/helpers.mjs: shared by the newer suites (mix, trays, sessions, kids, standalone). Not a suite itself.
//
// makeSuite() starts a browser and returns check() plus open(), which loads the game in a fresh browser
// context (its own empty storage) and collects page errors; end() reports and sets the exit code.
import { chromium } from 'playwright';

export const URL_ = process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html';

export async function makeSuite() {
  // --no-sandbox lets Chromium run as root, as it does in containers and CI.
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const results = [], errs = [];
  const check = (name, ok, detail = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, detail === '' ? '' : '· ' + String(detail).slice(0, 220)); };
  // ignore: an error message a test provokes on purpose.
  const watch = (page, ignore) => {
    page.on('pageerror', e => errs.push('pageerror: ' + (e.stack || e.message)));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text()) && !(ignore && ignore.test(m.text()))) errs.push(m.text()); });
    return page;
  };
  // hello: false skips the first-visit question. hash: appended to the address. init: script run before the page's own.
  async function open({ hello = false, hash = '', url = URL_, init, wait = true, ignore, ...ctxOpts } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...ctxOpts });
    if (!hello) await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } });
    if (init) await ctx.addInitScript(init);
    // (Fail within seconds, not Playwright's 30: a missing element here never turns up later.)
    ctx.setDefaultTimeout(8000);
    const page = watch(await ctx.newPage(), ignore);
    await page.goto(url + hash);
    if (wait) await ready(page);
    return { ctx, page };
  }
  async function end() {
    check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
    await browser.close();
    const bad = results.filter(r => !r).length;
    console.log(`\n${results.length - bad}/${results.length} passed`);
    process.exit(bad ? 1 : 0);
  }
  return { browser, check, open, watch, end };
}
// A puzzle is on the table, its pieces are drawn, and (when an id is given) it is not that one any more.
export const ready = (page, not) => page.waitForFunction(id => { const w = window.__piecework; return w && w.Game.pz && w.Game.rec && w.Game.rec.id !== id && document.getElementById('busy').hidden && w.R.sprites; }, not, { timeout: 25000 });
export const recId = page => page.evaluate(() => window.__piecework.Game.rec && window.__piecework.Game.rec.id);
// Start a puzzle directly: { kind: 'sample' | 'photo', id, N, rotation, cut }.
export async function start(page, o = {}) {
  const prev = await recId(page);
  await page.evaluate(o => {
    const w = window.__piecework, it = (o.kind === 'photo' ? w.photos() : w.drawn()).find(x => x.id === o.id);
    const [cols, rows] = o.grid || [6, 4];
    w.Game.create({ cut: o.cut || 'classic', N: cols * rows, cols, rows, tab: 0.1, irregular: 0.5, rotation: o.rotation || 'none', frame: o.frame !== false, seed: o.seed || 5, aspect: 1.5, name: it.name, source: o.kind === 'photo' ? { kind: 'photo', id: it.id, crop: { x: 0, y: 0, w: 1, h: 1 } } : { kind: 'sample', id: it.id } });
  }, { kind: 'sample', id: 'meadow-2', ...o });
  await ready(page, prev);
}
// Where a piece is on the screen, and the state of its group.
export const piece = (page, pid) => page.evaluate(pid => { const { Game, R } = window.__piecework, p = Game.pz, g = p.groupOf(pid), P = p.pieces[pid], [wx, wy] = p.w(g, P.cx, P.cy); return { x: wx * R.cam.z + R.cam.ox, y: wy * R.cam.z + R.cam.oy, tray: g.tray, n: g.pieces.length, locked: g.locked, home: p.atHome(g), gid: g.id }; }, pid);
// The screen point where a piece's centre belongs in the frame.
export const home = (page, pid) => page.evaluate(pid => { const { Game, R } = window.__piecework, P = Game.pz.pieces[pid]; return [P.cx * R.cam.z + R.cam.ox, P.cy * R.cam.z + R.cam.oy]; }, pid);
export async function drag(page, from, to, steps = 10) {
  await page.mouse.move(from[0], from[1]); await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
  await page.mouse.up(); await page.waitForTimeout(150);
}
// A real finger, through the browser's own input pipeline (so touch-action and scrolling behave as on a device).
export async function finger(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  return {
    async drag(from, to, steps = 12) { await send('touchStart', [from]); for (let i = 1; i <= steps; i++) { await send('touchMove', [[from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]]); await page.waitForTimeout(12); } await send('touchEnd', []); await page.waitForTimeout(200); },
    async tap(at) { await send('touchStart', [at]); await send('touchEnd', []); await page.waitForTimeout(200); },
    send,
  };
}
