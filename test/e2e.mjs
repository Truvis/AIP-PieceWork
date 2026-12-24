// test/e2e.mjs — the main game driven with real mouse and keyboard input, in twelve numbered steps:
// joining pieces, undo, hints, sorting, auto-finish, save and reload, the New puzzle dialog (an
// illustration and an uploaded picture), saved sessions, click-to-pick-up, keyboard turns, solving, and a
// 2,000-piece table. The steps share one page and build on each other (step 8 expects the three puzzles
// made by then), so one early failure can cause later ones. Exits with 1 if any check fails.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/e2e.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// End-to-end: real pointer/keyboard input against the built page.
import { chromium } from 'playwright';
import fs from 'fs';
// Where the game is served; PIECEWORK_URL overrides it. Screenshots are written to test/out/.
const url = (process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html');
const out = p => 'test/out/' + p;
const results = [];
// check() records one named result and prints it straight away; the tally at the end sets the exit code.
const check = (name, ok, detail = '') => { results.push([ok ? 'PASS' : 'FAIL', name, detail]); console.log(ok ? 'PASS' : 'FAIL', name, detail); };

// One desktop-sized window. --no-sandbox lets Chromium run as root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
const page = await ctx.newPage();
// Console errors fail the last check. Messages about a 404 are ignored: they report a file the server
// lacks, not a fault in the game's code.
const errs = [];
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
page.on('pageerror', e => errs.push('pageerror: ' + e.stack));
// ready(): the game object exists, a puzzle is built, the busy card is hidden and the piece images
// (sprites) have been drawn.
const ready = () => page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites, null, { timeout: 60000 });
// recId() and readyNew(): remember the current puzzle's id, then wait until a DIFFERENT puzzle is ready.
// Used after every action that starts a new puzzle.
const recId = () => page.evaluate(() => window.__piecework.Game.rec && window.__piecework.Game.rec.id);
async function readyNew(prev) { await page.waitForFunction(id => { const w = window.__piecework; return w.Game.rec && w.Game.rec.id !== id && document.getElementById('busy').hidden && w.R.sprites; }, prev, { timeout: 60000 }); }
// The game opens with a puzzle already on the table.
await page.goto(url);
await ready();

// pz() runs a function inside the page. window.__piecework is the game's test hook: Game (the current
// puzzle, as Game.pz), R (renderer and camera), Input, Tools and a few helpers.
const pz = (fn, arg) => page.evaluate(fn, arg);
// screenOf(piece) -> [screen x, screen y, its group's rotation in degrees, group id, pieces in the group].
// p.w() maps the piece's centre from picture coordinates to table coordinates through its group's
// position and rotation; the camera's zoom (z) and offset (ox, oy) then give screen pixels.
const screenOf = pid => pz(pid => { const { Game, R } = window.__piecework, p = Game.pz, g = p.groupOf(pid), P = p.pieces[pid], [wx, wy] = p.w(g, P.cx, P.cy); return [wx * R.cam.z + R.cam.ox, wy * R.cam.z + R.cam.oy, g.r, g.id, g.pieces.length]; }, pid);
// drag(): press, move in small steps (so the game sees a real drag rather than a jump) and release.
async function drag(from, to, steps = 12) {
  await page.mouse.move(from[0], from[1]);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
  await page.mouse.up();
  await page.waitForTimeout(120);
}

// 1 ─ join two neighbours by dragging (rotate first with right-click)
// Two neighbouring pieces that are both still loose.
const pair = await pz(() => {
  const p = window.__piecework.Game.pz;
  for (const P of p.pieces) for (const q of P.neighbors) if (p.groupOf(P.id).pieces.length === 1 && p.groupOf(q).pieces.length === 1) return [P.id, q];
});
// Pieces can start rotated. Each right-click turns a piece; turn it (at most four times) until its
// rotation matches its neighbour's. Angles are compared modulo 360.
let [px, py, pr] = await screenOf(pair[0]);
const qr = (await screenOf(pair[1]))[2];
let clicks = 0;
while (Math.abs(((pr - qr) % 360 + 360) % 360) > 0.5 && clicks < 4) {
  await page.mouse.click(px, py, { button: 'right' });
  await page.waitForTimeout(200);
  [px, py, pr] = await screenOf(pair[0]);
  clicks++;
}
check('right-click turns a piece to match its neighbour', Math.abs(((pr - qr) % 360 + 360) % 360) < 0.5, `${clicks} turns`);
// The screen point where piece A's centre would be if it were already joined to neighbour B.
const target = await pz(([a, b]) => { const { Game, R } = window.__piecework, p = Game.pz, h = p.groupOf(b), P = p.pieces[a], [wx, wy] = p.w(h, P.cx, P.cy); return [wx * R.cam.z + R.cam.ox, wy * R.cam.z + R.cam.oy]; }, pair);
// Drag A there but stop a few pixels off (+4, -3): close enough for the pieces to click together on
// their own, not an exact drop.
await page.mouse.move(px, py); await page.mouse.down();
for (let i = 1; i <= 10; i++) await page.mouse.move(px + ((target[0] + 4 - px) * i) / 10, py + ((target[1] - 3 - py) * i) / 10);
// Still holding the piece: the fit outline (the snapPreview setting) is off by default, so no preview
// may be showing.
const preview = await pz(() => !!window.__piecework.Input.preview);
const window_snapPreviewOff = await pz(() => window.__piecework.settings().snapPreview === false);
await page.screenshot({ path: out('e2e-1-dragging.png') });
// Release: the two pieces must now belong to the same group.
await page.mouse.up(); await page.waitForTimeout(200);
const joined = await pz(([a, b]) => { const p = window.__piecework.Game.pz; return p.of[a] === p.of[b]; }, pair);
check('no fit outline while holding near the neighbour (off by default)', !preview && window_snapPreviewOff);
check('dropping next to the neighbour joins the pieces', joined);

