// 09-main.js — the game's lifecycle: creating, opening, saving, finishing, exporting and importing
// puzzles, sound effects, and start-up. It is the last file, so everything above is defined by now.
/* ───────────────────────── game lifecycle ───────────────────────── */

// S = the live settings object (03-store.js). Many files read it directly, e.g. S.snap.
let S = loadSettings();

// Short sound effects made on the fly: a click when pieces join, a rising chime when the puzzle is done.
// In Kids mode each join also rings a note, and the notes climb as the picture fills up.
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
    if (S.kids && Game.pz) {
      // Two octaves of a pentatonic scale: any two of its notes sound well together.
      const semis = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], f = 392 * 2 ** (semis[Math.min(10, Math.floor(Game.pz.progress().frac * 11))] / 12);
      const n = a.createOscillator(), g3 = a.createGain();
      n.type = 'triangle'; n.frequency.value = f;
      g3.gain.setValueAtTime(0.0001, t); g3.gain.exponentialRampToValueAtTime(0.2 * v, t + 0.015); g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      n.connect(g3).connect(a.destination); n.start(t); n.stop(t + 0.55);
    }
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
// timer; reveal = the finished-picture fade; dirty = something changed since the last save; away = the
// puzzle was moved to another tab, so this one must not save it any more (03b-tabs.js).
const Game = {
  rec: null, pz: null, img: null, stats: newStats(), lastTouch: 0, running: false, t0: 0, reveal: null, dirty: false, savedTime: 0, away: false,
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
    Kids.tick();
  },

  // After anything that changes the puzzle: update progress, drop a hint that no longer applies, finish
  // when solved, and save shortly afterwards.
  changed(joins) {
    const pz = this.pz;
    if (!pz) return;
    this.dirty = true;
    if (this.rec) this.rec.progress = pz.progress().frac;
    const H = Tools.hint;
    if (H.pid != null) { const g = pz.groupOf(H.pid); if (!g || g.locked || g.pieces.length === pz.N || (joins && g.pieces.length > 1 && H.level < 4)) Tools.clearHint(); }
    if (joins) Tools.neighborHi = [];
    UI.updateHud();
    Trays.sync();
    if (pz.complete && !this.stats.completedAt) this.complete();
    this.scheduleSave();
  },
  // Save 0.9 s after the last change (so dragging many pieces does not save on every drop).
  scheduleSave: debounce(() => Game.save(), 900),
  // Save the record: piece positions, statistics, the camera and progress.
  async save() {
    if (!this.rec || !this.pz || UI.busy || this.away) return;
    const r = this.rec;
    this.dirty = false;
    r.state = this.pz.serialize();
    r.stats = { ...this.stats, elapsed: Math.round(this.elapsed()) };
    r.camera = { cx: (R.w / 2 - R.cam.ox) / R.cam.z, cy: (R.h / 2 - R.cam.oy) / R.cam.z, z: R.cam.z };
    r.progress = this.pz.progress().frac;
    r.updated = Date.now();
    this.savedTime = r.stats.elapsed;
    await Store.put(r);
  },
  // Save right now (before switching puzzles, hiding the tab or closing the page), if there is anything new.
  // An untouched puzzle is not written again: a tab left open for days must not, on closing, put its old
  // copy over the progress made since then in another tab.
  async flush() {
    this.scheduleSave.cancel();
    if (!this.dirty && Math.round(this.elapsed()) === this.savedTime) return;
    await this.save().catch(() => {});
  },
  // Another tab wants this puzzle: put down what is held, save, and stop saving. The table is covered until
  // the player asks for the puzzle back.
  async leave() {
    if (Input.held) dropHeld();
    this.pauseTimer();
    await this.flush();
    this.away = true;
    $('#awayName').textContent = this.rec ? this.rec.name : '';
    $('#away').hidden = false;
  },
  async back() {
    const id = this.rec && this.rec.id;
    await Tabs.take(id);
    const rec = await Store.fresh(id);
    this.away = false; this.dirty = false;
    $('#away').hidden = true;
    if (rec) await this.open(rec); else { this.rec = null; await this.createDefault(); }
  },
  // Take over a newer state of the puzzle on the table (from another device). When only the pieces moved it
  // slips in without cutting everything again, and the view stays where it is.
  async adopt(rec) {
    const pz = this.pz;
    this.dirty = false; this.savedTime = Math.round(this.elapsed()); this.scheduleSave.cancel();
    if (!pz || JSON.stringify(rec.params) !== JSON.stringify(this.rec.params) || !pz.restore(rec.state, S.lockPlaced)) { await this.open(rec); return; }
    this.pauseTimer();
    this.rec = rec; Store.index.set(rec.id, rec);
    this.stats = { ...newStats(), ...(rec.stats || {}) }; rec.stats = this.stats;
    this.savedTime = Math.round(this.stats.elapsed);
    Input.sel.clear(); Input.focus = null; Input.hover = null;
    Tools.undoStack = []; Tools.clearHint(); R.flights = []; R.flash = []; R.cacheOK = false;
    this.reveal = pz.complete ? { t0: performance.now() - 5000 } : null;
    $('#done').hidden = true;
    Trays.reset(); Trays.layout(); Trays.sync(true); Kids.paint(); UI.drawBox();
    if (S.kids && !pz.complete) { Kids.tidy(); fitAll(false); this.dirty = false; }
    if (pz.complete && !S.kids) UI.showDone();
    UI.updateUndo(); UI.updateRotPad(); UI.updateHud();
    UI.toast('Picked up newer progress from another device.');
    requestDraw();
  },
  // The tab is looked at again. If it was asleep, another tab may have played on in the meantime.
  async wake() {
    const r = this.rec;
    if (!r || this.away || UI.busy || Store.mode !== 'local') return;
    const had = r.updated || 0;
    let now = null;
    try { now = await Local.get(r.id); } catch { return; }
    if (now && this.rec === r && (now.updated || 0) > Math.max(had, r.updated || 0)) { Store.index.set(now.id, now); this.dirty = false; this.savedTime = Math.round(this.elapsed()); await this.open(now); UI.toast('Picked up the progress you made in another tab.'); }
    Sync.round();
  },

  // Forget everything about the previous puzzle's interaction state.
  resetView() {
    Input.sel.clear(); Input.focus = null; Input.hover = null; Input.held = null; Input.preview = null; Input.band = null;
    Tools.undoStack = []; Tools.hint = { pid: null, level: 0, T: null, at: 0 }; Tools.neighborHi = [];
    R.flights = []; R.flash = []; R.sprites = null; R.shadows = null; R.cacheOK = false;
    this.reveal = null; this.solved = null;
    $('#done').hidden = true;
    Trays.reset(); Kids.stopConfetti();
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
    if (!restored) this.layOut(pz, rec, makeRng((p.seed ^ 0x5bd1e995) >>> 0));
    this.pauseTimer();
    this.resetView();
    this.pz = pz; this.rec = rec; this.img = img;
    this.stats = { ...newStats(), ...(rec.stats || {}) };
    rec.stats = this.stats;
    this.away = false; this.dirty = false; this.savedTime = Math.round(this.stats.elapsed);
    $('#away').hidden = true;
    setGhostImage(img);
    UI.drawBox();
    await bakeSprites(pz, img, f => UI.busyProgress(f));
    Trays.layout(); Kids.paint();
    // A child's puzzle comes back tidy, laid out for this screen (it may have been started on another).
    if (S.kids && rec.kids && !pz.complete) Kids.tidy();
    if (rec.camera && !fresh && !S.kids && rec.camera.z > 0 && [rec.camera.z, rec.camera.cx, rec.camera.cy].every(Number.isFinite)) setCam({ z: rec.camera.z, ox: R.w / 2 - rec.camera.cx * rec.camera.z, oy: R.h / 2 - rec.camera.cy * rec.camera.z }, false);
    else fitAll(false);
    UI.hideBusy();
    UI.updateHud();
    lsSet(LAST_KEY, rec.id); ssSet(TAB_KEY, rec.id);
    this.dirty = false;
    if (fresh) { Played.started(rec.source, p.cut); Mix.began(); await this.save(); UI.toast(`${rec.name}: ${fmtInt(pz.N)} pieces are on the table. ${isSecret(rec) ? 'What they show is a secret until the last one. Stuck? The picture button has a clue.' : 'Drop pieces near their neighbours to join them.'}`, isSecret(rec) ? 7000 : 4500); }
    if (pz.complete) { this.reveal = { t0: performance.now() - 5000 }; if (S.kids) Kids.paint(); else UI.showDone(); }
    requestDraw();
  },
  // First layout of the pieces: scattered round the frame, or beside it in Kids mode.
  layOut(pz, rec, rng) {
    pz.scatter(rng);
    if (rec.kids) pz.besideFrame(rng, Kids.laidFor = S.kids ? Kids.viewAspect() : R.w / R.h);
  },
  // Resolves true once the new puzzle is on the table. `quiet` skips the failure toast (the caller has a fallback).
  async create(opts, quiet = false) {
    await this.flush();
    UI.showBusy(opts.mystery ? 'Choosing a picture' : opts.source.kind === 'photo' ? 'Fetching the photo' : 'Printing the picture', opts.name);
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
        // goal = the piece count asked for (a cut only comes close to it); kids = made in Kids mode;
        // day = the day number of a puzzle of the day; mystery = the picture is a secret (02h-mystery.js).
        goal: opts.goal || opts.N, ...(opts.kids ? { kids: true } : {}), ...(opts.day ? { day: opts.day } : {}), ...(opts.mystery ? { mystery: true } : {}),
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
    Played.load();
    if (Played.recent.length) return this.next();
    const o = await defaultOpts();
    if (await this.create(o, o.source.kind === 'photo')) return true;
    return o.source.kind === 'photo' ? this.create(sampleDefaultOpts()) : false;
  },
  // A new puzzle chosen for the player (Next puzzle, Surprise me): a picture they have not had, unlike the
  // last few, with the same number of pieces and rotation as before, and (setting) another cut.
  async next(from = this.rec) {
    const p = from && from.params, N = (from && from.goal) || (p && p.N) || 150;
    const pool = varietyPool(await PhotoLib.available(), N);
    const o = { N, rotation: p ? p.rotation : 'quarter', frame: p ? p.frame : true, cut: S.mixCuts || !p ? Mix.nextCut() : p.cut };
    if (p) { o.tab = p.tab; o.irregular = p.irregular; }
    const it = Mix.next(pool);
    if (await this.create(pictureOpts(it, o), PHOTO_INDEX.has(it.id))) return true;
    return this.create(pictureOpts(Mix.next(DRAWN), o));
  },
  // A puzzle whose picture is a secret: one the player has not had, from `items` or from everything there is. o =
  // the options chosen in the New puzzle dialog; without them it is made like Next puzzle.
  async mystery(o = null, items = null) {
    const photos = await PhotoLib.available(), r = this.rec && !this.rec.kids ? this.rec : null, p = r && r.params;
    o = o || { N: (r && r.goal) || (p && p.N) || 150, rotation: p ? p.rotation : 'quarter', frame: p ? p.frame : true, cut: S.mixCuts || !p ? Mix.nextCut() : p.cut, ...(p ? { tab: p.tab, irregular: p.irregular } : {}) };
    // (Today's puzzle would give itself away by being today's.)
    const fits = list => list.filter(it => it !== Mix.daily().item && (photos || !PHOTO_INDEX.has(it.id)));
    const pool = items && fits(items).length ? fits(items) : fits(varietyPool(photos, o.N));
    const make = it => ({ ...pictureOpts(it, o), name: mysteryName(), mystery: true }), it = Mix.next(pool);
    if (await this.create(make(it), PHOTO_INDEX.has(it.id))) return true;
    return PHOTO_INDEX.has(it.id) ? this.create(make(Mix.next(DRAWN))) : false;
  },
  // The secret is out: solved, or the player wants to see it. From now on it is a puzzle like any other.
  unveil() {
    const r = this.rec;
    if (!r || !r.mystery) return;
    r.name = unveiledName(r);
    delete r.mystery; delete r.clues;
    R.cacheOK = false;
    UI.updateHud(); UI.drawBox();
    this.changed(0);
    requestDraw();
  },
  // The puzzle of the day: the one already begun today, or a new cut of it.
  async daily() {
    const d = Mix.daily(), had = Store.list().find(r => r.day === d.day && !r.kids);
    if (had) { if (this.rec && this.rec.id === had.id) return; await this.openHere(had); return; }
    if (!(await PhotoLib.available())) { UI.toast(PHOTO_MISSING, 6000); return; }
    const p = this.rec && !this.rec.kids ? this.rec.params : null;
    await this.create({ ...pictureOpts(d.item, { N: (this.rec && this.rec.goal) || 150, rotation: p ? p.rotation : 'quarter', frame: true, cut: d.cut }), seed: d.seed, day: d.day });
  },
  // Open a saved puzzle the player picked, taking it over from another tab if it is open there.
  async openHere(rec) {
    await this.flush();
    if ((await Tabs.others()).has(rec.id)) { await Tabs.take(rec.id); rec = (await Store.fresh(rec.id)) || rec; UI.toast('This puzzle was open in another tab. It is here now.', 4500); }
    await this.open(rec);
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
    this.layOut(pz, this.rec, makeRng((Date.now() & 0x7fffffff) >>> 0));
    this.stats = newStats(); this.rec.stats = this.stats; this.reveal = null; this.solved = null;
    Tools.undoStack = []; Tools.clearHint(); R.flights = []; R.cacheOK = false;
    $('#done').hidden = true;
    UI.updateUndo();
    Trays.layout();
    fitAll(true);
    this.changed(0);
  },
  // Play again with a new cut: same picture and options, new seed.
  async recut() {
    const r = this.rec;
    if (!r) return;
    const p = r.params;
    const opts = { cut: p.cut, N: p.N, cols: p.cols, rows: p.rows, tab: p.tab, irregular: p.irregular, rotation: p.rotation, frame: p.frame, seed: (Math.random() * 2 ** 31) >>> 0, aspect: p.W / p.H, name: r.name, source: { ...r.source }, goal: r.goal, kids: r.kids };
    if (r.source.kind === 'upload') opts.upload = { img: this.img, w: p.W, h: p.H, crop: { x: 0, y: 0, w: p.W, h: p.H }, name: r.name };
    await this.create(opts);
  },
  // Solved: settle the finished puzzle into the frame (or upright), then after its animation zoom to it,
  // play the chime, fade in the clean picture and show the finish card.
  complete() {
    const pz = this.pz;
    this.pauseTimer();
    const wasSecret = !!(this.rec && this.rec.mystery);
    this.stats.completedAt = Date.now();
    if (wasSecret) { this.solved = pictureFacts(this.rec.source); this.unveil(); }
    Played.finished(this.rec && this.rec.source);
    Trays.layout();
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
      if (S.kids) Kids.done(); else UI.showDone();
      requestDraw();
    }, motionOK() ? 950 : 0);
    this.scheduleSave();
  },

  // Export a saved puzzle as a JSON file (format 'piecework-session'). An uploaded picture travels
  // inside the file as a data: URL; pictures and illustrations travel as their id.
  async exportRec(rec) {
    if (!rec) { UI.toast('There is no puzzle to export yet.'); return; }
    if (rec === this.rec) await this.save();
    const out = { format: 'piecework-session', version: 1, exported: new Date().toISOString(), ...(await this.packed(rec)) };
    const slug = (rec.name || 'puzzle').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'puzzle';
    const res = await offerFile(`piecework-${slug}.json`, JSON.stringify(out), 'application/json');
    if (res === 'saved') UI.toast(`Exported “${rec.name}”.`);
    else if (res === 'failed') UI.toast('Saving files is not available in this view.');
  },
  // A saved puzzle as it goes into a file, with its picture when that is the player's own.
  async packed(rec) {
    const out = { record: { ...rec, sync: undefined } };
    if (rec.source.kind === 'upload') { const blob = await Store.getImage(rec); if (blob) out.image = await blobToDataURL(blob); }
    return out;
  },
  // Back up every saved puzzle, and the list of pictures played, in one file. The text is put together
  // piece by piece, so many large pictures do not have to fit into a single string.
  async backup() {
    await this.flush();
    const list = await Store.refresh();
    if (!list.length) { UI.toast('There are no saved puzzles to back up yet.'); return; }
    Played.load();
    const parts = [`{"format":"piecework-backup","version":1,"exported":${JSON.stringify(new Date().toISOString())},"seen":${JSON.stringify(Played.seen)},"items":[`];
    for (const [i, rec] of list.entries()) parts.push((i ? ',' : '') + JSON.stringify(await this.packed(rec)));
    parts.push(']}');
    const res = await offerFile(`piecework-backup-${new Date().toISOString().slice(0, 10)}.json`, new Blob(parts, { type: 'application/json' }), 'application/json');
    if (res === 'saved') UI.toast(`Backed up ${list.length} puzzle${list.length === 1 ? '' : 's'}.`);
    else if (res === 'failed') UI.toast('Saving files is not available in this view.');
  },
  // Restore a backup. Puzzles keep their ids, so restoring twice makes no copies; a puzzle that is here
  // already is replaced only by a newer one, and the puzzle on the table is left alone.
  async restoreBackup(data) {
    let added = 0, kept = 0, bad = 0;
    for (const it of Array.isArray(data.items) ? data.items : []) {
      try {
        const id = it && it.record && it.record.id, have = typeof id === 'string' ? await Store.get(id) : null;
        if (have && ((this.rec && this.rec.id === id) || (have.updated || 0) >= (it.record.updated || 0))) { kept++; continue; }
        await this.importRecord(it, true); added++;
      } catch { bad++; }
    }
    Played.load();
    for (const [k, v] of Object.entries(data.seen && typeof data.seen === 'object' ? data.seen : {})) {
      if (!/^(photo|sample):[a-z0-9-]{1,80}$/.test(k) || !v || typeof v !== 'object' || Played.seen[k]) continue;
      const num = x => (typeof x === 'number' && isFinite(x) && x > 0 ? x : 0);
      Played.seen[k] = { n: num(v.n) || 1, at: num(v.at) || 1, ...(num(v.done) ? { done: num(v.done) } : {}) };
    }
    Played.save();
    UI.toast(`Restored ${added} puzzle${added === 1 ? '' : 's'}` + (kept ? `, ${kept} already here` : '') + (bad ? `, ${bad} could not be read` : '') + '.', 7000);
  },
  // Import an export or a backup file.
  async importFile(file) {
    try {
      let data = null;
      try { data = JSON.parse(await file.text()); } catch { /* reported below */ }
      if (data && data.format === 'piecework-backup') await this.restoreBackup(data);
      else {
        if (!data || data.format !== 'piecework-session') throw new Error('This file is not a Piecework export.');
        const rec = await this.importRecord(data);
        UI.toast(`Imported “${rec.name}”.`, 6000, { label: 'Open it', run: () => { $('#dlgSessions').open && $('#dlgSessions').close(); Game.open(rec); } });
      }
      if ($('#dlgSessions').open) UI.renderSessions(Store.list());
    } catch (e) { UI.toast(e.message || 'That file could not be imported.', 7000); }
  },
  // Store one puzzle from a file, checking every number before trusting it (the file may come from anywhere).
  // It gets a new id, so importing the same export twice gives two copies; a backup keeps its ids.
  async importRecord(data, keepId = false) {
    const rec = data && data.record;
    checkRecord(rec);
    delete rec.sync;
    if (!keepId || !/^s_[a-z0-9]{4,40}$/.test(rec.id)) rec.id = uid('s_');
    if (!keepId || !(rec.updated > 0 && rec.updated <= Date.now())) rec.updated = Date.now();
    if (rec.source.kind === 'upload') {
      const blob = dataURLToBlob(data.image);
      rec.source = { kind: 'upload', img: 'img_' + rec.id, asset: null };
      await Store.putImage(rec.source.img, blob);
      Store.uploadAsset(rec, blob);
    }
    await Store.put(rec);
    return rec;
  },
};

