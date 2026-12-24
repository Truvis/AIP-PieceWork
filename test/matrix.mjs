// test/matrix.mjs — the settings and feature matrix, more than 120 checks driven through the real controls.
// Every setting is changed with its own control in the Settings sheet (never by writing the setting
// directly) and its effect is then measured on the table: piece positions, groups, rotations, the
// camera, canvas pixels or the page's styles. The dock, menus, keyboard shortcuts, saved sessions, the
// finish card and the New puzzle dialog are covered the same way, then a phone-sized touch screen.
// Sections run in order on one page and some build on the previous one. Takes several minutes.
// Exits with 1 if any check fails.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/matrix.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// Settings and feature matrix through the real UI: every setting is changed in the Settings sheet and its
// effect is checked on the table; dock, menus, shortcuts, sessions, finish card and the New dialog are driven
// by clicks and keys. Results go to test/out/matrix.json.
import { chromium } from 'playwright';
import fs from 'fs';
// Where the game is served; PIECEWORK_URL overrides it.
const URL = (process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html');
// rows: one entry per check. `area` is the name of the section being run; check() stamps it on each row.
const rows = [];
let area = '';
const check = (item, ok, detail = '') => { rows.push({ area, item, ok: !!ok, detail: String(detail).slice(0, 160) }); console.log(ok ? 'PASS' : 'FAIL', `[${area}]`, item, detail ? '· ' + String(detail).slice(0, 160) : ''); };
// --autoplay-policy=no-user-gesture-required lets audio start without a real click (the opposite of
// music-live.mjs), so the Sound and music checks can switch sound on through settings. --no-sandbox
// lets Chromium run as root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });

// boot(): a new browser context with the given options (window size, touch, downloads), the page
// loaded and the first puzzle ready. Page errors are collected; a missing favicon or other file is
// reported by the browser, not the game, so those are ignored.
async function boot(opts) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites, null, { timeout: 60000 });
  return { ctx, page, errs };
}
// helpers(page): the toolkit every section uses, bound to one page (the desktop page, or the phone page
// in the Touch section).
function helpers(page) {
  // ev() runs a function in the page (window.__piecework is the game's test hook); S() reads the current
  // settings; recId() the open puzzle's id; idle() waits until nothing is being built and the piece
  // images (sprites) are drawn.
  const ev = (fn, a) => page.evaluate(fn, a);
  const S = () => ev(() => window.__piecework.settings());
  const recId = () => ev(() => window.__piecework.Game.rec && window.__piecework.Game.rec.id);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').hidden && window.__piecework.R.sprites, null, { timeout: 60000 });
  // sp(piece): where a piece is on screen (x, y) and the state of its group: rotation r in degrees, group
  // id gid, group size n, locked, and the group's table position gx, gy.
  const sp = pid => ev(pid => { const { Game, R } = window.__piecework, p = Game.pz, g = p.groupOf(pid), P = p.pieces[pid], [wx, wy] = p.w(g, P.cx, P.cy); return { x: wx * R.cam.z + R.cam.ox, y: wy * R.cam.z + R.cam.oy, r: g.r, gid: g.id, n: g.pieces.length, locked: g.locked, gx: g.x, gy: g.y }; }, pid);
  // single pieces whose centre is on screen, clear of the HUD and dock, and that a click would actually hit
  const singles = () => ev(() => { const { Game, R, hitAt } = window.__piecework, p = Game.pz, out = []; for (const g of p.singles()) { const P = p.pieces[g.pieces[0]], [wx, wy] = p.w(g, P.cx, P.cy), x = wx * R.cam.z + R.cam.ox, y = wy * R.cam.z + R.cam.oy; if (x > 70 && x < R.w - 70 && y > 110 && y < R.h - 120 && hitAt(x, y) === P.id && document.elementFromPoint(x, y)?.id === 'table') out.push(P.id); } return out; });
  // drag(from, to, opts): press, move in opts.steps small steps, release. opts.button picks the mouse
  // button, opts.hold leaves it pressed (the caller releases it), opts.wait is the pause afterwards.
  async function drag(from, to, opts = {}) {
    const steps = opts.steps || 12;
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down({ button: opts.button || 'left' });
    for (let i = 1; i <= steps; i++) await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
    if (opts.hold) return;
    await page.mouse.up({ button: opts.button || 'left' });
    await page.waitForTimeout(opts.wait ?? 150);
  }
  // openSettings() and closeSettings(): open the Settings sheet from the menu (unless it is open
  // already) and close it.
  async function openSettings() {
    if (await ev(() => document.getElementById('dlgSettings').open)) return;
    await page.click('#menuBtn'); await page.click('#menuPop [data-act="settings"]'); await page.waitForSelector('#dlgSettings[open]');
  }
  const closeSettings = async () => { await ev(() => { const d = document.getElementById('dlgSettings'); if (d.open) d.close(); }); await page.waitForTimeout(80); };
  /** change one setting with its own control in the Settings sheet */
  async function setUI(key, value) {
    await openSettings();
    const row = `#setBody [data-key="${key}"]`;
    const kind = await ev(r => { const e = document.querySelector(r); if (!e) return 'missing'; if (e.querySelector('.seg')) return 'seg'; if (e.querySelector('input.switch')) return 'toggle'; if (e.querySelector('input[type=range]')) return 'range'; if (e.querySelector('.mats')) return 'mats'; if (e.querySelector('[data-music]')) return 'music'; return 'other'; }, row);
    if (kind === 'seg') await page.click(`${row} .seg button[data-v="${value}"]`);
    else if (kind === 'toggle') { if ((await page.isChecked(`#set-${key}`)) !== value) await page.click(`#set-${key}`); }
    else if (kind === 'range') { await page.locator(`#set-${key}`).fill(String(value)); await page.dispatchEvent(`#set-${key}`, 'input'); }
    else if (kind === 'mats') await page.click(`${row} .mat[data-mat="${value}"]`);
    else if (kind === 'music') await page.click(`${row} [data-music="${value}"]`);
    else throw new Error('no control for ' + key + ' (' + kind + ')');
    await page.waitForTimeout(60);
    await closeSettings();
    const now = (await S())[key];
    if (String(now) !== String(value)) throw new Error(`setting ${key} is ${now}, wanted ${value}`);
  }
  // newPuzzle(): start an illustration puzzle through the real New puzzle dialog with the given piece
  // count, cut style, rotation mode and frame option, then spread the pieces (T) and fit them in view (F)
  // so that no piece lies on another.
  async function newPuzzle({ n = 24, cut = 'classic', rot = 'quarter', frame = true, sample = 'meadow-2' } = {}) {
    const prev = await recId();
    await page.keyboard.press('Escape');
    await page.mouse.click(4, 450);
    await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]');
    await page.click('#srcTabSamples');
    await page.fill('#galSearch', ''); await page.press('#galSearch', 'Enter');
    await page.click('#lvlSeg button[data-level="all"]');
    await page.click('#famChips .chip[data-fam="all"]');
    await page.click(`#gallery .box[data-id="${sample}"]`);
    await page.click(`#pcChips .chip[data-n="${n}"]`);
    await page.click(`#cutChips .cut[data-cut="${cut}"]`);
    await page.click(`#rotSeg button[data-rot="${rot}"]`);
    if ((await page.isChecked('#optFrame')) !== frame) await page.click('#optFrame');
    await page.click('#startBtn');
    await page.waitForFunction(id => { const w = window.__piecework; return w.Game.rec && w.Game.rec.id !== id && document.getElementById('busy').hidden && w.R.sprites; }, prev, { timeout: 60000 });
    await page.waitForTimeout(300);
    await page.keyboard.press('t'); await page.waitForTimeout(500); // spread: no overlaps
    await page.keyboard.press('f'); await page.waitForTimeout(500);
  }
  /** a pair of single neighbours where `a` can be dropped next to `b` on screen */
  const neighbourPair = (avoid = []) => ev(avoid => {
    const { Game, R, hitAt } = window.__piecework, p = Game.pz;
    const scr = (g, P) => { const [wx, wy] = p.w(g, P.cx, P.cy); return [wx * R.cam.z + R.cam.ox, wy * R.cam.z + R.cam.oy]; };
    const ok = ([x, y]) => x > 80 && x < R.w - 80 && y > 110 && y < R.h - 130;
    for (const g of p.singles()) {
      const A = p.pieces[g.pieces[0]];
      if (avoid.includes(A.id) || !ok(scr(g, A)) || hitAt(...scr(g, A)) !== A.id || document.elementFromPoint(...scr(g, A))?.id !== 'table') continue;
      for (const q of A.neighbors) {
        const h = p.groupOf(q);
        if (h.pieces.length !== 1 || avoid.includes(q) || Math.abs(h.r - g.r) > 0.01) continue;
        const B = p.pieces[q];
        if (!ok(scr(h, B)) || !ok(scr(h, A))) continue;
        return { a: A.id, b: q, cell: p.cell, z: R.cam.z };
      }
    }
    return null;
  }, avoid);
  /** screen point where `a` lines up with `b`'s group, shifted by (dx, dy) world units */
  const alignedWith = (a, b, dx = 0, dy = 0) => ev(([a, b, dx, dy]) => { const { Game, R } = window.__piecework, p = Game.pz, h = p.groupOf(b), A = p.pieces[a], [wx, wy] = p.w(h, A.cx, A.cy); return [(wx + dx) * R.cam.z + R.cam.ox, (wy + dy) * R.cam.z + R.cam.oy]; }, [a, b, dx, dy]);
  // sameGroup(a, b): are the two pieces joined? homeOf(piece, dx, dy): the screen point of the piece's
  // place in the frame, shifted by (dx, dy) table units. cam(): a copy of the camera (zoom z, offset ox, oy).
  const sameGroup = (a, b) => ev(([a, b]) => { const p = window.__piecework.Game.pz; return p.of[a] === p.of[b]; }, [a, b]);
  const homeOf = (pid, dx = 0, dy = 0) => ev(([pid, dx, dy]) => { const { Game, R } = window.__piecework, P = Game.pz.pieces[pid]; return [(P.cx + dx) * R.cam.z + R.cam.ox, (P.cy + dy) * R.cam.z + R.cam.oy]; }, [pid, dx, dy]);
  const cam = () => ev(() => ({ ...window.__piecework.R.cam }));
  /** a screen point inside piece `pid`, `frac` of a cell from its centre (0 = the centre itself, or the nearest inside point) */
  const pointOn = (pid, frac) => ev(([pid, frac]) => {
    const { Game, R, hitAt } = window.__piecework, p = Game.pz, g = p.groupOf(pid), P = p.pieces[pid], [wx, wy] = p.w(g, P.cx, P.cy), x = wx * R.cam.z + R.cam.ox, y = wy * R.cam.z + R.cam.oy, c = p.cell * R.cam.z;
    if (!frac && hitAt(x, y) === pid) return [x, y];
    for (const f of frac ? [frac, frac * 0.8, frac * 0.6] : [0.05, 0.1, 0.15, 0.2]) for (let k = 0; k < 16; k++) { const t = (k / 16) * Math.PI * 2, px = x + Math.cos(t) * c * f, py = y + Math.sin(t) * c * f; if (hitAt(px, py) === pid) return [px, py]; }
    return null;
  }, [pid, frac]);
  // canvasHash(x, y, w, h): a fingerprint of a rectangle of the table canvas (scaled to device pixels);
  // pixel(x, y): the RGBA colour at one screen point. Used to see whether a setting changed what is drawn.
  const canvasHash = (x, y, w, h) => ev(async ([x, y, w, h]) => { const cv = document.getElementById('table'), d = cv.getContext('2d').getImageData(x * devicePixelRatio, y * devicePixelRatio, w * devicePixelRatio, h * devicePixelRatio).data; const buf = await crypto.subtle.digest('SHA-256', d); return Array.from(new Uint8Array(buf).slice(0, 8)).map(b => b.toString(16).padStart(2, '0')).join(''); }, [x, y, w, h]);
  const pixel = (x, y) => ev(([x, y]) => Array.from(document.getElementById('table').getContext('2d').getImageData(Math.round(x * devicePixelRatio), Math.round(y * devicePixelRatio), 1, 1).data), [x, y]);
  // settle(): a short pause for animations and delayed updates to finish.
  const settle = (ms = 350) => page.waitForTimeout(ms);
  /** true when the table canvas, not a toast or panel, is what the pointer would hit at this screen point */
  const onCanvas = ([x, y]) => ev(([x, y]) => document.elementFromPoint(x, y)?.id === 'table', [x, y]);
  /** move the pointer onto piece pid (with a small jiggle so a move event fires) and wait until the table hovers its group */
  async function hoverOn(pid) {
    const pt = await pointOn(pid, 0);
    if (!pt) return { ok: false, why: 'no point' };
    await page.mouse.move(pt[0] + 3, pt[1] + 2); await page.mouse.move(pt[0], pt[1]);
    const okay = await page.waitForFunction(pid => { const { Game, Input } = window.__piecework; return Input.hover === Game.pz.groupOf(pid).id; }, pid, { timeout: 1500 }).then(() => true, () => false);
    return { ok: okay, top: await ev(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.id || e.className || e.tagName : null; }, pt), pt };
  }
  return { ev, S, recId, idle, sp, singles, drag, openSettings, closeSettings, setUI, newPuzzle, neighbourPair, alignedWith, sameGroup, homeOf, cam, pointOn, canvasHash, pixel, settle, onCanvas, hoverOn };
}