// 2 ─ undo a plain move
// Drag a loose piece about 65 px away, press Ctrl+Z, and it must come back to within 1.5 px.
const lone = await pz(() => { const p = window.__piecework.Game.pz; return p.singles()[5].pieces[0]; });
const before = await screenOf(lone);
await drag([before[0], before[1]], [before[0] + 23, before[1] + 61]);
const moved = await screenOf(lone);
await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
const back = await screenOf(lone);
check('Ctrl+Z puts a moved piece back', Math.hypot(moved[0] - before[0], moved[1] - before[1]) > 30 && Math.hypot(back[0] - before[0], back[1] - before[1]) < 1.5);

// 3 ─ hint ladder: four presses place a piece
// Click empty table first so nothing is focused. Each press of H takes the hint one step further:
// 1 circles a piece that fits, 2 shows where it goes, 3 turns it to the right angle and 4 moves it into
// place. Step 3 is skipped when the angle is already right, so the piece can land on the third press;
// either way it is in place after four.
await page.mouse.click(5, 450);
for (let i = 0; i < 2; i++) { await page.keyboard.press('h'); await page.waitForTimeout(450); }
const [lvl, hp] = await pz(() => [window.__piecework.Tools.hint.level, window.__piecework.Tools.hint.pid]);
await page.screenshot({ path: out('e2e-2-hint-level2.png') });
for (let i = 0; i < 2; i++) { await page.keyboard.press('h'); await page.waitForTimeout(700); }
const placed = await pz(pid => { const p = window.__piecework.Game.pz, g = p.groupOf(pid); return p.atHome(g) || g.pieces.length > 1; }, hp);
check('hint reaches step 2 (destination shown)', lvl === 2, `level ${lvl}`);
check('hint step 4 puts that piece in its place', placed, `piece ${hp}`);

// 4 ─ sort by colour, then finish the border
// Sort by colour gathers the loose pieces into labelled trays on the table.
await page.click('#tSort'); await page.click('[data-sort="color"]'); await page.waitForTimeout(700);
const labels = await pz(() => window.__piecework.Game.pz.labels.map(l => l.text));
check('sort by colour makes labelled trays', labels.length >= 2, labels.join(', '));
await page.screenshot({ path: out('e2e-3-sorted.png') });
// Finish > Border: the game assembles the edge pieces itself; wait until it has stopped.
await page.click('#tFinish'); await page.click('[data-fin="border"]');
await page.waitForFunction(() => !window.__piecework.Tools.finishing, null, { timeout: 30000 });
await page.waitForTimeout(800);
// How many groups contain border pieces. A finished border is exactly one.
const border = await pz(() => { const p = window.__piecework.Game.pz, ids = new Set(p.pieces.filter(x => x.border).map(x => p.of[x.id])); return ids.size; });
check('finish the border joins every border piece', border === 1, `${border} group(s) hold border pieces`);
await page.screenshot({ path: out('e2e-4-border.png') });

// 5 ─ save and reload restores the table
// Wait for the autosave (it runs 0.9 s after the last change), then reload the page.
await page.waitForTimeout(1500);
// Fingerprint of the table before and after the reload: session id, number of groups and the sorted
// piece ids of every group (each saved group row is x, y, rotation, z-order, locked, then its pieces).
const snap1 = await pz(() => { const p = window.__piecework.Game.pz; return { n: p.groups.size, id: window.__piecework.Game.rec.id, s: JSON.stringify(p.serialize().g.map(a => a.slice(5).sort((x, y) => x - y)).sort((x, y) => x[0] - y[0])) }; });
await page.reload(); await ready();
const snap2 = await pz(() => { const p = window.__piecework.Game.pz; return { n: p.groups.size, id: window.__piecework.Game.rec.id, s: JSON.stringify(p.serialize().g.map(a => a.slice(5).sort((x, y) => x - y)).sort((x, y) => x[0] - y[0])) }; });
check('reload resumes the same session with the same joins', snap1.id === snap2.id && snap1.n === snap2.n && snap1.s === snap2.s, `${snap1.n} groups`);

