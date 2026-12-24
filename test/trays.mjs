// test/trays.mjs: trays. Dragging in and out with a mouse and with a real finger, keys, taps, undo, saving,
// the panel's menu, and that pieces in a tray stay out of snapping, hints, sorting and auto-finish.
//
// How to run it: start the local server (node test/serve.mjs), then  node test/trays.mjs  in another terminal.
import { makeSuite, ready, recId, start, piece, home, drag, finger } from './helpers.mjs';
const { check, open, end } = await makeSuite();

async function desktop() {
  const { page } = await open();
  await start(page, { id: 'village-1' });
  await page.keyboard.press('y'); await page.waitForTimeout(500);
  check('Y opens the tray panel, and the view makes room for it', await page.isVisible('#trays') && await page.evaluate(() => { const { Game, R } = window.__piecework, left = document.getElementById('trays').getBoundingClientRect().left; return [...Game.pz.groups.values()].every(g => Game.pz.worldBox(g)[2] * R.cam.z + R.cam.ox < left + 4); }));
  const box = await (await page.$('#trayList')).boundingBox(), into = [box.x + box.width / 2, box.y + 200];

  // In: by dragging onto the list, onto another tab, and by key.
  let p = await piece(page, 7);
  await drag(page, [p.x, p.y], into);
  check('a piece dropped on the panel goes into the tray that is showing', (await piece(page, 7)).tray === 1);
  p = await piece(page, 8);
  const tab = await (await page.$('[data-tray="2"]')).boundingBox();
  await drag(page, [p.x, p.y], [tab.x + 10, tab.y + 10]);
  check('a piece dropped on another tab goes into that tray', (await piece(page, 8)).tray === 2);
  p = await piece(page, 9);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(60); await page.keyboard.press('3'); await page.waitForTimeout(100);
  check('pointing at a piece and pressing 3 puts it in tray 3', (await piece(page, 9)).tray === 3);
  check('the tabs and the toolbar show how many pieces are put aside', await page.evaluate(() => [...document.querySelectorAll('#trayTabs .mono')].map(x => x.textContent).join() + '|' + document.querySelector('#tTrays .pip').textContent) === '1,1,1|3');
  check('a piece in a tray cannot be hit on the table', await page.evaluate(() => { const { Game, R } = window.__piecework, z = Game.pz, g = z.groupOf(7), c = z.center(g); return window.__piecework.hitAt(c[0] * R.cam.z + R.cam.ox, c[1] * R.cam.z + R.cam.oy); }) !== 7);

  // Out: dragging into place, clicking.
  let tp = await (await page.$('.tp')).boundingBox();
  await drag(page, [tp.x + tp.width / 2, tp.y + tp.height / 2], await home(page, 7), 14);
  p = await piece(page, 7);
  check('dragging a piece out of the tray to its place in the frame joins it there', p.tray === 0 && p.home && p.locked, JSON.stringify(p));
  await page.click('[data-tray="2"]'); await page.waitForTimeout(100);
  await page.click('.tp'); await page.waitForTimeout(250);
  const out = await page.evaluate(() => { const z = window.__piecework.Game.pz, g = z.groupOf(8), b = z.worldBox(g); return { tray: g.tray, free: z.obstacles(new Set([g.id])).every(o => b[2] <= o[0] + 1 || b[0] >= o[2] - 1 || b[3] <= o[1] + 1 || b[1] >= o[3] - 1) }; });
  check('clicking a piece in a tray puts it on the table in a free spot', out.tray === 0 && out.free, JSON.stringify(out));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(100);
  check('undo puts it back in the tray', (await piece(page, 8)).tray === 2);

  // A selection goes in together; joined pieces stay joined.
  await page.evaluate(() => { const { Game, Input } = window.__piecework, z = Game.pz; for (const id of [1, 2, 3]) Input.sel.add(z.of[id]); });
  await page.keyboard.press('2'); await page.waitForTimeout(100);
  check('a selection goes into a tray together', (await Promise.all([1, 2, 3].map(i => piece(page, i)))).every(x => x.tray === 2));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(100);
  check('and comes back with one undo', (await Promise.all([1, 2, 3].map(i => piece(page, i)))).every(x => x.tray === 0));

  // Nothing reaches into a tray: not snapping, even when the hidden positions fit exactly.
  const leak = await page.evaluate(() => {
    const w = window.__piecework, z = w.Game.pz, a = 14, b = z.pieces[14].neighbors.find(q => z.groupOf(q).pieces.length === 1), ga = z.groupOf(a), gb = z.groupOf(b);
    z.setT(ga, 5000, 5000, 0); z.setT(gb, 5000, 5000, 0); z.setTray(gb, 1);
    const snap = z.findSnap(ga, 50, 5, false), n = z.joinCoincident(ga, true).joined; return { snap, n, tray: z.groupOf(b).tray };
  });
  check('nothing on the table snaps to a piece in a tray', leak.snap === null && leak.n === 0 && leak.tray === 1, JSON.stringify(leak));

  // The menu.
  const act = async a => { await page.click('#trayMenu'); await page.click(`[data-tray-act=${a}]`); await page.waitForTimeout(250); };
  await page.click('[data-tray="1"]'); await act('empty');
  await act('border');
  const border = await page.evaluate(() => { const z = window.__piecework.Game.pz; return { all: z.inTray(1).every(g => z.pieces[g.pieces[0]].border), left: z.singles().filter(g => z.pieces[g.pieces[0]].border).length }; });
  check('the menu puts every loose border piece in the tray', border.all && border.left === 0, JSON.stringify(border));
  await act('all');
  check('Clear the table leaves no loose piece on it', await page.evaluate(() => window.__piecework.Game.pz.singles().length) === 0);

  // Hints and auto-finish still find everything.
  await page.keyboard.press('h'); await page.waitForTimeout(150);
  check('with everything in trays, a hint points at a piece in its tray', await page.$('.tp.hinted') !== null);
  await page.keyboard.press('h'); await page.waitForTimeout(300);
  const h = await page.evaluate(() => { const w = window.__piecework, H = w.Tools.hint; return { level: H.level, tray: H.pid == null ? -1 : w.Game.pz.groupOf(H.pid).tray, T: !!H.T }; });
  check('the next hint puts it on the table and shows its place', h.level === 2 && h.tray === 0 && h.T, JSON.stringify(h));

  // Name, save, reload.
  await page.click('#trayName'); await page.fill('.tray-sub .rename', 'Roofs <b>'); await page.keyboard.press('Enter');
  const before = await page.evaluate(() => window.__piecework.Game.pz.serialize().trays);
  await page.evaluate(() => window.__piecework.Game.flush());
  await page.reload(); await ready(page);
  const after = await page.evaluate(() => window.__piecework.Game.pz.serialize().trays);
  check('trays, their names and order survive a reload', JSON.stringify(before) === JSON.stringify(after) && before[0].name === 'Roofs <b>' && before[0].p.length > 5, before.map(t => t.name + ':' + t.p.length).join(' '));
  check('a tray name is shown as text, never as markup', await page.evaluate(() => document.querySelector('#trayName').children.length === 0 && document.querySelector('#trayName').textContent) === 'Roofs <b>');
  await page.evaluate(() => window.__piecework.Tools.finish('all'));
  await page.waitForSelector('#done:not([hidden])', { timeout: 15000 });
  check('auto-finish takes pieces out of trays; the panel goes away at the end', await page.evaluate(() => window.__piecework.Game.pz.complete) && !(await page.isVisible('#trays')));
}
async function more() {
  const { page } = await open();
  await start(page, { id: 'glass-4', grid: [10, 8] });
  // Closed panel: the toolbar button takes pieces.
  let p = await piece(page, 40);
  const b = await (await page.$('#tTrays')).boundingBox();
  await drag(page, [p.x, p.y], [b.x + 20, b.y + 20]);
  check('with the panel closed, the toolbar button takes a piece', (await piece(page, 40)).tray === 1 && !(await page.isVisible('#trays')));
  // Click to pick up, click to put away: no dragging at all.
  await page.evaluate(() => { window.__piecework.setSetting('pickup', 'click'); window.__piecework.Trays.toggle(true); }); await page.waitForTimeout(500);
  p = await piece(page, 41);
  await page.mouse.click(p.x, p.y); await page.waitForTimeout(60);
  const box = await (await page.$('#trayList')).boundingBox();
  await page.mouse.move(box.x + 80, box.y + 300, { steps: 4 }); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(150);
  check('click to pick up, click on the tray to put away', (await piece(page, 41)).tray === 1 && await page.evaluate(() => !window.__piecework.Input.held));
  await page.evaluate(() => window.__piecework.setSetting('pickup', 'drag'));
  // By colour: every tray holds one colour group, and the picture's colours are told apart.
  await page.evaluate(() => { const T = window.__piecework.Trays; T.act('empty'); T.act('color'); }); await page.waitForTimeout(300);
  const col = await page.evaluate(() => { const z = window.__piecework.Game.pz; return z.trayList.map(t => ({ name: t.name, n: z.inTray(t.id).length, kinds: [...new Set(z.inTray(t.id).map(g => z.pieces[g.pieces[0]].bucket))] })); });
  check('Sort by colour fills one tray per colour', col.filter(t => t.n).length >= 3 && col.filter(t => t.n && !/ and |Other/.test(t.name)).every(t => t.kinds.length === 1 && t.kinds[0] === t.name) && col.reduce((a, t) => a + t.n, 0) === 80, JSON.stringify(col.map(t => t.name + ' ' + t.n)));
  // No more than six trays; removing one keeps its pieces.
  await page.evaluate(() => { const T = window.__piecework.Trays; for (let i = 0; i < 9; i++) T.add(); T.sync(true); });
  check('six trays at most', await page.evaluate(() => window.__piecework.Game.pz.trayList.length) === 6 && !(await page.isVisible('#trayAdd')));
  await page.evaluate(() => window.__piecework.Trays.act('remove'));
  check('removing a tray puts its pieces on the table', await page.evaluate(() => { const z = window.__piecework.Game.pz; return z.trayList.length === 5 && z.singles().length > 0 && [...z.groups.values()].every(g => !g.tray || z.trayList.some(t => t.id === g.tray)); }));
  // A damaged or hostile saved tray list cannot break a puzzle.
  const odd = await page.evaluate(() => { const z = window.__piecework.Game.pz, ok = []; for (const trays of [null, 'x', [null, 5, { id: 99, p: [1] }], [{ id: 1, name: { a: 1 }, p: 'zz' }], [{ id: 2, name: 'n'.repeat(500), p: [-1, 1e9, 'q', 3, 3] }, { id: 2, p: [4] }]]) { const s = z.serialize(); s.trays = trays; ok.push(z.restore(s, true) && z.trayList.length >= 1 && z.trayList.every(t => typeof t.name === 'string' && t.name.length <= 24)); } return ok; });
  check('damaged tray data is dropped, never fatal', odd.every(Boolean), odd.join());
}
async function phone() {
  const { page } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await start(page, { id: 'reef-1' });
  await page.tap('#tTrays'); await page.waitForTimeout(500);
  const f = await finger(page), box = await (await page.$('#trayList')).boundingBox();
  check('on a phone the panel is a strip above the toolbar', box.width > 300 && box.height < 110);
  const p = await piece(page, 9);
  await f.drag([p.x, p.y], [box.x + 100, box.y + 40]);
  check('a finger drags a piece into the strip', (await piece(page, 9)).tray === 1);
  await page.evaluate(() => window.__piecework.Trays.act('all')); await page.waitForTimeout(300);
  await f.drag([box.x + 300, box.y + 40], [box.x + 60, box.y + 42]);
  await page.waitForTimeout(300);
  check('a finger along the strip scrolls it and lifts nothing', await page.evaluate(() => document.getElementById('trayList').scrollLeft) > 60 && await page.evaluate(() => window.__piecework.Game.pz.singles().length) === 0);
  const pid = await page.evaluate(() => { const L = document.getElementById('trayList').getBoundingClientRect(); for (const n of document.querySelectorAll('.tp')) { const r = n.getBoundingClientRect(); if (r.left > L.left + 20 && r.right < L.right - 20) { const z = window.__piecework.Game.pz; return [z.groups.get(Number(n.dataset.gid)).pieces[0], r.left + r.width / 2, r.top + r.height / 2]; } } });
  await f.drag([pid[1], pid[2]], await home(page, pid[0]), 16);
  const q = await piece(page, pid[0]);
  check('a finger across the strip lifts the piece and drops it in its place', q.tray === 0 && q.home, JSON.stringify(q));
  await page.waitForTimeout(200);
  // On something that still glides from a swipe, a tap only stops it: the browser sends no click then, on any page.
  // How long it glides depends on the computer. So tap until a click has come, and expect that one to work.
  const n0 = await page.evaluate(() => { window.__clicks = 0; document.getElementById('trayList').addEventListener('click', () => { window.__clicks++; }, true); return window.__piecework.Game.pz.singles().length; });
  let clicks = 0, taps = 0;
  for (; taps < 6 && !clicks; taps++) { await page.tap('.tp >> nth=1'); await page.waitForTimeout(400); clicks = await page.evaluate(() => window.__clicks); }
  const n1 = await page.evaluate(() => window.__piecework.Game.pz.singles().length);
  check('a tap puts a piece on the table', clicks === 1 && n1 === n0 + 1, `${taps} tap(s), ${clicks} click, ${n1 - n0} piece`);
}
await Promise.all([desktop(), more(), phone()]);
await end();
