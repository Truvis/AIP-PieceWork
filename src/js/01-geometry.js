// 01-geometry.js — cuts a W × H picture into pieces.
//
// Output of buildCut(spec): a list of pieces, each an outline made of edges that are shared with its
// neighbours, so two neighbouring pieces always fit exactly. Grid cuts (classic, organic, wavy,
// square) start from a lattice of corner points; hexagon and triangle cuts start from tiled cells that
// are clipped to the picture. Every random choice comes from the puzzle's seed, so the same spec
// always produces exactly the same cut (saved puzzles rely on this).
/* ───────────────────────── cutting geometry ─────────────────────────
   Every cut is a planar subdivision of the W×H picture: faces (pieces) and
   edges shared by exactly two faces, so neighbours always mesh exactly.
   Knob curves follow the three-cubic tab parametrisation popularised by
   Draradech's SVG jigsaw generator. */

// The seven cut styles offered in the New puzzle dialog (id is what a saved puzzle stores).
const CUTS = [
  { id: 'classic', label: 'Classic', note: 'Grid rows, round knobs' },
  { id: 'organic', label: 'Organic', note: 'Irregular grid, varied knobs' },
  { id: 'wavy', label: 'Wavy', note: 'Soft S-curves, no knobs' },
  { id: 'square', label: 'Square', note: 'Straight cuts, easiest' },
  { id: 'hex', label: 'Hexagon', note: 'Honeycomb with knobs' },
  { id: 'triangle', label: 'Triangle', note: 'Small knobs, sharp corners' },
  { id: 'mixed', label: 'Mixed', note: 'Hearts, arrows, keys and knobs, all in one puzzle' },
];
// Which construction a cut style uses: 'grid' (lattice of quads), 'hex' or 'tri'.
const cutKind = cut => (cut === 'hex' ? 'hex' : cut === 'triangle' ? 'tri' : 'grid');

// How many pieces a construction yields for cols × rows. Hex rows alternate cols + 1 and cols cells;
// triangle rows hold about 2·cols + 1 triangles once clipped to the picture.
function countFor(kind, cols, rows) {
  if (kind === 'grid') return cols * rows;
  if (kind === 'hex') { let n = 0; for (let r = 0; r <= rows; r++) n += r % 2 === 0 ? cols + 1 : cols; return n; }
  return rows * (2 * cols + 1);
}

/** choose cols/rows so the piece count is close to N and cells are near-regular */
function fitGrid(cut, N, W, H) {
  // Try nearby cols/rows pairs and keep the best score: |log(count / N)| measures how far the piece
  // count is from the request, |log(cellAspect)| how far a cell is from its ideal proportions.
  // 1.1547 = 2/√3 and 0.866 = √3/2 are the hexagon and equilateral-triangle proportions.
  const kind = cutKind(cut), A = W / H;
  let best = null;
  const consider = (cols, rows) => {
    if (cols < 1 || rows < 1) return;
    if (kind === 'grid' && cols * rows < 2) return;
    const count = countFor(kind, cols, rows);
    let cellAspect;
    if (kind === 'grid') cellAspect = (W / cols) / (H / rows);
    else if (kind === 'hex') cellAspect = (W / cols) / ((1.1547 * H) / rows);
    else cellAspect = (W / cols) / ((H / rows) / 0.866);
    const score = Math.abs(Math.log(count / N)) + Math.abs(Math.log(cellAspect)) * 0.6;
    if (!best || score < best.score) best = { cols, rows, count, score };
  };
  if (kind === 'grid') {
    // Square cells would need about √(N·A) columns; scan a range around that.
    const c0 = Math.sqrt(N * A);
    for (let cols = Math.max(1, Math.floor(c0 * 0.6)); cols <= Math.ceil(c0 * 1.5) + 1; cols++) {
      const r0 = N / cols;
      consider(cols, Math.max(1, Math.floor(r0)));
      consider(cols, Math.max(1, Math.ceil(r0)));
    }
  } else {
    // Hexagon and triangle grids: for each row count, try the column counts that keep cells regular.
    const k = kind === 'hex' ? A / 1.1547 : 0.866 * A;
    for (let rows = 1; rows <= 140; rows++) {
      const c0 = k * rows;
      for (const cols of [Math.floor(c0) - 1, Math.floor(c0), Math.ceil(c0), Math.ceil(c0) + 1]) consider(Math.max(1, cols), rows);
    }
  }
  return best;
}

