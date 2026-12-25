// test/mobile.mjs — touch controls on a phone (tap to turn, turn buttons, one-finger drag, two-finger
// twist, pinch zoom), dialogs that fit a phone, and the panels and Settings in dark mode on a desktop.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/mobile.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// Touch + phone layout + dark theme + panels.
import { chromium } from 'playwright';
const url = (process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html');
const out = p => 'test/out/' + p;
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });

/* phone, touch, dark */
// An iPhone-sized touch screen in dark mode.
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
const page = await ctx.newPage();
const errs = [];
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
page.on('pageerror', e => errs.push('pageerror: ' + e.stack));
await page.goto(url);
await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites, null, { timeout: 60000 });
await page.waitForTimeout(500);
await page.screenshot({ path: out('m-1-phone.png') });
// Real touch events through the Chrome DevTools Protocol, so multi-finger gestures can be scripted.
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
const ev = (fn, a) => page.evaluate(fn, a);
// Where a piece is on screen, and its angle: [x, y, r].
const screenOf = pid => ev(pid => { const { Game, R } = window.__piecework, p = Game.pz, g = p.groupOf(pid), P = p.pieces[pid], [wx, wy] = p.w(g, P.cx, P.cy); return [wx * R.cam.z + R.cam.ox, wy * R.cam.z + R.cam.oy, g.r]; }, pid);
// A loose, unlocked piece that is fully on screen, to experiment with.
const pick = await ev(() => { const p = window.__piecework.Game.pz, R = window.__piecework.R; for (const g of p.singles()) { const P = p.pieces[g.pieces[0]], [wx, wy] = p.w(g, P.cx, P.cy), sx = wx * R.cam.z + R.cam.ox, sy = wy * R.cam.z + R.cam.oy; if (sx > 40 && sx < 350 && sy > 120 && sy < 700) return P.id; } });
let s0 = await screenOf(pick);
await page.touchscreen.tap(s0[0], s0[1]);
await page.waitForTimeout(300);
let s1 = await screenOf(pick);
check('tap turns a piece a quarter', Math.abs(((s1[2] - s0[2]) % 360 + 360) % 360 - 90) < 0.5, `${s0[2]} → ${s1[2]}`);
const padShown = await ev(() => !document.getElementById('rotPad').hidden);
check('turn buttons appear after touching a piece', padShown);
await page.screenshot({ path: out('m-2-after-tap.png') });
await page.tap('#rCW'); await page.waitForTimeout(300);
const s2 = await screenOf(pick);
check('turn button turns the touched piece', Math.abs(((s2[2] - s1[2]) % 360 + 360) % 360 - 90) < 0.5, `${s1[2]} → ${s2[2]}`);
// drag with one finger
await touch('touchStart', [[s2[0], s2[1]]]);
for (let i = 1; i <= 10; i++) await touch('touchMove', [[s2[0] + 6 * i, s2[1] + 9 * i]]);
await touch('touchEnd', []);
await page.waitForTimeout(250);
const s3 = await screenOf(pick);
check('one-finger drag moves the piece', Math.hypot(s3[0] - s2[0] - 60, s3[1] - s2[1] - 90) < 4, `moved ${Math.round(s3[0] - s2[0])},${Math.round(s3[1] - s2[1])}`);
// twist with a second finger while holding
await touch('touchStart', [[s3[0], s3[1]]]);
for (let i = 1; i <= 4; i++) await touch('touchMove', [[s3[0] + 3 * i, s3[1]]]);
const hx = s3[0] + 12, hy = s3[1];
const R0 = 70;
await touch('touchMove', [[hx, hy], [hx + R0, hy]]);
for (let k = 1; k <= 10; k++) { const a = (k / 10) * (Math.PI / 2) * 0.92; await touch('touchMove', [[hx, hy], [hx + R0 * Math.cos(a), hy + R0 * Math.sin(a)]]); }
await touch('touchEnd', [[hx, hy]]);
await touch('touchEnd', []);
await page.waitForTimeout(350);
const s4 = await screenOf(pick);
check('two-finger twist turns the held piece and settles on a quarter', Math.abs(((s4[2] - s3[2]) % 360 + 360) % 360 - 90) < 0.5, `${s3[2]} → ${s4[2]}`);
// pinch zoom on the empty table
const z0 = await ev(() => window.__piecework.R.cam.z);
await touch('touchStart', [[150, 420], [240, 420]]);
for (let i = 1; i <= 8; i++) await touch('touchMove', [[150 - 8 * i, 420], [240 + 8 * i, 420]]);
await touch('touchEnd', []);
await page.waitForTimeout(200);
const z1 = await ev(() => window.__piecework.R.cam.z);
check('pinch zooms the table', z1 > z0 * 1.4, `${z0.toFixed(3)} → ${z1.toFixed(3)}`);
await page.screenshot({ path: out('m-3-zoomed.png') });
// phone dialogs
await page.tap('#menuBtn'); await page.waitForTimeout(150);
await page.screenshot({ path: out('m-4-menu.png') });
await page.tap('#menuPop [data-act="new"]'); await page.waitForSelector('#dlgNew[open]'); await page.waitForTimeout(400);
await page.screenshot({ path: out('m-5-new.png') });
const overflow = await ev(() => document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('#dlgNew *')].some(e => e.getBoundingClientRect().right > window.innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && e.closest('.gallery') === null && e.closest('.chips') === null));
check('new-puzzle sheet fits the phone width', !overflow);
await page.evaluate(() => document.getElementById('dlgNew').close());
await page.evaluate(() => window.__piecework && document.querySelector('#menuPop [data-act="settings"]').click());
await page.waitForSelector('#dlgSettings[open]'); await page.waitForTimeout(200);
await page.screenshot({ path: out('m-6-settings.png') });
await page.evaluate(() => document.getElementById('dlgSettings').close());
// The line that says where puzzles are saved gets a row of its own; beside the buttons it was squeezed into a column.
await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
await page.keyboard.press('o'); await page.waitForSelector('#dlgSessions[open] .sess-item');
const line = await page.evaluate(() => { const r = document.getElementById('storeLine').getBoundingClientRect(), f = document.querySelector('#dlgSessions .sheet-foot').getBoundingClientRect(); return { w: Math.round(r.width), of: Math.round(f.width), h: Math.round(r.height) }; });
check('Saved puzzles on a phone: where they are saved is easy to read', line.w > line.of * 0.8 && line.h < 80, JSON.stringify(line));
await page.evaluate(() => document.getElementById('dlgSessions').close());
check('no console errors (phone)', errs.length === 0, errs.slice(0, 4).join(' | '));
await ctx.close();