// Check a saved puzzle that comes from outside (an import, a backup, the sync server) and drop or repair
// what must not be trusted. Throws, with a message for the player, when it cannot be used at all.
function checkRecord(rec) {
  if (!rec || typeof rec !== 'object' || !rec.params) throw new Error('This file is not a Piecework export.');
  const p = rec.params;
  const okNum = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
  if (!CUTS.some(c => c.id === p.cut) || !okNum(p.W, 32, 8192) || !okNum(p.H, 32, 8192) || !okNum(p.cols, 1, 400) || !okNum(p.rows, 1, 400) || !['none', 'quarter', 'free'].includes(p.rotation)) throw new Error('This export has settings Piecework cannot use.');
  // A thumbnail is shown as an image: only a picture inside the file, never an address on some server.
  if (typeof rec.thumb !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(rec.thumb)) delete rec.thumb;
  if (rec.kids !== undefined) rec.kids = !!rec.kids;
  rec.name = String(rec.name || 'Imported puzzle').slice(0, 80);
  const src = rec.source || {};
  if (src.kind === 'photo') { if (!photoById(src.id)) throw new Error('This export uses a picture that this version of Piecework does not have.'); }
  else if (src.kind === 'upload') rec.source = { kind: 'upload', img: String(src.img || ''), asset: null };
  else if (src.kind !== 'sample') throw new Error('This export has no picture.');
  // Only a picture of the game's own can be a secret: it has a name to put back in the end.
  if (rec.mystery && src.kind !== 'upload') rec.mystery = true; else delete rec.mystery;
  if (rec.mystery && (rec.clues === 1 || rec.clues === 2)) { /* clues already given */ } else delete rec.clues;
}