/* ═════════════ desktop, mouse ═════════════ */
// Desktop part: a 1440x900 window with a mouse. Downloads are accepted so Export can be checked.
const D = await boot({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = D.page, H = helpers(page);
const { ev, S, sp, singles, drag, setUI, newPuzzle, neighbourPair, alignedWith, sameGroup, homeOf, cam, pointOn, settle, onCanvas, hoverOn } = H;

// Moving: picking up, panning, zooming, snapping and the frame, on a 24-piece puzzle without rotation.
area = 'Moving';
await newPuzzle({ n: 24, rot: 'none', frame: true, sample: 'meadow-2' });
// make tolerances distinguishable from the 10-screen-pixel floor
for (let i = 0; i < 3; i++) { await page.mouse.move(720, 450); await page.keyboard.press('Equal'); await settle(150); }
await page.keyboard.press('t'); await settle(400); await page.keyboard.press('f'); await settle(400);
{
  // pickup: click to pick up
  await setUI('pickup', 'click');
  const [pid] = await singles(), a = await sp(pid);
  await page.mouse.click(a.x, a.y); await settle(120);
  const heldAfterClick = await ev(() => !!(window.__piecework.Input.held && window.__piecework.Input.held.sticky));
  await page.mouse.move(a.x + 40, a.y + 30, { steps: 6 }); await page.mouse.move(a.x + 70, a.y + 50, { steps: 6 });
  const midway = await sp(pid);
  await page.mouse.click(a.x + 70, a.y + 50); await settle(200);
  const after = await sp(pid), heldAfter = await ev(() => !!window.__piecework.Input.held);
  check('pickup = click: a click picks up, the piece follows without a button held, the next click drops it', heldAfterClick && Math.hypot(midway.x - a.x - 70, midway.y - a.y - 50) < 3 && !heldAfter && Math.hypot(after.x - a.x - 70, after.y - a.y - 50) < 3, `moved ${Math.round(after.x - a.x)},${Math.round(after.y - a.y)}`);
  await setUI('pickup', 'drag');
  const b = await sp(pid);
  await page.mouse.click(b.x, b.y); await settle(120);
  const heldDrag = await ev(() => !!window.__piecework.Input.held);
  await drag([b.x, b.y], [b.x - 50, b.y + 40]);
  const c = await sp(pid);
  check('pickup = drag: a click does not pick up; drag and drop moves', !heldDrag && Math.hypot(c.x - b.x + 50, c.y - b.y - 40) < 3);
}
{
  // emptyDrag pan vs select (and Shift swaps)
  const empty = await ev(() => { const { R, hitAt } = window.__piecework; for (let y = 140; y < R.h - 150; y += 23) for (let x = 120; x < R.w - 120; x += 29) { let clear = true; for (let dy = -40; dy <= 40 && clear; dy += 10) for (let dx = -60; dx <= 60 && clear; dx += 10) if (hitAt(x + dx, y + dy) != null) clear = false; if (clear) return [x, y]; } return null; });
  const c0 = await cam();
  await drag(empty, [empty[0] + 90, empty[1] + 40]);
  const c1 = await cam();
  check('emptyDrag = pan: dragging the empty table moves the view', Math.abs(c1.ox - c0.ox - 90) < 2 && Math.abs(c1.oy - c0.oy - 40) < 2);
  await page.keyboard.press('f'); await settle(450);
  await setUI('emptyDrag', 'select');
  const [p1] = await singles(), s1 = await sp(p1);
  const c2 = await cam();
  await drag([s1.x - 60, s1.y - 60], [s1.x + 60, s1.y + 60]);
  const sel = await ev(p => { const { Input, Game } = window.__piecework; return Input.sel.has(Game.pz.of[p]); }, p1), c3 = await cam();
  check('emptyDrag = select: dragging draws a selection box that selects the pieces inside', sel && Math.abs(c3.ox - c2.ox) < 1, `selected ${sel}`);
  await page.keyboard.down('Shift');
  const e2 = await ev(() => { const { R, hitAt } = window.__piecework; for (let y = 140; y < R.h - 150; y += 23) for (let x = 120; x < R.w - 120; x += 29) { let clear = true; for (let dy = -30; dy <= 30 && clear; dy += 10) for (let dx = -50; dx <= 50 && clear; dx += 10) if (hitAt(x + dx, y + dy) != null) clear = false; if (clear) return [x, y]; } return null; });
  await drag(e2, [e2[0] + 70, e2[1]]);
  await page.keyboard.up('Shift');
  const c4 = await cam();
  check('emptyDrag = select: Shift-drag pans instead', Math.abs(c4.ox - c3.ox - 70) < 2);
  await setUI('emptyDrag', 'pan');
  await page.keyboard.press('Escape'); await page.keyboard.press('f'); await settle(450);
}
{
  // wheel zoom vs pan (Ctrl always zooms)
  const z0 = await cam();
  await page.mouse.move(700, 430); await page.mouse.wheel(0, -240); await settle(200);
  const z1 = await cam();
  check('wheel = zoom: the wheel zooms', z1.z > z0.z * 1.2, `${z0.z.toFixed(3)} → ${z1.z.toFixed(3)}`);
  await setUI('wheel', 'pan');
  await page.mouse.move(700, 430); await page.mouse.wheel(0, 120); await settle(200);
  const z2 = await cam();
  check('wheel = pan: the wheel pans and leaves the zoom alone', Math.abs(z2.z - z1.z) < 1e-6 && Math.abs(z2.oy - z1.oy + 120) < 2, `dy ${Math.round(z2.oy - z1.oy)}`);
  await page.keyboard.down('Control'); await page.mouse.wheel(0, 60); await page.keyboard.up('Control'); await settle(200);
  const z3 = await cam();
  check('wheel = pan: Ctrl + wheel still zooms', z3.z < z2.z * 0.8, `${z2.z.toFixed(3)} → ${z3.z.toFixed(3)}`);
  await setUI('wheel', 'zoom');
  await page.keyboard.press('f'); await settle(450);
}
{
  // snap distance: Close / Normal / Generous. Each try brings the piece near its neighbour, then zooms in
  // there so the 10-screen-pixel minimum tolerance does not decide, then makes the measured drop.
  const used = [];
  const attempt = async (frac) => {
    await page.keyboard.press('f'); await settle(450);
    const pr = await neighbourPair(used);
    if (!pr) return null;
    used.push(pr.a, pr.b);
    const a0 = await sp(pr.a), bS = await sp(pr.b), Hh = await ev(() => window.__piecework.R.h);
    // Beside b, where nothing else matches a: in about one random layout in a hundred the place 1.4 cells away is
    // next to another neighbour of a, which would then join first and spoil the measured drop.
    const up = (bS.y > Hh / 2 ? -1 : 1) * 1.4;
    const [ox, oy] = await ev(([a, b, spots]) => { const p = window.__piecework.Game.pz, g = p.groupOf(a), h = p.groupOf(b), was = [g.x, g.y]; const free = spots.find(([x, y]) => { p.setT(g, h.x + x * p.cell, h.y + y * p.cell, h.r); return !p.findSnap(g, 0.6 * p.cell, 1, true); }); p.setT(g, was[0], was[1], g.r); return free || spots[0]; }, [pr.a, pr.b, [[0, up], [1.4, 0], [-1.4, 0], [0, -up]]]);
    const near = await alignedWith(pr.a, pr.b, ox * pr.cell, oy * pr.cell);
    await drag([a0.x, a0.y], near, { steps: 12 });
    const b0 = await sp(pr.b);
    await page.mouse.move(b0.x, b0.y);
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -100); await settle(60); }
    await settle(250);
    const z = await ev(() => window.__piecework.R.cam.z);
    const a = await sp(pr.a), t = await alignedWith(pr.a, pr.b, pr.cell * frac, 0), grab = await pointOn(pr.a, 0);
    if (!grab || !(await onCanvas(grab))) return { joined: null, unreachable: true, at: [Math.round(a.x), Math.round(a.y)] };
    await drag(grab, [t[0] + grab[0] - a.x, t[1] + grab[1] - a.y], { steps: 14 });
    return { joined: await sameGroup(pr.a, pr.b), floor: +(10 / z / pr.cell).toFixed(3), size: (await sp(pr.a)).n };
  };
  await setUI('snap', 'tight');
  const t1 = await attempt(0.22);
  await setUI('snap', 'normal');
  const t2 = await attempt(0.22), t3 = await attempt(0.30), t3b = await attempt(0.42);
  await setUI('snap', 'loose');
  const t4 = await attempt(0.42);
  await setUI('snap', 'normal');
  await page.keyboard.press('f'); await settle(450);
  check('snap = Close: a piece dropped 0.22 cell away does not join', t1 && t1.joined === false && t1.floor < 0.22, JSON.stringify(t1));
  check('snap = Normal (default): the same 0.22 cell drop clicks together', t2 && t2.joined, JSON.stringify(t2));
  check('snap = Normal: 0.30 cell away (a third of a piece) still clicks together', t3 && t3.joined, JSON.stringify(t3));
  check('snap = Normal: 0.42 cell away does not join', t3b && t3b.joined === false && t3b.floor < 0.42, JSON.stringify(t3b));
  check('snap = Generous: 0.42 cell away joins', t4 && t4.joined, JSON.stringify(t4));
}
// The pair joined in the next block; the frame block after it avoids those two pieces.
let joinedPair = null;
{
  // fit outlines are off by default; snap preview, join flash, and joined pieces move as one, off the frame
  check('defaults: no outline while holding, no flash on joining', await ev(() => { const s = window.__piecework.settings(); return s.snapPreview === false && s.joinFlash === false; }));
  const pr0 = await neighbourPair();
  const a0 = await sp(pr0.a), t0 = await alignedWith(pr0.a, pr0.b, pr0.cell * 0.05, 0);
  await drag([a0.x, a0.y], t0, { hold: true, steps: 14 });
  const prevDefault = await ev(() => !!window.__piecework.Input.preview);
  await page.mouse.up(); await settle(60);
  const flashDefault = await ev(() => window.__piecework.R.flash.length);
  await settle(250);
  check('default: a fitting held piece shows no outline, and the join shows no flash', !prevDefault && flashDefault === 0 && await sameGroup(pr0.a, pr0.b), `preview ${prevDefault}, flash ${flashDefault}`);
  await setUI('snapPreview', true); await setUI('joinFlash', true);
  const pr = await neighbourPair([pr0.a, pr0.b]);
  const a = await sp(pr.a), t = await alignedWith(pr.a, pr.b, pr.cell * 0.05, 0);
  await drag([a.x, a.y], t, { hold: true, steps: 14 });
  const prevOn = await ev(() => !!window.__piecework.Input.preview);
  await page.mouse.up(); await settle(60);
  const flashOn = await ev(() => window.__piecework.R.flash.length);
  await settle(250);
  joinedPair = pr;
  check('snapPreview on: an outline shows where a held piece would join', prevOn);
  check('joinFlash on: joining flashes an outline', flashOn > 0, `flash ${flashOn}`);
  await setUI('snapPreview', false); await setUI('joinFlash', false);
  const pr2 = await neighbourPair([pr0.a, pr0.b, pr.a, pr.b]);
  const a2 = await sp(pr2.a), t2 = await alignedWith(pr2.a, pr2.b, pr2.cell * 0.05, 0);
  await drag([a2.x, a2.y], t2, { hold: true, steps: 14 });
  const prevOff = await ev(() => !!window.__piecework.Input.preview);
  await page.mouse.up(); await settle(250);
  check('snapPreview off: no outline while holding', !prevOff);
  const A0 = await sp(pr.a), B0 = await sp(pr.b);
  await drag([B0.x, B0.y], [B0.x + 55, B0.y - 45]);
  const A1 = await sp(pr.a), B1 = await sp(pr.b);
  check('joined pieces outside the frame move together as one clump', A0.gid === B0.gid && Math.hypot(A1.x - A0.x - 55, A1.y - A0.y + 45) < 3 && Math.hypot(B1.x - B0.x - 55, B1.y - B0.y + 45) < 3, `both moved ${Math.round(A1.x - A0.x)},${Math.round(A1.y - A0.y)}`);
}
let placed = null;
{
  // snap to the frame, and locking
  await setUI('snapFrame', false);
  // a single piece that still has a single neighbour, so a clump can be built on it in the frame below
  const cands = (await singles()).filter(p => p !== joinedPair.a && p !== joinedPair.b);
  const withNb = await ev(ids => { const p = window.__piecework.Game.pz; return ids.filter(id => p.pieces[id].neighbors.some(q => p.groupOf(q).pieces.length === 1)); }, cands);
  const pid = withNb[0] ?? cands[0];
  const a = await sp(pid), cell = await ev(() => window.__piecework.Game.pz.cell);
  let home = await homeOf(pid, cell * 0.08, 0);
  await drag([a.x, a.y], home, { steps: 16 });
  const off = await sp(pid);
  check('snapFrame off: a piece dropped near its place in the frame stays where it was dropped', Math.abs(off.gx) > cell * 0.05 && !off.locked, `x offset ${off.gx.toFixed(1)}`);
  await setUI('snapFrame', true);
  const b = await sp(pid);
  home = await homeOf(pid, 0, cell * 0.07);   // a different spot, so this is a real drag and drop
  await drag([b.x, b.y], home, { steps: 16 });
  const on = await sp(pid);
  check('snapFrame on: the same drop snaps into its place', Math.abs(on.gx) < 0.01 && Math.abs(on.gy) < 0.01);
  check('lockPlaced on: a piece in its place locks', on.locked);
  await drag([on.x, on.y], [on.x + 80, on.y + 60]);
  const still = await sp(pid);
  check('lockPlaced on: a locked piece cannot be dragged out', Math.abs(still.gx) < 0.01 && Math.abs(still.gy) < 0.01);
  // a neighbour joined onto the placed piece inside the frame
  await page.keyboard.press('f'); await settle(450);
  const nbs = await ev(pid => { const p = window.__piecework.Game.pz; return p.pieces[pid].neighbors.filter(q => p.groupOf(q).pieces.length === 1); }, pid);
  let joinedNb = false;
  for (const nb of nbs) {
    const n0 = await sp(nb), grab = await pointOn(nb, 0), t = await homeOf(nb);
    if (!grab || !(await onCanvas(grab)) || !(await onCanvas(t))) continue;
    await drag(grab, [t[0] + grab[0] - n0.x, t[1] + grab[1] - n0.y], { steps: 16 });
    if (await sameGroup(pid, nb)) { joinedNb = true; break; }
  }
  if (!joinedNb) console.log('lockPlaced: no reachable neighbour joined', JSON.stringify(nbs));
  await setUI('lockPlaced', false);
  const unl = await sp(pid);
  check('lockPlaced off: placed pieces unlock at once', !unl.locked);
  const before = await ev(pid => { const p = window.__piecework.Game.pz, g = p.groupOf(pid); return g.pieces.slice(); }, pid);
  await drag([unl.x, unl.y], [unl.x + 70, unl.y + 50]);
  const moved = await ev(([pid, ids]) => { const { Game } = window.__piecework, p = Game.pz, g = p.groupOf(pid); return { same: ids.every(i => p.of[i] === g.id), x: g.x, y: g.y, n: g.pieces.length }; }, [pid, before]);
  check('lockPlaced off: the joined clump in the frame can be picked up and moves as one', moved.same && moved.n >= 2 && Math.hypot(moved.x, moved.y) > 10, JSON.stringify(moved));
  await page.keyboard.press('Control+z'); await settle(300);
  await setUI('lockPlaced', true);
  placed = pid;
  check('lockPlaced on again: the clump back in place relocks', (await sp(pid)).locked);
}

