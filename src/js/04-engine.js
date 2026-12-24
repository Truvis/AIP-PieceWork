// 04-engine.js — the puzzle model: which pieces are joined, where each group lies on the table,
// snapping, scattering and sorting layouts, and saving/restoring a game in progress. No drawing and no
// input handling here (05-render.js and 06-input.js do those).
//
// Coordinates: 'picture' coordinates are pixels of the uncut picture; 'world' (table) coordinates are
// where things lie on the table. The picture's own position on the table, the frame, is the identity.
/* ───────────────────────── puzzle model ─────────────────────────
   A group is a set of joined pieces with one rigid transform from picture
   coordinates to table coordinates: world = R(r)·p + (x, y). Two groups belong
   together exactly when their transforms are equal, so snapping is a matter of
   comparing transforms, and the frame is simply the identity transform. */

// Trays: containers beside the table for pieces the player has put aside (07b-trays.js shows them). A group
// in a tray keeps g.tray = the tray's id. It is not on the table: it is not drawn there, cannot be hit,
// and nothing snaps to it; it still counts as part of the puzzle. At most six trays, one per colour.
const TRAY_COLORS = ['#e9a100', '#3f8fd2', '#4c9f50', '#d0563f', '#8f6bcb', '#6d7a75'];
const defaultTrays = () => [1, 2, 3].map(id => ({ id, name: 'Tray ' + id }));

