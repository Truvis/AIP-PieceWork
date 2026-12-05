// 02c-patterns.js — the last seven illustration families: tilework, tartans, Bauhaus and Mondrian
// designs, paper lanterns, fields seen from above, regattas and snowy villages. Their variants are
// listed in 02d-catalog.js; painters follow the contract described in 02-samples.js.
/* ───────────────────────── more sample pictures: patterns & places ───────────────────────── */

/* 19 ─ Tilework (eight-point stars, hexagrams, quatrefoils) */
// A star outline centred on (x, y): 'points' tips of radius r, with the dips between them at r × inner.
function starPath(ctx, x, y, r, points, inner) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) { const a = (i * Math.PI) / points - Math.PI / 2, rr = i % 2 ? r * inner : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath();
}
// Tilework: repeating geometric tiles — eight-point stars ('star8'), hexagrams ('hex') or quatrefoils —
// each outlined with a dark strap and a fine line, slightly varied in tint, plus a grain over everything.
function genTiles(ctx, w, h, rng, v) {
  // s = one tile; P(k) = palette colour k, wrapping round the palette.
  const pal = v.palette, s = Math.min(w, h) / v.cells, P = k => pal[((k % pal.length) + pal.length) % pal.length];
  ctx.fillStyle = v.ground; ctx.fillRect(0, 0, w, h);
  // Each tile gets a slightly different shade, like hand-glazed ceramic.
  const tint = c => shade(c, rng.range(-0.07, 0.07));
  const strap = Math.max(1, s * 0.035);
  // Stroke the current path with a wide dark strap and, optionally, a fine light line on top.
  const outline = (wide, fine) => { ctx.lineJoin = 'round'; ctx.lineWidth = wide; ctx.strokeStyle = v.strap; ctx.stroke(); if (fine) { ctx.lineWidth = fine; ctx.strokeStyle = v.line; ctx.stroke(); } };
  if (v.kind === 'star8') {
    // Eight-point stars on a square grid, with small turned squares filling the gaps.
    for (let j = -1; j <= h / s + 1; j++) for (let i = -1; i <= w / s + 1; i++) {
      const x = i * s, y = j * s;
      ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.rect(-s * 0.2, -s * 0.2, s * 0.4, s * 0.4); ctx.fillStyle = tint(P((i + j) & 1 ? 1 : 2)); ctx.fill(); outline(strap * 1.6, strap * 0.4);
      ctx.restore();
      starPath(ctx, x, y, s * 0.46, 8, 0.72); ctx.fillStyle = tint(P(0)); ctx.fill(); outline(strap * 2.2, strap * 0.5);
      starPath(ctx, x, y, s * 0.24, 8, 0.7); ctx.fillStyle = tint(P(3)); ctx.fill(); outline(strap);
      disc(ctx, x, y, s * 0.07, tint(P(4)));
    }
  } else if (v.kind === 'hex') {
    // Hexagrams on a triangular grid (rows offset half a tile; 0.866 = √3/2), with small hexagons inside
    // and triangles between them.
    const dx = s, dy = s * 0.866;
    for (let j = -1; j <= h / dy + 1; j++) for (let i = -1; i <= w / dx + 1; i++) {
      const x = i * dx + (j & 1 ? dx / 2 : 0), y = j * dy;
      starPath(ctx, x, y, s * 0.5, 6, 0.577); ctx.fillStyle = tint(P((((i * 2 + j) % 3) + 3) % 3)); ctx.fill(); outline(strap * 2, strap * 0.45);
      ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; ctx.lineTo(x + Math.cos(a) * s * 0.2, y + Math.sin(a) * s * 0.2); } ctx.closePath();
      ctx.fillStyle = tint(P(3)); ctx.fill(); outline(strap);
      if (pal.length > 4) disc(ctx, x, y, s * 0.06, tint(P(4)));
      const tx = x + dx / 2, ty = y + dy / 3;
      ctx.beginPath(); for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + (k * TAU) / 3; ctx.lineTo(tx + Math.cos(a) * s * 0.12, ty + Math.sin(a) * s * 0.12); } ctx.closePath();
      ctx.fillStyle = tint(P(4)); ctx.fill(); outline(strap * 0.8);
    }
  } else {
    // Quatrefoils (four overlapping circles) on a square grid, with turned squares between them.
    for (let j = -1; j <= h / s + 1; j++) for (let i = -1; i <= w / s + 1; i++) {
      const x = i * s + s / 2, y = j * s + s / 2, r = s * 0.22;
      ctx.beginPath();
      for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { ctx.moveTo(x + ox * r + r, y + oy * r); ctx.arc(x + ox * r, y + oy * r, r, 0, TAU); }
      ctx.fillStyle = tint(P(i + 2 * j)); ctx.fill(); outline(strap * 1.6);
      disc(ctx, x, y, r * 0.55, tint(P(pal.length - 1)));
      ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.rect(-s * 0.09, -s * 0.09, s * 0.18, s * 0.18); ctx.fillStyle = tint(P(i + j + 1)); ctx.fill(); outline(strap);
      ctx.restore();
    }
  }
  // Grain: brighten or darken every pixel by a small hash-based amount, like a glazed surface.
  const g = ctx.getImageData(0, 0, w, h), d = g.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, k = ((((x * 73856093) ^ (y * 19349663)) & 31) - 16) * 0.4;
    d[o] += k; d[o + 1] += k; d[o + 2] += k;
  }
  ctx.putImageData(g, 0, 0);
}