// Turning: every rotation control, on a 24-piece puzzle with quarter turns.
area = 'Turning';
await newPuzzle({ n: 24, rot: 'quarter', frame: true, sample: 'tiles-4' });
// turnOf(piece): its group's rotation in degrees. dr(a, b): the turn from a to b, from 0 to 359.
const turnOf = async pid => (await sp(pid)).r;
const dr = (a, b) => (((b - a) % 360) + 360) % 360;
{
  const [p1, p2, p3] = await singles();
  let a = await sp(p1);
  await page.mouse.click(a.x, a.y, { button: 'right' }); await settle(250);
  check('rotRight on: right-click turns a quarter', dr(a.r, await turnOf(p1)) === 90);
  a = await sp(p1);
  await page.keyboard.down('Shift'); await page.mouse.click(a.x, a.y, { button: 'right' }); await page.keyboard.up('Shift'); await settle(250);
  check('rotRight on: Shift + right-click turns back', dr(a.r, await turnOf(p1)) === 270);
  await setUI('rotRight', false);
  a = await sp(p1);
  await page.mouse.click(a.x, a.y, { button: 'right' }); await settle(250);
  check('rotRight off: right-click does not turn', dr(a.r, await turnOf(p1)) === 0);
  await setUI('rotRight', true);
  // wheel while holding
  a = await sp(p2);
  const g2 = (await pointOn(p2, 0)) || [a.x, a.y];
  await drag(g2, [g2[0] + 20, g2[1] + 10], { hold: true, steps: 5 });
  const holding = await ev(pid => { const { Game, Input } = window.__piecework; return !!Input.held && Input.held.groups.some(g => g.id === Game.pz.groupOf(pid).id); }, p2);
  if (!holding) console.log('rotWheel: not holding p2', JSON.stringify({ g2, top: await ev(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.id || e.className : null; }, g2) }));
  await page.mouse.wheel(0, 100); await settle(150);
  const held = await turnOf(p2);
  await page.mouse.up(); await settle(250);
  check('rotWheel on: the wheel turns the held piece', dr(a.r, held) === 90);
  await setUI('rotWheel', false);
  a = await sp(p2);
  const z0 = (await cam()).z;
  await drag([a.x, a.y], [a.x + 20, a.y + 10], { hold: true, steps: 5 });
  await page.mouse.wheel(0, 100); await settle(150);
  const held2 = await turnOf(p2), z1 = (await cam()).z;
  await page.mouse.up(); await settle(250);
  check('rotWheel off: the wheel zooms instead of turning', dr(a.r, held2) === 0 && Math.abs(z1 - z0) > 1e-4);
  await setUI('rotWheel', true);
  await page.keyboard.press('f'); await settle(450);
  // double click
  let b = await sp(p3);
  await page.mouse.dblclick(b.x, b.y); await settle(300);
  check('rotDouble off (default): double-click does not turn', dr(b.r, await turnOf(p3)) === 0);
  await setUI('rotDouble', true);
  b = await sp(p3);
  await page.mouse.dblclick(b.x, b.y); await settle(300);
  check('rotDouble on: double-click turns', dr(b.r, await turnOf(p3)) === 90);
  await setUI('rotDouble', false);
}
{
  // keys: rebinding, reserved keys, arrows, invert
  const [p1] = await singles();
  await H.openSettings();
  await page.click('#setBody [data-key="keys"] .keycap >> nth=1');
  await page.keyboard.press('KeyR'); await settle(100);
  const k1 = (await S()).keyCW;
  await page.click('#setBody [data-key="keys"] .keycap >> nth=1');
  await page.keyboard.press('KeyH'); await settle(150);
  const k2 = (await S()).keyCW, toast = await ev(() => [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).join(' | '));
  await H.closeSettings();
  check('turn keys can be rebound (Right → R)', k1 === 'KeyR', k1);
  check('a key that already has a job is refused with a message', k2 === 'KeyR' && /already does/.test(toast), toast.slice(0, 80));
  let a = await sp(p1);
  await page.mouse.move(a.x, a.y); await settle(80);
  await page.keyboard.press('r'); await settle(250);
  check('the rebound key turns the hovered piece', dr(a.r, await turnOf(p1)) === 90);
  await H.openSettings(); await page.click('#setBody [data-key="keys"] .keycap >> nth=1'); await page.keyboard.press('KeyE'); await H.closeSettings();
  a = await sp(p1);
  await page.mouse.move(a.x, a.y); await page.keyboard.press('ArrowRight'); await settle(250);
  check('rotArrows on: → turns the hovered piece', dr(a.r, await turnOf(p1)) === 90);
  await setUI('rotArrows', false);
  a = await sp(p1);
  const c0 = await cam();
  await page.mouse.move(a.x, a.y); await page.keyboard.press('ArrowRight'); await settle(250);
  const c1 = await cam();
  check('rotArrows off: → pans the table instead', dr(a.r, await turnOf(p1)) === 0 && Math.abs(c1.ox - c0.ox) > 10);
  await setUI('rotArrows', true);
  await setUI('rotInvert', true);
  a = await sp(p1);
  await page.mouse.move(a.x, a.y); await page.keyboard.press('e'); await settle(250);
  check('rotInvert on: E turns the other way', dr(a.r, await turnOf(p1)) === 270);
  await setUI('rotInvert', false);
}
{
  // pivot: pointer vs piece centre
  const [p1] = await singles();
  const off = await pointOn(p1, 0.3);
  let a = await sp(p1);
  await page.mouse.move(off[0] - 20, off[1] - 20); await page.mouse.move(off[0], off[1], { steps: 4 }); await page.keyboard.press('e'); await settle(300);
  let b = await sp(p1);
  check('rotPivot = pointer: turning while pointing off-centre swings the piece around the pointer', Math.hypot(b.x - a.x, b.y - a.y) > 4, `centre moved ${Math.round(Math.hypot(b.x - a.x, b.y - a.y))}px (pointer ${Math.round(Math.hypot(off[0] - a.x, off[1] - a.y))}px off centre)`);
  await setUI('rotPivot', 'center');
  a = await sp(p1);
  const off2 = await pointOn(p1, 0.3);
  await page.mouse.move(off2[0] - 20, off2[1] - 20); await page.mouse.move(off2[0], off2[1], { steps: 4 }); await page.keyboard.press('e'); await settle(300);
  b = await sp(p1);
  check('rotPivot = centre: the piece turns in place', Math.hypot(b.x - a.x, b.y - a.y) < 1.5 && dr(a.r, b.r) === 90);
  await setUI('rotPivot', 'pointer');
}
{
  // turn animation and reduce motion
  const [p1] = await singles();
  const flightAfterTurn = async () => { const a = await sp(p1); await page.mouse.move(a.x, a.y); await page.keyboard.press('e'); return ev(() => { const f = window.__piecework.R.flights.filter(f => f.kind === 'rot'); return f.length ? f[f.length - 1].dur : 0; }); };
  await setUI('reduceMotion', 'off');
  await setUI('rotAnim', 'off'); const d0 = await flightAfterTurn(); await settle(300);
  await setUI('rotAnim', 'fast'); const d1 = await flightAfterTurn(); await settle(300);
  await setUI('rotAnim', 'smooth'); const d2 = await flightAfterTurn(); await settle(400);
  check('rotAnim: Off / Quick / Smooth give no, short and longer turn animations', d0 === 0 && d1 > 0 && d2 > d1, `${d0} / ${d1} / ${d2} ms`);
  await setUI('reduceMotion', 'on');
  const d3 = await flightAfterTurn(); await settle(200);
  await page.keyboard.press('t'); const spreadFlights = await ev(() => window.__piecework.R.flights.length); await settle(300);
  check('reduceMotion on: no turn or spread animations', d3 === 0 && spreadFlights === 0 && !(await ev(() => window.__piecework.motionOK())));
  await setUI('reduceMotion', 'system'); await setUI('rotAnim', 'fast');
}
{
  // straighten when picked up
  const [p1] = await singles();
  let a = await sp(p1);
  if (a.r === 0) { await page.mouse.click(a.x, a.y, { button: 'right' }); await settle(250); a = await sp(p1); }
  await setUI('autoUpright', true);
  const as0 = await ev(() => window.__piecework.Game.stats.assists);
  await drag([a.x, a.y], [a.x + 30, a.y + 20]);
  const b = await sp(p1), as1 = await ev(() => window.__piecework.Game.stats.assists);
  check('autoUpright on: picking up a turned piece straightens it and counts as help', b.r === 0 && as1 === as0 + 1, `r ${a.r} → ${b.r}`);
  await setUI('autoUpright', false);
  await page.mouse.click(b.x, b.y, { button: 'right' }); await settle(250);
  const c = await sp(p1);
  await drag([c.x, c.y], [c.x - 30, c.y + 20]);
  check('autoUpright off: picking up keeps the turn', (await sp(p1)).r === c.r && c.r !== 0);
}
// The same checks that need any-angle rotation: right-drag turns a piece freely.
area = 'Turning (any angle)';
await newPuzzle({ n: 24, rot: 'free', frame: true, sample: 'bauhaus-1' });
{
  const [p1, p2] = await singles();
  for (const step of [5, 45, 90]) {
    await setUI('rotStep', step);
    const a = await sp(p1), hv = await hoverOn(p1);
    await page.keyboard.press('e'); await settle(250);
    const r = (await sp(p1)).r;
    if (!hv.ok) console.log('hover miss', JSON.stringify(hv));
    check(`rotStep ${step}°: E lands on the next ${step}° step`, Math.abs(((r % step) + step) % step) < 0.01 || Math.abs((((r % step) + step) % step) - step) < 0.01, `${a.r.toFixed(1)} → ${r.toFixed(1)}`);
  }
  await setUI('rotStep', 15);
  const a = await sp(p2), cam0 = await cam();
  const st = await pointOn(p2, 0), gc = await ev(pid => { const { Game, R } = window.__piecework, c = Game.pz.center(Game.pz.groupOf(pid)); return [c[0] * R.cam.z + R.cam.ox, c[1] * R.cam.z + R.cam.oy]; }, p2);
  const R0 = 45, a0 = Math.atan2(st[1] - gc[1], st[0] - gc[0]);
  await page.mouse.move(st[0], st[1]); await page.mouse.down({ button: 'right' });
  // out to a circle around the piece's turning centre, then 60° around it
  for (let k = 1; k <= 4; k++) await page.mouse.move(gc[0] + R0 * Math.cos(a0) * (0.4 + 0.15 * k), gc[1] + R0 * Math.sin(a0) * (0.4 + 0.15 * k));
  for (let k = 1; k <= 12; k++) { const t = a0 + (k / 12) * (Math.PI / 3); await page.mouse.move(gc[0] + R0 * Math.cos(t), gc[1] + R0 * Math.sin(t)); }
  await page.mouse.up({ button: 'right' }); await settle(250);
  const b = await sp(p2), turned = dr(a.r, b.r);
  check('rotRightDrag on: right-drag turns an any-angle piece freely (about 60°)', turned > 40 && turned < 80, `${a.r.toFixed(1)} → ${b.r.toFixed(1)}`);
  await setUI('rotRightDrag', false);
  const c = await sp(p2), cam1 = await cam();
  const start = await ev(pid => { const { Game, R, hitAt } = window.__piecework, p = Game.pz, g = p.groupOf(pid), P = p.pieces[pid], [wx, wy] = p.w(g, P.cx, P.cy); return [wx * R.cam.z + R.cam.ox, wy * R.cam.z + R.cam.oy]; }, p2);
  await page.mouse.move(start[0], start[1]); await page.mouse.down({ button: 'right' });
  for (let k = 1; k <= 8; k++) await page.mouse.move(start[0] + 8 * k, start[1] + 5 * k);
  await page.mouse.up({ button: 'right' }); await settle(250);
  const d = await sp(p2), cam2 = await cam();
  check('rotRightDrag off: right-drag on a piece pans instead of turning', Math.abs(d.r - c.r) < 0.01 && Math.hypot(cam2.ox - cam1.ox, cam2.oy - cam1.oy) > 20);
  await setUI('rotRightDrag', true);
  void cam0;
}

