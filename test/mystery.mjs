// test/mystery.mjs: mystery puzzles. The picture must stay a secret everywhere until the last piece is in: on the
// table, in every text, tooltip and file name, in the saved puzzles, the gallery, after a reload and on another
// device. Also the clues, showing the picture after all, and the finish.
//
// How to run it: start the local server (node test/serve.mjs), then  node test/mystery.mjs  in another terminal.
import fs from 'fs';
import { makeSuite, ready, recId, start } from './helpers.mjs';
const { check, open, end } = await makeSuite();
const G = (page, fn, a) => page.evaluate(fn, a);

// Everything on the page that could tell: does the picture's name, id or family appear in any text, attribute or
// field, and is there any image element of it? (`but` = ids of elements that may, such as the gallery.)
const leaks = (page, but = []) => G(page, but => {
  const w = window.__piecework, src = w.Game.rec.source, it = [...w.photos(), ...w.drawn()].find(x => x.id === src.id), out = [];
  const skip = n => but.some(id => n.closest('#' + id)) || n.closest('script, style');
  for (const n of document.querySelectorAll('body *')) {
    if (skip(n)) continue;
    const texts = [...n.childNodes].filter(c => c.nodeType === 3).map(c => c.data).concat([...n.attributes].map(a => a.value), typeof n.value === 'string' ? n.value : '');
    for (const t of texts) if (t.toLowerCase().includes(it.name.toLowerCase()) || t.includes(src.id)) out.push(`${n.tagName}#${n.id}.${n.className}: ${t.slice(0, 80)}`);
  }
  if (document.title.includes(it.name)) out.push('title');
  return out;
}, but);
// How strongly the middle of the empty frame resembles the picture: with the frame picture on, colours differ from
// place to place; on the bare table they hardly do.
const frameSpread = page => G(page, async () => {
  const { Game, R } = window.__piecework, pz = Game.pz;
  for (const g of pz.groups.values()) pz.setT(g, pz.W * 3 + g.id, pz.H * 3, 0); // (all pieces far away)
  R.cacheOK = false; window.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 300));
  const c = document.getElementById('table'), g = c.getContext('2d'), v = [];
  for (let i = 1; i < 10; i++) for (let j = 1; j < 8; j++) { const x = (pz.W * i / 10 * R.cam.z + R.cam.ox) * R.dpr, y = (pz.H * j / 8 * R.cam.z + R.cam.oy) * R.dpr; if (x > 0 && y > 0 && x < c.width && y < c.height) { const d = g.getImageData(x, y, 1, 1).data; v.push(d[0] + d[1] + d[2]); } }
  const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
});
const fromMenu = async page => { const prev = await recId(page); await page.click('#menuBtn'); await page.click('[data-act=mystery]'); await ready(page, prev); };