/* 20 ─ Tartans (2/2 twill) */
// Tartan woven in 2/2 twill: the colour stripes (the 'sett') run both ways, and each crossing shows the
// warp (vertical) or the weft (horizontal) thread in a diagonal pattern.
function genTartan(ctx, w, h, rng, v) {
  const pal = v.palette.map(hexRgb), seq = [];
  const half = [];
  // The sett lists [colour index, thread count]; it is mirrored (a b c → a b c b) as real tartans are.
  for (const [ci, n] of v.sett) for (let i = 0; i < n; i++) half.push(ci);
  seq.push(...half, ...half.slice(1, -1).reverse());
  // Threads are a fixed fraction of the picture, so a thumbnail and a full-size puzzle share one composition.
  // Below ~2.5 px a thread can't show the 2/2 twill, so small renders blend warp and weft instead.
  const P = seq.length, unit = Math.min(w, h) / v.threads, twill = unit >= 2.5;
  const img = ctx.createImageData(w, h), d = img.data;
  // For each pixel: which thread runs through it in each direction, and which of the two is on top.
  // (tx + ty) % 4 < 2 makes the over/under pattern step one thread per row: the diagonal twill line.
  for (let y = 0; y < h; y++) {
    const yu = y / unit, ty = Math.floor(yu), weft = pal[seq[ty % P]], fy = yu - ty;
    for (let x = 0; x < w; x++) {
      const xu = x / unit, tx = Math.floor(xu), warp = pal[seq[tx % P]], o = (y * w + x) * 4;
      const grain = ((((x * 7919) ^ (y * 104729)) & 15) - 8) * 0.006;
      if (!twill) { const k = 0.97 + grain; d[o] = (warp[0] + weft[0]) * 0.5 * k; d[o + 1] = (warp[1] + weft[1]) * 0.5 * k; d[o + 2] = (warp[2] + weft[2]) * 0.5 * k; d[o + 3] = 255; continue; }
      const over = (tx + ty) % 4 < 2, c = over ? warp : weft, f = over ? xu - tx : fy;
      const k = 0.86 + 0.18 * Math.sin(f * Math.PI) + grain;
      d[o] = c[0] * k; d[o + 1] = c[1] * k; d[o + 2] = c[2] * k; d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/* 21 ─ Bauhaus modules and Mondrian splits */
// Bauhaus: either a Mondrian composition (recursive rectangle splits with black lines) or a grid of
// modules, each a random geometric motif turned by a multiple of 90°.
function genBauhaus(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, pal = v.palette;
  ctx.fillStyle = v.bg; ctx.fillRect(0, 0, w, h);
  if (v.kind === 'mondrian') {
    // Split a rectangle in two (along its longer side, usually) until it is small or a random stop.
    const rects = [], split = (x, y, rw, rh, d) => {
      if (d > 5 || (rw < w * 0.12 && rh < h * 0.12) || (d > 1 && rng.chance(0.18))) { rects.push([x, y, rw, rh]); return; }
      if (rw > rh ? rng.chance(0.75) : rng.chance(0.25)) { const k = rw * rng.range(0.3, 0.7); split(x, y, k, rh, d + 1); split(x + k, y, rw - k, rh, d + 1); }
      else { const k = rh * rng.range(0.3, 0.7); split(x, y, rw, k, d + 1); split(x, y + k, rw, rh - k, d + 1); }
    };
    split(0, 0, w, h, 0);
    for (const [x, y, rw, rh] of rects) { ctx.fillStyle = rng.chance(0.38) ? rng.pick(pal) : v.bg; ctx.fillRect(x, y, rw, rh); }
    ctx.strokeStyle = v.ink; ctx.lineWidth = u * 1.4;
    for (const [x, y, rw, rh] of rects) ctx.strokeRect(x, y, rw, rh);
    return;
  }
  // Module grid: each cell gets a background, a contrasting foreground colour and one motif.
  const s = Math.min(w, h) / v.cells, cols = Math.ceil(w / s), rows = Math.ceil(h / s);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * s, y = j * s, bg = rng.pick([v.bg, ...pal]);
    let fg = rng.pick(pal); if (fg === bg) fg = v.ink;
    ctx.fillStyle = bg; ctx.fillRect(x, y, s + 0.5, s + 0.5);
    ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.rotate((rng.int(0, 3) * Math.PI) / 2); ctx.fillStyle = fg; ctx.strokeStyle = fg;
    const m = rng.pick(v.motifs || ['circle', 'half', 'quarter', 'tri', 'stripes', 'rings', 'square', 'diag']);
    ctx.beginPath();
    if (m === 'circle') ctx.arc(0, 0, s * 0.36, 0, TAU);
    else if (m === 'half') ctx.arc(0, s / 2, s / 2, Math.PI, TAU);
    else if (m === 'quarter') { ctx.moveTo(-s / 2, -s / 2); ctx.arc(-s / 2, -s / 2, s, 0, Math.PI / 2); }
    else if (m === 'tri') { ctx.moveTo(-s / 2, -s / 2); ctx.lineTo(s / 2, -s / 2); ctx.lineTo(-s / 2, s / 2); }
    else if (m === 'square') ctx.rect(-s * 0.25, -s * 0.25, s * 0.5, s * 0.5);
    else if (m === 'diag') { ctx.moveTo(-s / 2, s / 2); ctx.lineTo(s / 2, -s / 2); ctx.lineTo(s / 2, s / 2); }
    ctx.fill();
    if (m === 'stripes') for (let k = 0; k < 4; k++) ctx.fillRect(-s / 2, -s / 2 + (k * s) / 4, s, s / 8);
    if (m === 'rings') { ctx.lineWidth = s * 0.06; for (let k = 1; k <= 4; k++) { ctx.beginPath(); ctx.arc(-s / 2, -s / 2, (s * k) / 4.2, 0, Math.PI / 2); ctx.stroke(); } }
    ctx.restore();
  }
  // Optional paper grain.
  if (v.grain) { ctx.fillStyle = 'rgba(0,0,0,0.06)'; for (let i = 0, n = Math.floor(((w * h) / (u * u)) * 0.3); i < n; i++) ctx.fillRect(rng.range(0, w), rng.range(0, h), u * 0.25, u * 0.25); }
}

/* 22 ─ Paper lanterns */
// One glowing paper lantern: a halo, a shaded ellipse with ribs, a dark cap and base, and a tassel.
function drawLantern(ctx, x, y, r, col, u) {
  glowAt(ctx, x, y, r * 3.2, col, 0.55);
  const c = hexRgb(col);
  ctx.fillStyle = radG(ctx, x - r * 0.25, y - r * 0.2, r * 0.1, r * 1.3, [rgbStr(mixRgb(c, [255, 255, 255], 0.55)), rgbStr(c), rgbStr(mixRgb(c, [0, 0, 0], 0.35))]);
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.2, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgbStr(mixRgb(c, [0, 0, 0], 0.4), 0.6); ctx.lineWidth = Math.max(0.5, r * 0.04);
  for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.ellipse(x, y, Math.abs(k) * r * 0.32 + 0.01, r * 1.2, 0, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = '#2b1d14'; ctx.fillRect(x - r * 0.45, y - r * 1.3, r * 0.9, r * 0.18); ctx.fillRect(x - r * 0.45, y + r * 1.12, r * 0.9, r * 0.18);
  ctx.strokeStyle = rgbStr(c, 0.8); ctx.beginPath(); ctx.moveTo(x, y + r * 1.3); ctx.lineTo(x, y + r * 1.8); ctx.stroke();
}
// Paper lanterns at night: sky, stars, moon, soft out-of-focus lights (bokeh), optional rooftops,
// strings of lanterns hanging in curves, rising sky lanterns, and optional water with a reflection.
function genLanterns(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9));
  skyFill(ctx, w, h, v.sky, h);
  drawStars(ctx, rng, w, h * 0.5, 0.5, u);
  if (v.moon) { glowAt(ctx, w * v.moon[0], h * v.moon[1], u * 30, '#fff3d6', 0.35); disc(ctx, w * v.moon[0], h * v.moon[1], u * 6, '#fff6e2'); }
  // Bokeh: soft coloured glows added with the 'lighter' blend.
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < v.bokeh; i++) glowAt(ctx, rng.range(0, w), rng.range(0, h), u * rng.range(2, 7), rng.pick(v.colors), rng.range(0.08, 0.22));
  ctx.restore();
  // Rooftops (and water) start 78 % of the way down; without either the scene runs to the bottom.
  const baseY = h * (v.water || v.roofs ? 0.78 : 1);
  if (v.roofs) {
    let x = -u * 4;
    while (x < w) {
      const bw = u * rng.range(8, 16), bh = h * rng.range(0.08, 0.2), ry = baseY - bh;
      ctx.fillStyle = v.roofs; ctx.fillRect(x, ry, bw, bh + h);
      // upturned eaves: a shallow sagging curve with the corners lifted
      ctx.beginPath(); ctx.moveTo(x - u * 3, ry - u * 1.8); ctx.quadraticCurveTo(x + bw / 2, ry + u * 0.6, x + bw + u * 3, ry - u * 1.8);
      ctx.lineTo(x + bw * 0.78, ry - u * 4.2); ctx.lineTo(x + bw * 0.22, ry - u * 4.2); ctx.closePath(); ctx.fill();
      for (let k = 0; k < 3; k++) if (rng.chance(0.6)) { ctx.fillStyle = 'rgba(255,200,120,0.85)'; ctx.fillRect(x + rng.range(0.15, 0.75) * bw, ry + bh * rng.range(0.3, 0.8), u * 1.2, u * 1.6); }
      x += bw - u * 0.5;
    }
  }
  // Strings of lanterns: each string sags as a quadratic curve and lanterns hang at points along it.
  for (let k = 0; k < v.strings; k++) {
    const y0 = h * rng.range(0.08, 0.6), y1 = y0 + h * rng.range(-0.15, 0.15), sag = h * rng.range(0.06, 0.16), n = rng.int(6, 12);
    ctx.strokeStyle = 'rgba(30,20,15,0.8)'; ctx.lineWidth = Math.max(0.6, u * 0.18);
    ctx.beginPath(); ctx.moveTo(-u * 2, y0); ctx.quadraticCurveTo(w / 2, (y0 + y1) / 2 + sag * 2, w + u * 2, y1); ctx.stroke();
    for (let i = 1; i < n; i++) {
      const t = i / n, x = lerp(-u * 2, w + u * 2, t), y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * ((y0 + y1) / 2 + sag * 2) + t * t * y1;
      const r = u * rng.range(1.6, 3) * (0.8 + k * 0.15);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + r * 0.6); ctx.stroke();
      drawLantern(ctx, x, y + r * 1.9, r, rng.pick(v.colors), u);
    }
  }
  // Sky lanterns, bigger nearer the bottom.
  if (v.sky_lanterns) for (let i = 0; i < v.sky_lanterns; i++) {
    const y = h * Math.pow(rng.next(), 0.7) * 0.8, s = u * (0.6 + 3 * (y / h)), x = rng.range(0, w);
    glowAt(ctx, x, y, s * 4, '#ffb347', 0.45);
    ctx.fillStyle = '#ffcf7a'; ctx.beginPath(); ctx.moveTo(x - s * 0.7, y - s); ctx.lineTo(x + s * 0.7, y - s); ctx.lineTo(x + s * 0.5, y + s); ctx.lineTo(x - s * 0.5, y + s); ctx.fill();
  }
  // Shore and reflection.
  if (v.water) { const ys = ridgeYs(N, w, baseY, h * 0.02, 3, 2, Math.max(1, w / 500)); fillYs(ctx, ys, baseY + 1, v.shore || '#0d0b14'); reflectBelow(ctx, w, h, baseY, v.water, rng, u, 0.55); }
}