// Table and look: each drawing setting is changed and its effect read back from canvas pixels, the
// piece images or the page's computed styles.
area = 'Table and look';
await newPuzzle({ n: 24, rot: 'none', frame: true, sample: 'ridge-1' });
// Table mats: find a patch of empty table, switch through every mat and read the pixel there; every
// mat must give a different colour. Then the colour picker sets a custom mat colour.
{
  const emptyPt = await ev(() => { const { R, hitAt } = window.__piecework; for (let y = R.h - 140; y > 120; y -= 17) for (let x = R.w - 60; x > 60; x -= 23) { let clear = true; for (let dy = -20; dy <= 20 && clear; dy += 5) for (let dx = -20; dx <= 20 && clear; dx += 5) if (hitAt(x + dx, y + dy) != null) clear = false; if (clear) return [x, y]; } return [R.w - 30, R.h / 2]; });
  const mats = await ev(() => [...document.querySelectorAll('#setBody .mat')].map(b => b.dataset.mat));
  await H.openSettings();
  const matIds = await ev(() => [...document.querySelectorAll('#setBody .mat')].map(b => b.dataset.mat));
  await H.closeSettings();
  const colors = [];
  for (const m of matIds) { await setUI('mat', m); await settle(200); colors.push((await H.pixel(...emptyPt)).slice(0, 3).join(',')); }
  check(`mat: all ${matIds.length} mats repaint the table`, new Set(colors).size === matIds.length, colors.join(' · '));
  void mats;
  await H.openSettings();
  await page.locator('#setBody input[type=color]').fill('#cc3366'); await page.dispatchEvent('#setBody input[type=color]', 'input');
  await H.closeSettings(); await settle(250);
  const px = await H.pixel(...emptyPt), st = await S();
  check('mat: a custom colour paints the table', st.mat === 'custom' && st.matCustom === '#cc3366' && Math.abs(px[0] - 0xcc) < 40 && Math.abs(px[1] - 0x33) < 40 && Math.abs(px[2] - 0x66) < 40, px.slice(0, 3).join(','));
  await setUI('mat', 'baize');
}
// Theme: Light and Dark set data-theme on <html> and restyle the controls; Follow system removes it.
{
  const hudBg = () => ev(() => getComputedStyle(document.getElementById('hud')).backgroundColor);
  await setUI('theme', 'light'); const light = await hudBg(), tl = await ev(() => document.documentElement.dataset.theme);
  await setUI('theme', 'dark'); const dark = await hudBg(), td = await ev(() => document.documentElement.dataset.theme);
  await setUI('theme', 'system'); const ts = await ev(() => document.documentElement.hasAttribute('data-theme'));
  check('theme: Light and Dark restyle the controls; Follow system clears the override', tl === 'light' && td === 'dark' && light !== dark && !ts, `${light} vs ${dark}`);
}
// Piece edges: the edge style is drawn into each piece's image, so Flat, Subtle and Pronounced must
// give three different fingerprints of the same piece.
{
  const spriteHash = () => ev(async () => { const { R, Game } = window.__piecework, s = R.sprites[Game.pz.pieces.length >> 1]; const c = s.canvas || s.c || s; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const b = await crypto.subtle.digest('SHA-256', d); return Array.from(new Uint8Array(b).slice(0, 8)).join('.'); });
  const hs = {};
  for (const e of ['flat', 'pronounced', 'subtle']) { await setUI('edges', e); await H.idle(); await settle(200); hs[e] = await spriteHash(); }
  check('edges: Flat / Subtle / Pronounced re-cut the piece sprites', new Set(Object.values(hs)).size === 3, JSON.stringify(hs).slice(0, 120));
}
{
  // shadows and frame outline change the rendered table
  const [p1] = await singles(), a = await sp(p1), cell = await ev(() => window.__piecework.Game.pz.cell * window.__piecework.R.cam.z);
  const box = [Math.round(a.x - cell), Math.round(a.y - cell), Math.round(cell * 2), Math.round(cell * 2)];
  await page.mouse.move(2, 450);
  const h1 = await H.canvasHash(...box);
  await setUI('shadows', false); await settle(300);
  const h2 = await H.canvasHash(...box);
  await setUI('shadows', true); await settle(300);
  check('shadows: turning shadows off changes how pieces are drawn', h1 !== h2);
  const fr = await ev(() => { const { Game, R } = window.__piecework, p = Game.pz; return [Math.round(p.p.W * R.cam.z + R.cam.ox), Math.round(p.p.H * 0.5 * R.cam.z + R.cam.oy)]; });
  const f1 = await H.canvasHash(fr[0] - 4, fr[1] - 20, 8, 40);
  await setUI('frameOutline', false); await settle(300);
  const f2 = await H.canvasHash(fr[0] - 4, fr[1] - 20, 8, 40);
  await setUI('frameOutline', true); await settle(300);
  check('frameOutline: the frame line can be hidden', f1 !== f2);
  const inside = await ev(() => { const { Game, R, hitAt } = window.__piecework, p = Game.pz; for (let k = 0.2; k < 0.8; k += 0.05) { const x = p.p.W * k * R.cam.z + R.cam.ox, y = p.p.H * 0.5 * R.cam.z + R.cam.oy; if (hitAt(x, y) == null) return [Math.round(x), Math.round(y)]; } return null; });
  const g0 = await H.canvasHash(inside[0] - 10, inside[1] - 10, 20, 20);
  await setUI('ghost', 0.5); await settle(300);
  const g1 = await H.canvasHash(inside[0] - 10, inside[1] - 10, 20, 20), pressed = await ev(() => document.getElementById('tGhost').getAttribute('aria-pressed'));
  await setUI('ghost', 0); await settle(200);
  check('ghost: the picture-in-frame slider shows the picture and lights the G button', g0 !== g1 && pressed === 'true');
}
// The timer in the top bar can be hidden and shown.
{
  await setUI('showTimer', false);
  const hid = await ev(() => document.getElementById('hudTimer').hidden);
  await setUI('showTimer', true);
  check('showTimer: the timer can be hidden and shown', hid && !(await ev(() => document.getElementById('hudTimer').hidden)));
}
{
  // hints move the view only when allowed
  for (let i = 0; i < 6; i++) { await page.mouse.move(80, 140); await page.keyboard.press('Equal'); await settle(80); }
  await page.mouse.click(4, 450);
  await setUI('hintPan', false);
  const c0 = await cam();
  await page.keyboard.press('h'); await settle(300); await page.keyboard.press('h'); await settle(500);
  const c1 = await cam();
  await page.keyboard.press('Escape');
  await setUI('hintPan', true);
  await page.keyboard.press('h'); await settle(300); await page.keyboard.press('h'); await settle(700);
  const c2 = await cam();
  check('hintPan off: hints leave the view alone', Math.abs(c1.ox - c0.ox) < 0.5 && Math.abs(c1.oy - c0.oy) < 0.5);
  check('hintPan on: hints move the view to show the piece and its place', Math.hypot(c2.ox - c1.ox, c2.oy - c1.oy) > 20 || Math.abs(c2.z - c1.z) > 1e-3);
  await page.keyboard.press('Escape'); await page.keyboard.press('f'); await settle(400);
}

