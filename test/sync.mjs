// test/sync.mjs: saved puzzles on the game's own server (the Docker edition): two devices sharing them, playing
// at the same time, deleting, being offline, uploaded pictures, damaged and hostile data, and that a copy of
// the game without a server never looks for one.
//
// How to run it:  node test/sync.mjs     It brings its own small stand-in for the container's file store.
//                 PIECEWORK_SYNC_URL=http://127.0.0.1:8080/ node test/sync.mjs   tests a running container
//                 instead (test/container.mjs does that; everything saved there is mixed with test puzzles).
import http from 'http';
import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'async_hooks';
import { fileURLToPath } from 'url';
import { makeSuite, ready, recId, start } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
// The stand-in: serves the repository with the page marked as in the image, and answers /sync/ like nginx.
const store = new Map(), stray = [], writes = []; // writes = [path, content] of every save, in order
let hold = null; // set by a test that wants to decide when a save arrives: (path, go) => …
function serve() {
  const srv = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p.startsWith('/sync/')) {
      if (q.headers['x-piecework'] !== '1') { r.writeHead(403).end(); return; }
      if (p === '/sync/puzzles/') { r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify([...store.keys()].filter(k => k.startsWith('/sync/puzzles/')).map(k => ({ name: k.slice(14), type: 'file' })))); return; }
      if (!/^\/sync\/(puzzles\/s_[a-z0-9]{4,40}\.\d{1,9}\.[a-z0-9]{6,12}\.[a-z0-9]{1,12}\.(json|gone)|pictures\/img_[a-z0-9_]{4,60})$/.test(p)) { stray.push(p); r.writeHead(404).end(); return; }
      if (q.method === 'PUT') {
        const b = []; q.on('data', c => b.push(c));
        // The same content once more is fine: devices that split off a copy at the same moment write the same file.
        const go = () => { const body = Buffer.concat(b); if (store.has(p) && !store.get(p).equals(body)) stray.push('overwritten: ' + p); writes.push([p, body]); store.set(p, body); r.writeHead(201).end(); };
        q.on('end', () => (hold ? hold(p, go) : go())); return;
      }
      if (!store.has(p)) { r.writeHead(404).end(); return; }
      if (q.method === 'DELETE') { store.delete(p); r.writeHead(204).end(); return; }
      r.writeHead(200).end(store.get(p)); return;
    }
    const f = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
    if (p === '/index.html') r.writeHead(200, { 'content-type': 'text/html' }).end(fs.readFileSync(f));
    else if (p === '/') r.writeHead(200, { 'content-type': 'text/html' }).end(fs.readFileSync(f, 'utf8').replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="piecework-sync" content="sync/">'));
    else r.writeHead(200, { 'content-type': 'image/jpeg' }).end(fs.readFileSync(f));
  });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}/`, srv })));
}
const real = process.env.PIECEWORK_SYNC_URL, here = real ? null : await serve(), url = real || here.url;
const { check, open, end } = await makeSuite();

// A device = a browser with storage of its own. Rounds run when the test asks for them. A part's devices are
// closed when the part is done: they would go on syncing, and slow down the others more and more.
const partOf = new AsyncLocalStorage();
const device = async (o = {}) => { const d = await open({ url, ...o }); partOf.getStore()?.push(d.ctx); d.page.round = () => d.page.evaluate(() => window.__piecework.Sync.round()); return d; };
const G = (page, fn, a) => page.evaluate(fn, a);
const play = async (page, n) => { await G(page, async n => { const w = window.__piecework; await w.Tools.finish(n); w.Game.userActed(); await w.Game.save(); }, n); };
const placed = page => G(page, () => window.__piecework.Game.pz.progress().placed);
const all = page => G(page, () => window.__piecework.Store.refresh().then(l => l.map(r => ({ id: r.id, name: r.name, p: Math.round((r.progress || 0) * 100) }))));
const openRec = async (page, id) => { const prev = await recId(page); await G(page, async id => { const w = window.__piecework; await w.Game.openHere(await w.Store.get(id)); }, id); if (prev !== id) await ready(page, prev); };
// The files the server has for one puzzle (through a page, so it works with the container too).
const files = (page, id) => G(page, id => window.__piecework.Sync.list().then(m => (m.get(id) ? m.get(id).files.map(f => f.name) : [])), id);

// From here on these devices talk to the server only when told to. The game also does so by itself, a few seconds
// after a move, and on a slow computer that can get in between two steps of a test.
const byHand = async (...pages) => { for (const p of pages) { await G(p, () => { const S = window.__piecework.Sync; clearTimeout(S.timer); S.soon = () => {}; S.byHand = S.round; S.round = () => Promise.resolve(true); }); p.round = () => G(p, () => window.__piecework.Sync.byHand()); } };
// What a page does when it is closed: send its state off without looking. Resolves when it has arrived.
const blind = page => G(page, () => { const S = window.__piecework.Sync; S.last(); return S.sending; });

async function handOver() {
  const { page: pc } = await device(), { page: tab } = await device({ viewport: { width: 1024, height: 768 } });
  // (a container may hold puzzles from before)
  const kois = async p => (await all(p)).filter(r => /^Koi Garden/.test(r.name)).length, had = await kois(pc);
  await start(pc, { id: 'koi-1', rotation: 'quarter', cut: 'mixed' }); await play(pc, 6);
  await G(pc, () => { const w = window.__piecework, z = w.Game.pz; w.Trays.put(z.singles().slice(0, 3), 2); z.trayList[1].name = 'Fish'; return w.Game.save(); });
  await pc.round(); const id = await recId(pc), n = await placed(pc);
  check('a puzzle played on one device shows up on another', (await all(tab)).some(r => r.id === id));
  await openRec(tab, id);
  const t = await G(tab, () => { const z = window.__piecework.Game.pz; return { n: z.progress().placed, tray: z.inTray(2).length, name: z.trayList[1].name, cut: z.p.cut }; });
  check('with its pieces, trays and cut', t.n === n && t.tray === 3 && t.name === 'Fish' && t.cut === 'mixed', JSON.stringify(t));
  await play(tab, 5); await tab.round(); const n2 = await placed(tab);
  await G(pc, () => { window.__cam = JSON.stringify(window.__piecework.R.cam); window.__sprites = window.__piecework.R.sprites; }); await pc.round();
  check('and what is played there appears on the first device, on the open table', await placed(pc) === n2 && n2 > n, `${n} then ${n2}`);
  check('without cutting it again or moving the view', await G(pc, () => window.__sprites === window.__piecework.R.sprites && window.__cam === JSON.stringify(window.__piecework.R.cam)));
  for (let i = 0; i < 4; i++) { const p = i % 2 ? tab : pc; await play(p, 1); await p.round(); await (i % 2 ? pc : tab).round(); }
  check('taking turns makes no copies, and only the newest version stays on the server', await kois(pc) === had + 1 && (await files(pc, id)).length === 1, (await files(pc, id)).join(' '));
  // Finished there, finished here.
  await G(tab, () => window.__piecework.Tools.finish('all')); await tab.waitForSelector('#done:not([hidden])'); await G(tab, () => window.__piecework.Game.save()); await tab.round(); await pc.round();
  check('a puzzle finished there is finished here', await G(pc, () => window.__piecework.Game.pz.complete) && await pc.isVisible('#done'));
  check('and its picture counts as played on both', await G(pc, () => { const w = window.__piecework; return w.Played.has(w.drawn().find(d => d.id === 'koi-1')); }) && await G(tab, () => { const w = window.__piecework; return w.Played.isDone(w.drawn().find(d => d.id === 'koi-1')); }));
}
async function together() {
  // Both devices play the same puzzle at once, unaware of each other.
  const { page: a } = await device(), { page: b } = await device(); await byHand(a, b);
  // (only this part's own puzzles: the other parts put theirs on the same server meanwhile)
  const jewels = async p => (await all(p)).filter(r => /^Jewel Box/.test(r.name)).map(r => r.id).sort();
  await start(a, { id: 'glass-4', seed: 9 }); await play(a, 3); await a.round(); const id = await recId(a);
  await b.round(); await openRec(b, id);
  await play(a, 4); await play(b, 9); const na = await placed(a), nb = await placed(b);
  await Promise.all([a.round(), b.round()]); for (let i = 0; i < 3; i++) { await a.round(); await b.round(); }
  const la = await jewels(a), lb = await jewels(b);
  const mine = await G(a, base => window.__piecework.Store.list().filter(r => r.name.replace(/ \(\d+\)$/, '') === base).map(r => ({ name: r.name, id: r.id, n: r.state.g.length })), await G(a, id => window.__piecework.Store.index.get(id).name.replace(/ \(\d+\)$/, ''), id));
  check('two devices at once: both versions are kept, as two puzzles', mine.length === 2 && new Set(mine.map(m => m.n)).size === 2, JSON.stringify(mine));
  check('nobody loses a piece', [na, nb].every(n => mine.some(m => 24 - m.n + 1 === n || Math.abs(24 - m.n + 1 - n) <= 1)) && await placed(a) === na && await placed(b) === nb, `${na} and ${nb}; on the tables ${await placed(a)} and ${await placed(b)}`);
  check('both devices end up with the same list', JSON.stringify(la) === JSON.stringify(lb), `${la.length} / ${lb.length}`);
  // The blind send of a page being closed: siblings on the server, resolved by whoever comes next.
  await openRec(b, await recId(a)); await a.round(); await b.round();
  const same = await recId(a); await play(a, 2); await play(b, 3); const pa = await placed(a), pb = await placed(b);
  // (watched on the wire: by the time one could look, a round may have sorted it out already)
  const from = await G(a, () => window.__piecework.Game.rec.sync.base.split('.')[1]), sent = new Set();
  for (const p of [a, b]) p.on('request', r => { if (r.method() === 'PUT' && r.url().includes(`/${same}.`) && r.url().endsWith(`.${from}.json`)) sent.add(r.url()); });
  await blind(a); await blind(b);
  const { page: c } = await device(); await byHand(c); await c.round(); await c.round(); await Promise.all([a.round(), b.round()]); await a.round(); await b.round(); await a.round(); await b.round();
  const lists = await Promise.all([a, b, c].map(async p => JSON.stringify(await jewels(p))));
  check('two saves sent blindly at closing time end the same way', sent.size === 2 && new Set(lists).size === 1 && await placed(a) === pa && await placed(b) === pb && await recId(a) !== await recId(b), `${sent.size} sent from the same version; tables ${await placed(a)}/${pa}, ${await placed(b)}/${pb}`);
  // The device that lost had even moved on before it heard of it.
  await openRec(b, await recId(a)); await b.round(); await a.round();
  const count = async p => (await jewels(p)).length, had = await count(a);
  await play(a, 1); await play(b, 1); await blind(a); await blind(b);
  await c.round(); await c.round(); await play(a, 1); await play(b, 2); const qa = await placed(a), qb = await placed(b);
  for (let i = 0; i < 3; i++) { await a.round(); await b.round(); } await c.round();
  check('also when both had already played on: tables stay, and one clash makes one copy', await placed(a) === qa && await placed(b) === qb && await count(a) === had + 1 && await count(b) === had + 1 && await count(c) === had + 1, `tables ${await placed(a)}/${qa}, ${await placed(b)}/${qb}; ${had} then ${await count(c)} puzzles`);
  // Only looking around is no progress and makes no copy.
  const before = await count(a), ia = await recId(a); await openRec(b, ia); await b.round();
  await play(a, 1); await a.round(); await G(b, async () => { const w = window.__piecework; w.Game.dirty = true; w.Game.userActed(); await w.Game.save(); }); await b.round(); await a.round();
  check('panning about while another device plays makes no copy', await count(a) === before && await placed(b) === await placed(a));
}
async function sameMoment() {
  // Two devices find the same clash at the same moment and both split off the losing version: their saves are
  // held back here until both have arrived. (Needs the stand-in server.)
  if (real) return;
  const { page: a } = await device(), { page: b } = await device();
  await start(a, { id: 'mandala-3' }); const id = await recId(a), name = (await all(a)).find(r => r.id === id).name;
  await play(a, 4); await a.round(); await b.round(); await openRec(b, id); await b.round();
  await byHand(a, b); await a.round(); await b.round();
  // The versions made from the one both have now, by their tags; and whether a save is one of them split off.
  const base = await G(a, () => window.__piecework.Game.rec.sync.base.split('.')[1]), tagOf = p => p.split('.')[2];
  const rivals = () => [...store.keys()].filter(k => k.includes(`/${id}.`) && k.endsWith(`.${base}.json`)).map(tagOf);
  const split = p => p.endsWith(`.1.${tagOf(p)}.0.json`) && rivals().includes(tagOf(p));
  const waiting = [], free = () => waiting.splice(0).forEach(go => go()), from = writes.length;
  hold = (p, go) => { if (!split(p)) { go(); return; } waiting.push(go); if (waiting.length > 1) free(); else setTimeout(free, 6000); };
  await play(a, 2); await play(b, 3); const pa = await placed(a), pb = await placed(b);
  await blind(a); await blind(b); const tags = rivals();
  await Promise.all([a.round(), b.round()]); hold = null; free();
  const same = writes.slice(from).filter(([p]) => p.endsWith('.0.json') && tags.includes(tagOf(p)));
  check('two devices that split off a copy at the same moment write the same file with the same content', tags.length === 2 && same.length > 1 && same.every(w => w[0] === same[0][0] && w[1].equals(same[0][1])), `${tags.length} rivals, ${same.length} saves, ${new Set(same.map(w => w[0])).size} name, ${new Set(same.map(w => String(w[1]))).size} content`);
  for (let i = 0; i < 2; i++) { await a.round(); await b.round(); }
  const mine = async p => (await all(p)).filter(r => r.name.startsWith(name)).map(r => r.name).sort().join(', ');
  check('which makes one copy, and both tables stay as they were', await mine(a) === `${name}, ${name} (2)` && await mine(b) === await mine(a) && await placed(a) === pa && await placed(b) === pb, `${await mine(a)}; tables ${await placed(a)}/${pa}, ${await placed(b)}/${pb}`);
}
async function comeBack() {
  // The most ordinary thing: a move, close the page, go on with another device, come back. The page sent its last
  // save but was gone before the answer came, so it cannot know that the save arrived.
  for (const [pic, saves] of [['ridge-1', 1], ['snowvillage-8', 4]]) {
    const { page: pc } = await device({ ignore: /access control checks/ }), { page: tab } = await device();
    await start(pc, { id: pic }); await play(pc, 4); await pc.round(); await byHand(tab); await tab.round();
    const id = await recId(pc), name = (await all(pc)).find(r => r.id === id).name, had = (await files(tab, id)).join();
    await play(pc, 2); const left = await placed(pc);
    await G(pc, async () => { const S = window.__piecework.Sync; while (S.running) await S.running; S.mark = () => new Promise(() => {}); S.last(); });
    for (let i = 0; i < 100 && (await files(tab, id)).join() === had; i++) await tab.waitForTimeout(50);
    await pc.goto('about:blank');
    await tab.round(); await openRec(tab, id); const got = await placed(tab);
    for (let i = 0; i < saves; i++) { await play(tab, 1); await tab.round(); }
    await pc.goto(url); await ready(pc); await pc.round(); await tab.round(); await pc.round();
    const mine = async p => (await all(p)).filter(r => r.name.startsWith(name)).map(r => r.name).join(', ');
    check(`close the page, make ${saves} save(s) elsewhere, come back: one puzzle, no copy`, got === left && await mine(pc) === name && await mine(tab) === name && await placed(pc) === left + saves && await recId(pc) === id, `${left} pieces, then ${got}, now ${await placed(pc)}; ${await mine(pc)}`);
  }
}
async function hiccups() {
  // A server that is there but stumbles now and then: a list that breaks off (nginx does that when a file is
  // deleted at that moment), one cut in half, an error, and 'too many requests'. None of it may cost the round.
  const { page: a } = await device(), { ctx, page: b } = await device(); await byHand(b);
  await start(a, { id: 'planets-8' }); await play(a, 3); await a.round(); const id = await recId(a);
  const left = { list: ['abort', 'half', 500, 429, 429], file: [429, 429] }, met = [];
  await ctx.route('**/sync/**', r => {
    const what = left[r.request().url().endsWith('/puzzles/') ? 'list' : 'file'].shift(); if (!what) return r.continue();
    met.push(what); if (what === 'abort') return r.abort('connectionreset'); if (what === 'half') return r.fulfill({ contentType: 'application/json', body: '[ { "name":"s_abc' }); return r.fulfill({ status: what });
  });
  const ok = [await b.round(), await b.round()];
  check('a server that stumbles is asked again, and the round goes on', ok.every(Boolean) && met.length === 7 && (await all(b)).some(r => r.id === id), `${ok}; ${met}`);
}
async function mystery() {
  // A mystery puzzle stays one on the other devices, and is solved for all of them at once.
  const { page: pc } = await device(), { page: tab } = await device();
  const prev = await recId(pc); await G(pc, () => { const w = window.__piecework; w.Game.mystery({ N: 24, cut: 'classic', rotation: 'none', frame: true }, w.drawn().filter(d => /^(bauhaus|tartan)-1$/.test(d.id))); }); // (pictures no other part uses)
  await pc.waitForFunction(p => window.__piecework.Game.rec && window.__piecework.Game.rec.id !== p && window.__piecework.Game.rec.mystery && document.getElementById('busy').hidden, prev);
  await play(pc, 3); await pc.round(); await tab.round(); const id = await recId(pc);
  const real = await G(pc, () => { const w = window.__piecework, s = w.Game.rec.source; return [...w.photos(), ...w.drawn()].find(x => x.id === s.id).name; });
  await tab.keyboard.press('o'); await tab.waitForSelector('#dlgSessions[open] .sess-item'); await tab.waitForTimeout(300);
  const list = await G(tab, real => ({ named: document.getElementById('dlgSessions').textContent.includes(real), q: document.querySelectorAll('.sess-item .q').length }), real);
  await tab.keyboard.press('Escape'); await openRec(tab, id);
  const there = await G(tab, () => { const r = window.__piecework.Game.rec; return { name: document.getElementById('hudName').textContent, mystery: r.mystery }; });
  check('a mystery puzzle is one on the other device too', !list.named && list.q >= 1 && /^Mystery puzzle/.test(there.name) && there.mystery === true, JSON.stringify([list, there]));
  await G(tab, () => window.__piecework.Tools.finish('all')); await tab.waitForSelector('#done:not([hidden])', { timeout: 20000 }); await G(tab, () => window.__piecework.Game.save()); await tab.round(); await pc.round();
  const both = [await pc.textContent('#hudName'), await tab.textContent('#hudName')], mine = (await all(pc)).filter(r => r.id === id || r.name.startsWith(real));
  check('and solved there, it is revealed here', both.every(n => n === real) && mine.length === 1 && !(await G(pc, () => window.__piecework.Game.rec.mystery)), `${both}; ${mine.map(r => r.name)}`);
}
async function tooLate() {
  // A split-off copy is saved a second time, long after others have played on with it. (Needs the stand-in server.)
  if (real) return;
  const { page: a } = await device(), { page: b } = await device();
  await start(a, { id: 'aerial-9' }); const id = await recId(a), name = (await all(a)).find(r => r.id === id).name;
  await play(a, 4); await a.round(); await b.round(); await openRec(b, id); await byHand(a, b); await a.round(); await b.round();
  await play(a, 2); await play(b, 3); await blind(a); await blind(b); await a.round(); await b.round(); await a.round();
  const copy = (await all(a)).find(r => r.name === `${name} (2)`).id, owner = await recId(a) === copy ? a : b;
  const first = writes.find(([p]) => p.includes(`/${copy}.1.`));
  for (let i = 0; i < 3; i++) { await play(owner, 1); await owner.round(); }
  const gone = !store.has(first[0]), n = await placed(owner);
  await G(owner, ([p, body]) => fetch(p.slice(1), { method: 'PUT', body, headers: { 'X-Piecework': '1' } }), [first[0], String(first[1])]);
  for (let i = 0; i < 2; i++) { await a.round(); await b.round(); }
  const mine = async p => (await all(p)).filter(r => r.name.startsWith(name)).map(r => r.name).sort().join(', ');
  check('a save that arrives very late makes no further copy', gone && !store.has(first[0]) && await mine(a) === `${name}, ${name} (2)` && await mine(b) === await mine(a) && await placed(owner) === n, await mine(a));
}
async function removal() {
  const { page: a } = await device(), { page: b } = await device();
  await start(a, { id: 'reef-1' }); await play(a, 4); const id = await recId(a); await start(a, { id: 'planets-1' }); await play(a, 2); const keep = await recId(a); await a.round(); await b.round();
  await G(a, id => window.__piecework.Store.remove(id), id); await a.round(); await b.round();
  check('a puzzle deleted on one device goes away on the other', !(await all(b)).some(r => r.id === id) && !(await all(a)).some(r => r.id === id) && (await all(b)).some(r => r.id === keep));
  await a.reload(); await ready(a); await a.round(); await b.round();
  check('and does not come back', !(await all(a)).some(r => r.id === id) && !(await all(b)).some(r => r.id === id));
  // Deleted here while it is being played there: the play wins.
  await openRec(b, keep); await play(b, 5);
  await G(a, () => { window.__piecework.Game.rec = null; }); await G(a, id => window.__piecework.Store.remove(id), keep); await a.round(); await b.round(); await a.round();
  check('a puzzle deleted here but played on there is not lost', (await all(a)).some(r => r.id === keep) && await placed(b) >= 7);
}
async function offline() {
  // (WebKit logs a request cut off by leaving the page as an 'access control' error)
  const { ctx, page: a } = await device({ ignore: /access control checks/ }), { page: b } = await device();
  await start(a, { id: 'village-1' }); await play(a, 2); await a.round();
  await ctx.route('**/sync/**', r => r.abort());
  await play(a, 6); const n = await placed(a), id = await recId(a);
  check('without the server the game goes on', await a.round() === false && n >= 8 && /cannot be reached/.test(await G(a, () => window.__piecework.Store.describe().text)));
  await start(a, { id: 'balloons-2' }); await play(a, 3); const id2 = await recId(a);
  await b.round(); check('(the other device does not know yet)', !(await all(b)).some(r => r.id === id2));
  await ctx.unroute('**/sync/**'); await a.round(); await b.round();
  const L = await all(b); check('when it is back, everything catches up', L.some(r => r.id === id2) && L.find(r => r.id === id).p > 20 && /shares these puzzles/.test(await G(a, () => window.__piecework.Store.describe().text)), JSON.stringify(L.filter(r => r.id === id || r.id === id2)));
  // A page closed in the middle: sent at the last moment, or at the next visit.
  await play(a, 2); const n2 = await placed(a); await a.goto('about:blank'); await a.goto(url); await ready(a); await a.round(); await b.round(); await openRec(b, id2);
  check('moves made just before leaving arrive', await placed(b) === n2, `${await placed(b)} of ${n2}`);
  // Refused address: said plainly, saved locally.
  await ctx.route('**/sync/**', r => r.fulfill({ status: 403 })); await a.round();
  check('a refused address is explained', /PIECEWORK_HOSTS/.test(await G(a, () => window.__piecework.Store.describe().text)));
}
async function pictures() {
  const { page: a } = await device(), { page: b } = await device();
  await a.keyboard.press('n'); await a.waitForSelector('#dlgNew[open]'); await a.click('#srcTabUpload'); await a.setInputFiles('#fileIn', 'test/fixtures/upload.png'); await a.waitForFunction(() => !document.getElementById('startBtn').disabled);
  const prev = await recId(a); await a.click('#startBtn'); await ready(a, prev); await a.round(); const id = await recId(a);
  await b.round(); await openRec(b, id);
  const px = p => G(p, () => { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(window.__piecework.Game.img, 0, 0, 8, 8); return [...g.getImageData(0, 0, 8, 8).data].join(); });
  const [x, y] = await Promise.all([px(a), px(b)]); const diff = x.split(',').reduce((m, v, i) => Math.max(m, Math.abs(v - y.split(',')[i])), 0);
  check('a puzzle from an uploaded picture opens on the other device', diff <= 3, 'largest colour difference ' + diff);
  const img = await G(b, () => window.__piecework.Game.rec.source.img), has = () => G(a, k => fetch('sync/pictures/' + k, { headers: { 'X-Piecework': '1' } }).then(r => r.status), img);
  const before = await has(); await start(a, { id: 'meadow-2' }); await start(b, { id: 'meadow-2' });
  await G(a, id => window.__piecework.Store.remove(id), id); await a.round();
  check('deleting it deletes the picture on the server too', before === 200 && await has() === 404);
}
async function hostile() {
  const { page: a } = await device();
  await start(a, { id: 'fireworks-3' }); await play(a, 3); await a.round();
  const good = await G(a, () => JSON.stringify({ ...window.__piecework.Game.rec, sync: undefined }));
  const plant = (name, body) => G(a, ([n, b]) => fetch('sync/puzzles/' + n, { method: 'PUT', body: b, headers: { 'X-Piecework': '1' } }).then(r => r.status), [name, body]);
  const bad = { ...JSON.parse(good), id: 's_evil0001', name: '<img src=x onerror=window.__pwned=1>', thumb: 'https://example.com/x.png', source: { kind: 'upload', img: '../../photos/toucan.jpg' } };
  await plant('s_evil0001.1.xaaaaaaaa.0.json', JSON.stringify(bad));
  await plant('s_evil0002.1.xaaaaaaaa.0.json', 'not json at all');
  await plant('s_evil0003.1.xaaaaaaaa.0.json', JSON.stringify({ ...JSON.parse(good), id: 's_evil0003', params: { cut: 'classic', W: 1e9, H: 5, cols: 1e6, rows: 1e6, rotation: 'none' } }));
  await plant('s_evil0004.1.xaaaaaaaa.0.json', JSON.stringify({ ...JSON.parse(good), id: await recId(a) }));
  await plant('s_evil0005.1.xaaaaaaaa.0.json', JSON.stringify({ ...JSON.parse(good), id: 's_evil0005', name: 'Broken', camera: { z: 'big', cx: {}, cy: null }, state: { g: [[null, 'x', {}, 1, 0, 0.5]], labels: [{ x: 1, y: 1, text: { a: 1 } }, 7], trays: 'none' } }));
  // One that claims, with a note that cannot be right, to be the newer state of the good one.
  const mineIs = await recId(a), headOf = (await files(a, mineIs)).pop().split('.');
  await plant(`${mineIs}.${headOf[1]}.xzzzzzzzz.${headOf[3]}.json`, JSON.stringify({ ...JSON.parse(good), name: 'Impostor', progress: 0, state: { g: [] }, seen: { constructor: 5, __proto__: { x: 1 }, d12345678: -1 } }));
  const asked = []; a.on('request', r => { if (/example\.com|sync\/(?!puzzles|pictures\/img_)/.test(r.url())) asked.push(r.url()); });
  const { page: b } = await device({ ignore: /picture for this puzzle is not stored/ }); await b.round(); await a.round();
  await b.keyboard.press('o'); await b.waitForTimeout(500);
  const L = await all(b), e = await G(b, () => window.__piecework.Store.index.get('s_evil0001'));
  check('damaged puzzles on the server are skipped, the good ones stay', !L.some(r => ['s_evil0002', 's_evil0003', 's_evil0004'].includes(r.id)) && L.some(r => r.id === JSON.parse(good).id));
  const G0 = JSON.parse(good), kept = (await all(b)).filter(r => r.name.startsWith(G0.name));
  check('nor does one push a good puzzle aside by claiming to be newer', kept.length === 1 && kept[0].p === Math.round(G0.progress * 100) && (await all(b)).some(r => r.name === 'Impostor'), JSON.stringify(kept));
  check('a hostile one is harmless: no markup, no outside picture', e && !e.thumb && await G(b, () => window.__pwned === undefined && !document.querySelector('#sessList img[src="x"]')) && !asked.length, asked.join(' '));
  await G(b, async () => { const w = window.__piecework; await w.Game.openHere(w.Store.index.get('s_evil0001')); }); await b.waitForFunction(() => document.getElementById('busy').hidden);
  await openRec(b, 's_evil0005'); await b.waitForTimeout(200);
  check('one with nonsense for a state opens as a fresh, working puzzle', await G(b, () => { const w = window.__piecework, z = w.Game.pz; return z.groups.size === z.N && Number.isFinite(w.R.cam.z) && w.bench(1) >= 0; }));
  check('and opening it asks for no path outside the pictures', !asked.length && !stray.some(s => /photos/.test(s)));
}
async function newcomer() {
  const { page: a } = await device(); await start(a, { id: 'lanterns-9' }); await play(a, 3); await a.round();
  const { page: n } = await device({ hello: true, wait: false }); await n.waitForSelector('#dlgHello[open]');
  check('a new device is asked how to play and may go on with a saved puzzle', await n.isVisible('#helloSaved'));
  await n.click('#helloSaved'); await n.waitForSelector('#dlgSessions[open] .sess-item'); check('which leads to the shared list', (await n.$$('.sess-item')).length > 0);
  const shared = await G(a, () => window.__piecework.Store.refresh().then(l => l.map(r => r.id)));
  const { page: own } = await device();
  check('a device without a puzzle of its own starts one, and does not open somebody else’s', shared.length > 0 && !shared.includes(await recId(own)));
  // Two tabs of one browser on the same server.
  const two = await a.context().newPage(); await two.goto(url); await two.waitForFunction(() => window.__piecework && (window.__piecework.Game.pz || document.querySelector('dialog[open]')) && document.getElementById('busy').hidden);
  await start(two, { id: 'books-1' }); await play(two, 4); await play(a, 2);
  for (let i = 0; i < 3; i++) await Promise.all([a, two].map(p => G(p, () => window.__piecework.Sync.round())));
  const L = await all(a); check('two tabs of one browser do not get in each other’s way', !L.some(r => /\(\d+\)$/.test(r.name) && /^(Summer Strings|Bookshop|Book)/.test(r.name)), L.filter(r => /\(\d/.test(r.name)).map(r => r.name).join());
}
async function kids() {
  const { page: a } = await device({ viewport: { width: 1024, height: 768 }, hash: '#kids', wait: false }), { page: b } = await device({ viewport: { width: 390, height: 844 }, hash: '#kids', wait: false });
  await a.waitForSelector('.kcard'); await a.click('.kcard[data-id="lighthouse-1"]'); await ready(a); const id = await recId(a); await play(a, 4); await a.round();
  await b.waitForSelector('.kcard'); check('a new device in Kids mode shows the pictures, not another child’s puzzle', await recId(b) === null);
  await b.round(); await G(b, () => window.__piecework.Kids.pick()); await b.waitForTimeout(300);
  await b.click('.kcard[data-id="lighthouse-1"]:has(.kprog)'); await ready(b);
  check('a child goes on with a puzzle on another screen', await recId(b) === id && await placed(b) === await placed(a));
  const before = (await all(a)).filter(r => /^(Harbor|Harbour|Light|.*Light)/.test(r.name)).length;
  await G(a, () => window.__piecework.Kids.tidy()); await G(a, () => window.__piecework.Game.save()); await b.round(); await a.round(); await play(b, 2); await b.round(); await a.round();
  check('laying loose pieces out for each screen is no conflict', (await all(a)).filter(r => /^(Harbor|Harbour|Light|.*Light)/.test(r.name)).length === before && await placed(a) === await placed(b), `${await placed(a)} / ${await placed(b)}`);
}
async function without() {
  // The ordinary page: no server, no question to one.
  if (real) return;
  const { ctx, page } = await open({ url: here.url + 'index.html', wait: false });
  const asked = []; page.on('request', r => { if (/sync\//.test(r.url())) asked.push(r.url()); });
  await ctx.route('**/sync/**', r => r.abort()); await page.reload(); await ready(page); await play(page, 2); await page.waitForTimeout(3500);
  check('a copy without a server never looks for one', !asked.length && await G(page, () => window.__piecework.Sync.base === null && /Saved in this browser/.test(window.__piecework.Store.describe().text)));
}
// Several parts at a time; fewer in Firefox and WebKit, which draw much more slowly without a graphics card.
const parts = [handOver, together, removal, offline, pictures, hostile, newcomer, kids, without, sameMoment, comeBack, tooLate, mystery, hiccups];
const worker = async () => { while (parts.length) { const part = parts.shift(), mine = []; await partOf.run(mine, part); for (const ctx of mine) await ctx.close(); } };
await Promise.all(Array.from({ length: (process.env.BROWSER || 'chromium') === 'chromium' ? 4 : 3 }, worker));
if (here) { check('no saved file was ever replaced by a different one', !stray.length, stray.slice(0, 3).join(' ')); here.srv.close(); }
await end();
