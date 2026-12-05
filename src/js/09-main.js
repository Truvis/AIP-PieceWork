// 09-main.js — the game's lifecycle: creating, opening, saving, finishing, exporting and importing
// puzzles, sound effects, and start-up. It is the last file, so everything above is defined by now.
/* ───────────────────────── game lifecycle ───────────────────────── */

// S = the live settings object (03-store.js). Many files read it directly, e.g. S.snap.
let S = loadSettings();

// Short sound effects made on the fly: a click when pieces join, a rising chime when the puzzle is done.
const Sound = {
  // The page's shared audio context (05b-music.js).
  ac() { return audioCtx(); },
  // A join: a burst of filtered noise (the click) plus a quick falling tone (the thud).
  snap() {
    if (!S.sound || S.volume <= 0) return;
    const a = this.ac();
    if (!a) return;
    const t = a.currentTime, v = S.volume;
    const len = Math.floor(a.sampleRate * 0.05), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = 1700 + Math.random() * 500; bp.Q.value = 1.1;
    g.gain.setValueAtTime(0.5 * v, t);
    src.connect(bp).connect(g).connect(a.destination); src.start(t);
    const o = a.createOscillator(), g2 = a.createGain();
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.08);
    g2.gain.setValueAtTime(0.22 * v, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g2).connect(a.destination); o.start(t); o.stop(t + 0.12);
  },
  // Finished: four rising notes of a C major chord (C5 E5 G5 C6).
  done() {
    if (!S.sound || S.volume <= 0) return;
    const a = this.ac();
    if (!a) return;
    const t = a.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.11); g.gain.exponentialRampToValueAtTime(0.18 * S.volume, t + i * 0.11 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.9);
      o.connect(g).connect(a.destination); o.start(t + i * 0.11); o.stop(t + i * 0.11 + 1);
    });
  },
};

// Fresh statistics for a puzzle.
const newStats = () => ({ elapsed: 0, moves: 0, hints: 0, assists: 0, startedAt: null, completedAt: null });
// Encode a canvas as WebP, falling back to JPEG where the browser cannot write WebP.
function canvasBlob(c, type = 'image/webp', q = 0.92) {
  return new Promise(res => c.toBlob(b => {
    if (b && b.type === type) res(b);
    else c.toBlob(j => res(j), 'image/jpeg', q);
  }, type, q));
}
// A 240-px-wide JPEG thumbnail as a data: URL (for the Saved puzzles list), or null if not allowed.
function thumbData(img) {
  const w = 240, h = Math.round((w * img.height) / img.width), c = makeCanvas(w, h);
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  try { return c.toDataURL('image/jpeg', 0.72); } catch { return null; }
}
// Blob ↔ data: URL, used to put an uploaded picture inside an export file and to read it back.
function blobToDataURL(b) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); }); }
function dataURLToBlob(u) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(u || '');
  if (!m) throw new Error('The export has no readable picture.');
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: m[1] || 'image/jpeg' });
}