// One puzzle in play. params = the puzzle's options (W, H, rotation mode, frame, …); geo = buildCut's result.
class Puzzle {
  constructor(params, geo) {
    this.p = params;
    this.geo = geo;
    this.pieces = geo.pieces;
    this.edges = geo.edges;
    this.N = geo.pieces.length;
    this.cell = geo.cell;
    this.W = params.W; this.H = params.H;
    // groups: id → group. of[pieceId] = the id of the group that piece belongs to.
    this.groups = new Map();
    this.of = new Int32Array(this.N);
    // zTop counts upwards for groups brought to the front; zLow counts upwards from far below for groups
    // locked in the frame, so locked groups always draw underneath loose ones. ver changes on every edit
    // (the renderer and autosave use it to notice changes).
    this.nextId = 1; this.zTop = 1; this.zLow = -1e9;
    this.ver = 0;
    // slot = the spacing used when pieces are laid out in rows: the widest piece, or for free rotation
    // the diameter of the circle any rotation of the largest piece fits in.
    let rad = 0, ext = 0;
    for (const p of this.pieces) { rad = Math.max(rad, p.rad); ext = Math.max(ext, p.bbox[2] - p.bbox[0], p.bbox[3] - p.bbox[1]); }
    this.slot = params.rotation === 'free' ? rad * 2 * 1.02 : ext * 1.08;
    this.labels = [];
    this.trayList = defaultTrays(); this.trayNext = 1;
  }
  // Create a group from piece ids, with its transform (x, y, r) and stacking order z.
  addGroup(pids, x, y, r, z, locked = false) {
    // Group fields: c/s = cos/sin of r; lb = bounding box and lc = centre (both in picture coordinates);
    // outline = cached outline path; wb/wbKey = cached table-space bounding box and the state it was made for.
    const g = { id: this.nextId++, pieces: pids.slice(), x, y, r: 0, c: 1, s: 0, z: z ?? this.zTop++, locked, ver: 0, lb: null, lc: null, outline: null, wb: null, wbKey: '', tray: 0, trayAt: 0 };
    this.setRot(g, r);
    for (const pid of pids) this.of[pid] = g.id;
    this.groups.set(g.id, g);
    this.refreshGroup(g);
    return g;
  }
  // Recompute a group's picture-space bounding box and area-weighted centre after its pieces changed.
  refreshGroup(g) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0, a = 0;
    for (const pid of g.pieces) {
      const p = this.pieces[pid], b = p.bbox;
      if (b[0] < x0) x0 = b[0]; if (b[1] < y0) y0 = b[1]; if (b[2] > x1) x1 = b[2]; if (b[3] > y1) y1 = b[3];
      cx += p.cx * p.area; cy += p.cy * p.area; a += p.area;
    }
    g.lb = [x0, y0, x1, y1];
    g.lc = [cx / a, cy / a];
    g.outline = null; g.ver++; this.ver++;
  }
  // The group a piece belongs to.
  groupOf(pid) { return this.groups.get(this.of[pid]); }
  // Set the rotation (degrees) and cache its cosine and sine, snapping tiny values to exactly 0 so
  // quarter turns stay exact.
  setRot(g, r) { g.r = normDeg(r); const a = g.r * DEG; g.c = Math.cos(a); g.s = Math.sin(a); if (Math.abs(g.s) < 1e-12) g.s = 0; if (Math.abs(g.c) < 1e-12) g.c = 0; g.ver++; }
  // Set the whole transform.
  setT(g, x, y, r) { g.x = x; g.y = y; this.setRot(g, r); this.ver++; }
  // Picture → table coordinates for group g: rotate by r, then translate by (x, y).
  w(g, px, py) { return [g.c * px - g.s * py + g.x, g.s * px + g.c * py + g.y]; }
  // Table → picture coordinates for group g (the inverse of w).
  l(g, wx, wy) { const dx = wx - g.x, dy = wy - g.y; return [g.c * dx + g.s * dy, -g.s * dx + g.c * dy]; }
  // The group's centre on the table.
  center(g) { return this.w(g, g.lc[0], g.lc[1]); }
  // Move a group by (dx, dy) on the table.
  move(g, dx, dy) { g.x += dx; g.y += dy; g.ver++; this.ver++; }
  // Turn a group by delta degrees around the table point (px, py).
  rotateAbout(g, delta, px, py) {
    const a = delta * DEG, ca = Math.cos(a), sa = Math.sin(a), dx = g.x - px, dy = g.y - py;
    g.x = px + ca * dx - sa * dy; g.y = py + sa * dx + ca * dy;
    this.setRot(g, g.r + delta);
    this.ver++;
  }
  // The group's bounding box on the table: the four corners of its picture-space box, transformed.
  // Cached until the group moves, turns or changes.
  worldBox(g) {
    const key = g.x + ',' + g.y + ',' + g.r + ',' + g.ver;
    if (g.wbKey === key) return g.wb;
    const [x0, y0, x1, y1] = g.lb;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [px, py] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
      const q = this.w(g, px, py);
      if (q[0] < a) a = q[0]; if (q[1] < b) b = q[1]; if (q[0] > c) c = q[0]; if (q[1] > d) d = q[1];
    }
    g.wb = [a, b, c, d]; g.wbKey = key;
    return g.wb;
  }
  // The same, but exact: along the real outline, where worldBox takes in the curves' control points and is up to
  // a fifth too large. Slower, so only for small numbers of pieces.
  outlineBox(g) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const pid of g.pieces) for (const q of loopPolyline(this.pieces[pid].loop, this.edges, 6)) {
      const [x, y] = this.w(g, q[0], q[1]);
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }
    return b;
  }
  // Is the group in its home position, i.e. exactly placed in the frame?
  atHome(g) { return Math.abs(g.x) < 0.01 && Math.abs(g.y) < 0.01 && Math.abs(angDiff(g.r, 0)) < 0.01; }
  // Do two groups have the same transform (within a small tolerance)? If so they belong together.
  same(a, b) { const e = this.cell * 0.004; return Math.abs(a.x - b.x) < e && Math.abs(a.y - b.y) < e && Math.abs(angDiff(a.r, b.r)) < 0.02; }

  /** best snap for g: a neighbouring group or the frame (identity) */
  // Two groups fit together when a piece of one has a neighbour in the other and both put that
  // neighbour's centre in the same place. tol is in table units, rtol in degrees; frame allows snapping
  // into the frame. Returns { h, d, pid, q } for the nearest candidate group h (null h = the frame).
  findSnap(g, tol, rtol, frame) {
    let best = null;
    const seen = new Set([g.id]);
    for (const pid of g.pieces) {
      const P = this.pieces[pid];
      for (const q of P.neighbors) {
        const hid = this.of[q];
        if (seen.has(hid)) continue;
        seen.add(hid);
        const h = this.groups.get(hid);
        if (h.tray || Math.abs(angDiff(g.r, h.r)) > rtol) continue;
        const a = this.w(g, P.cx, P.cy), b = this.w(h, P.cx, P.cy);
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d <= tol && (!best || d < best.d)) best = { h, d, pid, q };
      }
    }
    // The frame: the group's centre is within tol of its home position.
    if (frame && Math.abs(angDiff(g.r, 0)) <= rtol) {
      const a = this.w(g, g.lc[0], g.lc[1]);
      const d = Math.hypot(a[0] - g.lc[0], a[1] - g.lc[1]);
      if (d <= tol && (!best || d < best.d)) best = { h: null, d };
    }
    return best;
  }
  /** move g onto the target transform, then join everything that now coincides */
  snapTo(g, target, lockPlaced) {
    g.tray = 0;
    if (target) this.setT(g, target.x, target.y, target.r); else this.setT(g, 0, 0, 0);
    return this.joinCoincident(g, lockPlaced);
  }
  // Join every neighbouring group whose transform now equals g's, spreading outwards (a single drop can
  // close several gaps at once). Returns the final group and how many joins happened.
  joinCoincident(g, lockPlaced) {
    let frontier = g.pieces.slice(), joined = 0;
    while (frontier.length) {
      const next = [];
      const seen = new Set([g.id]);
      for (const pid of frontier) for (const q of this.pieces[pid].neighbors) {
        const hid = this.of[q];
        if (seen.has(hid)) continue;
        seen.add(hid);
        const h = this.groups.get(hid);
        if (h && !h.tray && this.same(g, h)) { next.push(...h.pieces); g = this.merge(g, h); joined++; }
      }
      frontier = next;
    }
    this.updateLock(g, lockPlaced);
    return { g, joined };
  }
  // Merge two groups, keeping the larger one's id. mergedInto remembers where a vanished id went, so
  // anything still holding the old id (a selection, the hint) can follow it (see resolveId).
  merge(a, b) {
    const [keep, gone] = a.pieces.length >= b.pieces.length ? [a, b] : [b, a];
    for (const pid of gone.pieces) { keep.pieces.push(pid); this.of[pid] = keep.id; }
    keep.z = Math.max(keep.z, gone.z);
    keep.locked = keep.locked || gone.locked;
    keep.tray = 0;
    this.groups.delete(gone.id);
    this.refreshGroup(keep);
    this.mergedInto = this.mergedInto || new Map();
    this.mergedInto.set(gone.id, keep.id);
    return keep;
  }
  // Follow merged ids to the group that exists now (null if none).
  resolveId(id) { let k = id, n = 0; while (this.mergedInto && this.mergedInto.has(k) && n++ < 64) k = this.mergedInto.get(k); return this.groups.has(k) ? k : null; }
  // Locking: when lockPlaced is on, a group sitting exactly in the frame is locked (cannot be picked up)
  // and moved to the bottom layer; otherwise it is unlocked and brought back on top.
  updateLock(g, lockPlaced) {
    const home = this.p.frame && !g.tray && this.atHome(g);
    const want = !!(lockPlaced && home);
    if (want && (!g.locked || g.z > -1e8)) { g.locked = true; g.z = this.zLow++; }
    else if (!want && g.locked) { g.locked = false; g.z = this.zTop++; }
  }
  // Re-apply the lock rule to every group (after the setting changed or a game was restored).
  relock(lockPlaced) { for (const g of this.groups.values()) this.updateLock(g, lockPlaced); this.ver++; }
  // Solved when every piece is in one group.
  get complete() { return this.groups.size === 1; }
  // Progress counts joins: a puzzle of N pieces is solved after N − 1 joins. 'placed' counts pieces that
  // are in a group or in the frame.
  progress() {
    const joined = this.N - this.groups.size;
    let placed = 0;
    for (const g of this.groups.values()) if (g.pieces.length > 1 || (this.p.frame && !g.tray && this.atHome(g))) placed += g.pieces.length;
    return { joined, total: Math.max(1, this.N - 1), placed, frac: this.N > 1 ? joined / (this.N - 1) : 1 };
  }
  // Bring a group to the front (locked groups stay at the bottom).
  bringToTop(g) { if (!g.locked) g.z = this.zTop++; }
  // Groups in drawing order, bottom first.
  sorted() { return Array.from(this.groups.values()).sort((a, b) => a.z - b.z); }

  /* layout ───────────────────────── */
  // Free positions around the picture for n pieces: walk outwards in square rings one slot apart,
  // skipping slots that overlap any box in avoid, and spread the picks evenly round each ring.
  ringSlots(n, avoid = []) {
    const S = this.slot, m = S * 0.45, out = [];
    const blocked = (x, y) => avoid.some(b => x + S / 2 > b[0] && x - S / 2 < b[2] && y + S / 2 > b[1] && y - S / 2 < b[3]);
    for (let k = 0; out.length < n && k < 400; k++) {
      const x0 = -m - S / 2 - k * S, y0 = -m - S / 2 - k * S, x1 = this.W + m + S / 2 + k * S, y1 = this.H + m + S / 2 + k * S;
      const nx = Math.max(1, Math.floor((x1 - x0) / S)), ny = Math.max(1, Math.floor((y1 - y0) / S));
      const dx = (x1 - x0) / nx, dy = (y1 - y0) / ny, ring = [];
      for (let i = 0; i < nx; i++) ring.push([x0 + i * dx, y0]);
      for (let j = 0; j < ny; j++) ring.push([x1, y0 + j * dy]);
      for (let i = 0; i < nx; i++) ring.push([x1 - i * dx, y1]);
      for (let j = 0; j < ny; j++) ring.push([x0, y1 - j * dy]);
      const free = ring.filter(([x, y]) => !blocked(x, y));
      const need = n - out.length;
      if (free.length <= need) out.push(...free);
      else for (let i = 0; i < need; i++) out.push(free[Math.floor((i * free.length) / need)]);
    }
    return out;
  }
  // Starting rotation of a piece: none, a random quarter turn, or any whole degree, by rotation mode.
  initialRot(rng) {
    const mode = this.p.rotation;
    return mode === 'quarter' ? 90 * rng.int(0, 3) : mode === 'free' ? Math.round(rng.range(0, 360)) : 0;
  }
  // Start a game: every piece its own group, in a random order on the rings around the picture, each
  // turned by its starting rotation (the position is chosen so the piece's centre lands on its slot).
  scatter(rng) {
    this.groups.clear(); this.nextId = 1; this.zTop = 1; this.zLow = -1e9; this.labels = []; this.mergedInto = null;
    const order = rng.shuffle(Array.from({ length: this.N }, (_, i) => i));
    const slots = this.ringSlots(this.N);
    order.forEach((pid, i) => {
      const P = this.pieces[pid], [sx, sy] = slots[i] || [0, 0];
      const r = this.initialRot(rng), a = r * DEG;
      const wx = Math.cos(a) * P.cx - Math.sin(a) * P.cy, wy = Math.sin(a) * P.cx + Math.cos(a) * P.cy;
      this.addGroup([pid], sx - wx, sy - wy, r);
    });
    this.ver++;
  }
  /** place singles at slot centres (keeping rotation) */
  placeAt(g, sx, sy) {
    const [cx, cy] = this.center(g);
    this.move(g, sx - cx, sy - cy);
  }
  // Loose pieces on the table: single, unlocked groups that are not in a tray.
  singles() { return Array.from(this.groups.values()).filter(g => g.pieces.length === 1 && !g.locked && !g.tray); }
  // Areas to keep clear when laying pieces out: the frame and every group not being moved.
  obstacles(exclude) {
    const out = [[0, 0, this.W, this.H]];
    for (const g of this.groups.values()) if (!g.tray && !exclude.has(g.id)) out.push(this.worldBox(g));
    return out;
  }
  // Lay all loose pieces out round everything else, in order of keyFn (or shuffled).
  spread(rng, keyFn) {
    const loose = this.singles();
    if (keyFn) loose.sort((a, b) => keyFn(a) - keyFn(b)); else rng.shuffle(loose);
    const slots = this.ringSlots(loose.length, this.obstacles(new Set(loose.map(g => g.id))));
    loose.forEach((g, i) => { if (slots[i]) this.placeAt(g, slots[i][0], slots[i][1]); });
    this.labels = [];
    this.ver++;
    return loose.length;
  }

  /* trays ───────────────────────── */
  // Put a group into a tray (id), or back on the table (0). Pieces locked in the frame stay there.
  // Returns true when something changed.
  setTray(g, id) {
    if (!g || g.locked || g.tray === id || (id && !this.trayList.some(t => t.id === id))) return false;
    g.tray = id;
    if (id) g.trayAt = this.trayNext++; else this.bringToTop(g);
    g.ver++; this.ver++;
    return true;
  }
  // The groups in a tray, in the order they were put there.
  inTray(id) { return Array.from(this.groups.values()).filter(g => g.tray === id).sort((a, b) => a.trayAt - b.trayAt); }
  // Free places for n loose pieces near the frame, clear of everything on the table.
  freeSlots(n, moving = new Set()) { return this.ringSlots(n, this.obstacles(moving)); }
  // Children's layout: the frame, and beside or below it a block with everything loose, arranged so that
  // it all is as large as possible at once on a screen of this shape (width / height). Nothing lies on the
  // frame or under another piece, so there is always a clear place to build.
  besideFrame(rng, viewAspect) {
    const loose = rng.shuffle(Array.from(this.groups.values()).filter(g => !g.locked && !g.tray)), n = loose.length;
    if (!n) return;
    // The spacing of the block: the largest group, measured along its real outline (worldBox includes the
    // curves' control points and is somewhat too large), and a little air.
    const box = new Map(loose.map(g => [g, this.outlineBox(g)]));
    let S = 0;
    for (const b of box.values()) S = Math.max(S, b[2] - b[0], b[3] - b[1]);
    S *= 1.04;
    const gap = S * 0.12;
    let best = null;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols), bw = cols * S, bh = rows * S;
      for (const side of [true, false]) {
        const w = side ? this.W + gap + bw : Math.max(this.W, bw), h = side ? Math.max(this.H, bh) : this.H + gap + bh;
        const k = Math.min(viewAspect / w, 1 / h);
        if (!best || k > best.k) best = { k, cols, side, bw, bh };
      }
    }
    const { cols, side, bw, bh } = best;
    const x0 = side ? this.W + gap : (this.W - bw) / 2, y0 = side ? (this.H - bh) / 2 : this.H + gap;
    loose.forEach((g, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), b = box.get(g);
      this.move(g, x0 + (bw - inRow * S) / 2 + (i % cols) * S + S / 2 - (b[0] + b[2]) / 2, y0 + row * S + S / 2 - (b[1] + b[3]) / 2);
    });
    this.labels = [];
    this.ver++;
  }
  /** lay clusters out as labelled trays below everything that is assembled */
  // Lay groups out in labelled trays below everything assembled (used by sorting by colour or shape).
  // clusters = [{ label, groups }]. The width is chosen so the result roughly matches the screen's
  // aspect ratio; each tray is a block of slots, wrapping to new rows.
  trays(clusters, viewAspect = 1.6) {
    const S = this.slot, ids = new Set();
    for (const c of clusters) for (const g of c.groups) ids.add(g.id);
    let top = this.H, left = 0, right = this.W, minY = 0;
    for (const b of this.obstacles(ids)) { top = Math.max(top, b[3]); left = Math.min(left, b[0]); right = Math.max(right, b[2]); minY = Math.min(minY, b[1]); }
    const total = clusters.reduce((a, c) => a + c.groups.length, 0), Hf = top - minY, A = total * S * S * 1.35;
    const maxW = Math.max(right - left, (Hf * viewAspect + Math.sqrt((Hf * viewAspect) ** 2 + 4 * A * viewAspect)) / 2);
    left = (left + right) / 2 - maxW / 2;
    let x = left, y = top + S * 1.2, rowH = 0;
    this.labels = [];
    for (const c of clusters) {
      if (!c.groups.length) continue;
      const n = c.groups.length, cols = Math.max(1, Math.min(Math.ceil(Math.sqrt(n * 2.2)), Math.floor(maxW / S))), rows = Math.ceil(n / cols);
      const bw = cols * S, bh = rows * S + S * 0.5;
      if (x > left && x + bw > left + maxW) { x = left; y += rowH + S * 0.6; rowH = 0; }
      this.labels.push({ x, y, text: `${c.label} · ${n}` });
      c.groups.forEach((g, i) => this.placeAt(g, x + (i % cols) * S + S / 2, y + S * 0.5 + Math.floor(i / cols) * S + S / 2));
      x += bw + S * 0.8; rowH = Math.max(rowH, bh);
    }
    this.ver++;
  }

  /* persistence ───────────────────────── */
  // Save state: per group [x, y, r, z (-1 for locked), locked, ...piece ids], rounded to keep it small.
  serialize() {
    const g = [];
    for (const v of this.groups.values()) g.push([Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.r * 1000) / 1000, v.z > -1e8 ? v.z : -1, v.locked ? 1 : 0, ...v.pieces]);
    // Trays go in a field of their own, naming each group by one of its pieces. An older version of the
    // game ignores the field and finds the pieces on the table where they last lay.
    const trays = this.trayList.map(t => ({ id: t.id, name: t.name, p: this.inTray(t.id).map(v => v.pieces[0]) }));
    return { g, labels: this.labels, trays };
  }
  // Restore saved state, but only if it lists every piece exactly once; otherwise return false (the
  // caller then starts the puzzle afresh).
  restore(st, lockPlaced) {
    if (!st || !Array.isArray(st.g)) return false;
    const seen = new Uint8Array(this.N);
    let count = 0;
    for (const a of st.g) if (!Array.isArray(a) || a.length < 6 || ![a[0], a[1], a[2]].every(Number.isFinite)) return false;
    for (const a of st.g) for (const pid of a.slice(5)) { if (!Number.isInteger(pid) || pid < 0 || pid >= this.N || seen[pid]) return false; seen[pid] = 1; count++; }
    if (count !== this.N) return false;
    this.groups.clear(); this.nextId = 1; this.zTop = 1; this.zLow = -1e9; this.mergedInto = null;
    for (const a of st.g) {
      const g = this.addGroup(a.slice(5), a[0], a[1], a[2], a[3] >= 0 ? a[3] : undefined, false);
      this.zTop = Math.max(this.zTop, g.z + 1);
    }
    this.restoreTrays(st.trays);
    this.relock(lockPlaced);
    this.labels = (Array.isArray(st.labels) ? st.labels : []).filter(l => l && Number.isFinite(l.x) && Number.isFinite(l.y) && typeof l.text === 'string').slice(0, 200);
    return true;
  }
  // Restore the trays from a saved puzzle, which may be an imported file: anything malformed is dropped.
  restoreTrays(saved) {
    this.trayList = defaultTrays(); this.trayNext = 1;
    if (!Array.isArray(saved)) return;
    const list = saved.filter(t => t && Number.isInteger(t.id) && t.id >= 1 && t.id <= TRAY_COLORS.length);
    const ids = new Set();
    const good = list.filter(t => !ids.has(t.id) && ids.add(t.id));
    if (!good.length) return;
    this.trayList = good.map(t => ({ id: t.id, name: String(t.name || 'Tray ' + t.id).slice(0, 24) }));
    for (const t of good) for (const pid of Array.isArray(t.p) ? t.p : []) if (Number.isInteger(pid) && pid >= 0 && pid < this.N) this.setTray(this.groupOf(pid), t.id);
  }
}