/* 23 ─ Fields from above */
// Fields seen from above: a patchwork of crop fields (recursive splits, turned by v.angle) with furrows,
// hedges, centre-pivot circles, a winding river, roads, farm buildings, optional snow and cloud shadows.
// Rice terraces are drawn by aerialTerraces instead.
function genAerial(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9));
  ctx.fillStyle = v.ground; ctx.fillRect(0, 0, w, h);
  if (v.terraces) { aerialTerraces(ctx, w, h, rng, v, N, u); return; }
  ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(v.angle * DEG);
  // D: half the diagonal plus a margin, so the turned patchwork still covers every corner.
  const D = Math.hypot(w, h) / 2 + u * 10, rects = [];
  // Split into fields until each is about 1/v.fields of the picture (or ten levels deep).
  const split = (x, y, rw, rh, dd) => {
    if (rw * rh < (w * h) / v.fields || dd > 9) { rects.push([x, y, rw, rh]); return; }
    if (rw > rh) { const k = rw * rng.range(0.32, 0.68); split(x, y, k, rh, dd + 1); split(x + k, y, rw - k, rh, dd + 1); }
    else { const k = rh * rng.range(0.32, 0.68); split(x, y, rw, k, dd + 1); split(x, y + k, rw, rh - k, dd + 1); }
  };
  split(-D, -D, D * 2, D * 2, 0);
  // Each field: a crop colour, furrows in one direction, and hedges dotted round its edge.
  const gap = u * 0.9;
  for (const [x, y, rw, rh] of rects) {
    const crop = rng.pick(v.crops), c = shade(crop, rng.range(-0.08, 0.08));
    ctx.fillStyle = c; ctx.fillRect(x + gap, y + gap, rw - gap * 2, rh - gap * 2);
    ctx.save(); ctx.beginPath(); ctx.rect(x + gap, y + gap, rw - gap * 2, rh - gap * 2); ctx.clip();
    ctx.strokeStyle = shade(crop, -0.18); ctx.lineWidth = Math.max(0.5, u * 0.22);
    const vert = rng.chance(0.5), sp = u * rng.range(0.9, 1.8);
    ctx.beginPath();
    if (vert) for (let xx = x; xx < x + rw; xx += sp) { ctx.moveTo(xx, y); ctx.lineTo(xx, y + rh); }
    else for (let yy = y; yy < y + rh; yy += sp) { ctx.moveTo(x, yy); ctx.lineTo(x + rw, yy); }
    ctx.stroke(); ctx.restore();
    if (v.hedges) for (let k = 0; k < (rw + rh) / (u * 3); k++) { const t = rng.next(), side = rng.int(0, 3), px = side < 2 ? x + t * rw : side === 2 ? x : x + rw, py = side < 2 ? (side === 0 ? y : y + rh) : y + t * rh; disc(ctx, px, py, u * rng.range(0.6, 1.3), shade(v.hedges, rng.range(-0.1, 0.1))); }
  }
  // Centre-pivot irrigation circles with their sprinkler arm.
  if (v.pivots) for (let i = 0; i < v.pivots; i++) { const x = rng.range(-0.8, 0.8) * D * 0.7, y = rng.range(-0.8, 0.8) * D * 0.6, r = u * rng.range(8, 14); ctx.fillStyle = rng.pick(v.crops); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = u * 0.2; for (let k = 1; k < 6; k++) { ctx.beginPath(); ctx.arc(x, y, (r * k) / 6, 0, TAU); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + r, y); ctx.strokeStyle = 'rgba(240,240,240,0.7)'; ctx.stroke(); }
  ctx.restore();
  // River: three strokes (bank, water, highlight) along a noise-wandering line from top to bottom.
  if (v.river) {
    ctx.strokeStyle = v.river; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [lw, col] of [[u * 4.2, shade(v.hedges || '#2f5a2a', -0.1)], [u * 3, v.river], [u * 1.1, shade(v.river, 0.25)]]) {
      ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.beginPath();
      for (let t = 0; t <= 1.001; t += 0.01) { const x = w * (0.25 + 0.5 * t) + N.n1(t * 3) * w * 0.25, y = -u * 5 + t * (h + u * 10); t === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }
  // Roads, farm buildings with shadows, snow cover and cloud shadows.
  ctx.strokeStyle = 'rgba(225,220,205,0.85)'; ctx.lineWidth = u * 0.9;
  for (let i = 0; i < (v.roads ?? 2); i++) { ctx.beginPath(); const y0 = rng.range(0, h), y1 = rng.range(0, h); ctx.moveTo(-u, y0); ctx.bezierCurveTo(w * 0.3, y0 + rng.range(-0.2, 0.2) * h, w * 0.7, y1 + rng.range(-0.2, 0.2) * h, w + u, y1); ctx.stroke(); }
  for (let i = 0; i < (v.farms ?? 6); i++) { const x = rng.range(0, w), y = rng.range(0, h), s = u * rng.range(1.5, 2.6); ctx.save(); ctx.translate(x, y); ctx.rotate(rng.range(0, 3)); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-s + u * 0.4, -s * 0.6 + u * 0.4, s * 2, s * 1.2); ctx.fillStyle = rng.pick(['#a94438', '#6b6f75', '#c9b18a']); ctx.fillRect(-s, -s * 0.6, s * 2, s * 1.2); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-s, -s * 0.6, s * 2, s * 0.6); ctx.restore(); }
  if (v.snow) { ctx.fillStyle = `rgba(245,248,252,${v.snow === true ? 0.55 : v.snow})`; ctx.fillRect(0, 0, w, h); }
  if (v.clouds) { ctx.save(); for (let i = 0; i < v.clouds; i++) { const x = rng.range(0, w), y = rng.range(0, h), r = u * rng.range(8, 16); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(x + u * 8, y + u * 10, r * 1.4, r * 0.8, 0.3, 0, TAU); ctx.fill(); glowAt(ctx, x, y, r * 1.6, '#ffffff', 0.85); } ctx.restore(); }
}

