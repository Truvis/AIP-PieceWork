// 05-render.js — drawing the table on the main canvas: the mat, the frame, every piece, shadows,
// short animations, and overlays (selection, hints, labels, the selection band).
//
// Camera: R.cam maps table coordinates to screen pixels: screen = table × z + (ox, oy). R.dpr is the
// device pixel ratio (capped at 2.5) so drawing stays sharp on high-density screens.
/* ───────────────────────── rendering ─────────────────────────
   Pieces are pre-cut into sprites (clip + 1-px dilation so joined pieces show
   no hairline seams, then a light bevel). Each frame draws the table mat, the
   frame, every group with one transform per group, then lifted pieces and
   overlays. While a piece is held, the rest of the table is cached. */

// Table mats offered in Settings (a custom colour is also allowed).
const MATS = {
  baize: { label: 'Green felt', color: '#2a5247', kind: 'felt' },
  slate: { label: 'Blue felt', color: '#2b3a4e', kind: 'felt' },
  walnut: { label: 'Walnut', color: '#5a3d2b', kind: 'wood' },
  charcoal: { label: 'Charcoal', color: '#222427', kind: 'felt' },
  linen: { label: 'Linen', color: '#d9d3c5', kind: 'weave' },
  paper: { label: 'White', color: '#eeeeea', kind: 'weave' },
};

// Renderer state: the canvas and context, size in CSS pixels (w, h), camera, the pending animation frame,
// pre-cut piece sprites and shadows, running animations (flights), the mat texture, the vignette, the
// ghost image, the cached table drawn while a piece is held, camera animation and join flashes.
const R = {
  cv: null, ctx: null, dpr: 1, w: 0, h: 0,
  cam: { z: 1, ox: 0, oy: 0 },
  raf: 0, sprites: null, shadows: null, flights: [], fly: null,
  mat: null, vignette: null, ghost: null,
  cache: null, cacheCtx: null, cacheOK: false,
  camAnim: null, flash: [],
};

// Attach the renderer to the table canvas and keep it sized to its element.
function initRender(cv) {
  R.cv = cv;
  R.ctx = cv.getContext('2d', { alpha: false });
  const ro = new ResizeObserver(() => resize());
  ro.observe(cv);
  resize();
}
// Match the canvas to its element at device resolution, keep the view centred when the size changes,
// and recreate the cache canvas.
function resize() {
  const cv = R.cv, oldW = R.w, oldH = R.h;
  R.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  R.w = cv.clientWidth || window.innerWidth; R.h = cv.clientHeight || window.innerHeight;
  cv.width = Math.max(1, Math.round(R.w * R.dpr)); cv.height = Math.max(1, Math.round(R.h * R.dpr));
  if (oldW && oldH) { R.cam.ox += (R.w - oldW) / 2; R.cam.oy += (R.h - oldH) / 2; }
  R.cache = makeCanvas(cv.width, cv.height); R.cacheCtx = R.cache.getContext('2d', { alpha: false }); R.cacheOK = false;
  R.vignette = null;
  if (S.kids) Kids.resized();
  requestDraw();
}
// Ask for a redraw on the next animation frame. requestDraw also invalidates the cached table;
// requestOverlay only redraws on top of it (cheaper, for overlays that changed).
function requestDraw() { R.cacheOK = false; if (!R.raf) R.raf = requestAnimationFrame(draw); }
function requestOverlay() { if (!R.raf) R.raf = requestAnimationFrame(draw); }
// Screen ↔ table coordinate conversions.
const s2w = (sx, sy) => [(sx - R.cam.ox) / R.cam.z, (sy - R.cam.oy) / R.cam.z];
const w2s = (wx, wy) => [wx * R.cam.z + R.cam.ox, wy * R.cam.z + R.cam.oy];
// Whether animations may run: the Reduce motion setting, or the system preference when set to 'system'.
const motionOK = () => (S.reduceMotion === 'on' ? false : S.reduceMotion === 'off' ? true : !matchMedia('(prefers-reduced-motion: reduce)').matches);

