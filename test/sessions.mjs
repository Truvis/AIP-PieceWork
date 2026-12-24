// test/sessions.mjs: every puzzle is its own session. Several at once, going on with a picture already
// begun, the same puzzle in two tabs, a sleeping tab, the list's filter, and backing up and restoring.
//
// How to run it: start the local server (node test/serve.mjs), then  node test/sessions.mjs  in another terminal.
import fs from 'fs';
import { makeSuite, ready, recId, start, piece } from './helpers.mjs';
const { check, open, watch, end } = await makeSuite();
const G = (page, fn, a) => page.evaluate(fn, a);
const place = (page, n) => G(page, async n => { await window.__piecework.Tools.finish(n); await window.__piecework.Game.save(); }, n);
const placed = page => G(page, () => window.__piecework.Game.pz.progress().placed);

async function several() {
  const { page } = await open({ acceptDownloads: true });
  // Three puzzles, two of them from the same picture, each with its own progress, trays and cut.
  await start(page, { id: 'koi-1', cut: 'classic', seed: 1 }); await place(page, 5);
  await G(page, () => window.__piecework.Trays.put([window.__piecework.Game.pz.singles()[0]], 2));
  await G(page, () => window.__piecework.Game.flush()); const a = await recId(page), an = await placed(page);
  await start(page, { id: 'koi-1', cut: 'mixed', seed: 2 }); await place(page, 9); const b = await recId(page), bn = await placed(page);
  await start(page, { id: 'reef-1' }); await place(page, 'all'); await page.waitForSelector('#done:not([hidden])'); await G(page, () => window.__piecework.Game.save());
  const c = await recId(page);
  await G(page, id => window.__piecework.Game.openHere(window.__piecework.Store.index.get(id)), a); await ready(page, c);
  const aNow = await G(page, () => { const z = window.__piecework.Game.pz; return { n: z.progress().placed, tray: z.inTray(2).length, cut: z.p.cut }; });
  await G(page, id => window.__piecework.Game.openHere(window.__piecework.Store.index.get(id)), b); await ready(page, a);
  const bNow = await G(page, () => { const z = window.__piecework.Game.pz; return { n: z.progress().placed, tray: z.inTray(2).length, cut: z.p.cut }; });
  check('two puzzles from the same picture keep separate progress, trays and cuts', aNow.n === an && aNow.tray === 1 && aNow.cut === 'classic' && bNow.n === bn && bNow.tray === 0 && bNow.cut === 'mixed', JSON.stringify([aNow, bNow]));

  // The list and its filter.
  await page.keyboard.press('o'); await page.waitForSelector('#dlgSessions[open] .sess-item');
  const count = () => page.$$eval('.sess-item', x => x.length);
  const views = await page.$$eval('#sessView button', x => x.map(y => y.textContent).join('|'));
  await page.click('[data-view=done]'); const nd = await count(); await page.click('[data-view=open]'); const no = await count(); await page.click('[data-view=all]');
  check('the list tells in progress from finished', views === 'All 4|In progress 3|Finished 1' && nd === 1 && no === 3, views);
  check('it says how many pieces are in trays', /1 in trays/.test(await page.textContent('#sessList')));

  // Backup: everything in one file; restored into an empty browser it is all there.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sessBackup')]);
  const file = 'test/out/backup.json'; await dl.saveAs(file);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('Back up all writes every puzzle to one file', data.format === 'piecework-backup' && data.items.length === 4 && /^piecework-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  const { page: q } = await open();
  await q.keyboard.press('o'); await q.setInputFiles('#importIn', file); await q.waitForFunction(() => document.querySelectorAll('.sess-item').length === 5);
  await q.setInputFiles('#importIn', file); await q.waitForTimeout(500);
  check('restoring twice makes no copies', await q.$$eval('.sess-item', x => x.length) === 5, await q.textContent('#toasts'));
  await G(q, id => window.__piecework.Game.openHere(window.__piecework.Store.index.get(id)), b); await ready(q, await G(q, () => 'none'));
  await q.waitForFunction(id => window.__piecework.Game.rec.id === id, b);
  check('a restored puzzle opens with its progress', await placed(q) === bn);
  check('and its picture still counts as played', await G(q, () => { const w = window.__piecework; return w.Played.isDone(w.drawn().find(d => d.id === 'reef-1')); }));

  // A file from elsewhere is checked: nothing in it may load from another server or break the list.
  const evil = { format: 'piecework-backup', version: 1, seen: { __proto__: { x: 1 }, 'photo:../../x': { n: 1 }, 'photo:lioness': { n: 'x', at: -5 } }, items: [null, { record: 5 }, { record: { ...data.items[0].record, id: '../evil', name: '<img src=x onerror=alert(1)>', thumb: 'https://example.com/track.png', kids: 'yes' } }, { record: { ...data.items[1].record, id: 's_huge1', params: { ...data.items[1].record.params, cols: 1e9 } } }] };
  fs.writeFileSync('test/out/evil.json', JSON.stringify(evil));
  const asked = []; q.on('request', r => { if (!r.url().startsWith('http://127.0.0.1') && !/^(data|blob):/.test(r.url())) asked.push(r.url()); });
  if (!(await q.$('#dlgSessions[open]'))) await q.keyboard.press('o');
  await q.setInputFiles('#importIn', 'test/out/evil.json'); await q.waitForTimeout(600);
  const got = await G(q, () => { const w = window.__piecework, r = w.Store.list().find(r => /onerror/.test(r.name)); return { id: r && r.id, thumb: r && r.thumb, kids: r && r.kids, seen: Object.keys(w.Played.seen).filter(k => /\.\./.test(k)).length, img: !!document.querySelector('#sessList img[src="x"]') }; });
  check('a hostile backup is cleaned: safe id, no outside picture, no markup', /^s_[a-z0-9]+$/.test(got.id || '') && !got.thumb && got.seen === 0 && !got.img && !asked.length, JSON.stringify(got));
}

async function goOn() {
  const { page } = await open();
  await start(page, { kind: 'photo', id: 'toucan' }); await place(page, 6); const a = await recId(page);
  await start(page, { id: 'reef-1' }); const other = await recId(page);
  const ask = async () => { await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await G(page, () => { const d = window.__piecework.NewDlg; d.setSrc('photos'); d.select('toucan', true); }); await page.waitForFunction(() => { const n = window.__piecework.NewDlg; return n.photo && n.photo.id === 'toucan' && n.photo.img; }); await page.click('#startBtn'); await page.waitForSelector('#dlgConfirm[open]'); };
  await ask();
  check('choosing a picture already begun offers to go on with it', /25%|2\d%|1\d%/.test(await page.textContent('#cfText')) && await page.textContent('#cfYes') === 'Go on with it', await page.textContent('#cfText'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('Escape changes nothing', await page.$('#dlgNew[open]') !== null && await recId(page) === other);
  await page.click('#startBtn'); await page.waitForSelector('#dlgConfirm[open]'); await page.click('#cfYes'); await ready(page, other);
  check('Go on with it opens the puzzle already begun', await recId(page) === a);
  await start(page, { id: 'reef-1' }); const o2 = await recId(page);
  await ask(); await page.click('#cfNo'); await ready(page, o2);
  check('Cut a new one starts another session and keeps the first', await recId(page) !== a && await G(page, id => window.__piecework.Store.index.has(id), a));
}

async function tabs() {
  // Two tabs of one browser.
  const { ctx, page: one } = await open();
  await start(one, { id: 'balloons-2' }); await place(one, 4); const a = await recId(one);
  const two = watch(await ctx.newPage()); await two.goto(one.url());
  await two.waitForFunction(() => window.__piecework && (window.__piecework.Game.pz || document.querySelector('dialog[open]')) && document.getElementById('busy').hidden);
  const b = await recId(two);
  check('a second tab does not open the puzzle of the first one', b !== a, `${a} / ${b}`);
  if (await two.$('#dlgNew[open]')) await two.keyboard.press('Escape');
  await start(two, { id: 'planets-1' }); await place(two, 3); const b2 = await recId(two);
  await one.reload(); await ready(one); await two.reload(); await ready(two);
  check('each tab comes back to its own puzzle after a reload', await recId(one) === a && await recId(two) === b2);
  // Take the first tab's puzzle over; it saves first, then lets go.
  await G(one, () => window.__piecework.Tools.finish(3));
  const n = await placed(one);
  await two.keyboard.press('o'); await two.click(`.sess-item:has(h3:text-is("${await G(one, () => window.__piecework.Game.rec.name)}")) .btn.primary`); await ready(two, b2);
  check('opening it here brings along even the unsaved last moves', await recId(two) === a && await placed(two) === n, `${await placed(two)} of ${n} placed`);
  check('the other tab says so and covers its table', await one.isVisible('#away'));
  await place(two, 5); const n2 = await placed(two);
  await G(one, async () => { const w = window.__piecework; w.Game.changed(0); await w.Game.save(); await w.Game.flush(); });
  const disk = await G(two, id => window.__piecework.Store.fresh(id).then(r => r.state.g.length), a);
  check('the tab that let go can no longer overwrite the progress', disk === await G(two, () => window.__piecework.Game.pz.groups.size));
  await one.click('#awayBack'); await one.waitForSelector('#away', { state: 'hidden' }); await one.waitForFunction(() => document.getElementById('busy').hidden);
  check('Play here instead brings it back with everything', await placed(one) === n2 && await two.isVisible('#away'));
  // A tab that slept through all this (no messages) notices when it wakes, and does not save its old copy.
  await two.click('#awayBack'); await two.waitForSelector('#away', { state: 'hidden' }); await two.waitForFunction(() => document.getElementById('busy').hidden);
  await G(one, () => { const w = window.__piecework; w.Game.away = false; document.getElementById('away').hidden = true; w.Tabs.ch.close(); w.Tabs.ch = null; });
  await place(two, 4); const n3 = await placed(two);
  await G(one, () => window.__piecework.Game.flush());
  check('an idle sleeping tab writes nothing', await G(two, id => window.__piecework.Store.fresh(id).then(r => r.state.g.length), a) === await G(two, () => window.__piecework.Game.pz.groups.size));
  await G(one, () => window.__piecework.Game.wake()); await one.waitForFunction(() => document.getElementById('busy').hidden); await one.waitForTimeout(200);
  check('and picks up the newer progress when it wakes', await placed(one) === n3, `${await placed(one)} / ${n3}`);
}
async function plain() {
  // Without BroadcastChannel (an old browser) everything still works in one tab, reload included.
  const { page } = await open({ init: () => { delete window.BroadcastChannel; } });
  await start(page, { id: 'glass-4' }); await place(page, 4); const id = await recId(page), n = await placed(page);
  await page.reload(); await ready(page);
  check('works without BroadcastChannel', await recId(page) === id && await placed(page) === n);
  const q = await piece(page, 0); check('and the table is live', Number.isFinite(q.x));
}
await Promise.all([several(), goOn(), tabs(), plain()]);
await end();