async function secret() {
  const { page } = await open();
  await start(page, { id: 'koi-1', rotation: 'none', grid: [6, 4] });
  const seen0 = await G(page, () => Object.keys(window.__piecework.Played.seen).length);
  // Anything said while it is being made counts too.
  await G(page, () => { window.__said = []; new MutationObserver(ms => { for (const m of ms) window.__said.push(m.target.textContent || ''); }).observe(document.getElementById('chrome'), { subtree: true, childList: true, characterData: true }); });
  await fromMenu(page);
  const r = await G(page, () => { const w = window.__piecework, r = w.Game.rec, it = [...w.photos(), ...w.drawn()].find(x => x.id === r.source.id); return { name: r.name, mystery: r.mystery, id: r.source.id, real: it.name, fam: it.family.name, N: r.params.N, rot: r.params.rotation }; });
  check('Menu, Mystery puzzle: starts one, like Next puzzle would', r.mystery === true && r.name === 'Mystery puzzle' && r.id !== 'koi-1' && r.rot === 'none' && Math.abs(r.N - 24) <= 8, JSON.stringify(r));
  check('nothing said while cutting it names the picture', !(await G(page, real => window.__said.some(t => t.includes(real)), r.real)) && /secret/.test(await page.textContent('#toasts')), (await page.textContent('#toasts')).slice(0, 160));
  check('nothing on the page names it', !(await leaks(page)).length, (await leaks(page)).join(' | '));
  check('it will not be offered again', await G(page, id => Object.keys(window.__piecework.Played.seen).some(k => k.endsWith(':' + id)), r.id) && await G(page, () => Object.keys(window.__piecework.Played.seen).length) === seen0 + 1);

  // The picture button: a card with clues instead of the picture.
  await page.keyboard.press('p');
  check('the picture button shows a card instead of the picture', await page.isVisible('#boxSecret') && !(await page.isVisible('#boxCanvas')) && await G(page, () => document.getElementById('boxCanvas').width) === 1);
  await page.click('#secretClue'); const c1 = await page.textContent('#secretText');
  check('the first clue is the kind of picture, no more', c1.includes(r.fam) && !c1.includes(r.real), c1);
  await page.waitForTimeout(1100); await page.reload(); await ready(page); await page.keyboard.press('p');
  check('after a reload it is still a secret, and the clue is remembered', (await page.textContent('#secretText')) === c1 && !(await leaks(page)).length && await page.textContent('#hudName') === 'Mystery puzzle');

  // The picture in the frame.
  await page.keyboard.press('g');
  check('nor can it be shown in the frame', /mystery/i.test(await page.textContent('#toasts')) && await G(page, () => JSON.parse(localStorage.getItem('piecework:settings:v1') || '{}').ghost || 0) === 0);

  // Saved puzzles, and the file name of an export.
  await G(page, async () => { const w = window.__piecework; await w.Tools.finish(3); w.Game.userActed(); await w.Game.save(); });
  await page.keyboard.press('o'); await page.waitForSelector('.sess-item.current');
  const row = await G(page, () => { const n = document.querySelector('.sess-item.current'); return { text: n.textContent, pics: n.querySelectorAll('.th img, .th canvas').length, q: !!n.querySelector('.th .q') }; });
  check('Saved puzzles shows a question mark and no picture', row.q && !row.pics && /Mystery puzzle/.test(row.text) && !(await leaks(page)).length, JSON.stringify(row).slice(0, 160));
  const [d] = await Promise.all([page.waitForEvent('download'), G(page, () => [...document.querySelectorAll('.sess-item.current .btn')].find(b => /Export/.test(b.textContent)).click())]);
  const file = JSON.parse(fs.readFileSync(await d.path(), 'utf8'));
  check('an export is called a mystery and stays one', d.suggestedFilename() === 'piecework-mystery-puzzle.json' && file.record.mystery === true, d.suggestedFilename());
  await page.keyboard.press('Escape');

  // The gallery must not mark that very picture.
  const inGallery = async () => { await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); if (await G(page, () => document.getElementById('srcTabSamples').getAttribute('aria-selected') === 'true') === (await G(page, () => window.__piecework.Game.rec.source.kind) === 'photo')) await G(page, () => document.getElementById(window.__piecework.Game.rec.source.kind === 'photo' ? 'srcTabPhotos' : 'srcTabSamples').click()); await page.waitForTimeout(300);
    const at = async () => G(page, id => { const b = document.querySelector(`#gallery .box[data-id="${id}"]`); return b ? { there: true, badge: !!b.querySelector('.pbadge') } : { there: false }; }, r.id);
    const plain = await at(); await page.click('#galFresh'); await page.waitForTimeout(200); const fresh = await at(); await page.click('#galFresh'); return { plain, fresh }; };
  const g1 = await inGallery();
  check('the gallery does not mark it as started or played', g1.plain.there && !g1.plain.badge && g1.fresh.there, JSON.stringify(g1));
  // Picking it there by chance starts it without a word about the mystery.
  await G(page, id => window.__piecework.Game.rec && document.querySelector(`#gallery .box[data-id="${id}"]`).click(), r.id); await page.waitForFunction(() => !document.getElementById('startBtn').disabled); const myst = await recId(page);
  await page.click('#startBtn'); await page.waitForTimeout(300);
  check('picking the same picture by chance does not ask about it', !(await page.isVisible('#dlgConfirm'))); await ready(page, myst);
  await G(page, async id => { const w = window.__piecework; await w.Game.openHere(await w.Store.get(id)); }, myst); await page.waitForFunction(id => window.__piecework.Game.rec.id === id && document.getElementById('busy').hidden, myst);

  // Solved: now it tells.
  await G(page, () => window.__piecework.Tools.finish('all')); await page.waitForSelector('#done:not([hidden])', { timeout: 15000 });
  const done = await page.textContent('#done');
  check('the last piece reveals the picture, its name and whose it is', /Mystery solved/.test(done) && done.includes(r.real) && await page.textContent('#hudName') === r.real && await G(page, () => !window.__piecework.Game.rec.mystery) && (await G(page, () => window.__piecework.Game.rec.source.kind) !== 'photo' || await page.isVisible('#doneCredit')), done.replace(/\s+/g, ' ').slice(0, 200));
  await page.waitForTimeout(1100);
  check('and the box top shows it', await page.isVisible('#boxCanvas') && !(await page.isVisible('#boxSecret')) && await G(page, () => document.getElementById('boxCanvas').width) > 50);
  await page.click('#doneNext'); await ready(page, myst);
  check('Next mystery starts another one', await G(page, () => window.__piecework.Game.rec.mystery === true) && await G(page, () => window.__piecework.Game.rec.source.id) !== r.id);
}
async function chosen() {
  // From the New puzzle dialog, with the options and the filter chosen there.
  const { page } = await open();
  await start(page, { id: 'koi-1' }); const prev = await recId(page);
  await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.click('#srcTabPhotos');
  await G(page, () => { [...document.querySelectorAll('#famChips button')].find(b => /Birds/.test(b.textContent)).click(); });
  await G(page, () => { const w = [...document.querySelectorAll('#cutChips .cut')].find(b => b.dataset.cut === 'hex'); w.click(); [...document.querySelectorAll('#rotSeg button')][0].click(); });
  const shown = await G(page, () => document.querySelector('#gallery .box[aria-pressed="true"]')?.dataset.id);
  await page.click('#mystery'); await ready(page, prev);
  const r = await G(page, () => { const w = window.__piecework, r = w.Game.rec; return { mystery: r.mystery, id: r.source.id, fam: w.photos().find(p => p.id === r.source.id)?.family.id, cut: r.params.cut, rot: r.params.rotation }; });
  check('New puzzle, Mystery: one of the pictures shown there, with the options chosen', r.mystery && r.fam === 'birds' && r.cut === 'hex' && r.rot === 'none' && r.id !== shown, JSON.stringify(r));
  check('and nothing on the page names it', !(await leaks(page, ['dlgNew'])).length, (await leaks(page, ['dlgNew'])).join(' | '));
  await fromMenu(page); check('a second one is told apart by a number', await page.textContent('#hudName') === 'Mystery puzzle 2');
  // The strongest frame picture there is, set in Settings: still nothing. On an ordinary puzzle it shows.
  await G(page, () => { const w = window.__piecework; document.getElementById('dlgSettings').open || w.Game; }); await page.click('#menuBtn'); await page.click('[data-act=settings]');
  await G(page, () => { const i = document.getElementById('set-ghost'); i.value = '0.7'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await page.keyboard.press('Escape');
  const id = await recId(page), hid = await frameSpread(page);
  await page.keyboard.press('p'); await page.click('#secretShow'); await page.waitForSelector('#dlgConfirm[open]'); await page.click('#cfNo'); await page.waitForTimeout(150);
  check('showing the picture asks first', await G(page, () => window.__piecework.Game.rec.mystery === true));
  await page.click('#secretShow'); await page.waitForSelector('#dlgConfirm[open]'); await page.click('#cfYes'); await page.waitForTimeout(400);
  const now = await G(page, () => ({ name: window.__piecework.Game.rec.name, mystery: window.__piecework.Game.rec.mystery })), vis = await frameSpread(page);
  check('then it goes on as an ordinary puzzle with its own name', !/Mystery/.test(now.name) && !now.mystery && await recId(page) === id && await page.isVisible('#boxCanvas'), JSON.stringify(now));
  check('the frame showed nothing of the picture before, and does now', hid < 12 && vis > hid * 2.5, `variation ${hid.toFixed(1)}, then ${vis.toFixed(1)}`);
  await G(page, () => window.__piecework.Tools.finish('all')); await page.waitForSelector('#done:not([hidden])', { timeout: 20000 });
  check('and finishes as one', /^Finished/.test(await page.textContent('#doneTitle')) && await page.textContent('#doneNextText') === 'Next puzzle');
}
async function odd() {
  // Files: a mystery with the player's own picture makes no sense, and damaged marks are dropped.
  const { page } = await open(); await start(page, { id: 'koi-1' });
  const r = await G(page, async () => { const w = window.__piecework, base = JSON.parse(JSON.stringify(w.Game.rec)), out = {};
    const put = async x => { const r = await w.Game.importRecord({ record: { ...base, ...x } }); return [r.mystery, r.clues]; };
    out.good = await put({ mystery: true, clues: 1 }); out.odd = await put({ mystery: 'yes', clues: 'x' }); out.none = await put({ clues: 2 }); return out; });
  check('marks from a file are checked', JSON.stringify(r) === '{"good":[true,1],"odd":[true,null],"none":[null,null]}', JSON.stringify(r));
  // On a phone the card and the finish fit.
  const { page: ph } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await start(ph, { id: 'koi-1', grid: [4, 3] }); await fromMenu(ph); await ph.click('#tBox');
  const box = await G(ph, () => { const b = document.getElementById('boxtop').getBoundingClientRect(), k = [...document.querySelectorAll('#boxSecret button')].map(x => x.getBoundingClientRect()); return { ok: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, tall: Math.min(...k.map(r => r.height)), cut: k.some(r => r.right > b.right || r.bottom > b.bottom) }; });
  check('phone: the card fits', box.ok && !box.cut && box.tall >= 30, JSON.stringify(box));
}
await Promise.all([secret(), chosen(), odd()]);
await end();
