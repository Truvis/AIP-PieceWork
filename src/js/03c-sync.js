// 03c-sync.js: keeping saved puzzles on the game's own server. Only the Docker image has one.
//
// The rule: on its own (a single file, GitHub Pages) the game saves in the browser; run in Docker it also
// saves on the Docker host, so every device that opens it shares the same puzzles. The image marks its page
// with <meta name="piecework-sync" content="sync/">; without that mark nothing here ever asks for anything.
//
// The browser's own copy stays the one that is played: the server may be slow, asleep or gone, and the game
// goes on and catches up later.
//
// How it stays safe without any program on the server (it is only nginx, storing and listing files; see
// docker/nginx.conf.template): a save never replaces a file. Every save is a new file, whose name says which
// puzzle it is, its version, a random tag, and the tag of the version it was made from:
//     s_abc123.7.x4k2m9qpa.x81hd02ls.json
// The newest version is the puzzle. Versions that others were made from are cleared away by whoever made
// them. If two devices played on from the same version at the same time, both files are there, neither can
// be mistaken for the other's ancestor, and one of the two becomes a puzzle of its own, 'Name (2)'. No clock
// is compared anywhere, so it does not matter if a device has the wrong time.
//
// Not every rival is one. A save can arrive although its answer never comes back (the tab was closed, the
// network dropped), and it can arrive very late. So every device numbers its saves, notes each one before it is
// sent (SENT_KEY), and every version says whose saves are in it: seen = { device: number of its last save }.
// A version whose saves are all in another one is merely an older state of it, and no puzzle of its own.
//
// Each saved puzzle carries rec.sync = { base, file, sum, updated, pic, seen }: the server version this copy
// comes from and its file name, a fingerprint of the pieces and the save time then, whether its uploaded picture
// is on the server, and whose saves are in it.
//
// The player does not wait for any of this: pieces move and puzzles are opened while a round is asking the
// server something. So whatever a round decided is checked once more at the moment it is carried out: a copy is
// replaced or removed only if it is still the one the decision was about ('seen' = its save time then), and
// otherwise left for the next round. test/sync-model.cjs tries out thousands of such coincidences.
/* ───────────────────────── sync with the Docker server ───────────────────────── */

const SYNC_NAME = /^(s_[a-z0-9]{4,40})\.(\d{1,9})\.([a-z0-9]{6,12})\.([a-z0-9]{1,12})\.(json|gone)$/;
const SYNC_PICTURE = /^img_[a-z0-9_]{4,60}$/;
// Puzzles deleted here whose deletion the server has not heard of yet: id → the version that was deleted.
const GONE_KEY = 'piecework:gone:v1';
// What this browser has sent: { me: its name, born: since when, n: the number of its last save, by: { puzzle id:
// the last save of that puzzle whose arrival is not certain yet: { me, n, since, from, marks } } }. from = the
// version it was made from, marks = the rec.sync that goes with it, since = the first of several saves in a row
// with this content. The name is random and changes every week: if somebody copies a browser profile to another
// computer, the two must not pass for one device for long.
const SENT_KEY = 'piecework:sent:v1';