// While the camera moves, draw with fast, lower-quality smoothing; redraw in high quality 190 ms after
// it stops.
function camMoved() { Game.dirty = true; R.fastUntil = performance.now() + 160; clearTimeout(R.hqT); R.hqT = setTimeout(() => requestDraw(), 190); }
// Zoom by factor f keeping the table point under the screen point (sx, sy) fixed. (In Kids mode the view
// is fixed: everything always stays on screen, so no piece can get lost.)
function zoomAt(sx, sy, f) {
  if (S.kids) return;
  camMoved();
  const [wx, wy] = s2w(sx, sy);
  R.cam.z = clamp(R.cam.z * f, 0.01, 14);
  R.cam.ox = sx - wx * R.cam.z; R.cam.oy = sy - wy * R.cam.z;
  R.camAnim = null;
  requestDraw();
}
// Pan the view by (dx, dy) screen pixels.
function panBy(dx, dy) { if (S.kids) return; camMoved(); R.cam.ox += dx; R.cam.oy += dy; R.camAnim = null; requestDraw(); }
// How much of each screen edge the controls cover: the two toolbars, the open tray panel, or the big
// buttons of Kids mode.
function viewInsets() {
  if (S.kids) return Kids.insets();
  const t = Trays.insets();
  return { top: 64, bottom: 76 + t.bottom, left: 24, right: 24 + t.right };
}
// Camera that fits a table box on screen, leaving room for the toolbars at the top and bottom.
function camFor(box, pad = 0.08) {
  const [x0, y0, x1, y1] = box;
  const { top: topPad, bottom: botPad, left, right } = viewInsets();
  const aw = Math.max(50, R.w - left - right), ah = Math.max(50, R.h - topPad - botPad);
  const z = clamp(Math.min(aw / ((x1 - x0) * (1 + pad)), ah / ((y1 - y0) * (1 + pad))), 0.01, 14);
  return { z, ox: left + aw / 2 - ((x0 + x1) / 2) * z, oy: topPad + ah / 2 - ((y0 + y1) / 2) * z };
}
// Move the camera to c, animated (320 ms) unless motion is reduced.
function setCam(c, animate) {
  Game.dirty = true;
  if (animate && motionOK()) { R.camAnim = { from: { ...R.cam }, to: c, t0: performance.now(), dur: 320 }; requestDraw(); }
  else { Object.assign(R.cam, c); R.camAnim = null; requestDraw(); }
}
// Fit everything: the frame and every group.
function fitAll(animate) {
  if (!Game.pz) return;
  let b = [0, 0, Game.pz.W, Game.pz.H];
  for (const g of Game.pz.groups.values()) if (!g.tray) { const w = Game.pz.worldBox(g); b = [Math.min(b[0], w[0]), Math.min(b[1], w[1]), Math.max(b[2], w[2]), Math.max(b[3], w[3])]; }
  setCam(camFor(b, 0.04), animate);
}
// Fit the frame (the picture's home area).
function fitFrame(animate) { if (Game.pz) setCam(camFor([0, 0, Game.pz.W, Game.pz.H], 0.12), animate); }
// Bring a table box into view if it is not comfortably on screen, zooming out if it is too big.
function ensureVisible(box, animate) {
  const [a, b] = w2s(box[0], box[1]), [c, d] = w2s(box[2], box[3]);
  if (a > 20 && b > 70 && c < R.w - 20 && d < R.h - 80) return;
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const span = Math.max(box[2] - box[0], box[3] - box[1]);
  let z = R.cam.z;
  if (span * z > Math.min(R.w, R.h) * 0.75) z = (Math.min(R.w, R.h) * 0.6) / span;
  setCam({ z, ox: R.w / 2 - cx * z, oy: R.h / 2 - cy * z }, animate);
}