area = 'Sound';
// Sound: the snap sound is synthesised with oscillators. The test wraps AudioContext.createOscillator
// to count them and AudioParam.setValueAtTime to record the gain values used, then places a piece with
// Finish > Place one piece. A join must create oscillators, its gain must follow the volume setting
// (the snap plays at 0.5 x volume) and Sound off must create none.
{
  await ev(() => { const P = AudioContext.prototype, o = P.createOscillator, s = AudioParam.prototype.setValueAtTime; window.__osc = 0; window.__vals = []; P.createOscillator = function (...a) { window.__osc++; return o.apply(this, a); }; AudioParam.prototype.setValueAtTime = function (v, t) { window.__vals.push(v); return s.call(this, v, t); }; });
  const placeOne = async () => { await page.click('#tFinish'); await page.click('#finishPop [data-fin="1"]'); await settle(900); };
  await setUI('sound', true); await setUI('volume', 0.2);
  let o0 = await ev(() => (window.__vals = [], window.__osc));
  await placeOne();
  const o1 = await ev(() => window.__osc), vals = await ev(() => window.__vals);
  check('sound on: a join plays the snap sound', o1 > o0, `${o1 - o0} oscillators`);
  check('volume: the snap sound follows the volume setting (0.5 × 20 %)', vals.some(v => Math.abs(v - 0.1) < 1e-6), vals.slice(0, 6).map(v => +v.toFixed(3)).join(', '));
  await setUI('sound', false);
  o0 = await ev(() => window.__osc);
  await placeOne();
  check('sound off: joins are silent', (await ev(() => window.__osc)) === o0);
  await setUI('sound', true); await setUI('volume', 0.6);
}

