// 03-store.js — saving. Settings live in localStorage; puzzles and uploaded pictures live in IndexedDB
// (or in memory when the browser blocks storage). A host page that provides window.claude (the claude.ai
// artifact viewer) can also sync puzzles to the viewer's account and offer downloads. The Docker image keeps
// them on its server as well (03c-sync.js). On GitHub Pages, any other web host, or as a single file there is
// neither, so everything stays in the visitor's browser.
/* ───────────────────────── persistence ─────────────────────────
   Sessions are written to IndexedDB on this device first. Inside claude.ai,
   when the db capability is available, the same record is also synced to the
   viewer's private data/users/<id>/ area so progress follows them between
   devices. Uploaded pictures go to the artifact's asset store when the viewer
   may upload there; otherwise they stay on this device. */

// localStorage keys: the settings object, and the id of the puzzle played last. TAB_KEY is in
// sessionStorage: the puzzle of this particular tab, so reloading one of several tabs brings back its own.
const SETTINGS_KEY = 'piecework:settings:v1', LAST_KEY = 'piecework:last', TAB_KEY = 'piecework:tab';
// Every setting and its default. Saved settings are merged over these, so a setting added in a later
// version simply starts at its default. The Settings dialog (08-ui.js) labels and explains each one.
const DEFAULT_SETTINGS = {
  theme: 'system', mat: 'baize', matCustom: '#3a5a6e',
  pickup: 'drag', touchPickup: 'drag', emptyDrag: 'pan', wheel: 'zoom',
  snap: 'normal', snapPreview: false, joinFlash: false, snapFrame: true, lockPlaced: true,
  rotRight: true, rotWheel: true, rotDouble: false, rotRightDrag: true, rotArrows: true,
  keyCW: 'KeyE', keyCCW: 'KeyQ', rotTap: true, rotTwist: true, rotButtons: true,
  rotStep: 15, rotPivot: 'pointer', rotInvert: false, rotAnim: 'fast', autoUpright: false,
  edges: 'subtle', shadows: true, frameOutline: true, ghost: 0, showTimer: true,
  reduceMotion: 'system', hintPan: true, sound: true, volume: 0.6,
  music: 'off', musicVolume: 0.5, musicLast: 'pads', musicOwnName: '',
  // The tray panel is open; Kids mode is on; kidsN = the piece count picked last in Kids mode; adult = the
  // settings Kids mode replaced, put back when it ends (08c-kids.js).
  // mixCuts = Next puzzle also picks another cut style.
  traysOpen: false, mixCuts: true, kids: false, kidsN: 12, adult: null,
  // To change a default for people who already saved settings, bump settingsRev and add a migration
  // to loadSettings below.
  settingsRev: 2,
};
// The saved settings over the defaults; any problem (storage blocked, bad JSON) gives the defaults.
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    // rev 2: outlines around fitting pieces are off by default, also for settings saved before
    if (!(saved.settingsRev >= 2)) { delete saved.snapPreview; delete saved.joinFlash; saved.settingsRev = 2; }
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch { return { ...DEFAULT_SETTINGS }; }
}
// Save the settings; silently skipped when the browser blocks storage.
function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* storage blocked */ } }
// localStorage get and set that never throw; setting null removes the key.
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage blocked */ } };

const ssGet = k => { try { return sessionStorage.getItem(k); } catch { return null; } };
const ssSet = (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* storage blocked */ } };

// Reject with Error(label) if promise p has not settled within ms milliseconds.
const withTimeout = (p, ms, label = 'timeout') => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(label)), ms))]);