// The pictures Next puzzle chooses from: photographs, paintings and illustrations together. Small puzzles
// leave out the pictures marked Hard and Expert (large even areas, very dark or very busy).
function varietyPool(photos, N = 150) {
  const all = [...(photos ? PHOTO_SHOWN : []), ...DRAWN];
  return N <= 100 ? all.filter(it => it.level === 'Easy' || it.level === 'Medium') : all;
}
// Options for Game.create from a catalogue item (photo or illustration) and the player's preferences.
function pictureOpts(it, o) {
  const photo = PHOTO_INDEX.has(it.id), aspect = photo ? it.w / it.h : window.innerHeight > window.innerWidth * 1.1 ? 0.75 : 1.5;
  const cut = o.cut || 'classic', f = fitGrid(cut, o.N, aspect * 1000, 1000);
  return {
    cut, N: f.count, cols: f.cols, rows: f.rows, goal: o.N, tab: o.tab ?? 0.1, irregular: o.irregular ?? 0.5, rotation: o.rotation || 'none', frame: o.frame !== false,
    seed: (Math.random() * 2 ** 31) >>> 0, aspect, name: it.name, ...(o.kids ? { kids: true } : {}),
    source: photo ? { kind: 'photo', id: it.id, crop: { x: 0, y: 0, w: 1, h: 1 } } : { kind: 'sample', id: it.id },
  };
}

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