const Sync = {
  base: typeof document === 'undefined' ? null : (document.querySelector('meta[name="piecework-sync"]') || {}).content || null,
  // 'none' (no server), 'waiting' (not reached yet, or not at the moment), 'on', 'refused' (address not accepted)
  state: 'none', note: '', running: null, again: false, timer: 0, due: 0, sending: null, leaving: false, kept: null,

  init() {
    if (!this.base) return;
    this.state = 'waiting';
    // Look for news from other devices while the page is being looked at.
    setInterval(() => { if (!document.hidden) this.round(); }, 15000);
  },
  // One request. The extra header cannot be sent by a page of another website, so none can use this server
  // behind the player's back.
  async ask(path, opts = {}, ms = 10000) {
    let res;
    for (let wait = 300; ; wait *= 2) {
      try { res = await withTimeout(fetch(this.base + path, { cache: 'no-store', credentials: 'same-origin', ...opts, headers: { 'X-Piecework': '1', ...(opts.headers || {}) } }), ms); }
      catch { throw new SyncError('offline'); }
      // 429: too many requests at once from this address, which all devices share if there is a proxy in front of
      // the server. It is there and asks for a little patience, so wait (9 seconds in all) instead of giving up.
      if (res.status !== 429 || wait > 5000) break;
      await sleep(wait);
    }
    if (res.status === 403) throw new SyncError('refused');
    if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) throw new SyncError('offline');
    return res;
  },
  async put(path, body) {
    // keepalive lets the browser finish sending after the page is gone (it allows 64 KB for that).
    const res = await this.ask(path, { method: 'PUT', body, keepalive: this.leaving && typeof body === 'string' && body.length < 60000 }, 60000);
    if (res.status === 413) throw new SyncError('large');
    if (!res.ok) throw new SyncError('full');
  },

  // What the server has: id → { files, head, orphans }. When a file is deleted at the very moment nginx puts the
  // list together, it stumbles over it and breaks off. That is no reason to call the server unreachable: ask again.
  async list() {
    for (let wait = 100; ; wait *= 3) {
      try { return await this.listOnce(); } catch (e) { if (e.message !== 'offline' || wait > 900) throw e; }
      await sleep(wait);
    }
  },
  async listOnce() {
    const res = await this.ask('puzzles/');
    if (res.status === 404) return new Map(); // nothing saved yet
    let items = null;
    try { items = await res.json(); } catch { /* not our server */ }
    if (!res.ok || !Array.isArray(items)) throw new SyncError('offline');
    const by = new Map();
    for (const it of items) {
      const m = it && SYNC_NAME.exec(it.name);
      if (!m) continue;
      if (!by.has(m[1])) by.set(m[1], { files: [] });
      by.get(m[1]).files.push({ name: m[0], id: m[1], n: Number(m[2]), who: m[3], parent: m[4], gone: m[5] === 'gone', key: Number(m[2]) + '.' + m[3] });
    }
    for (const T of by.values()) this.sortOut(T);
    return by;
  },
  // head = the newest version; at the same number the tag decides, the same way on every device (tags begin
  // with x for progress, v for a mere change of view, g for a deletion, so progress wins). orphans = versions
  // nobody built on: the losing side of two devices playing at once.
  sortOut(T) {
    T.files.sort((a, b) => a.n - b.n || (a.who < b.who ? -1 : 1));
    T.head = T.files[T.files.length - 1];
    T.built = f => T.files.some(g => g.n === f.n + 1 && g.parent === f.who);
    T.orphans = T.files.filter(f => f !== T.head && !T.built(f));
  },
  // Clear away the versions that newer ones were made from, oldest first, so that an interrupted clean-up
  // never leaves a gap that would look like an orphan.
  async tidy(T) {
    for (const f of T.files.filter(f => f !== T.head && T.built(f))) {
      const r = await this.ask('puzzles/' + f.name, { method: 'DELETE' });
      if (!r.ok && r.status !== 404) return;
      T.files = T.files.filter(g => g !== f);
    }
  },
  sent() {
    let o = null, now = Date.now();
    try { o = JSON.parse(lsGet(SENT_KEY)); } catch { /* start anew */ }
    if (!o || !o.by || !(o.n >= 0)) o = this.kept || { n: 0, by: {} };
    return Math.abs(now - o.born) < 7 * 864e5 ? o : { ...o, me: this.tag('d'), born: now };
  },
  noteSent(all) {
    const ids = Object.keys(all.by); // (they are cleared one by one; the limit is only a precaution)
    if (ids.length > 300) delete all.by[ids.reduce((a, b) => (all.by[a].n < all.by[b].n ? a : b))];
    this.kept = all; lsSet(SENT_KEY, JSON.stringify(all));
  },
  // The save of this puzzle whose arrival is uncertain, if this copy still is what it was made from, or later.
  open(rec) { const a = this.sent().by[rec.id]; return a && a.from === this.baseOf(rec) && rec.updated >= a.marks.updated ? a : null; },
  // Whose saves are in this copy.
  known(rec) {
    const a = this.open(rec), seen = { ...((rec.sync && rec.sync.seen) || {}) };
    if (a) seen[a.me] = a.n;
    return seen;
  },
  // Which of the uncertain saves have arrived? It shows in the list: the file, one made from it, or the puzzle
  // that was split off from it.
  async recognise(server, elsewhere) {
    for (const [id, a] of Object.entries(this.sent().by)) {
      if (elsewhere.has(id)) continue;
      const T = server.get(id), who = a.marks.base.split('.')[1];
      if ((T && T.files.some(f => f.key === a.marks.base || f.parent === who)) || server.has(copyId(a.marks.file))) await this.mark(id, a.from, a.marks);
    }
  },
  // If many newer versions have replaced it by now, only the newest one can tell.
  async recogniseIn(h, rec) {
    const a = this.open(rec);
    if (!a || h.key === a.from) return;
    const seen = await this.readSeen(h);
    if (!seen || !(seen[a.me] >= a.since)) return;
    await this.mark(rec.id, a.from, a.marks);
    if (this.baseOf(rec) === a.from) rec.sync = a.marks; // (rec may be a copy of its own, read from the disk for this round)
  },
  tag: kind => kind + Math.random().toString(36).slice(2, 10).padEnd(8, '0'),

  // Read one version; null when it is gone by now or is not a proper puzzle. Whatever comes from the server
  // may have been put there by anyone who can reach it, so it is checked like an imported file.
  async read(f) {
    const res = await this.ask('puzzles/' + f.name);
    f.missing = res.status === 404;
    if (!res.ok) return null;
    try { const rec = await res.json(); delete rec.sync; checkRecord(rec); rec.seen = cleanSeen(rec.seen); return rec.id === f.id ? rec : null; } catch { return null; }
  },
  // Whose saves are in a version (or in what was deleted); null if it does not say.
  async readSeen(f) {
    const res = await this.ask('puzzles/' + f.name);
    f.missing = res.status === 404;
    if (!res.ok) return null;
    try { return cleanSeen((await res.json()).seen) || null; } catch { return null; }
  },
  // Write a version of a puzzle on top of h (null = the first one). Returns the new file's entry; f.marks is
  // the rec.sync that goes with it.
  async write(rec, h, kind) {
    const f = { id: rec.id, n: h ? h.n + 1 : 1, who: this.tag(kind), parent: h ? h.who : '0', gone: false };
    f.key = f.n + '.' + f.who; f.name = `${f.id}.${f.key}.${f.parent}.json`;
    const marks = { base: f.key, file: f.name, sum: sumOf(rec), updated: rec.updated, pic: !!(rec.sync && rec.sync.pic) };
    // Noted before it is sent, and at once: the page may be gone before the answer comes.
    const all = this.sent(), from = this.baseOf(rec), last = all.by[rec.id], n = ++all.n;
    marks.seen = { ...this.known(rec), [all.me]: n };
    all.by[rec.id] = { me: all.me, n, since: last && last.me === all.me && last.from === from && last.marks.sum === marks.sum ? last.since : n, from, marks };
    this.noteSent(all);
    // was = the fingerprint before, so that whoever finds this version orphaned can tell if it matters.
    const body = JSON.stringify({ ...rec, sync: undefined, was: rec.sync ? rec.sync.sum : undefined, seen: marks.seen });
    if (rec.source.kind === 'upload' && !marks.pic) marks.pic = await this.sendPicture(rec.source.img);
    await this.put('puzzles/' + f.name, body);
    f.marks = marks;
    return f;
  },
  // Note that the server now has version marks.base, made from version was. Whatever was played since then
  // stays as it is; only the notes change, on the disk and in every copy in use.
  async mark(id, was, marks) {
    const fits = r => r && r.id === id && ((r.sync && r.sync.base) || null) === (was || null);
    for (const r of [Game.rec, Store.index.get(id)]) if (fits(r)) r.sync = marks;
    const all = this.sent(), a = all.by[id];
    if (a && (a.marks.base === marks.base || a.from !== marks.base)) { delete all.by[id]; this.noteSent(all); }
    const gone = this.pending();
    if (gone[id] && gone[id].base === was) { gone[id].base = marks.base; lsSet(GONE_KEY, JSON.stringify(gone)); } // deleted here meanwhile
    await Local.edit(id, cur => (fits(cur) ? { ...cur, sync: marks } : undefined));
  },
  baseOf: rec => (rec && rec.sync && rec.sync.base) || null,
  async sendPicture(key) {
    const blob = SYNC_PICTURE.test(key || '') ? await Local.getImg(key).catch(() => null) : null;
    if (!blob) return false;
    await this.put('pictures/' + key, blob);
    return true;
  },
  // An uploaded picture from the server (kept locally afterwards by Store.getImage).
  async picture(key) {
    if (!this.base || !SYNC_PICTURE.test(key || '')) return null;
    try {
      const res = await this.ask('pictures/' + key, {}, 60000);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer(), b = new Uint8Array(buf);
      // The server hands pictures out as plain bytes; the type comes from how they begin.
      const type = b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[8] === 0x57 && b[9] === 0x45 ? 'image/webp' : null;
      return type ? new Blob([buf], { type }) : null;
    } catch { return null; }
  },

  // Sync shortly (several changes in a row make one round).
  soon(ms = 3000) {
    if (!this.base) return;
    const now = Date.now();
    if (!this.due) this.due = now + 8000; // but not later than this, however busy the table is
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.round(), Math.max(0, Math.min(ms, this.due - now)));
  },
  // One full round: send what is new here, fetch what is new there. Never two at once; a call during a round
  // gets another round after it. Never throws; resolves true when the server was reached.
  round() {
    if (!this.base) return Promise.resolve(false);
    if (this.running) { this.again = true; return this.running; }
    clearTimeout(this.timer); this.due = 0;
    this.running = (async () => {
      let ok = false;
      try {
        do { this.again = false; await this.work(); ok = true; } while (this.again);
        this.state = 'on';
      } catch (e) {
        if (!(e instanceof SyncError)) console.error(e);
        this.state = e.message === 'refused' ? 'refused' : 'waiting';
      } finally { this.running = null; this.again = false; }
      if ($('#dlgSessions').open && !$('#dlgSessions .rename')) UI.renderSessions(Store.list());
      return ok;
    })();
    return this.running;
  },
  // Is this puzzle on the table of this tab?
  onTable: id => !!(Game.rec && Game.rec.id === id && !Game.away),

  async work() {
    this.note = '';
    // Puzzles open in other tabs of this browser are those tabs' business.
    const elsewhere = await Tabs.others();
    if (Game.rec && Game.dirty && !Game.away && !Input.held) await Game.save();
    if (this.sending) await this.sending;
    const server = await this.list();
    await this.recognise(server, elsewhere);
    await this.deletions(server);
    const local = new Map(((await Local.all().catch(() => [])) || []).filter(r => r && r.id).map(r => [r.id, r]));
    if (Game.rec && !Game.away) local.set(Game.rec.id, Game.rec);
    for (const T of [...server.values()]) {
      if (T.orphans.length && !elsewhere.has(T.head.id)) await this.adoptOrphans(T, server, local);
      if (T.files.length > 1) await this.tidy(T); // (left behind when a clean-up was interrupted)
    }
    for (const id of new Set([...server.keys(), ...local.keys()])) {
      if (elsewhere.has(id) || (server.get(id) || {}).stale) continue;
      try { await this.follow(id, server, local); await this.one(id, server.get(id), local.get(id)); }
      catch (e) {
        // One puzzle that is too big, or a full disk, must not hold up the others.
        if (e.message === 'large') this.note = 'One puzzle is too large for the server; it is kept in this browser.';
        else if (e.message === 'full') this.note = 'The server could not store a puzzle (is its disk full?). It is kept in this browser.';
        else throw e;
      }
    }
    Played.learn(Store.list());
  },

  // The version this copy comes from lost against another, and some other device has already made a puzzle of
  // its own from it: go along with that one, so that the table does not jump to somebody else's pieces.
  async follow(id, server, local) {
    const rec = this.onTable(id) ? Game.rec : local.get(id), T = server.get(id), s = rec && rec.sync;
    if (!T || !s || !s.file || T.files.some(f => f.key === s.base)) return;
    const own = copyId(s.file), here = local.get(own);
    if (!server.has(own) || own === id) return;
    // That puzzle may have been fetched already; it is taken over, unless it was played here in the meantime:
    // then this one goes on under an id of its own.
    if (here && !(here.sync && sumOf(here) === here.sync.sum)) {
      await this.rename(rec, uid('s_'), null);
      local.delete(id); local.set(rec.id, rec);
      await this.send(rec, null, 'x');
      return;
    }
    await this.rename(rec, own, { ...s, base: '1.' + s.base.split('.')[1], file: '' });
    local.delete(id); local.set(own, rec);
    await this.one(own, server.get(own), rec);
  },
  // Bring one puzzle up to date. T = its files on the server, rec = the copy here (either may be missing).
  async one(id, T, rec) {
    if (this.pending()[id]) return; // deleted here a moment ago, during this round
    const h = T && T.head, table = this.onTable(id);
    if (table) rec = Game.rec;
    if (!rec) { if (h && !h.gone) await this.fetch(h, null); return; }
    if (h && this.open(rec)) { await this.recogniseIn(h, rec); if (table && !this.onTable(id)) return; }
    const s = rec.sync, seen = rec.updated, moved = !s || seen !== s.updated, progress = moved && (!s || sumOf(rec) !== s.sum);
    if (!h) { await this.send(rec, null, 'x'); return; }
    if (h.gone) {
      // Deleted on another device. What was played here since then is worth more than the deletion.
      // (Same id if it continues what was deleted; made from an older version, it is another puzzle.)
      if (progress && s && s.base.split('.')[1] === h.parent) await this.send(rec, T, 'x');
      else if (progress) { await this.rename(rec, uid('s_'), null, rec.name); await this.send(rec, null, 'x'); }
      else if (!table && await Local.edit(id, cur => (cur && cur.updated === seen && !this.onTable(id) ? null : undefined))) {
        Store.index.delete(id);
        if (rec.source.kind === 'upload') this.dropLocalPicture(rec.source.img);
      }
      return;
    }
    if (s && s.base === h.key) {
      // Only this side changed. (Panning and zooming on the open puzzle is not worth sending each time.)
      if (progress || (moved && !table)) await this.send(rec, T, progress ? 'x' : 'v');
      return;
    }
    const theirs = await this.read(h);
    if (!theirs) return;
    const older = within(theirs.seen, this.known(rec)); // nothing in it that this copy does not have
    if (!progress) {
      // Only the other side changed. (An older state that came out on top by its tag never replaces a newer one.)
      if (older && sumOf(theirs) !== sumOf(rec)) await this.send(rec, T, 'x'); else await this.keep(theirs, h, seen);
      return;
    }
    // Both sides changed. The same thing twice (an answer that got lost, a restored backup) is no conflict.
    if (sumOf(theirs) === sumOf(rec)) { await this.mark(id, this.baseOf(rec), { base: h.key, file: h.name, sum: sumOf(rec), updated: rec.updated, pic: true, seen: join(theirs.seen, this.known(rec)) }); return; }
    // Nor is an older state of this copy, put there by a save of this device that got lost on its way back; nor a
    // version in which the pieces are where they were when this copy was made from it: somebody only looked.
    if (older || (s && sumOf(theirs) === s.sum)) { await this.send(rec, T, 'x'); return; }
    // A real one: this copy goes on as a puzzle of its own, and the other keeps the name.
    await this.rename(rec, uid('s_'), null);
    await this.keep(theirs, h, null);
    await this.send(rec, null, 'x');
    UI.toast(`“${theirs.name}” was also played on another device. Both are kept; this one is now “${rec.name}”.`, 9000);
  },
  async send(rec, T, kind) {
    const was = this.baseOf(rec), f = await this.write(rec, T && T.head, kind);
    await this.mark(rec.id, was, f.marks);
    if (T) { T.files.push(f); this.sortOut(T); await this.tidy(T); }
  },
  async fetch(h, seen) { const rec = await this.read(h); if (rec) await this.keep(rec, h, seen); },
  // Store a version that came from the server, and show it if its puzzle is on the table; but only in place
  // of the copy that was seen (null: there was none).
  async keep(rec, h, seen) {
    rec.sync = { base: h.key, file: h.name, sum: sumOf(rec), updated: rec.updated, pic: true, seen: rec.seen };
    delete rec.was; delete rec.seen;
    if (this.onTable(rec.id)) {
      // Not under the player's hands either: if something is being moved, a later round takes care of it.
      if (Game.rec.updated !== seen || Input.held || Input.pointers.size || Tools.finishing || UI.busy || Game.dirty) return;
      const shown = Game.adopt(rec); // (takes effect before anything else can happen)
      await Local.put(rec); await shown;
      return;
    }
    if (await Local.edit(rec.id, cur => ((cur ? cur.updated : null) === seen && !this.onTable(rec.id) ? rec : undefined)) && !this.onTable(rec.id)) Store.index.set(rec.id, rec);
  },
  // Give the copy here another id and (unless told otherwise) the name 'Name (2)'. marks = the server version it now comes from.
  async rename(rec, id, marks, name = nextName(rec.name)) {
    const old = rec.id, seen = rec.updated, table = Game.rec === rec;
    // The name is part of the fingerprint. Moves that were not sent yet must still count as unsent.
    const sent = marks && sumOf(rec) === marks.sum;
    rec.id = id; rec.name = name; // (first of all: a save in the meantime must already use the new id)
    if (marks) rec.sync = sent ? { ...marks, sum: sumOf(rec) } : marks; else delete rec.sync;
    if (table) { lsSet(LAST_KEY, id); ssSet(TAB_KEY, id); UI.updateHud(); }
    if (Store.index.get(old) === rec || !this.onTable(old)) Store.index.delete(old);
    Store.index.set(id, rec);
    await Local.put(rec);
    await Local.edit(old, cur => (cur && (table || cur.updated === seen) && !this.onTable(old) ? null : undefined));
  },
  // Versions that lost against another made at the same time. If somebody moved pieces in one, it becomes a
  // puzzle of its own. Its new id follows from its tag, so two devices doing this at once make the same copy.
  // An older state of the version that won is just cleared away; a newer one takes its place.
  async adoptOrphans(T, server, local) {
    for (const f of T.orphans) {
      const rec = f.gone ? null : await this.read(f);
      // Listed a moment ago, but gone: another device is making the copy. What this list says about the puzzle
      // is out of date then, so leave it for a new round with a new list.
      if (!rec && !f.gone) { T.stale = true; this.again = true; }
      if (rec) {
        const head = T.head.gone ? null : await this.read(T.head), sum = sumOf(rec), won = head ? head.seen : await this.readSeen(T.head);
        // (The same if the one that won has been replaced meanwhile: nothing can be compared then.)
        if (T.head.missing) { T.stale = true; this.soon(1000); break; }
        if (within(rec.seen, won)) { /* nothing in it that the other does not have */ }
        else if (head && within(head.seen, rec.seen)) await this.raise(T, f, rec, head, local);
        else if (rec.was !== sum && !(head && sumOf(head) === sum)) {
          const id = copyId(f.name), copy = { ...rec, id, name: nextName(rec.name), was: undefined }, name = `${id}.1.${f.who}.0.json`;
          await this.put('puzzles/' + name, JSON.stringify(copy));
          // (That puzzle may be there already, if another device was quicker, and may have been played on.)
          const N = server.get(id) || { files: [] }, first = { name, id, n: 1, who: f.who, parent: '0', gone: false, key: '1.' + f.who };
          if (!N.files.some(g => g.name === name)) N.files.push(first);
          this.sortOut(N); server.set(id, N);
          // The copy here that this version came from goes with it.
          const mine = this.onTable(f.id) ? Game.rec : local.get(f.id);
          if (mine && this.baseOf(mine) === f.key) {
            await this.rename(mine, id, { ...mine.sync, base: first.key, file: name });
            local.delete(f.id); local.set(id, mine);
          }
        }
      }
      const r = await this.ask('puzzles/' + f.name, { method: 'DELETE' });
      if (r.ok || r.status === 404) T.files = T.files.filter(g => g !== f);
    }
    this.sortOut(T);
  },

  // Put a version that lost only by its tag on top of the one that won. (Again the same file on every device.)
  async raise(T, f, rec, head, local) {
    const g = { id: f.id, n: T.head.n + 1, who: 'x' + hashStr(f.name).toString(36).padStart(8, '0'), parent: T.head.who, gone: false };
    g.key = g.n + '.' + g.who; g.name = `${g.id}.${g.key}.${g.parent}.json`;
    await this.put('puzzles/' + g.name, JSON.stringify({ ...rec, was: sumOf(head) }));
    T.files.push(g); this.sortOut(T);
    const mine = this.onTable(f.id) ? Game.rec : local.get(f.id);
    if (mine && this.baseOf(mine) === f.key) { const marks = { ...mine.sync, base: g.key, file: g.name }; await this.mark(f.id, f.key, marks); if (this.baseOf(mine) === f.key) mine.sync = marks; }
  },

  // Tell the server what was deleted here. If another device has played on since, its version stays.
  deleted(rec) {
    if (!this.base || !rec.sync) return;
    const all = this.pending();
    all[rec.id] = { base: rec.sync.base, img: rec.source && rec.source.kind === 'upload' ? rec.source.img : null, seen: this.known(rec) };
    lsSet(GONE_KEY, JSON.stringify(all));
    this.soon(0);
  },
  pending() { try { const o = JSON.parse(lsGet(GONE_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } },
  async deletions(server) {
    const all = this.pending();
    for (const [id, d] of Object.entries(all)) {
      const T = server.get(id);
      if (T && !T.head.gone && T.head.key === d.base) {
        const h = T.head, f = { id, n: h.n + 1, who: this.tag('g'), parent: h.who, gone: true };
        f.key = f.n + '.' + f.who; f.name = `${id}.${f.key}.${f.parent}.gone`;
        await this.put('puzzles/' + f.name, JSON.stringify({ seen: d.seen }));
        T.files.push(f); this.sortOut(T); await this.tidy(T);
        if (d.img && SYNC_PICTURE.test(d.img) && !Store.list().some(r => r.source && r.source.img === d.img)) await this.ask('pictures/' + d.img, { method: 'DELETE' });
      }
      const left = this.pending(); delete left[id];
      lsSet(GONE_KEY, Object.keys(left).length ? JSON.stringify(left) : null);
    }
  },
  dropLocalPicture(img) { if (!Store.list().some(r => r.source && r.source.img === img)) Local.delImg(img).catch(() => {}); },

  // The page is being hidden or closed: there may be no time for a round. Because a save never replaces
  // anything, the newest state can simply be sent off on top of the version it came from.
  last() {
    const r = Game.rec;
    if (!this.base || this.state !== 'on' || this.running || this.sending || !r || Game.away || !r.sync || !r.sync.base || r.updated === r.sync.updated) return;
    const [n, who] = r.sync.base.split('.'), kind = sumOf(r) !== r.sync.sum ? 'x' : 'v';
    const was = r.sync.base, id = r.id;
    // (If the page lives on after all, a round waits for this: its list must not be older than what is sent here.)
    this.leaving = true;
    this.sending = this.write(r, { n: Number(n), who }, kind).then(f => this.mark(id, was, f.marks)).catch(() => { this.state = 'waiting'; }).then(() => { this.sending = null; });
    this.leaving = false; // (the request has been started by now)
  },
  describe() {
    if (this.state === 'refused') return { on: false, text: `The Piecework server does not accept the address “${location.host}”, so puzzles are saved in this browser only. Whoever runs it can allow it with PIECEWORK_HOSTS (see the README).` };
    if (this.state === 'on') return { on: true, text: this.note || 'Saved on your Piecework server and in this browser. Every device that opens this address shares these puzzles.' };
    return { on: false, text: 'The Piecework server cannot be reached right now. Everything is saved in this browser and will be sent when it is back.' };
  },
};
class SyncError extends Error {}

// Whose saves are in a version: { device: number }. If anything in it is wrong, all of it counts as unknown: with
// an entry missing, a version could pass for an older state of another although it is not.
function cleanSeen(o) {
  const all = o && typeof o === 'object' ? Object.entries(o) : [];
  return all.length && all.length <= 500 && all.every(([d, n]) => /^d[a-z0-9]{8}$/.test(d) && Number.isSafeInteger(n) && n > 0) ? Object.fromEntries(all) : undefined;
}
// Are all saves in a also in b? (Unknown = no: then both versions are kept.)
const within = (a, b) => !!(a && b && Object.keys(a).length && Object.keys(a).every(d => a[d] <= (b[d] || 0)));
const join = (a, b) => { const o = { ...a }; for (const d in b) o[d] = Math.max(o[d] || 0, b[d]); return o; };

// The id of the puzzle made from a version that lost: the same on every device.
const copyId = file => 's_' + (hashStr(file).toString(36) + hashStr('2' + file).toString(36)).slice(0, 20);
// 'Tiger' → 'Tiger (2)' → 'Tiger (3)'.
function nextName(name) {
  const m = /^(.*) \((\d+)\)$/.exec(name);
  return m ? `${m[1]} (${Number(m[2]) + 1})` : `${String(name).slice(0, 74)} (2)`;
}
// A fingerprint of what the player has done: where the pieces are, trays, name, finished or not. Left out:
// the view, the time played, stacking order and locks, which change without any progress. In Kids mode loose
// pieces do not count either, because they are laid out afresh for each screen.
function sumOf(rec) {
  const st = rec.state || {}, g = Array.isArray(st.g) ? st.g : [];
  const parts = g.map(a => {
    const one = a.length === 6, home = !a[0] && !a[1] && !a[2];
    return rec.kids && one ? (home ? 'h' + a[5] : '') : a[0] + ',' + a[1] + ',' + a[2] + ':' + a.slice(5).sort((x, y) => x - y).join('.');
  }).filter(Boolean).sort();
  const text = JSON.stringify([rec.name, !!(rec.stats && rec.stats.completedAt), st.trays || null, parts]);
  return text.length.toString(36) + '-' + hashStr(text).toString(36) + hashStr(text + '#').toString(36);
}