/* IndexedDB with an in-memory fallback */
const Local = (() => {
  // dbp: the opening database (a promise). mem: Maps used instead once IndexedDB proves unavailable.
  let dbp = null, mem = null;
  const memStore = () => (mem ||= { sessions: new Map(), images: new Map() });
  // Open, or create, the 'piecework' database: 'sessions' (saved puzzles, keyed by id) and 'images'
  // (uploaded pictures).
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      let req;
      try { req = indexedDB.open('piecework', 1); } catch (e) { rej(e); return; }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('images')) d.createObjectStore('images');
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error || new Error('indexedDB failed'));
      req.onblocked = () => rej(new Error('indexedDB blocked'));
    });
    return dbp;
  }
  // Run fn in a transaction on one store and resolve with its request's result once the transaction
  // completes. In memory mode fn gets the Map instead (and null for the store).
  async function tx(store, mode, fn) {
    if (mem) return fn(null, memStore()[store]);
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), s = t.objectStore(store);
      let out;
      const r = fn(s, null);
      if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('aborted'));
    });
  }
  return {
    // Use IndexedDB if it opens within 4 s, otherwise memory (some private or embedded browser views block
    // it or never answer). Returns 'local' or 'memory'.
    async init() {
      try { await withTimeout(open(), 4000, 'indexedDB slow'); return 'local'; }
      catch { memStore(); return 'memory'; }
    },
    // True when nothing will survive closing the page.
    get isMemory() { return !!mem; },
    // Saved puzzles: list, read, write, delete.
    all: () => tx('sessions', 'readonly', (s, m) => (m ? Array.from(m.values()) : s.getAll())),
    get: id => tx('sessions', 'readonly', (s, m) => (m ? m.get(id) : s.get(id))),
    put: rec => tx('sessions', 'readwrite', (s, m) => (m ? void m.set(rec.id, rec) : s.put(rec))),
    del: id => tx('sessions', 'readwrite', (s, m) => (m ? void m.delete(id) : s.delete(id))),
    // Change one saved puzzle depending on what is stored right now, in one step that nothing can come between.
    // fn gets the stored record (or null) and returns the new one, null to delete it, or undefined to leave it
    // alone. Resolves true when something was changed.
    async edit(id, fn) {
      let done = false;
      const apply = (cur, put, del) => { const v = fn(cur || null); if (v === undefined) return; if (v === null) del(); else put(v); done = true; };
      await tx('sessions', 'readwrite', (s, m) => {
        if (m) apply(m.get(id), v => m.set(id, v), () => m.delete(id));
        else s.get(id).onsuccess = e => apply(e.target.result, v => s.put(v), () => s.delete(id));
      });
      return done;
    },
    // Uploaded pictures: stored as raw bytes plus their MIME type.
    async putImg(k, blob) {
      const buf = await blob.arrayBuffer();
      return tx('images', 'readwrite', (s, m) => (m ? void m.set(k, { type: blob.type, buf }) : s.put({ type: blob.type, buf }, k)));
    },
    async getImg(k) {
      const v = await tx('images', 'readonly', (s, m) => (m ? m.get(k) : s.get(k)));
      return v ? new Blob([v.buf], { type: v.type || 'image/jpeg' }) : null;
    },
    delImg: k => tx('images', 'readwrite', (s, m) => (m ? void m.delete(k) : s.delete(k))),
  };
})();

// State of the optional account sync: 'standalone' (no host API), 'connecting', 'on' or 'off'.
const Cloud = { state: 'standalone', col: null, assets: null, downloads: null, note: '', queue: new Map(), busy: false, timer: 0 };