// Can this browser run the game? One old enough not to understand the script never gets here; the last
// script on the page speaks up then. The versions named in the message are those tested with
// tools/old-browsers.sh (see docs/BROWSERS.md).
function tooOld() {
  const need = ['HTMLDialogElement', 'PointerEvent', 'ResizeObserver', 'IntersectionObserver', 'createImageBitmap', 'Path2D', 'DOMMatrix'];
  return need.some(n => typeof window[n] === 'undefined') || !HTMLDialogElement.prototype.showModal || !Element.prototype.replaceChildren || !CSS.supports('aspect-ratio', '1');
}

// Start-up: renderer, theme, mat, interface, input and settings; timers and page events; then open the
// last puzzle played (or the most recent one), waiting briefly for account sync if there is none
// locally, and make the default puzzle when there is nothing to open. hot = state handed over by a host
// that reloads the page in place (claude.ai), used to reopen the same puzzle.
async function start(hot) {
  hot = hot || {};
  if (tooOld()) { $('#tooOld').hidden = false; return; }
  initRender($('#table'));
  applyTheme();
  buildMat();
  UI.init();
  initInput();
  applyAllSettings();
  setInterval(() => Game.tick(), 1000);
  // Hidden tab: pause the timer and save at once; the music pauses too.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { Game.pauseTimer(); Game.flush(); cloudFlush(); Sync.last(); } else Game.wake();
    Music.visibility();
  });
  // Browsers only allow sound after the person interacts; any press may (re)start the chosen music.
  for (const ev of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(ev, () => Music.kick(), true);
  // Leaving the page: save at once.
  window.addEventListener('pagehide', () => { Game.flush(); cloudFlush(); Sync.last(); });
  // Re-read the accent colour when the system switches between light and dark.
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { R.markColor = null; requestDraw(); });
  // A host that reloads the page in place can ask for a snapshot first (claude.ai only).
  try { window.claude?.hot?.snapshot?.(() => { Game.flush(); return { sid: Game.rec && Game.rec.id }; }); } catch { /* not in a viewer */ }

  // Which puzzle? This tab's own (after a reload), else the one played last, else the most recent one. One
  // that is open in another tab stays there.
  Tabs.init();
  const [, taken] = await Promise.all([Store.init(), hot.sid ? new Set() : Tabs.others()]);
  const cloudReady = cloudInit();
  Sync.init();
  // With a server: first see what the other devices have done, but do not wait long for it.
  if (Sync.base) await Promise.race([Sync.round(), sleep(2500)]);
  let rec = null;
  const usable = r => (r && !taken.has(r.id) && !!r.kids === S.kids ? r : null);
  for (const id of [hot.sid, ssGet(TAB_KEY), lsGet(LAST_KEY)]) if (!rec && id) rec = usable(await Store.get(id));
  // (Not with a server: the most recent puzzle there may be somebody else's. This device then starts one of its
  // own, or asks how to play if it is new; the shared ones are in the list.)
  if (!rec) { const list = await Store.refresh().catch(() => []); rec = Sync.base ? null : list.find(usable) || null; }
  if (!rec && Cloud.state === 'connecting') {
    await Promise.race([cloudReady, sleep(2500)]);
    if (Cloud.state === 'on') { const list = await Store.refresh().catch(() => []); rec = list.find(usable) || null; }
  }
  // (deferred: reading every saved puzzle must not delay the one that is about to open)
  setTimeout(() => Store.refresh().then(list => Played.learn(list)).catch(() => {}), 1500);
  if (location.hash === '#kids' || S.kids) {
    // Kids mode, by address (…/#kids makes a good home-screen shortcut) or because it was on before.
    // (On a shared server a puzzle this device has not had may be another child's: show the pictures then, where
    // the ones already begun come first.)
    if (!(rec && rec.kids)) await Store.refresh().catch(() => []);
    const mine = rec && rec.kids ? rec : Sync.base ? null : Store.list().find(r => r.kids && !taken.has(r.id) && !(r.stats && r.stats.completedAt));
    await Kids.enter();
    if (mine && !(mine.stats && mine.stats.completedAt)) await Game.open(mine);
    if (!Game.pz) await Kids.pick();
  } else if (rec) await Game.open(rec);
  else if (!taken.size && !lsGet(HELLO_KEY)) UI.hello();
  else if (taken.size) { UI.openNew(); UI.toast('Your last puzzle is open in another tab. Start another one here.', 6000); }
  if (!Game.pz && !UI.anyDialog()) await Game.createDefault();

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
window.__piecework = { buildCut, makeRng, loopPolyline, Sync, sumOf, Mix, Played, Trays, Kids, Tabs, varietyPool, photos: () => PHOTO_SHOWN, drawn: () => DRAWN, cuts: () => CUTS.map(c => c.id), Game, Tools, Input, R, Store, Cloud, Music, UI, NewDlg, PhotoLib, photoIds: () => PHOTO_SHOWN.map(p => p.id), drawnIds: () => DRAWN.map(d => d.id), hitAt: (x, y) => { const [wx, wy] = s2w(x, y), h = hitTest(wx, wy); return h ? h.pid : null; }, motionOK: () => motionOK(), renderMusic: renderMusicOffline, musicStyles: () => MUSIC_STYLES.map(m => m[0]), settings: () => S, setSetting, sampleIds: () => SAMPLES.map(s => s.id), renderSample: (id, w, h) => renderSample(sampleById(id), w, h), bench: n => { const t0 = performance.now(); for (let i = 0; i < n; i++) renderScene(R.ctx, null); return (performance.now() - t0) / n; } };
// Start now, or when a host that reloads pages in place says it is ready.
if (window.claude && window.claude.hot && typeof window.claude.hot.ready === 'function') window.claude.hot.ready(start);
else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