// Signed polygon area (shoelace formula); the sign tells which way the outline winds.
function polyArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }
  return a / 2;
}
// Area-weighted centre of a polygon (falls back to the first vertex for a degenerate one).
function polyCentroid(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[i], r = p[(i + 1) % p.length], f = q[0] * r[1] - r[0] * q[1];
    a += f; cx += (q[0] + r[0]) * f; cy += (q[1] + r[1]) * f;
  }
  a /= 2;
  return Math.abs(a) < 1e-9 ? p[0].slice() : [cx / (6 * a), cy / (6 * a)];
}
// Even–odd rule: is (x, y) inside polygon p? (casts a ray to the right and counts crossings)
function pointInPoly(x, y, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Clip a polygon to the rectangle [0, W] × [0, H] (Sutherland–Hodgman: one rectangle side at a time).
function clipPoly(poly, W, H) {
  // One clipping pass: keep the points inside the half-plane and add the crossing point wherever an
  // edge enters or leaves it.
  const pass = (pts, inside, cross) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(cross(a, b));
    }
    return out;
  };
  let p = poly;
  p = pass(p, q => q[0] >= 0, (a, b) => [0, a[1] + ((0 - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]);
  if (p.length) p = pass(p, q => q[0] <= W, (a, b) => [W, a[1] + ((W - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]);
  if (p.length) p = pass(p, q => q[1] >= 0, (a, b) => [a[0] + ((0 - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), 0]);
  if (p.length) p = pass(p, q => q[1] <= H, (a, b) => [a[0] + ((H - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), H]);
  return p;
}

// Grid cuts: a (cols + 1) × (rows + 1) lattice of corner points, one quad piece per cell.
// Interior corners are nudged at random (organic most, mixed a little less, classic a little, square not at all) so the
// pieces are not perfectly uniform. Returns { edges, faces } in the shared format used below.
function gridTopology(spec, rng) {
  const { W, H, cols, rows, cut } = spec;
  const cw = W / cols, ch = H / rows, irr = spec.irregular ?? 0.5;
  const jit = cut === 'organic' ? 0.08 + 0.1 * irr : cut === 'mixed' ? 0.05 + 0.08 * irr : cut === 'classic' ? 0.035 * irr : cut === 'wavy' ? 0.06 * irr : 0;
  // P[j][i] = the corner point in lattice row j, column i. Outer corners stay pinned to the frame.
  const P = [];
  for (let j = 0; j <= rows; j++) {
    const row = [];
    for (let i = 0; i <= cols; i++) {
      let x = i * cw, y = j * ch;
      if (i > 0 && i < cols) x += rng.range(-1, 1) * jit * cw;
      if (j > 0 && j < rows) y += rng.range(-1, 1) * jit * ch;
      if (i === 0) x = 0; if (i === cols) x = W; if (j === 0) y = 0; if (j === rows) y = H;
      row.push([x, y]);
    }
    P.push(row);
  }
  // Edges: hE[j][i] runs along lattice row j, vE[i][j] down lattice column i. Each edge records the two
  // faces on either side (filled in below) and whether it lies on the picture's border.
  const edges = [], faces = [], hE = [], vE = [];
  for (let j = 0; j <= rows; j++) {
    hE[j] = [];
    for (let i = 0; i < cols; i++) { hE[j][i] = edges.length; edges.push({ va: P[j][i], vb: P[j][i + 1], faces: [], border: j === 0 || j === rows }); }
  }
  for (let i = 0; i <= cols; i++) {
    vE[i] = [];
    for (let j = 0; j < rows; j++) { vE[i][j] = edges.length; edges.push({ va: P[j][i], vb: P[j + 1][i], faces: [], border: i === 0 || i === cols }); }
  }
  // Faces: walk each cell's four edges clockwise; 'rev' marks an edge walked from vb to va.
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const f = faces.length;
    const loop = [{ e: hE[j][i], rev: false }, { e: vE[i + 1][j], rev: false }, { e: hE[j + 1][i], rev: true }, { e: vE[i][j], rev: true }];
    for (const L of loop) edges[L.e].faces.push(f);
    faces.push({ poly: [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]], loop });
  }
  return { edges, faces };
}

// Hexagon cells, pointy side up. Rows alternate between cols + 1 cells and cols cells shifted half a
// cell; R = h / 1.5 is the hexagon's radius for a row spacing of h. Cells overhang the picture and are
// clipped by polyTopology.
function hexCells({ W, H, cols, rows }) {
  const w = W / cols, h = H / rows, R = h / 1.5, cells = [];
  for (let r = 0; r <= rows; r++) {
    const odd = r % 2 === 1, n = odd ? cols : cols + 1;
    for (let c = 0; c < n; c++) {
      const cx = odd ? (c + 0.5) * w : c * w, cy = r * h;
      cells.push([[cx, cy - R], [cx + w / 2, cy - R / 2], [cx + w / 2, cy + R / 2], [cx, cy + R], [cx - w / 2, cy + R / 2], [cx - w / 2, cy - R / 2]]);
    }
  }
  return cells;
}
// Triangle cells: each row alternates up- and down-pointing triangles, every other row shifted half a
// triangle. Extra triangles past both sides (k = -1 … cols + 1) are clipped so the edges are filled.
function triCells({ W, H, cols, rows }) {
  const w = W / cols, h = H / rows, cells = [];
  for (let r = 0; r < rows; r++) {
    const y0 = r * h, y1 = (r + 1) * h, off = (r % 2) * 0.5;
    for (let k = -1; k <= cols + 1; k++) {
      const xa = (k + off) * w;
      cells.push([[xa, y0], [xa + w, y0], [xa + w / 2, y1]]);
      cells.push([[xa, y0], [xa + w / 2, y1], [xa - w / 2, y1]]);
    }
  }
  return cells;
}

// Turn tiled cell polygons into faces and shared edges, the same format gridTopology returns:
// clip each cell to the picture, drop slivers, make every outline wind the same way, weld vertices
// that touch, and give each pair of welded vertices exactly one edge shared by its two faces.
function polyTopology(spec, cells) {
  const { W, H } = spec;
  // Snap a coordinate that is within a hair of 0 or m (the picture edge) to exactly 0 or m.
  const snapc = (v, m) => (Math.abs(v) < 1e-7 * m ? 0 : Math.abs(v - m) < 1e-7 * m ? m : v);
  const verts = [], buckets = new Map();
  // Return the id of an existing vertex within 1e-4 of (x, y), or add a new one. A spatial hash with
  // 1/16-unit buckets keeps this fast: only the 3 × 3 neighbouring buckets are searched.
  const weld = (x, y) => {
    const bx = Math.floor(x * 16), by = Math.floor(y * 16);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const b = buckets.get(bx + dx + ',' + (by + dy));
      if (b) for (const id of b) { const v = verts[id]; if (Math.abs(v[0] - x) < 1e-4 && Math.abs(v[1] - y) < 1e-4) return id; }
    }
    const id = verts.length;
    verts.push([x, y]);
    const k = bx + ',' + by;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(id);
    return id;
  };
  const faces = [], edges = [], edgeMap = new Map();
  for (const cell of cells) {
    let poly = clipPoly(cell.map(([x, y]) => [snapc(x, W), snapc(y, H)]), W, H);
    if (poly.length < 3) continue;
    const area = polyArea(poly);
    if (Math.abs(area) < 1e-6 * W * H) continue;
    if (area < 0) poly = poly.reverse();
    const vid = [];
    for (const [x, y] of poly) { const id = weld(x, y); if (vid[vid.length - 1] !== id) vid.push(id); }
    while (vid.length > 1 && vid[0] === vid[vid.length - 1]) vid.pop();
    if (vid.length < 3) continue;
    const f = faces.length, loop = [];
    for (let i = 0; i < vid.length; i++) {
      const a = vid[i], b = vid[(i + 1) % vid.length];
      const lo = Math.min(a, b), hi = Math.max(a, b), key = lo + '_' + hi;
      let ei = edgeMap.get(key);
      if (ei === undefined) { ei = edges.length; edgeMap.set(key, ei); edges.push({ va: verts[lo], vb: verts[hi], faces: [], border: false }); }
      edges[ei].faces.push(f);
      loop.push({ e: ei, rev: a > b });
    }
    faces.push({ poly: vid.map(id => verts[id]), loop });
  }
  // An edge used by only one face lies on the picture's border.
  for (const e of edges) e.border = e.faces.length === 1;
  return { edges, faces };
}

/* The mixed cut's connectors. Players dislike 'false fits' (a wrong piece that seems to fit), which happen
   when every knob looks alike; here neighbouring edges rarely share a shape. Each outline is a list of
   steps from the start of the neck to its end, in units of the knob size t: across the edge from the
   knob's middle, then outwards. A step of two numbers is a straight line, one of six a curve
   (two control points and an end). 'round' is the ordinary knob, 'wave' the soft S-curve. */
const CONNECTORS = {
  key: [[-0.8, 0], [-0.8, 0.9], [-1.7, 0.9], [-1.7, 2.4], [1.7, 2.4], [1.7, 0.9], [0.8, 0.9], [0.8, 0]],
  dovetail: [[-1, 0], [-1.75, 2.2], [1.75, 2.2], [1, 0]],
  arrow: [[-0.7, 0], [-0.7, 0.95], [-1.8, 0.95], [0, 2.6], [1.8, 0.95], [0.7, 0.95], [0.7, 0]],
  heart: [[-0.6, 0], [-0.8, 0.7, -2, 1, -1.9, 1.9], [-1.8, 2.8, -0.4, 2.8, 0, 2.1], [0.4, 2.8, 1.8, 2.8, 1.9, 1.9], [2, 1, 0.8, 0.7, 0.6, 0]],
  bulb: [[-0.6, 0], [-0.6, 0.6, -1.7, 0.7, -1.7, 1.5], [-1.7, 2.7, 1.7, 2.7, 1.7, 1.5], [1.7, 0.7, 0.6, 0.6, 0.6, 0]],
};
const FORMS = ['round', 'round', 'key', 'dovetail', 'arrow', 'heart', 'bulb', 'wave'];

/* Draw every edge's random parameters once, in a fixed order, so a later
   repair pass can shrink a knob without changing the rest of the cut. */
// Fields of e.prm, all drawn here: flip = which side the knob sticks out; wave = strength of a
// wavy edge; tMul = knob size factor; along = knob shift along the edge; hw = knob width factor;
// form (mixed cut only) = which connector the edge gets (FORMS below);
// a–e = small offsets of the curve's control points so no two knobs look alike.
// Border edges, edges shorter than 28 % of a typical piece and every edge of the square cut stay straight.
function shapeEdges(spec, edges, faces, rng, nominal) {
  const cut = spec.cut, irr = spec.irregular ?? 0.5;
  for (const e of edges) {
    e.segs = null; e.knob = 0; e.apex = null; e.scale = 1; e.prm = null;
    if (e.border || e.faces.length !== 2 || cut === 'square') continue;
    const L = Math.hypot(e.vb[0] - e.va[0], e.vb[1] - e.va[1]);
    if (L < 0.28 * nominal) continue;
    const jit = cut === 'organic' ? 0.045 + 0.03 * irr : 0.035 + 0.02 * irr;
    const j = () => rng.range(-jit, jit);
    e.prm = {
      flip: rng.sign(), wave: rng.range(0.6, 1),
      tMul: cut === 'organic' ? rng.range(0.86, 1.14) : 1,
      along: cut === 'organic' ? rng.range(-0.05, 0.05) * (0.5 + irr) : 0,
      hw: cut === 'organic' ? rng.range(0.85, 1.15) : cut === 'triangle' ? 0.9 : 1,
      a: j() * 0.5, b: j() * 0.8, c: j() * 0.5, d: j() * 0.7, e: j() * 0.5,
    };
    // Drawn only for the mixed cut, so every other style keeps the random sequence (and so the exact cut)
    // it had before this style existed. Saved puzzles depend on that.
    if (cut === 'mixed') { e.prm.form = rng.pick(FORMS); e.prm.tMul = rng.range(0.9, 1.1); e.prm.along = rng.range(-0.06, 0.06) * (0.5 + irr); }
    shapeOne(spec, e, faces);
  }
}
// Compute one edge's curve from its stored random parameters and its current scale (repairEdges
// lowers scale to shrink a knob). Writes e.segs (cubic Bézier segments from va to vb, or null for a
// straight edge), e.knob (+1 / -1: which side the knob is on, 0 for none) and e.apex (near the knob's tip).
function shapeOne(spec, e, faces) {
  const q = e.prm, cut = spec.cut;
  e.segs = null; e.knob = 0; e.apex = null;
  if (!q || e.scale < 0.3) return;
  const ax = e.va[0], ay = e.va[1], bx = e.vb[0], by = e.vb[1];
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux, flip = q.flip;
  // inr = the thinner of the two pieces: knobs must stay well inside it.
  const inr = Math.min(faces[e.faces[0]].inr, faces[e.faces[1]].inr);
  // P(s, t): s = position along the edge (0 → va, 1 → vb), t = distance across it as a fraction of the
  // edge length, on the side chosen by flip.
  const P = (s, t) => [ax + ux * s * L + nx * t * L * flip, ay + uy * s * L + ny * t * L * flip];
  // A single S-shaped cubic curve with amplitude a.
  const wave = a => { const c1 = P(1 / 3, a), c2 = P(2 / 3, -a); return [[c1[0], c1[1], c2[0], c2[1], bx, by]]; };
  if (cut === 'wavy' || q.form === 'wave') { e.segs = wave(Math.min(0.2, (0.42 * inr) / L) * q.wave * e.scale); return; }
  // Knob size: the tab setting × this edge's factor × its repair scale, capped so the knob's depth
  // (about 2.5·t·L) is at most half the thinner piece. A knob that would be too small becomes a wave.
  let t = (spec.tab ?? 0.1) * q.tMul * e.scale;
  const maxDepth = 0.5 * inr;
  if (2.5 * t * L > maxDepth) t = maxDepth / (2.5 * L);
  if (t < 0.045) { e.segs = wave(Math.min(0.12, (0.35 * inr) / L) * q.wave * e.scale); return; }
  // A mixed-cut connector: a straight run to the neck, the connector's own outline, a straight run back.
  if (CONNECTORS[q.form]) {
    const mid = 0.5 + q.along * e.scale;
    let from = [ax, ay];
    const line = to => { e.segs.push([lerp(from[0], to[0], 1 / 3), lerp(from[1], to[1], 1 / 3), lerp(from[0], to[0], 2 / 3), lerp(from[1], to[1], 2 / 3), to[0], to[1]]); from = to; };
    e.segs = [];
    for (const v of CONNECTORS[q.form]) {
      const pt = i => P(mid + v[i] * t, v[i + 1] * t);
      if (v.length === 2) line(pt(0));
      else { const a = pt(0), b = pt(2), c = pt(4); e.segs.push([a[0], a[1], b[0], b[1], c[0], c[1]]); from = c; }
    }
    line([bx, by]);
    e.knob = flip;
    e.apex = P(mid, 1.6 * t);
    return;
  }
  // Three cubic segments draw the knob: in to the neck, round the head, back out to the far end.
  const hw = q.hw, a = q.a, b = q.b + q.along * e.scale, c = q.c, d = q.d, ee = q.e;
  const p1 = P(0.2, a), p2 = P(0.5 + b + d, -t + c), p3 = P(0.5 - t * hw + b, t + c);
  const p4 = P(0.5 - 2 * t * hw + b - d, 3 * t + c), p5 = P(0.5 + 2 * t * hw + b - d, 3 * t + c), p6 = P(0.5 + t * hw + b, t + c);
  const p7 = P(0.5 + b + d, -t + c), p8 = P(0.8, ee);
  e.segs = [
    [p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]],
    [p4[0], p4[1], p5[0], p5[1], p6[0], p6[1]],
    [p7[0], p7[1], p8[0], p8[1], bx, by],
  ];
  e.knob = flip;
  e.apex = P(0.5 + b - d * 0.5, 1.8 * t + c);
}

// Do segments ab and cd cross properly? (orientation signs; touching or collinear does not count)
function segsCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
/** true when a closed polyline crosses itself */
function polylineSelfCrosses(pts) {
  // Bounding box of each segment, to skip most pairs before the exact test.
  const n = pts.length, bx = new Float64Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    bx[i * 4] = Math.min(a[0], b[0]); bx[i * 4 + 1] = Math.max(a[0], b[0]); bx[i * 4 + 2] = Math.min(a[1], b[1]); bx[i * 4 + 3] = Math.max(a[1], b[1]);
  }
  // Compare every pair of non-adjacent segments.
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (bx[i * 4 + 1] < bx[j * 4] || bx[j * 4 + 1] < bx[i * 4] || bx[i * 4 + 3] < bx[j * 4 + 2] || bx[j * 4 + 3] < bx[i * 4 + 2]) continue;
    if (segsCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
  }
  return false;
}
/** shrink knobs on any piece whose outline crosses itself (rare: acute organic corners) */
function repairEdges(spec, edges, faces) {
  // Up to 8 passes: shrink every knob of a self-crossing piece by 20 %, then re-check only the pieces
  // those edges touch (each edge is shared by two).
  // Curves are checked as 8 straight steps each; the mixed cut's busier connectors need 20 to catch a
  // grazing touch (the older styles keep 8: changing it could change the cut of a saved puzzle).
  const fine = spec.cut === 'mixed' ? 20 : 8;
  let check = faces.map((_, i) => i);
  for (let pass = 0; pass < 8 && check.length; pass++) {
    const touched = new Set();
    for (const fi of check) {
      const f = faces[fi];
      if (!polylineSelfCrosses(loopPolyline(f.loop, edges, fine))) continue;
      for (const { e: ei } of f.loop) {
        const e = edges[ei];
        if (!e.segs || !e.prm) continue;
        e.scale *= 0.8;
        shapeOne(spec, e, faces);
        for (const g of e.faces) touched.add(g);
      }
    }
    check = Array.from(touched);
  }
}