// Connect to the host's APIs when there are any. Downloads and the asset store are optional extras;
// sync needs both the per-user database and the viewer's id. Resolves true when sync is on.
async function cloudInit() {
  if (!window.claude || typeof window.claude.use !== 'function') { Cloud.state = 'standalone'; return false; }
  Cloud.state = 'connecting';
  window.claude.use('downloads').then(d => { Cloud.downloads = d; }).catch(() => {});
  window.claude.use('assets').then(a => { Cloud.assets = a; }).catch(() => {});
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const id = db && user ? await user.id() : null;
    if (!id) { Cloud.state = 'off'; return false; }
    Cloud.col = db.collection('data/users/' + id);
    Cloud.state = 'on';
    return true;
  } catch (e) {
    Cloud.state = 'off';
    return false;
  }
}
// React to a sync error: a note for a full store or an oversized puzzle; permission withdrawn turns
// sync off for the rest of the visit.
function cloudFailed(e) {
  const code = e && e.code;
  if (code === 'quota_exceeded') Cloud.note = 'Account storage is full; new progress is kept on this device.';
  else if (code === 'revoked' || code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed') { Cloud.state = 'off'; }
  else if (code === 'invalid_argument') Cloud.note = 'One puzzle is too large to sync; it is kept on this device.';
}
// Saved puzzles in the viewer's own synced area (document ids start with 's_').
async function cloudList() {
  if (Cloud.state !== 'on') return [];
  try {
    const snap = await withTimeout(Cloud.col.get(), 12000);
    return snap.docs.filter(d => d.exists && d.id.startsWith('s_')).map(d => ({ ...d.data(), id: d.id }));
  } catch (e) { cloudFailed(e); return []; }
}
// Queue a puzzle for upload; uploads happen 4 s after the last change, so dragging does not spam them.
function cloudQueue(rec) {
  if (Cloud.state !== 'on') return;
  Cloud.queue.set(rec.id, rec);
  clearTimeout(Cloud.timer);
  Cloud.timer = setTimeout(cloudFlush, 4000);
}
// Upload queued puzzles one at a time. Records over about 240 KB stay on this device; a briefly
// unavailable service gets one retry after 1.5–3 s.
async function cloudFlush() {
  if (Cloud.busy || Cloud.state !== 'on') return;
  Cloud.busy = true;
  try {
    while (Cloud.queue.size) {
      const [id, rec] = Cloud.queue.entries().next().value;
      Cloud.queue.delete(id);
      const body = JSON.parse(JSON.stringify(rec));
      if (JSON.stringify(body).length > 240000) { Cloud.note = 'One puzzle is too large to sync; it is kept on this device.'; continue; }
      try { await Cloud.col.doc(id).set(body); }
      catch (e) {
        if (e && e.code === 'unavailable') { await sleep(1500 + Math.random() * 1500); try { await Cloud.col.doc(id).set(body); } catch (e2) { cloudFailed(e2); } }
        else cloudFailed(e);
      }
    }
  } finally { Cloud.busy = false; }
}
// Remove a puzzle from the synced area.
async function cloudDelete(id) {
  if (Cloud.state !== 'on') return;
  Cloud.queue.delete(id);
  try { await Cloud.col.doc(id).delete(); } catch (e) { cloudFailed(e); }
}

// The store the game uses: an in-memory index of saved puzzles, backed by Local (and Cloud when on).
const Store = {
  mode: 'local',
  index: new Map(),            // id → record (latest known, local or synced)
  // Choose IndexedDB or memory.
  async init() { this.mode = await Local.init(); },
  // Load local records, then merge synced ones. A synced copy wins when it is more than a second newer,
  // and is then written back locally.
  async refresh() {
    if (Sync.base) await withTimeout(Sync.round(), 6000).catch(() => {});
    let local = [];
    try { local = (await Local.all()) || []; } catch { local = []; }
    // A puzzle deleted in another tab is gone here too (never the one on the table, which is about to be saved).
    if (local.length) { const ids = new Set(local.map(r => r && r.id)); for (const id of [...this.index.keys()]) if (!ids.has(id) && !(Game.rec && Game.rec.id === id)) this.index.delete(id); }
    for (const r of local) if (r && r.id) this.index.set(r.id, r);
    const remote = await cloudList();
    for (const r of remote) {
      const have = this.index.get(r.id);
      if (!have || (r.updated || 0) > (have.updated || 0) + 1000) {
        this.index.set(r.id, r);
        Local.put(r).catch(() => {});
      }
    }
    return this.list();
  },
  // Every saved puzzle, most recently played first.
  list() { return Array.from(this.index.values()).sort((a, b) => (b.updated || 0) - (a.updated || 0)); },
  // One saved puzzle by id: from the index, else from IndexedDB; null if there is none.
  async get(id) {
    if (this.index.has(id)) return this.index.get(id);
    try { const r = await Local.get(id); if (r) this.index.set(id, r); return r || null; } catch { return null; }
  },
  // The copy on disk, past the index: another tab may have saved a newer one since this tab last looked.
  async fresh(id) {
    try { const r = await Local.get(id); if (r) this.index.set(id, r); return r || null; } catch { return this.index.get(id) || null; }
  },
  // Unfinished puzzles made from the same picture, most recently played first.
  unfinished(src, kids = false) {
    const key = pictureKey(src);
    return key ? this.list().filter(r => !!r.kids === kids && pictureKey(r.source) === key && !(r.stats && r.stats.completedAt) && !isSecret(r)) : [];
  },
  // Save a puzzle locally and, unless cloud is false, queue it for sync.
  async put(rec, { cloud = true } = {}) {
    this.index.set(rec.id, rec);
    try { await Local.put(rec); } catch { /* memory only */ }
    if (cloud) cloudQueue(rec);
    Sync.soon();
  },
  // Delete a puzzle, and its uploaded picture once no other saved puzzle uses that picture.
  async remove(id) {
    const rec = this.index.get(id);
    this.index.delete(id);
    try { await Local.del(id); } catch { /* ignore */ }
    cloudDelete(id);
    if (rec) Sync.deleted(rec);
    if (rec && rec.source && rec.source.kind === 'upload') {
      const others = this.list().filter(r => r.source && r.source.img === rec.source.img);
      if (!others.length) {
        Local.delImg(rec.source.img).catch(() => {});
        if (rec.source.asset && Cloud.assets) Cloud.assets.delete(rec.source.asset).catch(() => {});
      }
    }
  },
  // Store an uploaded picture's bytes; returns false when storage failed.
  async putImage(key, blob) { try { await Local.putImg(key, blob); return true; } catch { return false; } },
  // An uploaded picture's bytes: from this browser, else from the host's asset store (then kept locally).
  async getImage(rec) {
    const src = rec.source || {};
    try { const b = await Local.getImg(src.img); if (b) return b; } catch { /* fall through */ }
    const got = await Sync.picture(src.img);
    if (got) { Local.putImg(src.img, got).catch(() => {}); return got; }
    if (src.asset) {
      try {
        const res = await withTimeout(fetch('/_blob/' + src.asset), 20000);
        if (res.ok) { const b = await res.blob(); Local.putImg(src.img, b).catch(() => {}); return b; }
      } catch { /* not reachable here */ }
    }
    return null;
  },
  // Copy an uploaded picture to the host's asset store so the puzzle opens on the viewer's other devices.
  async uploadAsset(rec, blob) {
    if (!Cloud.assets || !rec.source || rec.source.asset) return;
    try {
      const r = await Cloud.assets.upload(blob, { type: blob.type || 'image/jpeg' });
      rec.source.asset = r.id;
      await this.put(rec);
    } catch { /* stays on this device */ }
  },
  // One sentence for the Saved puzzles dialog saying where progress is kept.
  describe() {
    if (Sync.base) return Sync.describe();
    if (Cloud.state === 'on') return { on: true, text: Cloud.note || 'Saved to your account and this browser. Progress follows you to other devices.' };
    if (Cloud.state === 'connecting') return { on: false, text: 'Connecting to your account…' };
    if (this.mode === 'memory') return { on: false, text: 'This browser view blocks storage. Progress lasts until you close the page; use Export to keep a copy.' };
    return { on: false, text: 'Saved in this browser. Use Export to move one puzzle to another device, or Back up all for every puzzle.' };
  },
};

// Give the user a file: through the host's download API when there is one, otherwise with a temporary
// link that has a download attribute. Returns 'saved', 'declined' or 'failed'.
async function offerFile(filename, data, mime) {
  if (Cloud.downloads) {
    try { await Cloud.downloads.save({ filename, data }); return 'saved'; }
    catch (e) { if (e && e.code === 'declined') return 'declined'; }
  }
  // A host that injects window.claude runs the page sandboxed, where link downloads do not work either.
  if (window.claude) return 'failed';
  try {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'saved';
  } catch { return 'failed'; }
}
