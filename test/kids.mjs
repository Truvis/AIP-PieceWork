// test/kids.mjs: the first-visit question and Kids mode: choosing by picture, dragging, tapping, pieces that
// always stay reachable, help by itself, the finish, leaving by a long press, and the grown-ups' game untouched.
//
// How to run it: start the local server (node test/serve.mjs), then  node test/kids.mjs  in another terminal.
import { makeSuite, ready, recId, start, piece, home, drag, finger } from './helpers.mjs';
const { check, open, end } = await makeSuite();
const G = (page, fn, a) => page.evaluate(fn, a);
// Everything loose: inside the free part of the screen, clear of the frame and of each other?
const tidy = page => G(page, () => {
  const w = window.__piecework, z = w.Game.pz, R = w.R, i = w.Kids.insets(), out = { off: 0, over: 0, min: 1e9 };
  const bx = z.singles().map(g => { const p = z.pieces[g.pieces[0]], pts = p.poly.map(q => z.w(g, q[0], q[1])), X = pts.map(q => q[0]), Y = pts.map(q => q[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; });
  for (const b of bx) {
    if (b[0] * R.cam.z + R.cam.ox < i.left - 2 || b[1] * R.cam.z + R.cam.oy < i.top - 2 || b[2] * R.cam.z + R.cam.ox > R.w - i.right + 2 || b[3] * R.cam.z + R.cam.oy > R.h - i.bottom + 2) out.off++;
    if (b[0] < z.W && b[2] > 0 && b[1] < z.H && b[3] > 0) out.over++;
    for (const c of bx) if (c !== b && b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]) out.over++;
    out.min = Math.min(out.min, (b[2] - b[0]) * R.cam.z, (b[3] - b[1]) * R.cam.z);
  }
  return out;
});

async function firstVisit() {
  const { page } = await open({ hello: true, wait: false });
  await page.waitForSelector('#dlgHello[open]');
  check('a first visit asks how to play (without a server, nothing about shared puzzles)', (await page.$$('#dlgHello [data-hello]:not([hidden])')).length === 4);
  await page.click('[data-hello=relaxed]'); await ready(page);
  const r = await G(page, () => { const w = window.__piecework, p = w.Game.pz.p; return { rot: p.rotation, N: w.Game.pz.N, ghost: w.settings().ghost, lvl: [...w.photos(), ...w.drawn()].find(x => x.id === w.Game.rec.source.id).level }; });
  check('Relaxed: about 48 upright pieces, an easier picture, faint in the frame', r.rot === 'none' && Math.abs(r.N - 48) <= 8 && r.ghost > 0 && /Easy|Medium/.test(r.lvl), JSON.stringify(r));
  await page.reload(); await ready(page);
  check('it is asked only once', !(await page.$('#dlgHello[open]')));
  const { page: q } = await open({ hello: true, wait: false });
  await q.waitForSelector('#dlgHello[open]'); await q.keyboard.press('Escape'); await ready(q);
  check('dismissing the question still gives a puzzle', await G(q, () => window.__piecework.Game.pz.N) === 150);
  const { page: k } = await open({ hello: true, wait: false });
  await k.waitForSelector('#dlgHello[open]'); await k.click('[data-hello=kids]'); await k.waitForSelector('#dlgKids[open] .kcard');
  await k.keyboard.press('Escape'); await k.waitForTimeout(100);
  check('Kids leads to the pictures, which cannot be dismissed into nothing', await k.$('#dlgKids[open]') !== null && !(await k.isVisible('#kidsBack')));
}

async function tablet() {
  const { page } = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  // A grown-up's puzzle with its own settings first.
  await G(page, () => { const w = window.__piecework; w.setSetting('snap', 'tight'); w.setSetting('mat', 'walnut'); w.setSetting('traysOpen', true); });
  await start(page, { id: 'village-1', rotation: 'quarter' }); const adult = await recId(page);
  await page.click('#menuBtn'); await page.click('[data-act=kids]'); await page.waitForSelector('#dlgKids[open] .kcard');
  check('the picture chooser shows 59 pictures and four sizes', (await page.$$('.kcard')).length === 59 && (await page.$$('.kcount')).length === 4, (await page.$$('.kcard')).length);
  const sizes = await page.$$eval('.kcard, .kcount', x => x.map(n => Math.min(n.offsetWidth, n.offsetHeight)));
  check('its buttons are big enough for small fingers (75 px or more)', Math.min(...sizes) >= 75, Math.min(...sizes));
  await page.tap('.kcount[data-n="6"]'); await page.tap('.kcard[data-id="reef-1"]'); await ready(page, adult);
  const p = await G(page, () => { const z = window.__piecework.Game.pz; return { N: z.N, rot: z.p.rotation, kids: window.__piecework.Game.rec.kids }; });
  check('a tap on a picture starts it, with pieces that do not turn', p.N === 6 && p.rot === 'none' && p.kids === true, JSON.stringify(p));
  check('the grown-ups’ controls are gone', !(await page.isVisible('#dock')) && !(await page.isVisible('#hud')) && !(await page.isVisible('#trays')) && await page.isVisible('#kidsBar'));
  check('messages from the grown-ups’ game are gone', await page.$$eval('.toast', x => x.length) === 0);
  let t = await tidy(page);
  check('six pieces: all on screen, none on the frame or on another, 2 cm or larger', !t.off && !t.over && t.min >= 76, JSON.stringify(t));

  const f = await finger(page);
  // Drag, sloppily.
  let a = await piece(page, 0), h = await home(page, 0);
  await f.drag([a.x + 10, a.y + 12], [h[0] + 45, h[1] - 25]); await page.waitForTimeout(150);
  check('a piece dropped roughly in place clicks in', (await piece(page, 0)).home);
  // Tap, then tap the place.
  a = await piece(page, 1); h = await home(page, 1);
  await f.tap([a.x, a.y]); check('a tap picks a piece up', await G(page, () => !!(window.__piecework.Input.held && window.__piecework.Input.held.sticky)));
  await f.tap(h); check('a second tap puts it in its place, without any dragging', (await piece(page, 1)).home);
  a = await piece(page, 2); const b = await piece(page, 3);
  await f.tap([a.x, a.y]); await f.tap([b.x, b.y]);
  const now = await G(page, () => { const w = window.__piecework, H = w.Input.held; return H && H.groups.map(g => g.pieces[0]).join(); }), a2 = await piece(page, 2);
  check('tapping another piece takes that one instead, and the first stays where it was', now === '3' && Math.hypot(a2.x - a.x, a2.y - a.y) < 2, `holding ${now}`);
  await f.tap([b.x, b.y]);
  check('tapping the held piece again puts it down', await G(page, () => !window.__piecework.Input.held));
  // Nothing gets lost: dropped on the buttons or at the edge it comes back; the view cannot move.
  a = await piece(page, 4);
  await f.drag([a.x, a.y], [1018, 762]); await page.waitForTimeout(100);
  t = await tidy(page); check('a piece dropped at the edge stays reachable', t.off === 0, JSON.stringify(t));
  const cam = await G(page, () => JSON.stringify(window.__piecework.R.cam));
  await page.mouse.move(500, 700); await page.mouse.wheel(0, 500); await f.drag([1000, 40], [700, 200]);
  await f.send('touchStart', [[300, 20], [500, 20]]); await f.send('touchMove', [[200, 20], [700, 20]]); await f.send('touchEnd', []);
  check('wheel, drag and pinch do not move the view', await G(page, () => JSON.stringify(window.__piecework.R.cam)) === cam);
  for (const k of ['n', 'o', 't', 'y', '1', 'z', 'g', '?']) await page.keyboard.press(k);
  check('keyboard shortcuts do nothing', !(await page.$('dialog[open]')) && !(await G(page, () => document.body.classList.contains('zen'))));

  // Help: by itself after a quiet while, and by the button.
  await G(page, () => { const w = window.__piecework; w.Game.lastTouch = Date.now() - 21000; w.Kids.tick(); });
  check('after 20 quiet seconds it shows where a piece goes', await G(page, () => window.__piecework.Tools.hint.level) === 2);
  await page.tap('#kHelp'); await page.waitForTimeout(700);
  const left = await G(page, () => window.__piecework.Game.pz.groups.size);
  await page.tap('#kHelp'); await page.waitForTimeout(100); await page.tap('#kHelp'); await page.waitForTimeout(700);
  check('the help button places a piece on the second press', await G(page, () => window.__piecework.Game.pz.groups.size) < left || await G(page, () => window.__piecework.Game.pz.complete));
  // Finish.
  await G(page, () => window.__piecework.Game.pz.complete || window.__piecework.Tools.finish('all'));
  await page.waitForSelector('#kidsDone:not([hidden])'); await page.waitForTimeout(1200);
  check('finished: confetti, and a big button for the next one', await page.$('#confetti') !== null && await page.isVisible('#kNext') && !(await page.isVisible('#done')));
  await page.waitForTimeout(3500);
  check('the finished picture stays, the confetti goes', await page.isVisible('#kidsDone') && await page.$('#confetti') === null);
  let id = await recId(page); await page.tap('#kNext'); await ready(page, id);
  const nx = await G(page, () => window.__piecework.Game.rec); check('Next: another picture, the same size', nx.source.id !== 'reef-1' && nx.kids && Math.abs(nx.params.N - 6) <= 2, nx.source.id + ' ' + nx.params.N);
  await page.tap('#kPics'); await page.waitForSelector('#dlgKids[open]');
  check('finished pictures get a star and move to the end', await page.$eval('.kcard:last-child', n => n.dataset.id + n.querySelectorAll('.kbadge.star').length) === 'reef-11' && await page.textContent('#kidsStars') === '1');
  await page.tap('#kidsBack');
  // The way out.
  await page.click('#kidsBar .kexit'); await page.waitForTimeout(300);
  check('a short press on the padlock does nothing', await G(page, () => document.body.classList.contains('kids')));
  id = await recId(page);
  const lock = await (await page.$('#kidsBar .kexit')).boundingBox();
  await page.mouse.move(lock.x + 20, lock.y + 20); await page.mouse.down(); await page.waitForTimeout(1700); await page.mouse.up(); await ready(page, id);
  const s = await G(page, () => { const w = window.__piecework, S = w.settings(); return { snap: S.snap, mat: S.mat, trays: S.traysOpen, ghost: S.ghost, kids: S.kids, id: w.Game.rec.id, pick: S.pickup }; });
  check('a long press leaves; the grown-up’s puzzle and settings are back', s.id === adult && s.snap === 'tight' && s.mat === 'walnut' && s.trays === true && s.ghost === 0 && s.pick === 'drag' && !s.kids && await page.isVisible('#dock'), JSON.stringify(s));
}

async function shapes() {
  // The same sizes on other screens, straight from the #kids address; and turning the device round.
  for (const [name, o] of [['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['phone on its side', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }], ['laptop', { viewport: { width: 1366, height: 700 } }]]) {
    const { page } = await open({ hash: '#kids', wait: false, ...o });
    await page.waitForSelector('#dlgKids[open] .kcard');
    const res = [];
    for (const n of name === 'laptop' ? [12, 48] : [12, 24]) {
      const prev = await recId(page);
      if (!(await page.$('#dlgKids[open]'))) { await page.click('#kPics'); await page.waitForSelector('#dlgKids[open] .kcard'); }
      await page.click(`.kcount[data-n="${n}"]`); await page.click('.kcard[data-id="balloons-2"]'); await ready(page, prev);
      const t = await tidy(page); res.push(`${n}: ${Math.round(t.min)} px`); if (t.off || t.over) res.push('BAD ' + JSON.stringify(t));
    }
    if (name !== 'laptop') { await page.click('#kPics'); await page.waitForSelector('#dlgKids[open] .kcard'); check(`${name}: no 48 pieces on a small screen`, !(await page.isVisible('.kcount[data-n="48"]'))); await page.click('#kidsBack'); }
    check(`${name}: all pieces on screen and apart`, !res.some(r => /BAD/.test(r)), res.join(', '));
    if (name === 'phone') {
      const min = (await tidy(page)).min;
      await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(300);
      const t = await tidy(page); check('turning the phone lays the pieces out again', !t.off && !t.over && t.min > min * 0.6, `${Math.round(min)} px, then ${Math.round(t.min)} px`);
      const id = await recId(page); await page.reload(); await ready(page);
      check('a reload stays in Kids mode with the same puzzle', await recId(page) === id && await G(page, () => document.body.classList.contains('kids')));
    }
  }
}
async function many() {
  // The layout for children over many random cuts: no piece may touch another or the frame, whatever the shapes.
  const { page } = await open();
  const r = await page.evaluate(() => {
    const w = window.__piecework, P = w.Game.pz.constructor, out = { n: 0, touch: 0, loose: 9 };
    for (const cut of ['classic', 'organic', 'mixed']) for (const [cols, rows] of [[3, 2], [4, 3], [6, 4], [8, 6]]) for (let seed = 1; seed <= 25; seed++) {
      const W = 1200, H = 800, geo = w.buildCut({ cut, W, H, cols, rows, seed: seed * 7919, tab: 0.1, irregular: 0.5 }), z = new P({ W, H, cols, rows, cut, rotation: 'none', frame: true }, geo), rng = w.makeRng(seed);
      z.scatter(rng); z.besideFrame(rng, [0.46, 1.33, 2.1][seed % 3]);
      const bx = z.singles().map(g => { const b = [1e9, 1e9, -1e9, -1e9]; for (const q of w.loopPolyline(z.pieces[g.pieces[0]].loop, z.edges, 10)) { const [x, y] = z.w(g, q[0], q[1]); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; });
      out.n++; const all = [...bx, [0, 0, W, H]]; let bad = bx.length !== cols * rows;
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (all[i][0] < all[j][2] && all[i][2] > all[j][0] && all[i][1] < all[j][3] && all[i][3] > all[j][1]) bad = true;
      if (bad) out.touch++;
    }
    return out;
  });
  check('in 300 random cuts no loose piece touches another or the frame', r.n === 300 && r.touch === 0, JSON.stringify(r));
}
async function under() {
  // A message lying over the table must not swallow the press on the piece underneath it.
  const { page } = await open();
  await start(page, { id: 'village-1' });
  await page.evaluate(() => { const w = window.__piecework, z = w.Game.pz, g = z.groupOf(3), [x, y] = [(640 - w.R.cam.ox) / w.R.cam.z, (85 - w.R.cam.oy) / w.R.cam.z]; z.placeAt(g, x, y); z.bringToTop(g); w.UI.toast('A message that lies right across the piece underneath it, for a good while.', 9000); });
  const a = await piece(page, 3);
  check('(a message covers the piece)', await page.evaluate(([x, y]) => { const r = document.querySelector('.toast').getBoundingClientRect(); return x > r.left && x < r.right && y > r.top && y < r.bottom; }, [a.x, a.y]));
  await drag(page, [a.x, a.y], [a.x - 60, a.y + 300]);
  const b = await piece(page, 3); check('a piece under a message can still be picked up', Math.abs(b.y - a.y - 300) < 40, `${Math.round(b.y - a.y)} px`);
}
async function mouse() {
  const { page } = await open({ hash: '#kids', wait: false });
  await page.waitForSelector('#dlgKids[open] .kcard'); await page.click('.kcard[data-id="koi-1"]'); await ready(page);
  let a = await piece(page, 5), h = await home(page, 5);
  await drag(page, [a.x, a.y], [h[0] + 12, h[1] + 9]); check('mouse: dragging works', (await piece(page, 5)).home);
  a = await piece(page, 6); h = await home(page, 6);
  await page.mouse.click(a.x, a.y); await page.mouse.move(h[0], h[1], { steps: 5 }); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(150);
  check('mouse: click, then click the place, works too', (await piece(page, 6)).home);
}
await Promise.all([firstVisit(), tablet(), shapes(), mouse(), under(), many()]);
await end();