area = 'Restore defaults';
// Restore defaults: change several settings, place ten pieces, then press Restore defaults. Every
// setting must be back at its default and take effect at once (theme override gone, placed pieces
// locked again, music stopped).
{
  await setUI('pickup', 'click'); await setUI('theme', 'dark'); await setUI('edges', 'pronounced'); await H.idle(); await setUI('lockPlaced', false); await setUI('music', 'harp'); await setUI('rotStep', 45); await setUI('ghost', 0.4);
  await page.mouse.click(4, 450);
  await page.click('#tFinish'); await page.click('#finishPop [data-fin="10"]'); await settle(1500);
  await H.openSettings(); await page.click('#setReset'); await page.click('#cfYes'); await settle(600); await H.idle(); await settle(300);
  const res = await ev(() => { const P = window.__piecework, s = P.settings(), p = P.Game.pz, home = [...p.groups.values()].filter(g => p.atHome(g)); return { s, theme: document.documentElement.hasAttribute('data-theme'), lockedHome: home.length > 0 && home.every(g => g.locked), music: !!P.Music.timer }; });
  const defaults = await ev(() => JSON.parse(JSON.stringify(Object.assign({}, window.__piecework.settings()))));
  const want = { pickup: 'drag', theme: 'system', edges: 'subtle', lockPlaced: true, music: 'off', rotStep: 15, ghost: 0 };
  const bad = Object.entries(want).filter(([k, v]) => res.s[k] !== v).map(([k]) => k);
  check('Restore defaults resets every changed setting', bad.length === 0, bad.join(',') || 'all reset');
  check('Restore defaults applies them: theme override removed, placed pieces relock, music stops', !res.theme && res.lockedHome && !res.music, JSON.stringify({ theme: res.theme, lockedHome: res.lockedHome, music: res.music }));
  await H.closeSettings();
  void defaults;
}

area = 'Dock and panels';
// Dock and panels: a 48-piece quarter-turn puzzle for the toolbar buttons, the box-top picture panel
// (drag and resize), the border filter, sort, finish, fit, hiding the controls and full screen.
await newPuzzle({ n: 48, rot: 'quarter', frame: true, sample: 'village-1' });
{
  await page.click('#tHint'); await settle(300);
  check('Hint button gives a hint', (await ev(() => window.__piecework.Tools.hint.level)) === 1);
  await page.keyboard.press('Escape');
  await page.click('#tBox'); await settle(200);
  const box0 = await ev(() => { const b = document.getElementById('boxtop').getBoundingClientRect(); return { hidden: document.getElementById('boxtop').hidden, x: b.left, y: b.top, w: b.width }; });
  const head = await page.locator('#boxHead').boundingBox();
  await drag([head.x + 30, head.y + head.height / 2], [head.x + 260, head.y - 150]);
  const box1 = await ev(() => { const b = document.getElementById('boxtop').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width }; });
  const grip = await page.locator('#boxGrip').boundingBox();
  await drag([grip.x + grip.width / 2, grip.y + grip.height / 2], [grip.x + grip.width / 2 + 80, grip.y + grip.height / 2 + 60]);
  const box2 = await ev(() => { const b = document.getElementById('boxtop').getBoundingClientRect(); return { w: b.width }; });
  check('Box-top button shows the picture panel', !box0.hidden);
  const want = [230, -150 - head.height / 2]; // pointer travel from the header's middle
  check('box-top panel can be dragged by its header', Math.abs(box1.x - box0.x - want[0]) < 4 && Math.abs(box1.y - box0.y - want[1]) < 4, `${Math.round(box1.x - box0.x)},${Math.round(box1.y - box0.y)} for a pointer move of ${want.map(Math.round).join(',')}`);
  check('box-top panel resizes from its corner grip', box2.w > box1.w + 40, `${Math.round(box1.w)} → ${Math.round(box2.w)}`);
  await page.click('#boxClose');
  check('box-top close button hides it', await ev(() => document.getElementById('boxtop').hidden));
  await page.click('#tGhost'); await settle(150);
  check('Picture-in-frame button toggles the ghost picture', (await S()).ghost > 0);
  await page.click('#tGhost');
  await page.click('#tEdges'); await settle(150);
  const filt = await ev(() => { const { Game, R, hitAt } = window.__piecework, p = Game.pz; let inner = 0, innerHit = 0; for (const g of p.singles()) { const P = p.pieces[g.pieces[0]]; if (P.border) continue; inner++; const [wx, wy] = p.w(g, P.cx, P.cy); if (hitAt(wx * R.cam.z + R.cam.ox, wy * R.cam.z + R.cam.oy) === P.id) innerHit++; } return { inner, innerHit }; });
  await page.click('#tEdges');
  check('Border-only filter hides inner pieces from view and from the pointer', filt.inner > 0 && filt.innerHit === 0, JSON.stringify(filt));
  for (const [k, label] of [['spread', 'Spread out'], ['edges', 'Border pieces apart'], ['shape', 'Sort by shape'], ['color', 'Sort by colour']]) {
    await page.click('#tSort'); await page.click(`#sortPop [data-sort="${k}"]`); await settle(800);
    const st = await ev(() => { const p = window.__piecework.Game.pz; let overl = 0; const bs = p.singles().map(g => p.worldBox(g)); for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i], b = bs[j]; if (a[0] < b[2] - 2 && b[0] < a[2] - 2 && a[1] < b[3] - 2 && b[1] < a[3] - 2) overl++; } return { labels: (p.labels || []).map(l => l.text), overl }; });
    check(`Sort menu: ${label}`, k === 'spread' ? st.overl === 0 : st.labels.length >= 2 && st.overl === 0, `${st.labels.slice(0, 4).join(', ')}${st.labels.length > 4 ? '…' : ''} · overlaps ${st.overl}`);
  }
  await page.click('#tSort'); await page.click('#sortPop [data-sort="upright"]'); await settle(700);
  check('Sort menu: turn all pieces upright', await ev(() => [...window.__piecework.Game.pz.groups.values()].every(g => Math.abs(g.r) < 0.01 || g.locked)));
  const placedBefore = await ev(() => window.__piecework.Game.pz.progress().placed);
  await page.click('#tFinish'); await page.click('#finishPop [data-fin="1"]'); await settle(900);
  const p1 = await ev(() => window.__piecework.Game.pz.progress().placed);
  await page.click('#tFinish'); await page.click('#finishPop [data-fin="10"]'); await settle(2200);
  const p10 = await ev(() => window.__piecework.Game.pz.progress().placed);
  check('Finish menu: place one piece', p1 > placedBefore, `${placedBefore} → ${p1}`);
  check('Finish menu: place ten pieces', p10 >= p1 + 9, `${p1} → ${p10}`);
  await page.click('#tUndo'); await settle(300);
  const fitC0 = await cam();
  await page.mouse.move(700, 450); await page.mouse.wheel(0, -500); await settle(150);
  await page.click('#tFit'); await settle(600);
  const fitC1 = await cam();
  check('Fit button fits everything back in view', Math.abs(fitC1.z - fitC0.z) < fitC0.z * 0.05, `${fitC0.z.toFixed(3)} vs ${fitC1.z.toFixed(3)}`);
  await page.click('#tZen'); await settle(150);
  const zen = await ev(() => document.body.classList.contains('zen') && !document.getElementById('zenOut').hidden && getComputedStyle(document.getElementById('dock')).display === 'none');
  await page.click('#zenOut'); await settle(150);
  check('Hide controls (zen) and the restore button', zen && !(await ev(() => document.body.classList.contains('zen'))));
  await page.click('#tFull'); await settle(500);
  const fs1 = await ev(() => ({ el: !!document.fullscreenElement, toast: [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).join(' | ') }));
  if (fs1.el) { await ev(() => document.exitFullscreen()); await settle(300); }
  check('Full screen button enters full screen (or explains why not)', fs1.el || /Full screen is not available/.test(fs1.toast), JSON.stringify(fs1).slice(0, 100));
  await page.click('#tFinish'); await page.click('#finishPop [data-fin="border"]'); await settle(3000);
  check('Finish menu: finish the border', await ev(() => { const p = window.__piecework.Game.pz; return p.pieces.filter(P => P.border).every(P => p.atHome(p.groupOf(P.id))); }));
}

