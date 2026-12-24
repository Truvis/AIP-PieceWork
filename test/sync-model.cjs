// test/sync-model.cjs: the sync rules (src/js/03c-sync.js) under random conditions, without a browser. A few
// simulated devices share one simulated server and play, sync, send blindly while closing, come back, delete, open
// other puzzles and lose the network, at random and all at once. Answers get lost, and some saves arrive very
// late, even after the device has given up on them. Afterwards the guarantees are checked:
//   1. no move is ever lost: whatever anybody played is in some puzzle (unless they deleted that puzzle);
//   2. while a puzzle is on a table, the moves made there never disappear from it;
//   3. when everybody is connected again, all devices have the same puzzles in the same state;
//   4. no file on the server is ever overwritten, and nothing is left over;
//   5. no puzzle is just an older state of another: copies are made only when two devices really clashed. This one
//      has rare exceptions: after a real clash, a save that arrives late or a puzzle opened at that very moment can
//      still cause a copy too many. That is the careful way to be wrong. It happens in fewer than 1 of 100 of these
//      runs; more than 3 of 100 is a failure. 1 to 4 have no exceptions.
//
// How to run it:  node test/sync-model.cjs            about 20 seconds
//                 node test/sync-model.cjs --from 50000   other random runs, starting at that seed
//                 node test/sync-model.cjs 123        only the run with seed 123, with every step printed
const fs = require('fs'), vm = require('vm'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8');
const main = read('09-main.js'), check = main.slice(main.indexOf('function checkRecord('), main.indexOf('\n}\n', main.indexOf('function checkRecord(')) + 3);
// (No real clock runs in here: the game's own sleep would never wake up. The devices below bring one that does.)
const util = read('00-util.js'), awake = util.replace(/^const sleep = .*$/m, ''); if (awake === util) throw new Error('sleep has moved');
const code = new vm.Script(awake + read('01-geometry.js') + read('03c-sync.js') + check + ';globalThis.X = { Sync, sumOf, uid, cleanSeen, within };');
// Seeded random numbers (mulberry32), so that a failing run can be repeated by its number.
const rngOf = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clone = v => JSON.parse(JSON.stringify(v));
const moves = rec => new Set(rec.state.g.map(a => a[5]));

async function run(seed, log) {
  const rnd = rngOf(seed), int = n => Math.floor(rnd() * n), files = new Map(), bad = [], played = new Map(), dropped = new Set(), flying = new Set();
  // Everything takes a random short while, so that steps of different devices interleave.
  const lag = () => new Promise(r => { let k = int(4); const go = () => (k-- > 0 ? setImmediate(go) : r()); go(); });
  let token = 1, clock = 1e12, calm = false; // calm = the end: from then on no more saves that arrive late
  function device(name) { const D = { name, online: true, mine: new Set(), disk: new Map(), ls: new Map(), life: 0 }; boot(D); return D; }
  // Open the page. What a browser keeps (disk, ls) is still there from last time, everything else is new.
  function boot(D) {
    const sent = D.ls.get('piecework:sent:v1'); if (sent && rnd() < 0.3) D.ls.set('piecework:sent:v1', JSON.stringify({ ...JSON.parse(sent), born: 0 })); // (a week has passed)
    const life = ++D.life, { name, disk, ls } = D, closed = () => new Promise(() => {}); // (a closed page hears nothing any more)
    const note = (...a) => { if (log) console.log('   ', name, ...a); }, show = r => `${r.id} "${r.name}" [${[...moves(r)]}]` + (r.sync ? ' from ' + r.sync.base : '');
    const fetch_ = async (url, o = {}) => {
      await lag();
      if (D.life !== life && (o.method !== 'PUT' || rnd() < 0.3)) return closed(); // (most saves still get sent)
      if (!D.online) throw new Error('offline');
      const p = url.slice(5), m = o.method || 'GET', res = (status, body) => ({ ok: status < 300, status, json: async () => JSON.parse(body), arrayBuffer: async () => new ArrayBuffer(0) });
      let out;
      if (m === 'PUT' && !calm && rnd() < 0.05) {
        const slow = (async () => { for (let k = int(300); k > 0; k--) await new Promise(setImmediate); })();
        if (rnd() < 0.5) { // the device gives up, but the save arrives in the end
          const late = slow.then(() => { note('late:', p.slice(8)); if (files.has(p) && files.get(p) !== o.body) bad.push('overwritten ' + p); files.set(p, o.body); flying.delete(late); });
          flying.add(late); note('gives up on', p.slice(8)); throw new Error('too slow');
        }
        flying.add(slow); await slow; await lag(); setImmediate(() => flying.delete(slow)); // (waited for in the end, also when its page is closed)
      }
      if (m !== 'GET') note(m, p.slice(8), m === 'PUT' && !/gone$/.test(p) ? `[${[...moves(JSON.parse(o.body))]}]` : ''); else if (p === 'puzzles/') note('list', [...files.keys()].map(k => k.slice(8)).join(' '));
      if (p === 'puzzles/') out = res(200, JSON.stringify([...files.keys()].map(k => ({ name: k.slice(8) }))));
      else if (m === 'PUT') { if (files.has(p) && files.get(p) !== o.body) bad.push('overwritten ' + p); files.set(p, o.body); out = res(201, ''); }
      else if (!files.has(p)) out = res(404, '');
      else if (m === 'DELETE') { files.delete(p); out = res(204, ''); }
      else out = res(200, files.get(p));
      await lag();
      if (D.life !== life) return closed();
      if (!D.online || rnd() < 0.02) { note('gets no answer to', m, p); throw new Error('lost'); } // (after the server has acted on it)
      return out;
    };
    D.queue ||= Promise.resolve();
    const io = fn => { const p = D.queue.then(lag).then(fn); D.queue = p; return p; };
    const sandbox = {
      console, setTimeout: () => 0, clearTimeout() {}, setInterval() {}, location: { host: 'x' }, performance, Math: Object.create(Math, { random: { value: rnd } }), Date: class extends Date { static now() { return clock++; } },
      document: { hidden: false, querySelector: s => (/piecework-sync/.test(s) ? { content: 'sync/' } : { open: false }) }, fetch: fetch_,
      withTimeout: p => p, sleep: () => lag(), LAST_KEY: 'last', TAB_KEY: 'tab', photoById: () => ({}),
      lsGet: k => ls.get(k) ?? null, lsSet: (k, v) => (v == null ? ls.delete(k) : ls.set(k, v)), ssSet() {},
      // (like IndexedDB, the disk does one thing after another, in the order asked)
      Local: { all: () => io(() => [...disk.values()].map(clone)), get: id => io(() => (disk.has(id) ? clone(disk.get(id)) : null)), put: r => { const c = clone(r); return io(() => { note('saves', show(c)); disk.set(c.id, c); }); }, del: id => io(() => void disk.delete(id)),
        edit: (id, fn) => io(() => { const v = fn(disk.has(id) ? clone(disk.get(id)) : null); if (v === undefined) return false; note(v ? 'stores ' + show(v) : 'forgets ' + id); if (v === null) disk.delete(id); else disk.set(id, clone(v)); return true; }), getImg: async () => null, delImg: async () => {} },
      Store: { index: new Map(), list() { return [...this.index.values()]; } }, Played: { learn() {} }, Tabs: { others: async () => { await lag(); return new Set(); } },
      Input: { held: null, pointers: { size: 0 } }, Tools: { finishing: false }, UI: { busy: false, toast() {}, updateHud() {}, renderSessions() {} },
      Game: { rec: null, dirty: false, away: false, async save() { this.dirty = false; this.rec.updated = clock++; sandbox.Store.index.set(this.rec.id, this.rec); await sandbox.Local.put(this.rec); }, async adopt(rec) { note('shows', show(rec), 'instead of', show(this.rec)); this.dirty = false; this.rec = rec; sandbox.Store.index.set(rec.id, rec); } },
    };
    const ctx = vm.createContext(sandbox);
    code.runInContext(ctx);
    Object.assign(D, { ctx: sandbox, Sync: ctx.X.Sync, sumOf: ctx.X.sumOf, uid: ctx.X.uid });
    D.Sync.state = 'waiting';
  }
  const devices = Array.from({ length: 2 + int(2) }, (_, i) => device('ABC'[i]));
  const say = (D, what) => { if (log) console.log(D.name, what, D.ctx.Game.rec ? D.ctx.Game.rec.id + ' [' + [...moves(D.ctx.Game.rec)] + ']' : '-'); };
  const steps = {
    create: async D => { D.mine.clear(); D.ctx.Game.dirty = false; D.ctx.Game.rec = { id: D.uid('s_'), name: 'P' + token++, created: 1, updated: 1, source: { kind: 'sample', id: 'a' }, params: { cut: 'classic', W: 100, H: 100, cols: 2, rows: 2, rotation: 'none' }, state: { g: [], trays: [] }, stats: {} }; await D.ctx.Game.save(); },
    // A move happens at once; saving it takes a moment, as in the game.
    play: async D => { const r = D.ctx.Game.rec; if (!r) return; const t = token++; r.state = clone(r.state); r.state.g.push([t, t, 0, 0, 0, t]); D.mine.add(t); played.set(t, D.name); D.ctx.Game.dirty = true; await D.ctx.Game.save(); },
    look: async D => { if (D.ctx.Game.rec) await D.ctx.Game.save(); },
    round: async D => { await D.Sync.round(); },
    last: async D => { D.Sync.last(); await lag(); },
    // Opening takes the copy in memory, at any moment, also in the middle of a round, as Game.openHere does.
    open: async D => { const l = [...D.ctx.Store.index.values()]; if (!l.length) return; const rec = l[int(l.length)]; if (D.ctx.Game.rec !== rec) D.mine.clear(); D.ctx.Game.dirty = false; D.ctx.Game.rec = rec; },
    remove: async D => { const l = [...D.ctx.Store.index.values()]; if (!l.length || rnd() < 0.6) return; const rec = l[int(l.length)]; for (const t of moves(rec)) dropped.add(t); if (D.ctx.Game.rec && D.ctx.Game.rec.id === rec.id) { D.ctx.Game.rec = null; D.mine.clear(); } D.ctx.Store.index.delete(rec.id); D.Sync.deleted(rec); await D.ctx.Local.del(rec.id); },
    // Close the page, with or without the last save on its way, and open it again.
    close: async D => {
      const id = D.ctx.Game.rec && D.ctx.Game.rec.id; if (rnd() < 0.8) D.Sync.last();
      boot(D); await D.queue; for (const [k, r] of D.disk) D.ctx.Store.index.set(k, clone(r));
      D.ctx.Game.rec = D.ctx.Store.index.get(id) || null; if (!D.ctx.Game.rec) D.mine.clear();
    },
    net: async D => { D.online = rnd() < 0.7; },
  };
  const bag = ['create', 'play', 'play', 'play', 'play', 'look', 'round', 'round', 'round', 'last', 'open', 'open', 'remove', 'net', 'close', 'close'];
  const guard = (D, what) => { const r = D.ctx.Game.rec; if (!r) return; const have = moves(r); for (const t of D.mine) if (!have.has(t)) { if (log) console.log('!!!', D.name, 'move', t, 'vanished'); bad.push(`${D.name}: move ${t} vanished from the table during ${what}`); D.mine.delete(t); } };
  await Promise.all(devices.map(async D => {
    for (let i = 0; i < 28; i++) { const what = bag[int(bag.length)]; say(D, what); await steps[what](D); guard(D, what); if (what !== 'round' && rnd() < 0.5) D.Sync.round(); await lag(); }
  }));
  for (const D of devices) { D.online = true; while (D.Sync.running) await D.Sync.running; }
  calm = true; while (flying.size) await new Promise(setImmediate);
  for (let i = 0; i < 6; i++) for (const D of devices) { await D.Sync.round(); guard(D, 'the end'); }
  // (a puzzle deleted elsewhere stays for as long as it is on a table, so clear the tables before comparing)
  for (const D of devices) { D.ctx.Game.rec = null; D.mine.clear(); }
  for (let i = 0; i < 4; i++) for (const D of devices) await D.Sync.round();
  const view = D => [...D.disk.values()].map(r => r.id + '=' + D.sumOf(r)).sort().join('\n');
  // 1
  const alive = new Set(devices.flatMap(D => [...D.disk.values(), ...(D.ctx.Game.rec ? [D.ctx.Game.rec] : [])].flatMap(r => [...moves(r)])));
  for (const [t, who] of played) if (!alive.has(t) && !dropped.has(t)) bad.push(`move ${t} of ${who} is lost`);
  // 3
  for (const D of devices.slice(1)) if (view(D) !== view(devices[0])) bad.push(`${D.name} and A differ:\n${view(devices[0])}\n-- ${D.name}\n${view(D)}`);
  // 4
  const by = new Map(); for (const k of files.keys()) { const id = k.slice(8).split('.')[0]; by.set(id, (by.get(id) || 0) + 1); }
  for (const [id, n] of by) if (n > 1) bad.push(`${n} files left for ${id}`);
  // 5
  const P = [...devices[0].disk.values()], born = r => r.name.replace(/ \(\d+\)$/, ''), inside = (r, q) => [...moves(r)].every(t => moves(q).has(t));
  for (const r of P) { const q = P.find(q => q !== r && born(q) === born(r) && inside(r, q) && (!inside(q, r) || q.id < r.id)); if (q) bad.push(`superfluous: ${r.id} ${r.name} [${[...moves(r)]}] is all in ${q.id} ${q.name} [${[...moves(q)]}]`); }
  return { bad, puzzles: devices[0].disk.size, played: played.size };
}
// Which version is only an older state of another? When in doubt, none is.
function rules() {
  const box = vm.createContext({ document: { querySelector: () => null }, console }); code.runInContext(box);
  const { cleanSeen: c, within: w } = box.X, A = 'daaaaaaaa', B = 'dbbbbbbbb', bad = [], is = (what, ok) => { if (!ok) bad.push(what); };
  is('fewer saves of the same device are older', w({ [A]: 3 }, { [A]: 4, [B]: 1 }) && !w({ [A]: 4 }, { [A]: 3 }));
  is('saves the other does not know are not', !w({ [A]: 3, [B]: 1 }, { [A]: 9 }));
  is('unknown is not', !w(undefined, { [A]: 1 }) && !w({ [A]: 1 }, undefined) && !w({}, { [A]: 1 }) && !w(null, null));
  for (const o of [{ [A]: 1, x: 2 }, { [A]: 1, [B]: -1 }, { [A]: 1, [B]: '2' }, { [A]: 1, constructor: 5 }, { [A]: 1.5 }, { [A]: 1e300 }, [1], 'text', 7, null, {}]) is('a damaged note counts as unknown: ' + JSON.stringify(o), c(o) === undefined);
  is('a proper one is kept', JSON.stringify(c({ [A]: 1, [B]: 2 })) === JSON.stringify({ [A]: 1, [B]: 2 }));
  return bad;
}
// If everything waits for something that never comes, Node just ends, without an error. That is a failure.
let finished = false;
process.on('exit', code => { if (!finished && !code) { console.log('the model came to a standstill: something waits for ever'); process.exitCode = 1; } });
(async () => {
  const broken = rules(); if (broken.length) { console.log('the rules are broken:\n' + broken.join('\n')); process.exit(1); }
  const one = process.argv[2] === '--from' ? null : process.argv[2], from = process.argv[2] === '--from' ? Number(process.argv[3]) : 0;
  if (one) { const r = await run(Number(one), true); console.log(r.bad.join('\n') || 'fine', r.puzzles, 'puzzles'); finished = true; process.exit(r.bad.length ? 1 : 0); }
  const t0 = Date.now(), failed = []; let n = 0, m = 0;
  while (Date.now() - t0 < 20000) { const seed = from + ++n, r = await run(seed); m += r.played; if (r.bad.length) failed.push([seed, r.bad]); }
  // (5 is judged over all runs)
  const extra = failed.filter(([, bad]) => bad.every(b => b.startsWith('superfluous'))), rare = extra.length <= Math.max(8, n * 0.03);
  const kinds = {}; for (const [seed, bad] of failed) for (const b of new Set(bad.map(b => b.replace(/^(superfluous).*/s, '$1 copies').replace(/s_\w+|\d+/g, '#').split('\n')[0].slice(0, 70)))) (kinds[b] ||= []).push(seed);
  for (const [k, seeds] of Object.entries(kinds)) console.log(`${String(seeds.length).padStart(4)}  ${k}   seeds ${seeds.slice(0, 5).join(' ')}`);
  finished = true;
  const wrong = failed.length - extra.length;
  console.log(`${n} random runs, ${m} moves, ${wrong} failing, ${extra.length} with a copy too many (${rare ? 'rare enough' : 'TOO OFTEN'})`);
  process.exit(wrong || !rare ? 1 : 0);
})();