// The game. rec = the saved record of the puzzle on the table; pz = its Puzzle model; img = its picture;
// stats = time, moves, hints and help; lastTouch = when the player last did something; running/t0 = the
// timer; reveal = the finished-picture fade.
const Game = {
  rec: null, pz: null, img: null, stats: newStats(), lastTouch: 0, running: false, t0: 0, reveal: null,
  // Play time in ms: what was saved plus the current running stretch.
  elapsed() { return (this.stats ? this.stats.elapsed : 0) + (this.running ? performance.now() - this.t0 : 0); },
  // The timer runs only while the player is active (see tick) and stops once the puzzle is solved.
  startTimer() { if (this.running || !this.pz || this.pz.complete) return; this.running = true; this.t0 = performance.now(); if (!this.stats.startedAt) this.stats.startedAt = Date.now(); },
  // Stop the timer, adding the running stretch to the saved play time.
  pauseTimer() { if (!this.running) return; this.stats.elapsed += performance.now() - this.t0; this.running = false; },
  // Called on every press: restarts the timer and records activity.
  userActed() { this.lastTouch = Date.now(); if (!document.hidden) this.startTimer(); },
  // Once a second: pause the timer after two idle minutes, drop a hint nobody followed up within 25 s, and
  // update the timer display.
  tick() {
    if (this.running && Date.now() - this.lastTouch > 120000) this.pauseTimer();
    if (Tools.hint.pid != null && Date.now() - Tools.hint.at > 25000 && Tools.hint.level < 4) Tools.clearHint();
    UI.updateTimer();
  },

  // After anything that changes the puzzle: update progress, drop a hint that no longer applies, finish
  // when solved, and save shortly afterwards.
  changed(joins) {
    const pz = this.pz;
    if (!pz) return;
    if (this.rec) this.rec.progress = pz.progress().frac;
    const H = Tools.hint;
    if (H.pid != null) { const g = pz.groupOf(H.pid); if (!g || g.locked || g.pieces.length === pz.N || (joins && g.pieces.length > 1 && H.level < 4)) Tools.clearHint(); }
    if (joins) Tools.neighborHi = [];
    UI.updateHud();
    if (pz.complete && !this.stats.completedAt) this.complete();
    this.scheduleSave();
  },
  // Save 0.9 s after the last change (so dragging many pieces does not save on every drop).
  scheduleSave: debounce(() => Game.save(), 900),
  // Save the record: piece positions, statistics, the camera and progress.
  async save() {
    if (!this.rec || !this.pz || UI.busy) return;
    const r = this.rec;
    r.state = this.pz.serialize();
    r.stats = { ...this.stats, elapsed: Math.round(this.elapsed()) };
    r.camera = { cx: (R.w / 2 - R.cam.ox) / R.cam.z, cy: (R.h / 2 - R.cam.oy) / R.cam.z, z: R.cam.z };
    r.progress = this.pz.progress().frac;
    r.updated = Date.now();
    await Store.put(r);
  },
  // Save right now (before switching puzzles, hiding the tab or closing the page).
  async flush() { this.scheduleSave.cancel(); await this.save().catch(() => {}); },

  // Forget everything about the previous puzzle's interaction state.
  resetView() {
    Input.sel.clear(); Input.focus = null; Input.hover = null; Input.held = null; Input.preview = null; Input.band = null;
    Tools.undoStack = []; Tools.hint = { pid: null, level: 0, T: null, at: 0 }; Tools.neighborHi = [];
    R.flights = []; R.flash = []; R.sprites = null; R.shadows = null; R.cacheOK = false;
    this.reveal = null;
    $('#done').hidden = true;
    UI.updateUndo(); UI.updateHintPip(0); UI.updateRotPad();
    if (UI.edgesOnly) UI.toggleEdges();
  },
  // Put a puzzle on the table: cut it from its parameters (same seed = same cut), measure piece colours,
  // restore saved positions or scatter the pieces, cut the sprites, and restore the camera or fit the view.
  async setup(rec, img, fresh) {
    UI.showBusy(fresh ? `Cutting ${fmtInt(rec.params.N)} pieces` : 'Setting out the pieces', rec.name);
    await nextFrame();
    const p = rec.params;
    const geo = buildCut({ cut: p.cut, W: p.W, H: p.H, cols: p.cols, rows: p.rows, seed: p.seed, tab: p.tab, irregular: p.irregular });
    p.N = geo.pieces.length;
    const pz = new Puzzle(p, geo);
    pieceStats(pz, img);
    const restored = !fresh && rec.state && pz.restore(rec.state, S.lockPlaced);
    if (!restored) pz.scatter(makeRng((p.seed ^ 0x5bd1e995) >>> 0));
    this.pauseTimer();
    this.resetView();
    this.pz = pz; this.rec = rec; this.img = img;
    this.stats = { ...newStats(), ...(rec.stats || {}) };
    rec.stats = this.stats;
    setGhostImage(img);
    UI.drawBox();
    await bakeSprites(pz, img, f => UI.busyProgress(f));
    if (rec.camera && !fresh && rec.camera.z) setCam({ z: rec.camera.z, ox: R.w / 2 - rec.camera.cx * rec.camera.z, oy: R.h / 2 - rec.camera.cy * rec.camera.z }, false);
    else fitAll(false);
    UI.hideBusy();
    UI.updateHud();
    lsSet(LAST_KEY, rec.id);
    if (fresh) { await this.save(); UI.toast(`${rec.name}: ${fmtInt(pz.N)} pieces are on the table. Drop pieces near their neighbours to join them.`, 4500); }
    if (pz.complete) { this.reveal = { t0: performance.now() - 5000 }; UI.showDone(); }
    requestDraw();
  },
  // Resolves true once the new puzzle is on the table. `quiet` skips the failure toast (the caller has a fallback).
  async create(opts, quiet = false) {
    await this.flush();
    UI.showBusy(opts.source.kind === 'photo' ? 'Fetching the photo' : 'Printing the picture', opts.name);
    await nextFrame(); await nextFrame();
    try {
      const [W, H] = workingSize(opts.N, opts.aspect);
      let img;
      if (opts.source.kind === 'sample') img = renderSample(sampleById(opts.source.id), W, H);
      else if (opts.source.kind === 'photo') img = await photoPicture(opts.source, W, H);
      else { const u = opts.upload, c = u.crop; img = resample(u.img, c.x, c.y, c.w, c.h, W, H); }
      const now = Date.now();
      const rec = {
        id: uid('s_'), v: 1, name: opts.name, created: now, updated: now,
        source: { ...opts.source },
        params: { W, H, cut: opts.cut, cols: opts.cols, rows: opts.rows, N: opts.N, seed: opts.seed >>> 0, tab: opts.tab, irregular: opts.irregular, rotation: opts.rotation, frame: !!opts.frame },
        state: null, stats: newStats(), progress: 0,
      };
      let blob = null;
      if (opts.source.kind === 'upload') {
        rec.thumb = thumbData(img);
        if (opts.source.img) { rec.source = { kind: 'upload', img: opts.source.img, asset: opts.source.asset || null }; }
        else {
          blob = await canvasBlob(img);
          rec.source = { kind: 'upload', img: 'img_' + rec.id, asset: null };
          const ok = await Store.putImage(rec.source.img, blob);
          if (!ok && Store.mode !== 'memory') UI.toast('The picture could not be stored in this browser, so this puzzle may not reopen later.', 6000);
        }
      }
      await this.setup(rec, img, true);
      if (blob) Store.uploadAsset(rec, blob);
      return true;
    } catch (e) {
      console.error(e);
      UI.hideBusy();
      if (!quiet) UI.toast(e && e.message === PHOTO_MISSING ? PHOTO_MISSING : 'That puzzle could not be cut: ' + (e && e.message ? e.message : 'unknown error'), 8000);
      return false;
    }
  },
  // The first puzzle (and the one after deleting the open puzzle): a photo when the photo files are reachable.
  async createDefault() {
    const o = await defaultOpts();
    if (await this.create(o, o.source.kind === 'photo')) return true;
    return o.source.kind === 'photo' ? this.create(sampleDefaultOpts()) : false;
  },
  // Reopen a saved puzzle: redraw an illustration, reload and crop a picture, or read an upload's bytes
  // from this browser (or the host's asset store), then set it up.
  async open(rec) {
    await this.flush();
    UI.showBusy('Opening ' + rec.name);
    await nextFrame();
    try {
      const { W, H } = rec.params;
      let img;
      if (rec.source.kind === 'sample') img = renderSample(sampleById(rec.source.id), W, H);
      else if (rec.source.kind === 'photo') img = await photoPicture(rec.source, W, H);
      else {
        const blob = await Store.getImage(rec);
        if (!blob) throw new Error('The picture for this puzzle is not stored on this device. Open it on the device where you started it, or import an export of it.');
        const bmp = await createImageBitmap(blob);
        img = makeCanvas(W, H);
        img.getContext('2d').drawImage(bmp, 0, 0, W, H);
      }
      await this.setup(rec, img, false);
    } catch (e) {
      console.error(e);
      UI.hideBusy();
      UI.toast(e.message || 'That puzzle could not be opened.', 8000);
      if (!this.pz) UI.openNew();
    }
  },
  // Re-cut the piece sprites (after the Edges setting changed).
  async rebake() {
    if (!this.pz || !this.img) return;
    UI.showBusy('Re-cutting the edges');
    await nextFrame();
    await bakeSprites(this.pz, this.img, f => UI.busyProgress(f));
    UI.hideBusy();
    R.cacheOK = false; requestDraw();
  },
  // Reshuffle (menu): scatter every piece again and reset the statistics; same picture, same cut.
  reshuffle() {
    const pz = this.pz;
    if (!pz) return;
    this.pauseTimer();
    pz.scatter(makeRng((Date.now() & 0x7fffffff) >>> 0));
    this.stats = newStats(); this.rec.stats = this.stats; this.reveal = null;
    Tools.undoStack = []; Tools.clearHint(); R.flights = []; R.cacheOK = false;
    $('#done').hidden = true;
    UI.updateUndo();
    fitAll(true);
    this.changed(0);
  },
  // Play again with a new cut: same picture and options, new seed.
  async recut() {
    const r = this.rec;
    if (!r) return;
    const p = r.params;
    const opts = { cut: p.cut, N: p.N, cols: p.cols, rows: p.rows, tab: p.tab, irregular: p.irregular, rotation: p.rotation, frame: p.frame, seed: (Math.random() * 2 ** 31) >>> 0, aspect: p.W / p.H, name: r.name, source: { ...r.source } };
    if (r.source.kind === 'upload') opts.upload = { img: this.img, w: p.W, h: p.H, crop: { x: 0, y: 0, w: p.W, h: p.H }, name: r.name };
    await this.create(opts);
  },
  // Solved: settle the finished puzzle into the frame (or upright), then after its animation zoom to it,
  // play the chime, fade in the clean picture and show the finish card.
  complete() {
    const pz = this.pz;
    this.pauseTimer();
    this.stats.completedAt = Date.now();
    const g = pz.groups.values().next().value;
    if (pz.p.frame && !pz.atHome(g)) { const from = { x: g.x, y: g.y, r: g.r }; pz.setT(g, 0, 0, 0); pz.updateLock(g, S.lockPlaced); flyTo(g, g.pieces.slice(), from, motionOK() ? 900 : 0); }
    else if (!pz.p.frame && Math.abs(angDiff(g.r, 0)) > 0.01) { const P = pz.center(g), d = -angDiff(g.r, 0); pz.rotateAbout(g, d, P[0], P[1]); flyTurn(g, P, d, motionOK() ? 900 : 0); }
    Tools.clearHint();
    R.cacheOK = false;
    const doneId = this.rec && this.rec.id;
    setTimeout(() => {
      if (!this.rec || this.rec.id !== doneId) return;
      this.reveal = { t0: performance.now() };
      setCam(camFor(pz.worldBox(g), 0.1), true);
      Sound.done();
      UI.showDone();
      requestDraw();
    }, motionOK() ? 950 : 0);
    this.scheduleSave();
  },

  // Export a saved puzzle as a JSON file (format 'piecework-session'). An uploaded picture travels
  // inside the file as a data: URL; pictures and illustrations travel as their id.
  async exportRec(rec) {
    if (!rec) { UI.toast('There is no puzzle to export yet.'); return; }
    if (rec === this.rec) await this.save();
    const out = { format: 'piecework-session', version: 1, exported: new Date().toISOString(), record: rec };
    if (rec.source.kind === 'upload') { const blob = await Store.getImage(rec); if (blob) out.image = await blobToDataURL(blob); }
    const slug = (rec.name || 'puzzle').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'puzzle';
    const res = await offerFile(`piecework-${slug}.json`, JSON.stringify(out), 'application/json');
    if (res === 'saved') UI.toast(`Exported “${rec.name}”.`);
    else if (res === 'failed') UI.toast('Saving files is not available in this view.');
  },
  // Import an export file, checking every number before trusting it (the file may come from anywhere).
  // The import gets a new id, so importing twice gives two copies.
  async importFile(file) {
    try {
      const data = JSON.parse(await file.text());
      const rec = data && data.record;
      if (!data || data.format !== 'piecework-session' || !rec || !rec.params) throw new Error('This file is not a Piecework export.');
      const p = rec.params;
      const okNum = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
      if (!CUTS.some(c => c.id === p.cut) || !okNum(p.W, 32, 8192) || !okNum(p.H, 32, 8192) || !okNum(p.cols, 1, 400) || !okNum(p.rows, 1, 400) || !['none', 'quarter', 'free'].includes(p.rotation)) throw new Error('This export has settings Piecework cannot use.');
      rec.id = uid('s_'); rec.updated = Date.now(); rec.name = String(rec.name || 'Imported puzzle').slice(0, 80);
      rec.source = rec.source || {};
      if (rec.source.kind === 'upload') {
        const blob = dataURLToBlob(data.image);
        rec.source = { kind: 'upload', img: 'img_' + rec.id, asset: null };
        await Store.putImage(rec.source.img, blob);
        Store.uploadAsset(rec, blob);
      } else if (rec.source.kind === 'photo') {
        if (!photoById(rec.source.id)) throw new Error('This export uses a picture that this version of Piecework does not have.');
      } else if (rec.source.kind !== 'sample') throw new Error('This export has no picture.');
      await Store.put(rec);
      UI.toast(`Imported “${rec.name}”.`, 6000, { label: 'Open it', run: () => { $('#dlgSessions').open && $('#dlgSessions').close(); Game.open(rec); } });
      if ($('#dlgSessions').open) UI.renderSessions(Store.list());
    } catch (e) { UI.toast(e.message || 'That file could not be imported.', 7000); }
  },
};