area = 'Keyboard';
// Keyboard: every shortcut. tog() clicks empty table first, so the key goes to the game and not to a
// control, presses the key and reads back the state it should switch.
{
  const tog = async (key, sel, attr = null) => { await page.mouse.click(4, 450); await page.keyboard.press(key); await settle(200); return ev(([s, a]) => { const e = document.querySelector(s); return a ? e.getAttribute(a) : !e.hidden; }, [sel, attr]); };
  check('P toggles the box-top picture', (await tog('p', '#boxtop')) === true && (await tog('p', '#boxtop')) === false);
  check('G toggles the picture in the frame', (await tog('g', '#tGhost', 'aria-pressed')) === 'true' && (await tog('g', '#tGhost', 'aria-pressed')) === 'false');
  check('B toggles border pieces only', (await tog('b', '#tEdges', 'aria-pressed')) === 'true' && (await tog('b', '#tEdges', 'aria-pressed')) === 'false');
  await page.keyboard.press('h'); await settle(250);
  check('H gives a hint', (await ev(() => window.__piecework.Tools.hint.level)) >= 1);
  await page.keyboard.press('Escape'); await settle(100);
  check('Esc clears the hint', (await ev(() => window.__piecework.Tools.hint.pid)) == null);
  await page.keyboard.press('Digit0'); await settle(500);
  const z0 = (await cam()).z;
  await page.mouse.move(700, 450);
  await page.keyboard.press('Equal'); await settle(200); const z1 = (await cam()).z;
  await page.keyboard.press('Minus'); await page.keyboard.press('Minus'); await settle(200); const z2 = (await cam()).z;
  await page.keyboard.press('Digit0'); await settle(500); const z3 = (await cam()).z;
  check('+ / − / 0 zoom in, out and fit', z1 > z0 && z2 < z1 && Math.abs(z3 - z0) < z0 * 0.05, [z0, z1, z2, z3].map(z => z.toFixed(3)).join(' → '));
  await page.keyboard.press('Shift+KeyF'); await settle(500); const zf = (await cam()).z;
  check('Shift+F fits the frame (closer than fit-all)', zf > z3, `${z3.toFixed(3)} → ${zf.toFixed(3)}`);
  await page.keyboard.press('f'); await settle(450);
  await page.mouse.move(4, 450);
  const c0 = await cam(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); await settle(150); const c1 = await cam();
  check('arrow keys pan the table', c1.ox - c0.ox > 30 && c1.oy - c0.oy > 30);
  const empty = await ev(() => { const { R, hitAt } = window.__piecework; for (let y = 140; y < R.h - 150; y += 23) for (let x = 120; x < R.w - 120; x += 29) if (hitAt(x, y) == null && hitAt(x + 40, y) == null && hitAt(x, y + 30) == null) return [x, y]; return [700, 300]; });
  await setUI('emptyDrag', 'select');
  await page.keyboard.down('Space'); const c2 = await cam(); await drag(empty, [empty[0] + 60, empty[1] + 30]); await page.keyboard.up('Space'); const c3 = await cam();
  await setUI('emptyDrag', 'pan');
  check('Space + drag pans even in selection mode', Math.abs(c3.ox - c2.ox - 60) < 3 && Math.abs(c3.oy - c2.oy - 30) < 3);
  const [pid] = await singles(), a = await sp(pid);
  await drag([a.x, a.y], [a.x + 40, a.y + 40], { hold: true });
  await page.keyboard.press('Escape'); await settle(200);
  await page.mouse.up(); await settle(150);
  const b = await sp(pid);
  check('Esc while dragging puts the piece back', Math.hypot(b.x - a.x, b.y - a.y) < 2);
  await page.keyboard.press('t'); await settle(700);
  check('T spreads the loose pieces', await ev(() => { const p = window.__piecework.Game.pz; return !(p.labels || []).length; }));
  await page.mouse.click(4, 450); await page.keyboard.press('z'); await settle(150);
  const zz = await ev(() => document.body.classList.contains('zen')); await page.keyboard.press('z'); await settle(150);
  check('Z hides and shows the controls', zz && !(await ev(() => document.body.classList.contains('zen'))));
  await page.keyboard.press('n'); await settle(300); const n = await ev(() => document.getElementById('dlgNew').open); await page.keyboard.press('Escape'); await settle(200);
  await page.keyboard.press('o'); await settle(500); const o = await ev(() => document.getElementById('dlgSessions').open); await page.keyboard.press('Escape'); await settle(200);
  await page.keyboard.press('Shift+Slash'); await settle(300); const help = await ev(() => document.getElementById('dlgHelp').open && /Music on or off/.test(document.getElementById('helpBody').textContent)); await page.keyboard.press('Escape'); await settle(200);
  check('N opens a new puzzle, O saved puzzles, ? the help page (which lists M)', n && o && help);
  await page.mouse.click(4, 450); await page.keyboard.press('m'); await settle(400);
  const m1 = (await S()).music; await page.keyboard.press('m'); await settle(300);
  check('M turns music on and off', m1 !== 'off' && (await S()).music === 'off', m1);
}

area = 'Sessions';
// Sessions: Saved puzzles lists the puzzles this run has made (five or more by now), then rename,
// export (a real download), import, delete, continue, and deleting the puzzle that is open.
{
  const first = await ev(() => window.__piecework.Game.rec.name);
  await page.keyboard.press('o'); await page.waitForSelector('#dlgSessions[open]'); await settle(500);
  const nItems = await ev(() => document.querySelectorAll('#sessList .sess-item').length);
  check('saved puzzles lists every puzzle made in this run', nItems >= 5, `${nItems} puzzles`);
  await page.click('#sessList .sess-item.current .acts button:has-text("Rename")');
  await page.fill('#sessList input.rename', 'Matrix Village'); await page.keyboard.press('Enter'); await settle(400);
  check('Rename changes the name in the list and on the table', await ev(() => document.getElementById('hudName').textContent === 'Matrix Village' && [...document.querySelectorAll('#sessList h3')].some(h => h.textContent.startsWith('Matrix Village'))));
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('#sessList .sess-item.current .acts button:has-text("Export")')]);
  const fn = dl.suggestedFilename(), path = 'test/out/matrix-export.json';
  await dl.saveAs(path);
  const exp = JSON.parse(fs.readFileSync(path, 'utf8'));
  check('Export downloads a Piecework file of the current puzzle', fn === 'piecework-matrix-village.json' && exp.format === 'piecework-session' && exp.record.name === 'Matrix Village', fn);
  await page.setInputFiles('#importIn', path); await settle(1200);
  const imported = await ev(() => [...document.querySelectorAll('#sessList h3')].filter(h => h.textContent.startsWith('Matrix Village')).length);
  check('Import adds the exported puzzle back as a new saved puzzle', imported === 2, `${imported} copies listed`);
  const other = await ev(() => { const items = [...document.querySelectorAll('#sessList .sess-item:not(.current)')]; return items.length; });
  await page.click('#sessList .sess-item:not(.current) .acts button:has-text("Delete") >> nth=0'); await page.click('#cfYes'); await settle(600);
  const other2 = await ev(() => document.querySelectorAll('#sessList .sess-item:not(.current)').length);
  check('Delete removes another saved puzzle', other2 === other - 1, `${other} → ${other2}`);
  const target = await ev(() => document.querySelector('#sessList .sess-item:not(.current) h3').textContent);
  await page.click('#sessList .sess-item:not(.current) .acts button:has-text("Continue") >> nth=0');
  await page.waitForFunction(t => window.__piecework.Game.rec && window.__piecework.Game.rec.name === t && document.getElementById('busy').hidden && window.__piecework.R.sprites, target, { timeout: 30000 });
  check('Continue opens another saved puzzle', true, target);
  await page.keyboard.press('o'); await page.waitForSelector('#dlgSessions[open]'); await settle(400);
  const cur = await ev(() => window.__piecework.Game.rec.id);
  await page.click('#sessList .sess-item.current .acts button:has-text("Delete")'); await page.click('#cfYes');
  await page.waitForFunction(id => window.__piecework.Game.rec && window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden && window.__piecework.R.sprites, cur, { timeout: 30000 });
  check('Deleting the open puzzle closes it and opens the next one', !(await ev(() => document.getElementById('dlgSessions').open)), await ev(() => window.__piecework.Game.rec.name));
  void first;
}
// Menu > Reshuffle this puzzle scatters every piece again and resets the move count.
{
  await page.click('#menuBtn'); await page.click('#menuPop [data-act="restart"]'); await page.click('#cfYes'); await settle(900);
  const rs = await ev(() => ({ moves: window.__piecework.Game.stats.moves, placed: window.__piecework.Game.pz.progress().placed }));
  check('Reshuffle puts every piece back on the table and resets the stats', rs.moves === 0 && rs.placed === 0, JSON.stringify(rs));
  await page.click('#menuBtn'); await page.click('#menuPop [data-act="export"]').catch(() => {});
}

area = 'Finish card';
// Finish card: a small puzzle to solve, then the card's buttons: Admire (hide the card), Cut it again
// (same picture, new cut) and New puzzle.
await newPuzzle({ n: 24, rot: 'quarter', frame: true, sample: 'koi-1' });
{
  await page.click('#tFinish'); await page.click('#finishPop [data-fin="all"]'); await page.click('#cfYes');
  await page.waitForFunction(() => !document.getElementById('done').hidden, null, { timeout: 30000 });
  check('Solve the whole puzzle ends with the finish card', true);
  await page.click('#doneHide'); await settle(200);
  check('Admire hides the card', await ev(() => document.getElementById('done').hidden));
  await ev(() => window.__piecework.UI.showDone());
  const before = await ev(() => ({ id: window.__piecework.Game.rec.id, name: window.__piecework.Game.rec.name, seed: window.__piecework.Game.rec.params.seed }));
  await page.click('#doneAgain');
  await page.waitForFunction(id => window.__piecework.Game.rec && window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden && window.__piecework.R.sprites, before.id, { timeout: 30000 });
  const after = await ev(() => ({ name: window.__piecework.Game.rec.name, seed: window.__piecework.Game.rec.params.seed, placed: window.__piecework.Game.pz.progress().placed }));
  check('Cut it again starts the same picture with a new cut', after.name === before.name && after.seed !== before.seed && after.placed === 0);
  await ev(() => window.__piecework.UI.showDone());
  await page.click('#doneNew'); await settle(300);
  check('New puzzle on the card opens the New dialog', await ev(() => document.getElementById('dlgNew').open));
  await page.keyboard.press('Escape');
}