/** trace an outline into any path-like sink (Path2D, recorder) */
function traceLoop(sink, loop, edges) {
  // Edges are stored once, shared by two pieces; a piece that walks an edge backwards ('rev') traces
  // its Bézier segments in reverse order with their control points swapped.
  let first = true;
  for (const { e: ei, rev } of loop) {
    const e = edges[ei];
    const s = rev ? e.vb : e.va, t = rev ? e.va : e.vb;
    if (first) { sink.moveTo(s[0], s[1]); first = false; }
    if (!e.segs) { sink.lineTo(t[0], t[1]); continue; }
    if (!rev) { for (const g of e.segs) sink.bezierCurveTo(g[0], g[1], g[2], g[3], g[4], g[5]); continue; }
    for (let k = e.segs.length - 1; k >= 0; k--) {
      const g = e.segs[k], prev = k > 0 ? [e.segs[k - 1][4], e.segs[k - 1][5]] : e.va;
      sink.bezierCurveTo(g[2], g[3], g[0], g[1], prev[0], prev[1]);
    }
  }
  sink.closePath();
}

/** sample an outline as a polyline (tests, previews, hit slop) */
function loopPolyline(loop, edges, steps = 10) {
  const pts = [];
  let cx = 0, cy = 0;
  // A sink with the same method names as Path2D that flattens each cubic into 'steps' points.
  const sink = {
    moveTo(x, y) { pts.push([x, y]); cx = x; cy = y; },
    lineTo(x, y) { pts.push([x, y]); cx = x; cy = y; },
    bezierCurveTo(a, b, c, d, x, y) {
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t;
        pts.push([u * u * u * cx + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * x, u * u * u * cy + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * y]);
      }
      cx = x; cy = y;
    },
    closePath() {},
  };
  traceLoop(sink, loop, edges);
  // Drop the closing point when it repeats the first one.
  if (pts.length > 1) { const a = pts[0], b = pts[pts.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) pts.pop(); }
  return pts;
}

