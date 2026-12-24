// 03b-tabs.js: one puzzle, one tab. Every puzzle is its own session, and several can be open at once in
// different tabs. The same puzzle open twice would be trouble, though: each tab saves the whole table, so
// the last one to save would silently wipe out the other's progress. Tabs of the same browser therefore
// tell each other which puzzle they hold, and opening one that is already open elsewhere moves it here.
//
// This uses BroadcastChannel, not the Web Locks API, on purpose: Web Locks exist only on https (and
// localhost), and the game must also work from a plain http address on a home network.
/* ───────────────────────── one puzzle, one tab ───────────────────────── */
const Tabs = {
  me: uid('t_'), ch: null, waiting: new Map(),
  init() {
    try { this.ch = new BroadcastChannel('piecework'); } catch { return; }
    this.ch.onmessage = e => this.on(e.data || {});
  },
  on(m) {
    if (!m || m.from === this.me || (m.to && m.to !== this.me)) return;
    const mine = Game.rec && !Game.away ? Game.rec.id : null;
    if (m.t === 'who') { if (mine) this.say({ t: 'have', id: mine, to: m.from, n: m.n }); }
    else if (m.t === 'have') { const w = this.waiting.get(m.n); if (w) w.ids.add(m.id); }
    else if (m.t === 'take' && mine === m.id) {
      // Hand over: put down what is held, save, and only then answer.
      Game.leave().then(() => this.say({ t: 'given', id: m.id, to: m.from, n: m.n }));
    } else if (m.t === 'given') { const w = this.waiting.get(m.n); if (w && w.done) w.done(); }
  },
  say(m) { try { this.ch.postMessage({ ...m, from: this.me }); } catch { /* channel closed */ } },
  // The ids of the puzzles open in other tabs. They have a moment to answer; a tab the browser has put to
  // sleep stays silent (Game.wake deals with that one when it wakes up).
  async others(ms = 120) {
    if (!this.ch) return new Set();
    const n = uid(), w = { ids: new Set() };
    this.waiting.set(n, w);
    this.say({ t: 'who', n });
    await sleep(ms);
    this.waiting.delete(n);
    return w.ids;
  },
  // Ask the tab that holds this puzzle to save it and let go. Resolves when it has, or after 1.5 s.
  async take(id) {
    if (!this.ch) return;
    const n = uid();
    await new Promise(res => { this.waiting.set(n, { ids: new Set(), done: res }); this.say({ t: 'take', id, n }); setTimeout(res, 1500); });
    this.waiting.delete(n);
  },
};