// Rice terraces: noise + a top-to-bottom slope gives a height field; cutting it into K bands gives the
// terrace steps, with walls where the band changes and some terraces flooded with water.
function aerialTerraces(ctx, w, h, rng, v, N, u) {
  const sc = Math.min(1, 900 / Math.max(w, h)), W2 = Math.max(8, Math.round(w * sc)), H2 = Math.max(8, Math.round(h * sc)), m = Math.max(W2, H2);
  const K = v.terraces, pal = v.crops.map(hexRgb), wall = hexRgb(v.wall || '#5b4a32'), water = hexRgb(v.water || '#9fc3cf');
  const val = new Float32Array(W2 * H2);
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const X = x / m, Y = y / m; val[y * W2 + x] = (0.5 + 0.5 * N.fbm(X * 1.6, Y * 1.6, 4)) * 0.75 + (y / H2) * 0.45; }
  // Per band: flooded or not, and a slight tone change.
  const flooded = [], tone = [];
  for (let b = 0; b < K * 2 + 4; b++) { flooded.push(rng.chance(v.flooded ?? 0.3)); tone.push(rng.range(-0.06, 0.06)); }
  const t = makeCanvas(W2, H2), tg = t.getContext('2d'), img = tg.createImageData(W2, H2), d = img.data;
  // Each pixel: wall if its band differs from the pixel to the right or below, else water or crop.
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const i = y * W2 + x, e = val[i] * K, b = Math.floor(e), f = e - b;
    const br = Math.floor(val[y * W2 + Math.min(W2 - 1, x + 1)] * K), bd = Math.floor(val[Math.min(H2 - 1, y + 1) * W2 + x] * K);
    let c;
    if (br !== b || bd !== b) c = wall;
    else if (flooded[b % flooded.length]) { const s = 0.85 + 0.25 * f + ((((x * 7919) ^ (y * 104729)) & 15) - 8) * 0.01; c = [water[0] * s, water[1] * s, water[2] * s]; }
    else { const base = pal[b % pal.length], s = 1 + tone[b % tone.length] - 0.18 * (1 - f) + ((((x * 7919) ^ (y * 104729)) & 15) - 8) * 0.008; c = [base[0] * s, base[1] * s, base[2] * s]; }
    const o = i * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
  }
  tg.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(t, 0, 0, w, h);
  // Glints, farm buildings, trees and clouds.
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = Math.max(0.5, u * 0.15);
  for (let i = 0; i < 90; i++) { const x = rng.range(0, w), y = rng.range(0, h), l = u * rng.range(1, 3); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + l, y - l * 0.2); ctx.stroke(); }
  for (let i = 0; i < (v.farms ?? 3); i++) { const x = rng.range(0.1, 0.9) * w, y = rng.range(0.1, 0.9) * h, s = u * rng.range(1.4, 2.2); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - s + u * 0.4, y - s * 0.6 + u * 0.4, s * 2, s * 1.2); ctx.fillStyle = rng.pick(['#8a5a3a', '#6b6f75', '#a98b5a']); ctx.fillRect(x - s, y - s * 0.6, s * 2, s * 1.2); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x - s, y - s * 0.6, s * 2, s * 0.6); }
  for (let i = 0; i < (v.trees ?? 40); i++) disc(ctx, rng.range(0, w), rng.range(0, h), u * rng.range(0.8, 1.8), shade(v.treeCol || '#2f5a2a', rng.range(-0.1, 0.1)));
  if (v.clouds) for (let i = 0; i < v.clouds; i++) { const x = rng.range(0, w), y = rng.range(0, h), r = u * rng.range(8, 16); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(x + u * 8, y + u * 10, r * 1.4, r * 0.8, 0.3, 0, TAU); ctx.fill(); glowAt(ctx, x, y, r * 1.6, '#ffffff', 0.85); }
}