// A photo puzzle's picture: the stored crop of the photo, resampled to the working size.
async function photoPicture(src, W, H) {
  const p = photoById(src.id);
  if (!p) throw new Error('This puzzle uses a picture that this version of Piecework does not have.');
  const pic = await PhotoLib.load(p);
  const c = photoCropPx(src.crop, pic.width, pic.height);
  return resample(pic, c.x, c.y, c.w, c.h, W, H);
}
// The first puzzle's options: Tiger at Rest (Resting Buck on a tall screen), 150 pieces, classic cut,
// quarter turns. Without the picture files it falls back to an illustration.
async function defaultOpts() {
  if (!(await PhotoLib.available())) return sampleDefaultOpts();
  const portrait = window.innerHeight > window.innerWidth * 1.1;
  const p = photoById(portrait ? 'resting-buck' : 'tiger-at-rest'), aspect = p.w / p.h;
  const f = fitGrid('classic', 150, aspect * 1000, 1000);
  return { cut: 'classic', N: f.count, cols: f.cols, rows: f.rows, tab: 0.1, irregular: 0.5, rotation: 'quarter', frame: true, seed: (Math.random() * 2 ** 31) >>> 0, aspect, source: { kind: 'photo', id: p.id, crop: { x: 0, y: 0, w: 1, h: 1 } }, name: p.name };
}
// The illustration fallback: Meadow (meadow-2), 3:2, or 3:4 on a tall screen.
function sampleDefaultOpts() {
  const portrait = window.innerHeight > window.innerWidth * 1.1;
  const s = sampleById('meadow-2'), aspect = portrait ? 0.75 : 1.5;
  const f = fitGrid('classic', 150, aspect * 1000, 1000);
  return { cut: 'classic', N: f.count, cols: f.cols, rows: f.rows, tab: 0.1, irregular: 0.5, rotation: 'quarter', frame: true, seed: (Math.random() * 2 ** 31) >>> 0, aspect, source: { kind: 'sample', id: s.id }, name: s.name };
}