/* desktop panels in dark mode */
const dctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
await dctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
const d = await dctx.newPage();
const derrs = [];
d.on('pageerror', e => derrs.push(String(e)));
await d.goto(url);
await d.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites, null, { timeout: 60000 });
await d.keyboard.press('p'); await d.keyboard.press('g'); await d.keyboard.press('b');
await d.waitForTimeout(400);
const st = await d.evaluate(() => ({ box: !document.getElementById('boxtop').hidden, ghost: window.__piecework.settings().ghost, edges: document.getElementById('tEdges').getAttribute('aria-pressed') }));
check('P, G and B toggle box top, frame picture and border filter', st.box && st.ghost > 0 && st.edges === 'true', JSON.stringify(st));
await d.screenshot({ path: out('d-1-panels-dark.png') });
await d.keyboard.press('b');
await d.keyboard.press('z'); await d.waitForTimeout(200);
const zen = await d.evaluate(() => getComputedStyle(document.getElementById('dock')).display === 'none' && !document.getElementById('zenOut').hidden);
check('Z hides every control except the restore button', zen);
await d.screenshot({ path: out('d-2-zen.png') });
await d.keyboard.press('z');
await d.keyboard.press('Shift+Slash'); await d.waitForSelector('#dlgHelp[open]'); await d.waitForTimeout(200);
await d.screenshot({ path: out('d-3-help.png') });
await d.evaluate(() => document.getElementById('dlgHelp').close());
await d.click('#menuBtn'); await d.click('#menuPop [data-act="settings"]'); await d.waitForSelector('#dlgSettings[open]');
await d.click('#dlgSettings .mat[data-mat="linen"]'); await d.waitForTimeout(300);
await d.screenshot({ path: out('d-4-settings-dark.png') });
const matOk = await d.evaluate(() => window.__piecework.settings().mat === 'linen' && window.__piecework.R.mat.dark === false);
check('choosing the linen mat repaints the table', matOk);
await d.evaluate(() => document.getElementById('dlgSettings').close());
await d.screenshot({ path: out('d-5-linen.png') });
check('no page errors (desktop dark)', derrs.length === 0, derrs.join(' | '));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