// 6 ─ new puzzle from the gallery: hexagon cut
// N opens the New puzzle dialog. Choose Illustrations > Patterns > "Summer Pinwheels" (quilt-5), 48
// pieces and the hexagon cut, then Start.
await page.keyboard.press('n');
await page.waitForSelector('#dlgNew[open]');
await page.click('#srcTabSamples');
await page.click('#famChips [data-fam="patterns"]');
await page.click('#gallery .box[data-id="quilt-5"]');
await page.click('#pcChips [data-n="48"]');
await page.click('#cutChips [data-cut="hex"]');
await page.waitForTimeout(300);
await page.screenshot({ path: out('e2e-5-new-dialog.png') });
let prevId = await recId();
await page.click('#startBtn');
await readyNew(prevId); await page.waitForTimeout(300);
const hex = await pz(() => { const g = window.__piecework.Game; return { cut: g.pz.p.cut, N: g.pz.N, name: g.rec.name }; });
// Hexagon cuts cannot hit every count exactly, so anything within 12 of 48 passes.
check('starting a gallery sample with the hexagon cut', hex.cut === 'hex' && hex.name === 'Summer Pinwheels' && Math.abs(hex.N - 48) < 12, JSON.stringify(hex));
await page.screenshot({ path: out('e2e-6-hex.png') });

// 7 ─ upload a picture, square crop, triangle cut, any-angle rotation
// Draw a 1200x800 test picture in the page (a gradient with the word UPLOAD), save it to test/out/ and
// give it to the file input as if the player had picked it.
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 1200, 800); gr.addColorStop(0, '#ff7a59'); gr.addColorStop(1, '#2b59c3'); g.fillStyle = gr; g.fillRect(0, 0, 1200, 800); g.fillStyle = '#fff'; g.font = 'bold 160px sans-serif'; g.fillText('UPLOAD', 220, 460); return c.toDataURL('image/png').split(',')[1]; });
fs.writeFileSync(out('upload.png'), Buffer.from(png, 'base64'));
await page.keyboard.press('n');
await page.waitForSelector('#dlgNew[open]');
await page.click('#srcTabUpload');
await page.setInputFiles('#fileIn', out('upload.png'));
// The dialog names the picture after its file name once it has been read.
await page.waitForFunction(() => document.getElementById('dropTitle').textContent === 'upload');
// Square (1:1) crop, triangle cut, free (any-angle) rotation and 100 pieces.
await page.click('#aspChips >> text=1:1');
await page.click('#cutChips [data-cut="triangle"]');
await page.click('#rotSeg [data-rot="free"]');
await page.click('#pcChips [data-n="100"]');
await page.waitForTimeout(300);
await page.screenshot({ path: out('e2e-7-upload-dialog.png') });
prevId = await recId();
await page.click('#startBtn');
await readyNew(prevId); await page.waitForTimeout(400);
const up = await pz(() => { const g = window.__piecework.Game; return { kind: g.rec.source.kind, W: g.pz.W, H: g.pz.H, cut: g.pz.p.cut, rot: g.pz.p.rotation, N: g.pz.N }; });
// A 1:1 crop gives a width and height within 2 px of each other (rounding).
check('uploaded picture becomes a square triangle-cut puzzle', up.kind === 'upload' && Math.abs(up.W - up.H) <= 2 && up.cut === 'triangle' && up.rot === 'free', JSON.stringify(up));
await page.screenshot({ path: out('e2e-8-upload-puzzle.png') });

// 8 ─ sessions dialog lists all three and reopens the quilt
// O opens Saved puzzles. By now it should list three: the first puzzle, the quilt and the upload.
await page.keyboard.press('o');
await page.waitForSelector('#dlgSessions[open]');
await page.waitForTimeout(300);
const items = await page.$$eval('.sess-item', n => n.length);
check('saved puzzles lists every session', items >= 3, `${items} items`);
await page.screenshot({ path: out('e2e-9-sessions.png') });
// The quilt's card; its primary button is Continue.
const quilt = await page.$('.sess-item:has(h3:text("Summer Pinwheels")) .btn.primary');
prevId = await recId();
await quilt.click();
await readyNew(prevId); await page.waitForTimeout(300);
const reopened = await pz(() => window.__piecework.Game.rec.name);
check('continue reopens a saved puzzle', reopened === 'Summer Pinwheels', reopened);