/* mats ───────────────────────── */
// Build the mat texture: a small tile with felt fibres, wood grain or a woven pattern, repeated over the
// table. The canvas background colour is set too, so nothing flashes while the tile loads.
function buildMat() {
  const def = MATS[S.mat] || { color: S.matCustom || '#3a5a6e', kind: 'felt' };
  const color = def.color, kind = def.kind, base = hexRgb(color);
  const lum = (0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2]) / 255;
  const size = kind === 'wood' ? 512 : 192;
  const t = makeCanvas(size, size), g = t.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, size, size);
  const img = g.getImageData(0, 0, size, size), d = img.data, rng = makeRng(hashStr(S.mat + color));
  const N = makeNoise(7);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = (y * size + x) * 4;
    let k = (rng.next() - 0.5) * (kind === 'weave' ? 10 : 14);
    if (kind === 'wood') {
      const grain = Math.sin((y + N.fbm((x / size) * 3, (y / size) * 12, 4) * 40) * 0.35) * 9 + N.n2(x / 60, y / 6) * 10;
      k = grain + (rng.next() - 0.5) * 5;
    } else if (kind === 'weave') k += ((x % 4 < 2) !== (y % 4 < 2) ? 4 : -4);
    d[o] = clamp(d[o] + k, 0, 255); d[o + 1] = clamp(d[o + 1] + k, 0, 255); d[o + 2] = clamp(d[o + 2] + k, 0, 255);
  }
  g.putImageData(img, 0, 0);
  if (kind === 'felt') {
    g.lineWidth = 0.6;
    for (let i = 0; i < 420; i++) {
      const x = rng.range(0, size), y = rng.range(0, size), a = rng.range(0, TAU), l = rng.range(3, 9);
      g.strokeStyle = lum > 0.5 ? `rgba(0,0,0,${rng.range(0.03, 0.08)})` : `rgba(255,255,255,${rng.range(0.02, 0.06)})`;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }
  R.mat = { color, dark: lum < 0.55, tile: t, size, pattern: R.ctx.createPattern(t, 'repeat') };
  R.vignette = null;
  R.cv.style.background = color;
  requestDraw();
}
// Paint the mat (the pattern moves with the camera so the table seems to slide) and a soft vignette.
function drawMat(ctx) {
  const m = R.mat;
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  if (!m) { ctx.fillStyle = '#2a5247'; ctx.fillRect(0, 0, R.w, R.h); return; }
  try { m.pattern.setTransform(new DOMMatrix([1, 0, 0, 1, R.cam.ox % m.size, R.cam.oy % m.size])); } catch { /* old engines: static texture */ }
  ctx.fillStyle = m.pattern; ctx.fillRect(0, 0, R.w, R.h);
  if (!R.vignette || R.vignette.width !== R.w) {
    const v = makeCanvas(R.w, R.h), g = v.getContext('2d');
    const gr = g.createRadialGradient(R.w * 0.5, R.h * 0.42, Math.min(R.w, R.h) * 0.2, R.w * 0.5, R.h * 0.5, Math.hypot(R.w, R.h) * 0.62);
    gr.addColorStop(0, 'rgba(255,250,235,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = gr; g.fillRect(0, 0, R.w, R.h);
    R.vignette = v;
  }
  ctx.drawImage(R.vignette, 0, 0, R.w, R.h);
}

/* sprites ───────────────────────── */
// A light bevel along a piece's edge: a light stroke offset up-left, a dark stroke offset down-right
// and a fine dark line, all clipped to the piece. k is the strength (Edges setting).
function bevelSprite(g, path, k, cell) {
  if (k <= 0) return;
  const d = Math.max(0.7, cell * 0.016), lw = Math.max(1, cell * 0.022);
  g.save(); g.clip(path); g.lineJoin = 'round';
  g.translate(d, d); g.lineWidth = lw * 2; g.strokeStyle = `rgba(255,255,255,${(0.32 * k).toFixed(3)})`; g.stroke(path);
  g.translate(-2 * d, -2 * d); g.strokeStyle = `rgba(0,0,0,${(0.4 * k).toFixed(3)})`; g.stroke(path);
  g.translate(d, d); g.lineWidth = Math.max(0.8, cell * 0.009); g.strokeStyle = `rgba(0,0,0,${(0.3 * k).toFixed(3)})`; g.stroke(path);
  g.restore();
}
// Cut every piece out of the picture into its own small canvas ('sprite'), plus a blurred shadow.
// Each sprite is the picture clipped to the piece's outline, then dilated by one pixel (drawn shifted
// 1 px in four directions underneath itself) so joined pieces show no hairline seams, then bevelled.
// Shadows are made at half resolution with a trick: the shape is drawn 10,000 px off-canvas and only
// its shadow is offset back into view. The loop yields to the browser every 30 ms so a 2,000-piece
// cut does not freeze the page, reporting progress as it goes.
async function bakeSprites(pz, img, progress) {
  const N = pz.N, m = 2, cell = pz.cell;
  const bevel = S.edges === 'flat' ? 0 : S.edges === 'pronounced' ? 1.6 : 1;
  const sprites = new Array(N), shadows = new Array(N);
  const blur = Math.max(2, cell * 0.06), ss = 0.5, pad = blur * 2;
  let t0 = performance.now();
  for (let i = 0; i < N; i++) {
    const p = pz.pieces[i];
    if (!p.path) { const path = new Path2D(); traceLoop(path, p.loop, pz.edges); p.path = path; }
    const [x0, y0, x1, y1] = p.bbox;
    const sx = Math.floor(x0) - m, sy = Math.floor(y0) - m;
    const c = makeCanvas(Math.ceil(x1) + m - sx, Math.ceil(y1) + m - sy), g = c.getContext('2d');
    g.translate(-sx, -sy);
    g.save(); g.clip(p.path); g.drawImage(img, 0, 0); g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-over';
    g.drawImage(c, 1, 0); g.drawImage(c, -1, 0); g.drawImage(c, 0, 1); g.drawImage(c, 0, -1);
    g.globalCompositeOperation = 'source-over';
    g.translate(-sx, -sy);
    bevelSprite(g, p.path, bevel, cell);
    sprites[i] = { c, x: sx, y: sy };
    const hx = x0 - pad, hy = y0 - pad, hw = x1 - x0 + 2 * pad, hh = y1 - y0 + 2 * pad;
    const sc = makeCanvas(hw * ss, hh * ss), sg = sc.getContext('2d');
    sg.scale(ss, ss); sg.translate(-hx - 10000, -hy);
    sg.shadowColor = '#000'; sg.shadowBlur = blur * ss; sg.shadowOffsetX = 10000 * ss;
    sg.fill(p.path);
    shadows[i] = { c: sc, x: hx, y: hy, w: hw, h: hh };
    if (performance.now() - t0 > 30) { progress && progress((i + 1) / N); await nextFrame(); t0 = performance.now(); }
  }
  R.sprites = sprites; R.shadows = shadows;
  requestDraw();
}
// Keep a copy of the picture (at most 1,600 px) for the faint 'ghost' image in the frame.
function setGhostImage(img) {
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = makeCanvas(img.width * k, img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  R.ghost = c;
}

/* flights: short piece animations that end on the group's live transform ── */
// Animate pieces from a previous transform to their group's current one (e.g. a snap or auto-finish).
function flyTo(g, pids, from, dur) {
  if (!dur || !motionOK()) return;
  R.flights.push({ kind: 'abs', pids, from: { ...from }, t0: performance.now(), dur });
  requestDraw();
}
// Animate a turn: the pieces rotate by delta around a pivot and end at the group's live transform.
function flyTurn(g, pivotWorld, delta, dur) {
  if (!dur || !motionOK()) return;
  const pl = Game.pz.l(g, pivotWorld[0], pivotWorld[1]);
  R.flights = R.flights.filter(f => !(f.kind === 'rot' && f.gid === g.id));
  R.flights.push({ kind: 'rot', gid: g.id, pids: g.pieces.slice(), pivot: pl, delta, t0: performance.now(), dur });
  requestDraw();
}
// Where an animating set of pieces is drawn right now (eased); null if its group no longer exists.
function flightPose(f, now) {
  const pz = Game.pz, e = easeOut(clamp((now - f.t0) / f.dur, 0, 1));
  const g = pz.groupOf(f.pids[0]);
  if (!g) return null;
  if (f.kind === 'abs') {
    const r = f.from.r + angDiff(g.r, f.from.r) * e, a = r * DEG;
    return { x: lerp(f.from.x, g.x, e), y: lerp(f.from.y, g.y, e), c: Math.cos(a), s: Math.sin(a), lift: 1 + (1 - e) * 0.6 };
  }
  const P = pz.w(g, f.pivot[0], f.pivot[1]), extra = -f.delta * (1 - e), a = extra * DEG, ca = Math.cos(a), sa = Math.sin(a);
  const dx = g.x - P[0], dy = g.y - P[1], r = (g.r + extra) * DEG;
  return { x: P[0] + ca * dx - sa * dy, y: P[1] + sa * dx + ca * dy, c: Math.cos(r), s: Math.sin(r), lift: 1 };
}
// Drop finished animations and mark which pieces are animating (they are drawn separately).
function stepFlights(now) {
  R.flights = R.flights.filter(f => now - f.t0 < f.dur);
  const pz = Game.pz;
  if (!pz) return;
  if (!R.fly || R.fly.length !== pz.N) R.fly = new Uint8Array(pz.N); else R.fly.fill(0);
  for (const f of R.flights) for (const pid of f.pids) R.fly[pid] = 1;
}

/* drawing ───────────────────────── */
// The visible area in table coordinates.
function viewBox() { const [a, b] = s2w(0, 0), [c, d] = s2w(R.w, R.h); return [a, b, c, d]; }
// With 'edge pieces only' on, loose inner pieces are hidden.
function hiddenByFilter(g) { return UI.edgesOnly && g.pieces.length === 1 && !Game.pz.pieces[g.pieces[0]].border; }
// Set the canvas transform for drawing one group in its own picture coordinates.
function setGroupTf(ctx, x, y, c, s) {
  const k = R.dpr * R.cam.z;
  ctx.setTransform(k * c, k * s, -k * s, k * c, R.dpr * (R.cam.z * x + R.cam.ox), R.dpr * (R.cam.z * y + R.cam.oy));
}
// Draw a group's sprites. For big groups only the pieces inside the view are drawn (the view is
// converted into the group's picture coordinates); animating pieces are skipped when asked.
function drawPieces(ctx, g, pose, view, skipFly) {
  const pz = Game.pz;
  const x = pose ? pose.x : g.x, y = pose ? pose.y : g.y, c = pose ? pose.c : g.c, s = pose ? pose.s : g.s;
  setGroupTf(ctx, x, y, c, s);
  const big = g.pieces.length > 16 && view;
  let lv = null;
  if (big) {
    let a = Infinity, b = Infinity, cc = -Infinity, d = -Infinity;
    for (const [wx, wy] of [[view[0], view[1]], [view[2], view[1]], [view[2], view[3]], [view[0], view[3]]]) {
      const dx = wx - x, dy = wy - y, lx = c * dx + s * dy, ly = -s * dx + c * dy;
      if (lx < a) a = lx; if (ly < b) b = ly; if (lx > cc) cc = lx; if (ly > d) d = ly;
    }
    lv = [a, b, cc, d];
  }
  const fly = skipFly ? R.fly : null;
  for (const pid of g.pieces) {
    if (fly && fly[pid]) continue;
    if (lv) { const bb = pz.pieces[pid].bbox; if (bb[2] < lv[0] || bb[0] > lv[2] || bb[3] < lv[1] || bb[1] > lv[3]) continue; }
    const sp = R.sprites[pid];
    ctx.drawImage(sp.c, sp.x, sp.y);
  }
}
// Draw a group's shadows, offset more when the group is lifted.
function drawShadows(ctx, g, pose, lift, pids) {
  const pz = Game.pz;
  const x = pose ? pose.x : g.x, y = pose ? pose.y : g.y, c = pose ? pose.c : g.c, s = pose ? pose.s : g.s;
  setGroupTf(ctx, x, y, c, s);
  const ox = pz.cell * 0.028 * lift, oy = pz.cell * 0.04 * lift, lx = c * ox + s * oy, ly = -s * ox + c * oy;
  ctx.globalAlpha = lift > 1.2 ? 0.42 : 0.3;
  const fly = R.fly;
  for (const pid of pids || g.pieces) {
    if (!pids && fly && fly[pid]) continue;
    const sh = R.shadows[pid];
    ctx.drawImage(sh.c, sh.x + lx, sh.y + ly, sh.w, sh.h);
  }
  ctx.globalAlpha = 1;
}
// Do two boxes [x0, y0, x1, y1] overlap?
function intersects(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }
// Draw the table: mat, frame (with ghost image and outline), the visible groups bottom to top with
// shadows, animating pieces, and the full picture fading in over a finished puzzle. Groups in 'held'
// are left out (they are drawn on top separately).
function renderScene(ctx, held) {
  drawMat(ctx);
  const pz = Game.pz;
  if (!pz || !R.sprites) return;
  ctx.imageSmoothingEnabled = true;
  // Low-quality smoothing while the camera moves; 'high' when zoomed out (downscaling needs it).
  ctx.imageSmoothingQuality = performance.now() < (R.fastUntil || 0) ? 'low' : R.cam.z < 0.6 ? 'high' : 'medium';
  const k = R.dpr * R.cam.z;
  ctx.setTransform(k, 0, 0, k, R.dpr * R.cam.ox, R.dpr * R.cam.oy);
  if (pz.p.frame) {
    ctx.fillStyle = R.mat && !R.mat.dark ? 'rgba(70,55,30,0.08)' : 'rgba(0,0,0,0.17)';
    ctx.fillRect(0, 0, pz.W, pz.H);
    if (S.ghost > 0 && R.ghost && !isSecret(Game.rec)) { ctx.globalAlpha = S.ghost; ctx.drawImage(R.ghost, 0, 0, pz.W, pz.H); ctx.globalAlpha = 1; }
    if (S.frameOutline) { ctx.lineWidth = 1.5 / R.cam.z; ctx.strokeStyle = R.mat && !R.mat.dark ? 'rgba(40,30,20,0.3)' : 'rgba(255,255,255,0.3)'; ctx.strokeRect(0, 0, pz.W, pz.H); }
  }
  // Only groups whose box overlaps the view (plus a margin) are drawn.
  const view = viewBox(), m = pz.slot;
  const vb = [view[0] - m, view[1] - m, view[2] + m, view[3] + m];
  const groups = pz.sorted();
  const vis = [];
  for (const g of groups) {
    if (g.tray || (held && held.has(g.id))) continue;
    if (hiddenByFilter(g)) continue;
    if (!intersects(pz.worldBox(g), vb)) continue;
    vis.push(g);
  }
  // Shadows only when pieces are big enough on screen for them to matter.
  const shadowsOn = S.shadows && R.shadows && pz.cell * R.cam.z > 22;
  if (shadowsOn) for (const g of vis) if (!g.locked) drawShadows(ctx, g, null, 1);
  for (const g of vis) drawPieces(ctx, g, null, view, true);
  const now = performance.now();
  for (const f of R.flights) {
    const g = pz.groupOf(f.pids[0]);
    if (!g || g.tray || (held && held.has(g.id))) continue;
    const pose = flightPose(f, now);
    if (!pose) continue;
    if (shadowsOn) drawShadows(ctx, null, pose, pose.lift, f.pids);
    setGroupTf(ctx, pose.x, pose.y, pose.c, pose.s);
    for (const pid of f.pids) { const sp = R.sprites[pid]; ctx.drawImage(sp.c, sp.x, sp.y); }
  }
  // Finished: fade the clean picture in over the pieces, hiding every seam.
  if (Game.reveal && pz.complete && Game.img && !R.flights.length) {
    const g = pz.groups.values().next().value, t = clamp((now - Game.reveal.t0) / 1400, 0, 1);
    setGroupTf(ctx, g.x, g.y, g.c, g.s);
    ctx.globalAlpha = 0.86 * easeInOut(t);
    ctx.drawImage(Game.img, 0, 0, pz.W, pz.H);
    ctx.globalAlpha = 1;
    if (t < 1) R.revealing = true;
  }
}
// The outer outline of a group: every piece edge whose neighbour is not in the same group. Cached.
function groupOutline(g) {
  if (g.outline) return g.outline;
  const pz = Game.pz, path = new Path2D();
  for (const pid of g.pieces) for (const { e } of pz.pieces[pid].loop) {
    const E = pz.edges[e];
    const other = E.faces.length === 2 ? (E.faces[0] === pid ? E.faces[1] : E.faces[0]) : -1;
    if (other >= 0 && pz.of[other] === g.id) continue;
    path.moveTo(E.va[0], E.va[1]);
    if (!E.segs) path.lineTo(E.vb[0], E.vb[1]);
    else for (const s of E.segs) path.bezierCurveTo(s[0], s[1], s[2], s[3], s[4], s[5]);
  }
  g.outline = path;
  return path;
}
// Stroke a group's outline at transform (x, y, r): a dark halo first so it shows on any picture.
function strokeOutline(ctx, g, x, y, r, color, width, dash) {
  const a = r * DEG;
  setGroupTf(ctx, x, y, Math.cos(a), Math.sin(a));
  const path = groupOutline(g);
  ctx.lineJoin = 'round';
  ctx.setLineDash(dash ? dash.map(v => v / R.cam.z) : []);
  ctx.lineWidth = (width + 2.5) / R.cam.z; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke(path);
  ctx.lineWidth = width / R.cam.z; ctx.strokeStyle = color; ctx.stroke(path);
  ctx.setLineDash([]);
}
// The theme's accent colour ('marigold'), read from the CSS variable --mark.
function markColor() { return getComputedStyle(document.documentElement).getPropertyValue('--mark').trim() || '#f2b53a'; }
// Overlays drawn on top of everything, every frame: tray labels, the selection, the keyboard focus on
// touch screens, the fit preview, highlighted neighbours, the hint (ring, target outline and arrow), the
// selection band and join flashes.
function drawOverlays(ctx, now) {
  const pz = Game.pz;
  if (!pz || !R.sprites) return;
  const mark = R.markColor || (R.markColor = markColor());
  if (pz.labels.length) {
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    ctx.font = `700 11px ${getComputedStyle(document.documentElement).getPropertyValue('--body')}`;
    ctx.textBaseline = 'middle';
    const dark = !R.mat || R.mat.dark;
    for (const L of pz.labels) {
      const [sx, sy] = w2s(L.x, L.y);
      if (sx > R.w || sy > R.h || sx < -300 || sy < -30) continue;
      const t = L.text.toUpperCase(), w = ctx.measureText(t).width + 14;
      ctx.fillStyle = dark ? 'rgba(10,14,12,0.55)' : 'rgba(255,253,248,0.8)';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sx, sy - 9, w, 18, 9) : ctx.rect(sx, sy - 9, w, 18); ctx.fill();
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.88)' : 'rgba(30,25,20,0.85)';
      ctx.fillText(t, sx + 7, sy + 0.5);
    }
  }
  for (const id of Input.sel) { const g = pz.groups.get(id); if (g) strokeOutline(ctx, g, g.x, g.y, g.r, mark, 2.2); }
  if (Input.focus && !Input.sel.size && Input.touchMode) { const g = pz.groups.get(Input.focus); if (g && !g.locked) strokeOutline(ctx, g, g.x, g.y, g.r, 'rgba(255,255,255,0.85)', 1.6); }
  if (Input.preview) {
    const { g, T } = Input.preview;
    if (pz.groups.has(g.id)) strokeOutline(ctx, g, T.x, T.y, T.r, mark, 2, [6, 5]);
  }
  for (const nid of Tools.neighborHi) { const g = pz.groupOf(nid); if (g) { const P = pz.pieces[nid], c = pz.w(g, P.cx, P.cy); ring(ctx, c, P.rad * 1.05, mark, now); } }
  const H = Tools.hint;
  if (H.pid != null) {
    const g = pz.groupOf(H.pid);
    if (g && !g.tray) {
      const P = pz.pieces[H.pid], c = pz.w(g, P.cx, P.cy);
      ring(ctx, c, Math.max(P.rad * 1.15, 18 / R.cam.z), mark, now);
      if (H.level >= 2 && H.T) {
        strokeOutline(ctx, g, H.T.x, H.T.y, H.T.r, mark, 2.4, [7, 6]);
        const a = H.T.r * DEG, dx = Math.cos(a) * P.cx - Math.sin(a) * P.cy + H.T.x, dy = Math.sin(a) * P.cx + Math.cos(a) * P.cy + H.T.y;
        arrow(ctx, w2s(c[0], c[1]), w2s(dx, dy), mark);
      }
    }
  }
  if (Input.band) {
    const { x0, y0, x1, y1 } = Input.band;
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    ctx.fillStyle = 'rgba(242,181,58,0.12)'; ctx.strokeStyle = mark; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.setLineDash([]);
  }
  for (const f of R.flash) {
    const t = (now - f.t0) / 420;
    if (t >= 1) continue;
    const g = pz.groups.get(pz.resolveId(f.gid));
    if (g) { ctx.globalAlpha = 1 - t; strokeOutline(ctx, g, g.x, g.y, g.r, '#ffffff', 2 + 3 * (1 - t)); ctx.globalAlpha = 1; }
  }
  R.flash = R.flash.filter(f => now - f.t0 < 420);
}
// A pulsing ring round a table point (hint and neighbour highlights).
function ring(ctx, c, r, color, now) {
  const [sx, sy] = w2s(c[0], c[1]);
  const pulse = motionOK() ? 0.5 + 0.5 * Math.sin(now / 190) : 1;
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.beginPath(); ctx.arc(sx, sy, r * R.cam.z + 6 + pulse * 5, 0, TAU);
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
}
// A dashed arrow from screen point a to b (the hint's 'move it here').
function arrow(ctx, a, b, color) {
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  if (L < 30) return;
  const ux = dx / L, uy = dy / L, s = 22, e = [b[0] - ux * 10, b[1] - uy * 10];
  ctx.lineCap = 'round';
  for (const [w, c] of [[6, 'rgba(0,0,0,0.3)'], [3, color]]) {
    ctx.lineWidth = w; ctx.strokeStyle = c; ctx.setLineDash(w === 3 ? [9, 7] : []);
    ctx.beginPath(); ctx.moveTo(a[0] + ux * s, a[1] + uy * s); ctx.lineTo(e[0], e[1]); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(e[0] - ux * 14 - uy * 9, e[1] - uy * 14 + ux * 9); ctx.lineTo(e[0], e[1]); ctx.lineTo(e[0] - ux * 14 + uy * 9, e[1] - uy * 14 - ux * 9); ctx.stroke();
  }
}
// One animation frame: advance a camera animation, auto-pan, step piece animations, then draw.
// While pieces are held, the rest of the table is drawn once into R.cache and reused, so dragging
// redraws only the held pieces and the overlays. Keeps requesting frames while anything is animating.
function draw() {
  R.raf = 0;
  R.revealing = false;
  const now = performance.now();
  if (R.camAnim) {
    const a = R.camAnim, t = clamp((now - a.t0) / a.dur, 0, 1), e = easeInOut(t);
    const zf = a.from.z * Math.pow(a.to.z / a.from.z, e);
    const wx = lerp((R.w / 2 - a.from.ox) / a.from.z, (R.w / 2 - a.to.ox) / a.to.z, e), wy = lerp((R.h / 2 - a.from.oy) / a.from.z, (R.h / 2 - a.to.oy) / a.to.z, e);
    R.cam.z = zf; R.cam.ox = R.w / 2 - wx * zf; R.cam.oy = R.h / 2 - wy * zf;
    if (t >= 1) { Object.assign(R.cam, a.to); R.camAnim = null; }
    R.cacheOK = false;
  }
  Input.autoPanTick && Input.autoPanTick();
  stepFlights(now);
  const ctx = R.ctx, held = Input.heldSet();
  if (held) {
    if (!R.cacheOK || R.flights.length) { renderScene(R.cacheCtx, held); R.cacheOK = !R.flights.length; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(R.cache, 0, 0);
    const pz = Game.pz;
    for (const id of held) {
      const g = pz.groups.get(id);
      if (!g) continue;
      const rot = R.flights.find(f => f.kind === 'rot' && f.gid === g.id);
      const pose = rot ? flightPose(rot, now) : null;
      if (S.shadows && R.shadows) drawShadows(ctx, g, pose, 2.4, g.pieces);
      drawPieces(ctx, g, pose, null, false);
    }
  } else {
    renderScene(ctx, null);
  }
  drawOverlays(ctx, now);
  const busyAnim = R.revealing || R.camAnim || R.flights.length || R.flash.length || Tools.hint.pid != null || Tools.neighborHi.length || Input.autoPanActive;
  if (busyAnim) R.raf = requestAnimationFrame(draw);
}