/* 24 ─ Regatta */
// A sailing boat: hull, mast, mainsail and jib, maybe a coloured spinnaker and a sail number, and a wake.
// Randomly faces left or right (dir), with a slight heel.
function drawSailboat(ctx, x, y, s, rng, v) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rng.range(-0.12, 0.12));
  const dir = rng.sign(); ctx.scale(dir, 1);
  ctx.fillStyle = rng.pick(v.hulls);
  ctx.beginPath(); ctx.moveTo(-s * 1.4, 0); ctx.lineTo(s * 1.6, 0); ctx.quadraticCurveTo(s * 1.2, s * 0.55, s * 0.6, s * 0.55); ctx.lineTo(-s * 1.1, s * 0.55); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = Math.max(0.5, s * 0.05); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 3.6); ctx.stroke();
  const sail = rng.pick(v.sails);
  ctx.fillStyle = sail; ctx.beginPath(); ctx.moveTo(-s * 0.05, -s * 3.5); ctx.quadraticCurveTo(-s * 1.1, -s * 1.6, -s * 1.3, -s * 0.15); ctx.lineTo(-s * 0.05, -s * 0.15); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(sail === '#ffffff' ? '#e9ecef' : sail, -0.1); ctx.beginPath(); ctx.moveTo(s * 0.05, -s * 3.3); ctx.quadraticCurveTo(s * 0.9, -s * 1.8, s * 1.45, -s * 0.15); ctx.lineTo(s * 0.05, -s * 0.15); ctx.closePath(); ctx.fill();
  if (rng.chance(v.spinnaker || 0)) { const c = rng.pick(v.spinnakers); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(s * 0.1, -s * 3.4); ctx.bezierCurveTo(s * 2.6, -s * 3.2, s * 2.8, -s * 0.8, s * 1.7, -s * 0.4); ctx.lineTo(s * 0.1, -s * 0.4); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(s * 0.2, -s * 2.3, s * 2.1, s * 0.3); }
  if (rng.chance(0.6)) { ctx.scale(dir, 1); ctx.fillStyle = 'rgba(20,30,50,0.7)'; ctx.font = `700 ${s * 0.6}px ${'Helvetica, Arial, sans-serif'}`; ctx.textAlign = 'center'; ctx.fillText(String(rng.int(1, 99)), -dir * s * 0.55, -s * 1.3); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.6, s * 0.08);
  ctx.beginPath(); ctx.moveTo(x - s * 1.6, y + s * 0.5); ctx.quadraticCurveTo(x - s * 3, y + s * 0.7, x - s * 4.5, y + s * 0.5); ctx.stroke();
}
// Regatta: sky, sun, clouds, a distant shore, choppy sea, boats sorted far to near (bigger when
// nearer), and orange buoys.
function genRegatta(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9)), hz = h * v.horizon;
  skyFill(ctx, w, h, v.sky, hz);
  if (v.sun) { glowAt(ctx, w * v.sun[0], h * v.sun[1], u * 40, '#ffe1a8', 0.7); disc(ctx, w * v.sun[0], h * v.sun[1], u * 4.5, '#fff3d6'); }
  puffClouds(ctx, rng, w, h, u, v.clouds ?? 4, v.cloudCol || 'rgba(255,255,255,0.65)', 0.35);
  const ys = ridgeYs(N, w, hz, h * 0.05, 2.5, 2, Math.max(1, w / 500)); fillYs(ctx, ys, hz + 1, v.shore);
  ctx.fillStyle = linG(ctx, 0, hz, 0, h, v.sea); ctx.fillRect(0, hz, w, h - hz);
  seaStrokes(ctx, rng, w, hz, h, u, 'rgba(255,255,255,0.3)', 'rgba(0,25,50,0.22)', v.chop || 1.2);
  const boats = [];
  // t = nearness (0 at the horizon, 1 at the bottom); boats are sorted top to bottom for overlap.
  for (let i = 0; i < v.boats; i++) { const t = Math.pow(rng.next(), 0.8); boats.push({ x: rng.range(0.05, 0.95) * w, y: hz + (h - hz) * (0.08 + 0.85 * t), t }); }
  boats.sort((a, b) => a.y - b.y);
  for (const b of boats) drawSailboat(ctx, b.x, b.y, u * (0.8 + 4.2 * b.t), rng, v);
  if (v.buoys) for (let i = 0; i < v.buoys; i++) { const x = rng.range(0, w), y = rng.range(hz, h); disc(ctx, x, y, u * 0.8, '#ff7a00'); }
}

