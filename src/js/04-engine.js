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
  }
  // Create a group from piece ids, with its transform (x, y, r) and stacking order z.
  addGroup(pids, x, y, r, z, locked = false) {
    // Group fields: c/s = cos/sin of r; lb = bounding box and lc = centre (both in picture coordinates);
    // outline = cached outline path; wb/wbKey = cached table-space bounding box and the state it was made for.
    const g = { id: this.nextId++, pieces: pids.slice(), x, y, r: 0, c: 1, s: 0, z: z ?? this.zTop++, locked, ver: 0, lb: null, lc: null, outline: null, wb: null, wbKey: '' };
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
        if (Math.abs(angDiff(g.r, h.r)) > rtol) continue;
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
        if (h && this.same(g, h)) { next.push(...h.pieces); g = this.merge(g, h); joined++; }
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
    const home = this.p.frame && this.atHome(g);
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
    for (const g of this.groups.values()) if (g.pieces.length > 1 || (this.p.frame && this.atHome(g))) placed += g.pieces.length;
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
  // Loose pieces: single, unlocked groups.
  singles() { return Array.from(this.groups.values()).filter(g => g.pieces.length === 1 && !g.locked); }
  // Areas to keep clear when laying pieces out: the frame and every group not being moved.
  obstacles(exclude) {
    const out = [[0, 0, this.W, this.H]];
    for (const g of this.groups.values()) if (!exclude.has(g.id)) out.push(this.worldBox(g));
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
    return { g, labels: this.labels };
  }
  // Restore saved state, but only if it lists every piece exactly once; otherwise return false (the
  // caller then starts the puzzle afresh).
  restore(st, lockPlaced) {
    if (!st || !Array.isArray(st.g)) return false;
    const seen = new Uint8Array(this.N);
    let count = 0;
    for (const a of st.g) for (const pid of a.slice(5)) { if (pid < 0 || pid >= this.N || seen[pid]) return false; seen[pid] = 1; count++; }
    if (count !== this.N) return false;
    this.groups.clear(); this.nextId = 1; this.zTop = 1; this.zLow = -1e9; this.mergedInto = null;
    for (const a of st.g) {
      const g = this.addGroup(a.slice(5), a[0], a[1], a[2], a[3] >= 0 ? a[3] : undefined, false);
      this.zTop = Math.max(this.zTop, g.z + 1);
    }
    this.relock(lockPlaced);
    this.labels = Array.isArray(st.labels) ? st.labels : [];
    return true;
  }
}

/* average colour + shape class per piece, for sorting */
// Average colour of every piece, for colour sorting: shrink the picture to 1/8 size and average the
// pixels inside each piece's bounding box (a quick approximation).
function pieceStats(pz, img) {
  const sw = Math.max(16, Math.round(pz.W / 8)), sh = Math.max(16, Math.round(pz.H / 8));
  const c = makeCanvas(sw, sh), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, sw, sh);
  let d = null;
  try { d = g.getImageData(0, 0, sw, sh).data; } catch { /* a picture the page may not read back (opened from disk): no colours */ }
  const kx = sw / pz.W, ky = sh / pz.H;
  if (!d) { for (const p of pz.pieces) { p.avg = [128, 128, 128]; p.hsl = rgbHsl(p.avg); } return; }
  for (const p of pz.pieces) {
    const [x0, y0, x1, y1] = p.poly.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [Infinity, Infinity, -Infinity, -Infinity]);
    let r = 0, gg = 0, b = 0, n = 0;
    for (let y = Math.max(0, Math.floor(y0 * ky)); y <= Math.min(sh - 1, Math.floor(y1 * ky)); y++)
      for (let x = Math.max(0, Math.floor(x0 * kx)); x <= Math.min(sw - 1, Math.floor(x1 * kx)); x++) {
        const o = (y * sw + x) * 4; r += d[o]; gg += d[o + 1]; b += d[o + 2]; n++;
      }
    p.avg = n ? [r / n, gg / n, b / n] : [128, 128, 128];
    p.hsl = rgbHsl(p.avg);
  }
}
// Name the colour group of an average colour (HSL): greys, lights and darks first, then hue ranges.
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