// Start-up: renderer, theme, mat, interface, input and settings; timers and page events; then open the
// last puzzle played (or the most recent one), waiting briefly for account sync if there is none
// locally, and make the default puzzle when there is nothing to open. hot = state handed over by a host
// that reloads the page in place (claude.ai), used to reopen the same puzzle.
async function start(hot) {
  hot = hot || {};
  initRender($('#table'));
  applyTheme();
  buildMat();
  UI.init();
  initInput();
  applyAllSettings();
  setInterval(() => Game.tick(), 1000);
  // Hidden tab: pause the timer and save at once; the music pauses too.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { Game.pauseTimer(); Game.flush(); cloudFlush(); }
    Music.visibility();
  });
  // Browsers only allow sound after the person interacts; any press may (re)start the chosen music.
  for (const ev of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(ev, () => Music.kick(), true);
  // Leaving the page: save at once.
  window.addEventListener('pagehide', () => { Game.flush(); cloudFlush(); });
  // Re-read the accent colour when the system switches between light and dark.
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { R.markColor = null; requestDraw(); });
  // A host that reloads the page in place can ask for a snapshot first (claude.ai only).
  try { window.claude?.hot?.snapshot?.(() => { Game.flush(); return { sid: Game.rec && Game.rec.id }; }); } catch { /* not in a viewer */ }

  await Store.init();
  const cloudReady = cloudInit();
  let rec = null;
  const want = hot.sid || lsGet(LAST_KEY);
  if (want) rec = await Store.get(want);
  if (!rec) { const list = await Store.refresh().catch(() => []); rec = list[0] || null; }
  if (!rec && Cloud.state === 'connecting') {
    await Promise.race([cloudReady, sleep(2500)]);
    if (Cloud.state === 'on') { const list = await Store.refresh().catch(() => []); rec = list[0] || null; }
  }
  if (rec) await Game.open(rec);
  if (!Game.pz) await Game.createDefault();

  // When account sync connects late: merge synced puzzles and offer newer progress from another device.
  cloudReady.then(async ok => {
    if (!ok) return;
    const before = Store.index.size;
    await Store.refresh();
    const cur = Game.rec && Store.index.get(Game.rec.id);
    if (cur && cur !== Game.rec && (cur.updated || 0) > (Game.rec.updated || 0) + 5000) {
      Store.index.set(Game.rec.id, Game.rec);
      UI.toast('Newer progress on this puzzle was saved from another device.', 12000, { label: 'Load it', run: () => Game.open(cur) });
    } else if (Store.index.size > before) {
      UI.toast(`Found ${Store.index.size - before} more saved puzzle${Store.index.size - before === 1 ? '' : 's'} in your account.`, 9000, { label: 'Show', run: () => UI.openSessions() });
    }
    if (Game.rec) cloudQueue(Game.rec);
  });
}

// A small handle for the automated tests in test/ (and for poking around in the browser console).
window.__piecework = { Game, Tools, Input, R, Store, Cloud, Music, UI, NewDlg, PhotoLib, photoIds: () => PHOTO_SHOWN.map(p => p.id), drawnIds: () => DRAWN.map(d => d.id), hitAt: (x, y) => { const [wx, wy] = s2w(x, y), h = hitTest(wx, wy); return h ? h.pid : null; }, motionOK: () => motionOK(), renderMusic: renderMusicOffline, musicStyles: () => MUSIC_STYLES.map(m => m[0]), settings: () => S, setSetting, sampleIds: () => SAMPLES.map(s => s.id), renderSample: (id, w, h) => renderSample(sampleById(id), w, h), bench: n => { const t0 = performance.now(); for (let i = 0; i < n; i++) renderScene(R.ctx, null); return (performance.now() - t0) / n; } };
// Start now, or when a host that reloads pages in place says it is ready.
if (window.claude && window.claude.hot && typeof window.claude.hot.ready === 'function') window.claude.hot.ready(start);
else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