/* 25 ─ Snowy village */
// Snowy village: sky with optional aurora and moon, snowy hills with pines, drifts, a track, an optional
// skating pond with skaters, a church, houses and pines sorted far to near (snowy roofs, chimney smoke,
// lit windows, string lights), a fence, falling snow and a night tint.
function genSnowVillage(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9)), night = !!v.night;
  skyFill(ctx, w, h, v.sky, h * 0.6);
  if (night) drawStars(ctx, rng, w, h * 0.5, 1.2, u);
  // Aurora, drawn like the one in genRidge.
  if (v.aurora) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 2; r++) { const baseY = h * rng.range(0.15, 0.3), len = h * 0.2, col = hexRgb(v.aurora[r % v.aurora.length]), step = Math.max(1, u * 0.35), ph = rng.range(0, 40); for (let x = 0; x < w; x += step) { const y = baseY + h * 0.07 * N.fbm(x / w * 2.5 + ph, r * 3, 3); const g = ctx.createLinearGradient(0, y, 0, y - len); g.addColorStop(0, rgbStr(col, 0)); g.addColorStop(0.15, rgbStr(col, 0.16)); g.addColorStop(1, rgbStr(col, 0)); ctx.fillStyle = g; ctx.fillRect(x, y - len, step + 0.5, len); } }
    ctx.restore();
  }
  if (v.moon) { glowAt(ctx, w * v.moon[0], h * v.moon[1], u * 25, '#e8eeff', 0.4); disc(ctx, w * v.moon[0], h * v.moon[1], u * 4.5, '#f4f7ff'); }
  // Far snowy hills with pines, then the near ground.
  const step = Math.max(1, w / 500);
  const far = ridgeYs(N, w, h * 0.5, h * 0.2, 2.2, 1, step, 0.6);
  fillYs(ctx, far, h, linG(ctx, 0, h * 0.3, 0, h * 0.6, [v.snowFar, shade(v.snowFar, -0.15)]));
  for (let x = 0; x < w; x += u * rng.range(1.2, 3)) { const y = yOn(far, x) + h * rng.range(0.02, 0.1); drawPine(ctx, x, y, u * rng.range(2, 4), v.pineFar); }
  const ground = ridgeYs(N, w, h * 0.6, h * 0.06, 1.5, 3, step);
  fillYs(ctx, ground, h, linG(ctx, 0, h * 0.55, 0, h, [v.snow, shade(v.snow, -0.12)]));
  // Snow drifts: bluish shadows with white crests.
  for (let i = 0; i < 8; i++) {
    const x = rng.range(-0.1, 1.1) * w, y = lerp(h * 0.66, h * 1.02, rng.next()), rx = w * rng.range(0.18, 0.4), ry = h * rng.range(0.012, 0.03);
    ctx.fillStyle = 'rgba(110,135,175,0.13)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(x - rx * 0.1, y - ry * 0.9, rx * 0.8, ry * 0.5, 0, 0, TAU); ctx.fill();
  }
  // A track through the snow.
  ctx.strokeStyle = 'rgba(120,140,170,0.3)'; ctx.lineWidth = u * 0.8; ctx.beginPath(); ctx.moveTo(w * 0.3, h); ctx.bezierCurveTo(w * 0.4, h * 0.85, w * 0.55, h * 0.8, w * 0.6, h * 0.66); ctx.stroke();
  // Skating pond with ice scratches and skaters.
  const pondX = w * 0.5, pondY = h * 0.84, pondRx = w * 0.22, pondRy = h * 0.07;
  if (v.pond) { ctx.fillStyle = 'rgba(170,205,230,0.9)'; ctx.beginPath(); ctx.ellipse(pondX, pondY, pondRx, pondRy, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = u * 0.25; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(pondX + rng.range(-0.1, 0.1) * w, pondY + rng.range(-0.02, 0.02) * h, pondRx * rng.range(0.15, 0.4), pondRy * rng.range(0.2, 0.5), 0, rng.range(0, 3), rng.range(3.5, 6)); ctx.stroke(); } for (let i = 0; i < 9; i++) { const x = pondX + rng.range(-0.8, 0.8) * pondRx, y = pondY + rng.range(-0.5, 0.5) * pondRy; ctx.fillStyle = rng.pick(['#c0392b', '#2e86ab', '#264653', '#e9c46a']); ctx.fillRect(x - u * 0.45, y - u * 3, u * 0.9, u * 2.3); disc(ctx, x, y - u * 3.5, u * 0.55, '#f1d3b3'); ctx.fillStyle = '#2b2b2b'; ctx.fillRect(x - u * 0.5, y - u * 0.7, u * 1, u * 0.3); } }
  // Keep houses and trees off the pond.
  const inPond = (x, y) => v.pond && ((x - pondX) / (pondRx * 1.15)) ** 2 + ((y - pondY) / (pondRy * 1.6)) ** 2 < 1;
  // Church with a spire.
  if (v.church) { const x = w * v.church, y = yOn(ground, x) + u * 2, s = u * 1.3; ctx.fillStyle = '#e8e2d6'; ctx.fillRect(x, y - s * 9, s * 6, s * 9); ctx.fillRect(x + s * 1.8, y - s * 17, s * 2.4, s * 8); ctx.fillStyle = '#5a3d2b'; ctx.beginPath(); ctx.moveTo(x + s * 1.5, y - s * 17); ctx.lineTo(x + s * 3, y - s * 24); ctx.lineTo(x + s * 4.5, y - s * 17); ctx.fill(); ctx.fillStyle = night || v.dusk ? '#ffd98a' : '#3a4a5c'; ctx.fillRect(x + s * 2.5, y - s * 14, s, s * 1.8); ctx.fillRect(x + s * 2.4, y - s * 5, s * 1.2, s * 5); }
  // Houses and pines at random depths, drawn far to near.
  const items = [];
  for (let i = 0; i < v.houses; i++) items.push({ house: true, x: rng.range(0.02, 0.92) * w, d: rng.next() });
  for (let i = 0; i < v.pines; i++) items.push({ house: false, x: rng.range(-0.02, 1.02) * w, d: rng.next() });
  items.sort((a, b) => a.d - b.d);
  const lit = night || v.dusk;
  for (const it of items) {
    // A snowy pine (with a shadow and snow on each tier).
    if (!it.house) {
      const x = it.x, d = it.d, y = yOn(ground, x) + d * h * 0.34 + u * 2, s = u * (3 + d * 11);
      if (inPond(x, y)) continue;
      ctx.fillStyle = 'rgba(110,135,175,0.18)'; ctx.beginPath(); ctx.ellipse(x + s * 0.15, y, s * 0.35, s * 0.06, 0, 0, TAU); ctx.fill();
      drawPine(ctx, x, y, s, v.pine);
      ctx.fillStyle = 'rgba(250,252,255,0.85)'; for (let k = 0; k < 3; k++) { const ty = y - s * (0.22 + k * 0.24) - s * 0.3, tw = s * 0.46 * (1 - k * 0.24); ctx.fillRect(x - tw * 0.32, ty, tw * 0.64, s * 0.05); }
      continue;
    }
    // A house: shadow, log walls, chimney (and smoke), roof with a snow cap, windows (glowing when lit),
    // a door, a snow bank and string lights.
    const s = 0.7 + it.d * 1.5, hw = u * rng.range(7, 11) * s, hh = u * rng.range(4.5, 6.5) * s, x0 = it.x, by = yOn(ground, x0 + hw / 2) + it.d * h * 0.32 + u;
    if (inPond(x0 + hw / 2, by) || inPond(x0, by) || inPond(x0 + hw, by)) continue;
    const top = by - hh, wall = rng.pick(v.walls);
    ctx.fillStyle = 'rgba(110,135,175,0.2)'; ctx.beginPath(); ctx.ellipse(x0 + hw * 0.6, by, hw * 0.75, u * 0.8 * s, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = wall; ctx.fillRect(x0, top, hw, hh);
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; for (let k = 1; k < 5; k++) ctx.fillRect(x0, top + (hh * k) / 5, hw, Math.max(0.5, u * 0.12));
    const cx = x0 + hw * 0.7;
    ctx.fillStyle = shade(wall, -0.3); ctx.fillRect(cx, top - hh * 0.75, u * 1.2 * s, hh * 0.5);
    if (v.smoke) for (let k = 0; k < 6; k++) disc(ctx, cx + u * 0.6 * s + k * u * 0.9 * s, top - hh * 0.8 - k * u * 1.4 * s, u * (0.8 + k * 0.35) * s, `rgba(220,225,235,${0.35 - k * 0.05})`);
    ctx.fillStyle = v.roof || '#5a3d2b'; ctx.beginPath(); ctx.moveTo(x0 - u * s, top); ctx.lineTo(x0 + hw / 2, top - hh * 0.6); ctx.lineTo(x0 + hw + u * s, top); ctx.fill();
    ctx.fillStyle = '#f7fbff'; ctx.beginPath(); ctx.moveTo(x0 - u * 1.2 * s, top + u * 0.3); ctx.lineTo(x0 + hw / 2, top - hh * 0.66); ctx.lineTo(x0 + hw + u * 1.2 * s, top + u * 0.3); ctx.lineTo(x0 + hw + u * 0.6 * s, top + u * 0.9 * s); ctx.lineTo(x0 + hw / 2, top - hh * 0.42); ctx.lineTo(x0 - u * 0.6 * s, top + u * 0.9 * s); ctx.fill();
    for (let k = 0; k < 2; k++) { const wx = x0 + hw * (0.2 + k * 0.42), wy = top + hh * 0.3; if (lit) glowAt(ctx, wx + u * 0.9 * s, wy + u * 0.9 * s, u * 4 * s, '#ffcf73', 0.45); ctx.fillStyle = lit ? '#ffd98a' : '#3a4a5c'; ctx.fillRect(wx, wy, u * 1.8 * s, u * 1.8 * s); ctx.fillStyle = 'rgba(60,40,30,0.7)'; ctx.fillRect(wx + u * 0.85 * s, wy, u * 0.12 * s, u * 1.8 * s); }
    ctx.fillStyle = shade(wall, -0.45); ctx.fillRect(x0 + hw * 0.43, by - hh * 0.42, hw * 0.16, hh * 0.42);
    ctx.fillStyle = '#f7fbff'; ctx.beginPath(); ctx.ellipse(x0 + hw / 2, by, hw * 0.62, u * 0.6 * s, 0, Math.PI, TAU); ctx.fill();
    if (v.lights) for (let k = 0; k < 9; k++) { const t = k / 8; disc(ctx, x0 + t * hw, top + u * 0.5 * Math.sin(t * Math.PI) + u * 0.8 * s, u * 0.3 * s, rng.pick(['#ff595e', '#ffca3a', '#8ac926', '#1982c4'])); }
  }
  // Fence along the bottom: two wavy rails and posts with snow on top.
  if (v.fence !== false) {
    const fy = h * 0.95, post = u * 0.7;
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = u * 0.45;
    for (const off of [-u * 2.2, -u * 4.4]) { ctx.beginPath(); for (let x = -u; x <= w + u; x += u * 2) { const y = fy + off + Math.sin(x / (u * 30)) * u * 1.5; x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); }
    for (let x = rng.range(0, u * 6); x < w; x += u * 6) { const y = fy + Math.sin(x / (u * 30)) * u * 1.5; ctx.fillStyle = '#5a4030'; ctx.fillRect(x - post / 2, y - u * 6.5, post, u * 7); ctx.fillStyle = '#f7fbff'; ctx.beginPath(); ctx.ellipse(x, y - u * 6.5, post * 0.9, u * 0.5, 0, 0, TAU); ctx.fill(); }
  }
  // Falling snow, and a blue night tint.
  snowfall(ctx, rng, w, h, u, v.snowfall ?? 1);
  if (night) { ctx.fillStyle = 'rgba(10,20,50,0.18)'; ctx.fillRect(0, 0, w, h); }
}