/* main colour + shape class per piece, for sorting */
// The main colour of every piece, for colour sorting, measured on a copy of the picture at 1/8 size. Not
// the average: a piece that is half orange and half green averages to a muddy grey and would land in the
// wrong tray. Instead every pixel inside the piece votes for its colour group; the group with most votes
// wins (p.bucket), and p.hsl is the average of just the winning pixels. Vivid colours count a little more
// than greys and darks, as they do for the eye.
function pieceStats(pz, img) {
  const sw = Math.max(16, Math.round(pz.W / 8)), sh = Math.max(16, Math.round(pz.H / 8));
  const c = makeCanvas(sw, sh), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, sw, sh);
  let d = null;
  try { d = g.getImageData(0, 0, sw, sh).data; } catch { /* a picture the page may not read back (opened from disk): no colours */ }
  const kx = sw / pz.W, ky = sh / pz.H;
  if (!d) { for (const p of pz.pieces) { p.hsl = rgbHsl([128, 128, 128]); p.bucket = 'Greys'; } return; }
  for (const p of pz.pieces) {
    const [x0, y0, x1, y1] = p.poly.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [Infinity, Infinity, -Infinity, -Infinity]);
    const votes = new Map();
    const count = all => {
      for (let y = Math.max(0, Math.floor(y0 * ky)); y <= Math.min(sh - 1, Math.floor(y1 * ky)); y++)
        for (let x = Math.max(0, Math.floor(x0 * kx)); x <= Math.min(sw - 1, Math.floor(x1 * kx)); x++) {
          if (!all && !pointInPoly((x + 0.5) / kx, (y + 0.5) / ky, p.poly)) continue;
          const o = (y * sw + x) * 4, px = [d[o], d[o + 1], d[o + 2]], hsl = rgbHsl(px), b = colorBucket(hsl);
          let v = votes.get(b);
          if (!v) { v = { w: 0, n: 0, r: 0, g: 0, b: 0 }; votes.set(b, v); }
          v.w += b === 'Greys' || b === 'Darks' || b === 'Lights' ? 1 : 1 + hsl[1] * 0.6;
          v.n++; v.r += px[0]; v.g += px[1]; v.b += px[2];
        }
    };
    count(false);
    if (!votes.size) count(true); // a piece smaller than one sample
    let best = null;
    for (const [name, v] of votes) if (!best || v.w > best.v.w) best = { name, v };
    p.bucket = best ? best.name : 'Greys';
    p.hsl = best ? rgbHsl([best.v.r / best.v.n, best.v.g / best.v.n, best.v.b / best.v.n]) : [0, 0, 0.5];
  }
}
// Name the colour group of a colour (HSL): greys, lights and darks first, then hue ranges.
function colorBucket(hsl) {
  const [h, s, l] = hsl;
  if (s < 0.16 || l < 0.1 || l > 0.93) return l < 0.33 ? 'Darks' : l > 0.7 ? 'Lights' : 'Greys';
  if (h < 15 || h >= 345) return 'Reds';
  if (h < 45) return 'Oranges';
  if (h < 70) return 'Yellows';
  if (h < 160) return 'Greens';
  if (h < 200) return 'Teals';
  if (h < 255) return 'Blues';
  if (h < 300) return 'Purples';
  return 'Pinks';
}
// Order of the colour groups when sorting.
const BUCKET_ORDER = ['Reds', 'Oranges', 'Yellows', 'Greens', 'Teals', 'Blues', 'Purples', 'Pinks', 'Lights', 'Greys', 'Darks'];
// A piece's shape label for shape sorting, e.g. 'Edge · 2 knobs · 1 hole'.
function shapeLabel(p) {
  const parts = [];
  if (p.corner) parts.push('Corner');
  else if (p.border) parts.push('Edge');
  parts.push(`${p.tabs} knob${p.tabs === 1 ? '' : 's'}`, `${p.blanks} hole${p.blanks === 1 ? '' : 's'}`);
  return parts.join(' · ');
}