// 9 ─ click-to-pick-up mode
// Switch to click-to-pick-up through the settings hook (what the Settings dialog does); the step
// switches back to drag-to-move at the end.
await pz(() => window.__piecework.setSetting('pickup', 'click'));
const pc = await pz(() => window.__piecework.Game.pz.singles()[3].pieces[0]);
const a = await screenOf(pc);
// First click picks the piece up, it then follows the pointer with no button held, and the second
// click drops it 40 px right and 90 px down.
await page.mouse.click(a[0], a[1]);
await page.waitForTimeout(100);
const heldNow = await pz(() => !!window.__piecework.Input.held);
await page.mouse.move(a[0] + 40, a[1] + 90, { steps: 6 });
await page.mouse.click(a[0] + 40, a[1] + 90);
await page.waitForTimeout(150);
const b = await screenOf(pc);
check('click to pick up, move without holding, click to drop', heldNow && Math.hypot(b[0] - a[0] - 40, b[1] - a[1] - 90) < 3, `held=${heldNow}`);
await pz(() => window.__piecework.setSetting('pickup', 'drag'));

// 10 ─ keyboard turn on a hovered piece (hex puzzle uses 90° turns)
// Hover a loose piece and press E: it must turn exactly 90 degrees.
const kp = await pz(() => window.__piecework.Game.pz.singles()[1].pieces[0]);
const k1 = await screenOf(kp);
await page.mouse.move(k1[0], k1[1]); await page.waitForTimeout(50);
await page.keyboard.press('e'); await page.waitForTimeout(250);
const k2 = await screenOf(kp);
check('E turns the hovered piece a quarter', Math.abs(((k2[2] - k1[2]) % 360 + 360) % 360 - 90) < 0.5, `${k1[2]} → ${k2[2]}`);

// 11 ─ solve the whole puzzle; the finish card must not cover the picture
// Finish > Everything asks for confirmation, then assembles the rest. Then the finish card appears.
await page.click('#tFinish'); await page.click('[data-fin="all"]');
await page.waitForSelector('#dlgConfirm[open]'); await page.click('#cfYes');
await page.waitForFunction(() => !window.__piecework.Tools.finishing && window.__piecework.Game.pz.complete, null, { timeout: 60000 });
await page.waitForSelector('#done:not([hidden])', { timeout: 10000 });
await page.waitForTimeout(1800);
// Fraction of the finished picture's on-screen box that the finish card covers (overlap area / picture
// area).
const overlap = await pz(() => { const { Game, R } = window.__piecework, p = Game.pz, g = p.groups.values().next().value, b = p.worldBox(g); const d = document.getElementById('done').getBoundingClientRect(); const fx0 = b[0] * R.cam.z + R.cam.ox, fy0 = b[1] * R.cam.z + R.cam.oy, fx1 = b[2] * R.cam.z + R.cam.ox, fy1 = b[3] * R.cam.z + R.cam.oy; const ix = Math.max(0, Math.min(d.right, fx1) - Math.max(d.left, fx0)), iy = Math.max(0, Math.min(d.bottom, fy1) - Math.max(d.top, fy0)); return (ix * iy) / ((fx1 - fx0) * (fy1 - fy0)); });
check('solving shows the finish card', true);
check('finish card covers under 12% of the finished picture', overlap < 0.12, (overlap * 100).toFixed(1) + '%');
await page.screenshot({ path: out('e2e-10-finished.png') });

// 12 ─ large puzzle render cost
prevId = await recId();
// A 2,035-piece classic puzzle (55 x 37) created directly through Game.create.
await pz(() => { window.__piecework.Game.create({ cut: 'classic', N: 2035, cols: 55, rows: 37, tab: 0.1, irregular: 0.5, rotation: 'quarter', frame: true, seed: 5, aspect: 1.5, source: { kind: 'sample', id: 'books-1' }, name: 'Bench' }); });
await readyNew(prevId);
// bench(10) redraws the whole table ten times and returns the average milliseconds per redraw.
const ms = await pz(() => window.__piecework.bench(10));
const N2 = await pz(() => window.__piecework.Game.pz.N);
// Only the piece count is asserted. The time is printed for information: it depends on the machine,
// and headless Chromium draws in software.
check('2,000-piece table renders', N2 > 1900, `${ms.toFixed(1)} ms per full redraw (software canvas)`);
await page.screenshot({ path: out('e2e-11-2000.png') });

// Last check: nothing was logged as an error during the whole run.
check('no console errors', errs.length === 0, errs.slice(0, 5).join(' | '));
await browser.close();
// Exit with 1 when anything failed, so test/run-all.mjs and CI can tell.
const fails = results.filter(r => r[0] === 'FAIL').length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