/** build the full cut: pieces + shared edges */
function buildCut(spec) {
  // All randomness in the cut comes from this one generator, in a fixed order.
  const rng = makeRng((spec.seed >>> 0) || 1);
  const kind = cutKind(spec.cut);
  const topo = kind === 'grid' ? gridTopology(spec, rng) : polyTopology(spec, kind === 'hex' ? hexCells(spec) : triCells(spec));
  const { edges, faces } = topo;
  const { W, H } = spec;
  // Per face: area, an in-radius estimate inr = 2·area / perimeter (how thick the piece is, used to
  // limit knob size) and the centroid.
  for (const f of faces) {
    f.area = Math.abs(polyArea(f.poly));
    let per = 0;
    for (let i = 0; i < f.poly.length; i++) { const a = f.poly[i], b = f.poly[(i + 1) % f.poly.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    f.inr = (2 * f.area) / per;
    f.c = polyCentroid(f.poly);
  }
  // nominal = typical piece size, used to decide which edges are long enough for a knob.
  const nominal = kind === 'grid' ? Math.sqrt((W / spec.cols) * (H / spec.rows)) : kind === 'hex' ? (H / spec.rows) / 1.5 : W / spec.cols;
  shapeEdges(spec, edges, faces, rng, nominal);
  repairEdges(spec, edges, faces);
  const isCorner = ([x, y]) => (x === 0 || x === W) && (y === 0 || y === H);
  // Per piece: bbox (including Bézier control points, a safe over-estimate of the outline), the ids of
  // its neighbours, how many edges are flat (border), tabs (knob out) or blanks (knob in), and rad, the
  // farthest outline point from the centroid (used for hit tests and for skipping off-screen pieces).
  const pieces = faces.map((f, id) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    let flats = 0, tabs = 0, blanks = 0;
    const neighbors = [];
    for (const { e: ei } of f.loop) {
      const e = edges[ei];
      grow(e.va[0], e.va[1]); grow(e.vb[0], e.vb[1]);
      if (e.segs) for (const s of e.segs) { grow(s[0], s[1]); grow(s[2], s[3]); grow(s[4], s[5]); }
      if (e.border) { flats++; continue; }
      const other = e.faces[0] === id ? e.faces[1] : e.faces[0];
      if (other !== undefined && !neighbors.includes(other)) neighbors.push(other);
      if (e.apex) { if (pointInPoly(e.apex[0], e.apex[1], f.poly)) blanks++; else tabs++; }
    }
    let rad = 0;
    for (const { e: ei } of f.loop) {
      const e = edges[ei];
      const pts = [e.va, e.vb];
      if (e.segs) for (const s of e.segs) pts.push([s[0], s[1]], [s[2], s[3]], [s[4], s[5]]);
      for (const q of pts) rad = Math.max(rad, Math.hypot(q[0] - f.c[0], q[1] - f.c[1]));
    }
    return {
      id, loop: f.loop, poly: f.poly, cx: f.c[0], cy: f.c[1], area: f.area,
      bbox: [x0, y0, x1, y1], rad, neighbors, flats, tabs, blanks,
      border: flats > 0, corner: f.poly.some(isCorner),
    };
  });
  // cell = side of a square with the average piece area; used to scale snapping, hints and spacing.
  return { pieces, edges, kind, cell: Math.sqrt((W * H) / pieces.length), nominal };
}