area = 'New dialog';
// New puzzle dialog: the preview must respond to every option (the dice, the six cut styles, knob size
// and irregularity, the eight picture shapes, rotation modes, piece count), the options must reach the
// puzzle that starts, a pasted or dropped picture must open the dialog, and the crop box must move and
// resize.
{
  await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await settle(500);
  const pvHash = () => ev(async () => { const c = document.getElementById('pv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, b = await crypto.subtle.digest('SHA-256', d); return Array.from(new Uint8Array(b).slice(0, 8)).join('.') + '@' + c.width + 'x' + c.height; });
  const h0 = await pvHash();
  await page.click('#reroll'); await settle(250);
  const h1 = await pvHash();
  check('the dice re-rolls the cut pattern in the preview', h0 !== h1);
  const cutHashes = [];
  for (const c of ['classic', 'organic', 'wavy', 'square', 'hex', 'triangle']) { await page.click(`#cutChips .cut[data-cut="${c}"]`); await settle(200); cutHashes.push(await pvHash()); }
  check('all six piece shapes draw a different preview', new Set(cutHashes).size === 6);
  await page.click('#cutChips .cut[data-cut="classic"]');
  await page.click('details.fine summary');
  const k0 = await pvHash();
  await page.locator('#tabRange').fill('0.13'); await page.dispatchEvent('#tabRange', 'input'); await settle(250);
  const k1 = await pvHash();
  await page.locator('#irrRange').fill('1'); await page.dispatchEvent('#irrRange', 'input'); await settle(250);
  const k2 = await pvHash();
  check('knob size and irregularity sliders reshape the preview', k0 !== k1 && k1 !== k2);
  const ratios = [];
  for (const a of ['3:2', '4:3', '1:1', '16:9', '21:9', '2:3', '3:4', '9:16']) { await page.click(`#aspChips .chip:text-is("${a}")`); await settle(150); ratios.push(await ev(() => +(document.getElementById('pv').width / document.getElementById('pv').height).toFixed(2))); }
  check('all eight picture shapes change the preview proportions', new Set(ratios).size === 8, ratios.join(' '));
  await page.click('#aspChips .chip:text-is("3:2")');
  const notes = [];
  for (const r of ['none', 'quarter', 'free']) { await page.click(`#rotSeg button[data-rot="${r}"]`); notes.push(await ev(() => document.getElementById('rotNote').textContent)); }
  check('rotation modes explain themselves', new Set(notes).size === 3);
  await page.locator('#pcRange').fill('700'); await page.dispatchEvent('#pcRange', 'input');
  const pcs = await ev(() => ({ out: document.getElementById('pcOut').textContent, actual: document.getElementById('pcActual').textContent }));
  check('the piece slider updates the count and the real grid', /\d/.test(pcs.out) && /This cut makes/.test(pcs.actual), `${pcs.out} · ${pcs.actual}`);
  // frameless + any angle + 100 pieces, started for real
  await page.click('#pcChips .chip[data-n="100"]'); await page.click('#rotSeg button[data-rot="free"]');
  if (await page.isChecked('#optFrame')) await page.click('#optFrame');
  const prev = await H.recId();
  await page.click('#startBtn');
  await page.waitForFunction(id => window.__piecework.Game.rec && window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden && window.__piecework.R.sprites, prev, { timeout: 60000 });
  const p = await ev(() => window.__piecework.Game.rec.params);
  check('options reach the new puzzle (100 pieces, any angle, no frame, knob 0.13, irregular 1)', p.rotation === 'free' && p.frame === false && Math.abs(p.N - 100) <= 6 && p.tab === 0.13 && p.irregular === 1, JSON.stringify({ N: p.N, rot: p.rotation, frame: p.frame, tab: p.tab, irr: p.irregular }));
  // paste and drop a picture
  const png = fs.readFileSync('test/fixtures/upload.png').toString('base64');
  await ev(b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const f = new File([u], 'pasted.png', { type: 'image/png' }); const dt = new DataTransfer(); dt.items.add(f); window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }, png);
  await page.waitForFunction(() => document.getElementById('dlgNew').open && document.getElementById('dropTitle').textContent === 'pasted', null, { timeout: 10000 }).catch(() => {});
  check('pasting a picture opens New puzzle with it', await ev(() => document.getElementById('dlgNew').open && document.getElementById('dropTitle').textContent === 'pasted' && document.getElementById('srcTabUpload').getAttribute('aria-selected') === 'true'));
  await page.keyboard.press('Escape'); await settle(200);
  await ev(b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const f = new File([u], 'dropped.png', { type: 'image/png' }); const dt = new DataTransfer(); dt.items.add(f); window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, png);
  await page.waitForFunction(() => document.getElementById('dropTitle').textContent === 'dropped', null, { timeout: 10000 }).catch(() => {});
  check('dropping a picture file on the page opens New puzzle with it', await ev(() => document.getElementById('dlgNew').open && document.getElementById('dropTitle').textContent === 'dropped'));
  // crop: move and resize the box in the preview
  const c0 = await ev(() => document.getElementById('dropNote').textContent);
  await page.click('#aspChips .chip:text-is("1:1")'); await settle(200);
  const cv = await page.locator('#pv').boundingBox();
  await drag([cv.x + cv.width / 2, cv.y + cv.height / 2], [cv.x + cv.width / 2 + 25, cv.y + cv.height / 2]);
  const prevStart = await H.recId();
  await page.click('#startBtn');
  await page.waitForFunction(id => window.__piecework.Game.rec && window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden && window.__piecework.R.sprites, prevStart, { timeout: 60000 });
  const up = await ev(() => ({ kind: window.__piecework.Game.rec.source.kind, W: window.__piecework.Game.rec.params.W, H: window.__piecework.Game.rec.params.H, name: window.__piecework.Game.rec.name }));
  check('a dropped picture becomes a square puzzle', up.kind === 'upload' && Math.abs(up.W / up.H - 1) < 0.02 && up.name === 'dropped', JSON.stringify(up));
  void c0;
}
// End of the desktop part: any page error during it fails this check.
console.log('desktop errors:', D.errs.length ? D.errs : 'none');
check('no page errors on desktop', D.errs.length === 0, D.errs.slice(0, 2).join(' | '));

/* ═════════════ phone, touch ═════════════ */
area = 'Touch';
// Touch: a phone-sized touch screen in a context of its own. Touches are sent through the Chrome
// DevTools Protocol (Input.dispatchTouchEvent) so a finger can be held, moved and joined by a second
// one; Playwright's own touchscreen API only taps.
{
  const P = await boot({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pg = P.page, T = helpers(pg);
  const cdp = await P.ctx.newCDPSession(pg);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  await pg.evaluate(() => { window.__piecework.setSetting('touchPickup', 'drag'); });
  await pg.keyboard.press('t'); await pg.waitForTimeout(500); await pg.keyboard.press('f'); await pg.waitForTimeout(500);
  const pick = async () => (await T.singles())[0];
  // tap to pick up, tap to place
  await T.setUI('touchPickup', 'tap');
  let pid = await pick(), a = await T.sp(pid);
  await pg.touchscreen.tap(a.x, a.y); await pg.waitForTimeout(250);
  const held = await pg.evaluate(() => !!(window.__piecework.Input.held && window.__piecework.Input.held.sticky));
  await pg.touchscreen.tap(a.x + 40, a.y + 60); await pg.waitForTimeout(300);
  const b = await T.sp(pid);
  check('touchPickup = tap: tap picks a piece up, the next tap places it there', held && Math.hypot(b.x - a.x - 40, b.y - a.y - 60) < 3, `moved ${Math.round(b.x - a.x)},${Math.round(b.y - a.y)}`);
  await T.setUI('touchPickup', 'drag');
  // tap to turn off
  await T.setUI('rotTap', false);
  pid = await pick(); a = await T.sp(pid);
  await pg.touchscreen.tap(a.x, a.y); await pg.waitForTimeout(300);
  check('rotTap off: tapping a piece does not turn it', (await T.sp(pid)).r === a.r);
  await T.setUI('rotTap', true);
  await pg.touchscreen.tap(a.x, a.y); await pg.waitForTimeout(300);
  check('rotTap on: tapping turns it a quarter', (((await T.sp(pid)).r - a.r) % 360 + 360) % 360 === 90);
  // turn buttons
  await T.setUI('rotButtons', false);
  a = await T.sp(pid); await pg.touchscreen.tap(a.x, a.y); await pg.waitForTimeout(250);
  const padOff = await pg.evaluate(() => document.getElementById('rotPad').hidden);
  await T.setUI('rotButtons', true);
  a = await T.sp(pid); await pg.touchscreen.tap(a.x, a.y); await pg.waitForTimeout(250);
  const padOn = !(await pg.evaluate(() => document.getElementById('rotPad').hidden));
  check('rotButtons: the turn buttons appear only when switched on', padOff && padOn);
  // twist off
  await T.setUI('rotTwist', false);
  a = await T.sp(pid);
  await touch('touchStart', [[a.x, a.y]]);
  for (let i = 1; i <= 4; i++) await touch('touchMove', [[a.x + 3 * i, a.y]]);
  const hx = a.x + 12, hy = a.y, R0 = 70;
  await touch('touchMove', [[hx, hy], [hx + R0, hy]]);
  for (let k = 1; k <= 10; k++) { const t = (k / 10) * (Math.PI / 2) * 0.92; await touch('touchMove', [[hx, hy], [hx + R0 * Math.cos(t), hy + R0 * Math.sin(t)]]); }
  await touch('touchEnd', [[hx, hy]]); await touch('touchEnd', []); await pg.waitForTimeout(350);
  check('rotTwist off: a second finger does not turn the held piece', (await T.sp(pid)).r === a.r);
  await T.setUI('rotTwist', true);
  // music button and menu fit on a phone
  await pg.tap('#musicBtn'); await pg.waitForTimeout(300);
  const fit = await pg.evaluate(() => { const p = document.getElementById('musicPop').getBoundingClientRect(); return p.left >= 0 && p.right <= innerWidth && p.top >= 0 && document.documentElement.scrollWidth <= innerWidth; });
  await pg.screenshot({ path: 'test/out/mx-phone-music.png' });
  check('phone: the music menu fits on screen', fit);
  console.log('phone errors:', P.errs.length ? P.errs : 'none');
  check('no page errors on the phone', P.errs.length === 0, P.errs.slice(0, 2).join(' | '));
}

// Every row, with its section and detail, is also saved as JSON for later inspection.
fs.writeFileSync('test/out/matrix.json', JSON.stringify(rows, null, 1));
const pass = rows.filter(r => r.ok).length;
console.log(`\n${pass}/${rows.length} passed`);
await browser.close();
// Exit code 1 if any check failed.
process.exitCode = pass === rows.length ? 0 : 1;
