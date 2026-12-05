// 02-samples.js — paints the built-in illustrations with the canvas 2D API.
//
// Each family has a painter function gen<Name>(ctx, w, h, rng, v): it draws on ctx at w × h pixels,
// takes every random decision from rng (seeded per illustration) and reads its colours and options
// from v, one of the variants listed in SAMPLE_FAMILIES at the end of this file. Because nothing is
// random beyond rng, an illustration can be redrawn identically at any size, which is how saved
// puzzles reopen without storing any image.
/* ───────────────────────── sample pictures ─────────────────────────
   Procedurally painted pictures, deterministic per seed, drawn at any
   size and aspect. The first ten families live here; 02b/02c add fifteen
   more and 02d assembles the catalogue. Sizes are expressed in units of the picture so a
   thumbnail and a 3000-px puzzle show the same composition. */

// Linear gradient from (x0, y0) to (x1, y1). stops: colours spread evenly, or [offset, colour] pairs.
function linG(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / Math.max(1, stops.length - 1), s)));
  return g;
}
// Radial gradient centred on (x, y) from radius r0 to r1; stops as in linG.
function radG(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / Math.max(1, stops.length - 1), s)));
  return g;
}
// Filled circle (the radius is kept above 0.1 px so tiny thumbnails never draw a zero radius).
function disc(ctx, x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
// A hex colour with an alpha, as a CSS string.
const hexA = (hex, a) => rgbStr(hexRgb(hex), a);

// Scatter stars: the count scales with the area and density, a power curve thins them towards the
// horizon, and about 4 % are bigger, brighter stars.
function drawStars(ctx, rng, w, h, density, u) {
  const n = Math.floor(((w * h) / (u * u)) * 0.012 * density);
  for (let i = 0; i < n; i++) {
    const x = rng.range(0, w), y = h * Math.pow(rng.next(), 1.4);
    const r = u * rng.range(0.06, 0.16) * (rng.chance(0.04) ? 2.2 : 1);
    ctx.fillStyle = `rgba(255,252,235,${rng.range(0.35, 1).toFixed(2)})`;
    ctx.fillRect(x, y, r * 2, r * 2);
  }
}
// A three-tier pine tree standing on (x, y), hgt tall, filled with col, plus a short trunk.
function drawPine(ctx, x, y, hgt, col) {
  const wd = hgt * 0.46;
  ctx.fillStyle = col;
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const ty = y - hgt * (0.22 + k * 0.24), tw = wd * (1 - k * 0.24);
    ctx.moveTo(x, ty - hgt * 0.36);
    ctx.lineTo(x + tw / 2, ty + hgt * 0.06);
    ctx.lineTo(x - tw / 2, ty + hgt * 0.06);
    ctx.closePath();
  }
  ctx.fill();
  ctx.fillRect(x - hgt * 0.03, y - hgt * 0.2, hgt * 0.06, hgt * 0.22);
}
// Mirror everything above the line ly into water below it: copy the canvas, draw it back upside down in
// thin strips, each shifted sideways a little (ripples) and fading with depth, then tint it and add glints.
function reflectBelow(ctx, w, h, ly, tint, rng, u, strength = 0.72) {
  const src = makeCanvas(w, h);
  src.getContext('2d').drawImage(ctx.canvas, 0, 0);
  ctx.save();
  ctx.fillStyle = tint; ctx.fillRect(0, ly, w, h - ly);
  ctx.beginPath(); ctx.rect(0, ly, w, h - ly); ctx.clip();
  const strips = Math.max(8, Math.floor((h - ly) / (u * 0.8)));
  const sh = (h - ly) / strips;
  for (let i = 0; i < strips; i++) {
    const y = ly + i * sh, srcY = 2 * ly - y - sh;
    const dx = Math.sin(i * 1.7) * u * 0.6 * (i / strips) + rng.range(-0.3, 0.3) * u;
    ctx.globalAlpha = strength * (1 - 0.45 * (i / strips));
    if (srcY + sh > 0) ctx.drawImage(src, 0, Math.max(0, srcY), w, sh, dx, y, w, sh + 0.6);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = linG(ctx, 0, ly, 0, h, [rgbStr(hexRgb(tint), 0.15), rgbStr(hexRgb(tint), 0.6)]);
  ctx.fillRect(0, ly, w, h - ly);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  const n = Math.floor(((w * (h - ly)) / (u * u)) * 0.012);
  for (let i = 0; i < n; i++) {
    const y = ly + (h - ly) * Math.pow(rng.next(), 1.3);
    ctx.fillRect(rng.range(-5 * u, w), y, u * rng.range(2, 12), Math.max(1, u * 0.12));
  }
  ctx.restore();
}

/* 1 ─ Ridgelines */
// Layered mountain ridges at dawn, dusk or night. The variant v chooses the sky, the sun, how many
// layers, mist, trees, snow, mesas, cacti and an optional lake.
function genRidge(ctx, w, h, rng, v) {
  // u = 1 % of the shorter side. Sizes are written in u so a thumbnail and a full puzzle look the same.
  const N = makeNoise(rng.int(1, 1e9)), u = Math.min(w, h) / 100;
  ctx.fillStyle = linG(ctx, 0, 0, 0, h * (v.lake || 0.85), v.sky);
  ctx.fillRect(0, 0, w, h);
  if (v.stars) drawStars(ctx, rng, w, h * 0.75, v.stars, u);
  // Aurora: three ribbons of thin vertical gradient strips that follow fractal noise, added together
  // with the 'lighter' blend so they glow.
  if (v.aurora) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 3; r++) {
      const baseY = h * rng.range(0.2, 0.36), amp = h * 0.09, len = h * rng.range(0.16, 0.28);
      const col = hexRgb(v.aurora[r % v.aurora.length]), ph = rng.range(0, 50), step = Math.max(1, u * 0.3);
      for (let x = 0; x < w; x += step) {
        const y = baseY + amp * N.fbm((x / w) * 2.5 + ph, r * 3.3, 3);
        const k = 0.45 + 0.55 * (0.5 + 0.5 * N.n2((x / w) * 9 + ph, r * 7.7));
        const g = ctx.createLinearGradient(0, y, 0, y - len);
        g.addColorStop(0, rgbStr(col, 0)); g.addColorStop(0.12, rgbStr(col, 0.2 * k)); g.addColorStop(1, rgbStr(col, 0));
        ctx.fillStyle = g; ctx.fillRect(x, y - len, step + 0.5, len);
      }
    }
    ctx.restore();
  }
  // Sun: a soft glow over the whole sky, then its disc.
  const sx = w * v.sun[0], sy = h * v.sun[1], sr = u * v.sun[2];
  ctx.fillStyle = radG(ctx, sx, sy, 0, sr * 10, [v.glow, 'rgba(0,0,0,0)']);
  ctx.fillRect(0, 0, w, h);
  disc(ctx, sx, sy, sr, v.disc);
  const layers = v.layers, step = Math.max(1, w / 900);
  // Ridge layers from far (k = 0: high, pale, jagged) to near (low, dark, rounded). Each skyline blends
  // smooth noise with 'ridged' noise (1 − |noise|), which is what gives sharp peaks.
  for (let k = 0; k < layers; k++) {
    const t = k / (layers - 1);
    const base = h * lerp(v.top, v.bottom, t), amp = h * lerp(v.ampFar, v.ampNear, t);
    const freq = lerp(3.4, 1.5, t), sharp = lerp(1, 0.1, t);
    const ys = [];
    ctx.beginPath(); ctx.moveTo(-2, h);
    for (let x = -2; x <= w + step; x += step) {
      const X = (x / w) * freq + k * 17.3;
      const sm = 0.5 + 0.5 * clamp(N.fbm(X * 0.55, k * 5.1, 3) * 1.7, -1, 1);
      const rd = 1 - Math.min(1, Math.abs(N.fbm(X, k * 2.7 + 9, 6) * 1.9));
      let n = lerp(sm, rd * rd * 0.7 + sm * 0.3, sharp);
      // Mesas: a steep smoothstep flattens the tops (every layer except the nearest).
      if (v.mesa && k < layers - 1) n = smooth(0.45, 0.53, sm) * 0.82 + sm * 0.18;
      const y = base - amp * n;
      ys.push([x, y]); ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 2, h); ctx.closePath();
    // Far layers fade towards the far colour (aerial perspective) and each darkens towards its foot.
    const col = mixRgb(hexRgb(v.far), hexRgb(v.near), Math.pow(t, 0.85));
    ctx.fillStyle = linG(ctx, 0, base - amp, 0, h, [rgbStr(col), rgbStr(mixRgb(col, [0, 0, 0], 0.18 + 0.2 * t))]);
    ctx.fill();
    // Snow caps on the farther layers: a white gradient clipped to the layer's shape.
    if (v.snow && t < 0.45) {
      ctx.save(); ctx.clip();
      ctx.fillStyle = linG(ctx, 0, base - amp, 0, base - amp * 0.4, ['rgba(255,255,255,0.9)', 'rgba(255,255,255,0)']);
      ctx.fillRect(0, base - amp, w, amp * 0.65);
      ctx.restore();
    }
    // Mist pooling in the valley below each ridge.
    if (v.mist) {
      const m0 = base - amp * 0.45, m1 = base + h * 0.1;
      ctx.fillStyle = linG(ctx, 0, m0, 0, m1, [[0, hexA(v.mistColor, 0)], [0.62, hexA(v.mistColor, v.mist * (1 - t * 0.6))], [1, hexA(v.mistColor, 0)]]);
      ctx.fillRect(0, m0, w, m1 - m0);
    }
    // Pines along the nearer ridges, denser where the noise is high; each stands on the ridge line ys.
    if (v.trees && t >= (v.treeFrom ?? 0.6)) {
      const tc = rgbStr(mixRgb(col, [0, 0, 0], 0.35));
      let x = rng.range(0, 3) * u;
      while (x < w) {
        const i = Math.min(ys.length - 1, Math.max(0, Math.round((x + 2) / step)));
        const th = u * lerp(2.2, 7.5, t) * rng.range(0.6, 1.35);
        const dens = clamp(0.3 + 1.1 * N.n2((x / w) * 6 + k * 1.7, k * 3.3), 0, 1) * v.trees;
        if (rng.chance(dens)) drawPine(ctx, x, ys[i][1] + th * 0.25, th, tc);
        x += th * rng.range(0.28, 0.7);
      }
    }
    // Saguaro cacti silhouetted on the nearest layer.
    if (v.cacti && k === layers - 1) {
      ctx.fillStyle = rgbStr(mixRgb(col, [0, 0, 0], 0.4));
      for (let c = 0; c < 6; c++) {
        const x = rng.range(0.05, 0.95) * w, i = Math.min(ys.length - 1, Math.max(0, Math.round((x + 2) / step)));
        const y = ys[i][1] + u * 2, ch = u * rng.range(6, 12), cw = ch * 0.16;
        ctx.fillRect(x - cw / 2, y - ch, cw, ch);
        ctx.fillRect(x - cw * 2.2, y - ch * 0.62, cw, ch * 0.32); ctx.fillRect(x - cw * 2.2, y - ch * 0.62, cw * 1.8, cw * 0.8);
        ctx.fillRect(x + cw * 1.2, y - ch * 0.78, cw, ch * 0.36); ctx.fillRect(x + cw * 0.4, y - ch * 0.48, cw * 1.8, cw * 0.8);
      }
    }
  }
  // Optional lake: the whole scene reflected below the lake line.
  if (v.lake) reflectBelow(ctx, w, h, h * v.lake, v.water, rng, u, 0.7);
}

/* 2 ─ Skyline */
// City skyline over water: three rows of buildings from far to near, an optional moon or sun,
// a suspension bridge, snow or rain, and the reflection in the harbour.
function genSkyline(ctx, w, h, rng, v) {
  // Here u = 1/320 of the width (buildings are sized by the width); wl = the waterline.
  const u = w / 320, wl = h * v.water;
  ctx.fillStyle = linG(ctx, 0, 0, 0, wl, v.sky); ctx.fillRect(0, 0, w, h);
  if (v.stars) drawStars(ctx, rng, w, wl * 0.6, v.stars, Math.min(w, h) / 100);
  if (v.moon) {
    const mx = w * v.moon[0], my = h * v.moon[1], mr = u * 7;
    ctx.fillStyle = radG(ctx, mx, my, 0, mr * 7, ['rgba(255,245,220,0.35)', 'rgba(255,245,220,0)']); ctx.fillRect(0, 0, w, h);
    disc(ctx, mx, my, mr, '#f6efd9');
  }
  if (v.sun) {
    const sx = w * v.sun[0], sy = h * v.sun[1];
    ctx.fillStyle = radG(ctx, sx, sy, 0, u * 90, ['rgba(255,214,140,0.7)', 'rgba(255,170,90,0.15)', 'rgba(255,150,80,0)']); ctx.fillRect(0, 0, w, h);
    disc(ctx, sx, sy, u * 13, '#ffe3a3');
  }
  // Haze where the city meets the water.
  ctx.fillStyle = linG(ctx, 0, wl - h * 0.25, 0, wl, ['rgba(0,0,0,0)', hexA(v.haze, 0.45)]);
  ctx.fillRect(0, wl - h * 0.25, w, h * 0.25);
  const signs = v.signs;
  // Three rows of buildings; nearer rows are taller, darker and more brightly lit.
  for (let L = 0; L < 3; L++) {
    const t = L / 2, col = mixHex(v.far, v.near, t);
    let x = -rng.range(0, 12) * u;
    while (x < w) {
      const bw = rng.range(9, 24) * u * (1.25 - 0.18 * L);
      const bh = h * rng.range(v.minH, v.maxH) * (0.62 + 0.24 * L) * (rng.chance(0.08) ? 1.5 : 1);
      skylineBuilding(ctx, x, wl - bh, bw, bh, col, L, rng, u, v, signs && L === 2);
      x += bw + rng.range(-1.5, 2.5) * u;
    }
    ctx.fillStyle = linG(ctx, 0, wl - h * 0.12, 0, wl, ['rgba(0,0,0,0)', hexA(v.haze, 0.18 * (2 - L))]);
    ctx.fillRect(0, wl - h * 0.12, w, h * 0.12);
  }
  // Suspension bridge: two towers, the main cable as quadratic curves, hangers, the deck and its lamps.
  if (v.bridge) {
    const by = wl - h * 0.035, tw = u * 3.4, t1 = w * 0.18, t2 = w * 0.78, th = h * 0.36;
    ctx.fillStyle = v.bridge;
    for (const tx of [t1, t2]) { ctx.fillRect(tx - tw / 2, by - th, tw, th + h * 0.04); ctx.fillRect(tx - tw * 1.1, by - th * 0.62, tw * 2.2, tw * 0.6); }
    ctx.strokeStyle = v.bridge; ctx.lineWidth = Math.max(1, u * 0.55);
    ctx.beginPath(); ctx.moveTo(-w * 0.05, by - th * 0.25); ctx.quadraticCurveTo((-w * 0.05 + t1) / 2, by - th * 0.4, t1, by - th);
    ctx.quadraticCurveTo((t1 + t2) / 2, by + th * 0.45, t2, by - th); ctx.quadraticCurveTo((t2 + w * 1.05) / 2, by - th * 0.4, w * 1.05, by - th * 0.25); ctx.stroke();
    ctx.lineWidth = Math.max(0.6, u * 0.18);
    // Hangers: a vertical line from the cable (the middle span's quadratic curve evaluated at tt) to the deck.
    for (let x = 0; x < w; x += u * 3.2) {
      const tt = (x - t1) / (t2 - t1);
      let cy;
      if (tt >= 0 && tt <= 1) cy = (1 - tt) * (1 - tt) * (by - th) + 2 * (1 - tt) * tt * (by + th * 0.45) + tt * tt * (by - th);
      else continue;
      ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x, by); ctx.stroke();
    }
    ctx.fillRect(-u, by, w + 2 * u, u * 2.2);
    for (let x = u; x < w; x += u * 6) disc(ctx, x, by - u * 0.4, u * 0.55, '#ffd98a');
  }
  // The reflection, then weather on top of everything.
  reflectBelow(ctx, w, h, wl, v.waterTint, rng, u, 0.62);
  if (v.snow) {
    for (let i = 0, n = Math.floor(((w * h) / (u * u)) * 0.02); i < n; i++) disc(ctx, rng.range(0, w), rng.range(0, h), u * rng.range(0.25, 0.75), `rgba(255,255,255,${rng.range(0.4, 0.9).toFixed(2)})`);
  }
  if (v.rain) {
    ctx.strokeStyle = 'rgba(200,215,235,0.22)'; ctx.lineWidth = Math.max(0.7, u * 0.18);
    ctx.beginPath();
    for (let i = 0, n = Math.floor(((w * h) / (u * u)) * 0.025); i < n; i++) { const x = rng.range(0, w), y = rng.range(0, h), l = u * rng.range(3, 7); ctx.moveTo(x, y); ctx.lineTo(x - l * 0.25, y + l); }
    ctx.stroke();
  }
}
// One building: its body, a random roof feature (spire, stepped top, antenna with a red light, dome or
// water tank), a grid of windows with some lit, a lit edge and, in the nearest row, maybe a glowing sign.
function skylineBuilding(ctx, x, top, bw, bh, col, L, rng, u, v, signs) {
  ctx.fillStyle = col; ctx.fillRect(x, top, bw, bh + 1);
  const r = rng.next();
  if (r < 0.14) { ctx.beginPath(); ctx.moveTo(x + bw * 0.25, top); ctx.lineTo(x + bw / 2, top - bh * 0.2); ctx.lineTo(x + bw * 0.75, top); ctx.fill(); }
  else if (r < 0.34) { ctx.fillRect(x + bw * 0.14, top - bh * 0.05, bw * 0.72, bh * 0.05 + 1); ctx.fillRect(x + bw * 0.3, top - bh * 0.09, bw * 0.4, bh * 0.04 + 1); }
  else if (r < 0.5) { ctx.fillRect(x + bw * 0.5 - u * 0.25, top - bh * 0.16, u * 0.5, bh * 0.16); disc(ctx, x + bw * 0.5, top - bh * 0.16, u * 0.55, '#ff5a4e'); }
  else if (r < 0.58) { ctx.beginPath(); ctx.arc(x + bw / 2, top, bw * 0.34, Math.PI, 0); ctx.fill(); }
  else if (r < 0.66) { ctx.fillRect(x + bw * 0.62, top - u * 3.4, u * 3, u * 3.4); ctx.fillRect(x + bw * 0.6, top - u * 3.9, u * 3.4, u * 0.6); }
  // Window size grows with nearness (L); a quarter of buildings get continuous lit bands instead.
  const ww = u * (0.7 + 0.4 * L), wh = u * (1 + 0.5 * L), gx = ww * 2, gy = wh * 1.75;
  const nc = Math.floor((bw - ww * 1.2) / gx), nr = Math.floor((bh - wh * 2) / gy);
  if (nc > 0 && nr > 0) {
    const mx = (bw - (nc - 1) * gx - ww) / 2, lit = v.lit * (0.55 + 0.25 * L);
    const band = rng.chance(0.25);
    for (let rr = 0; rr < nr; rr++) for (let c = 0; c < nc; c++) {
      const on = rng.chance(lit);
      ctx.fillStyle = on ? rgbStr(hexRgb(rng.pick(v.lights)), rng.range(0.7, 1)) : 'rgba(255,255,255,0.045)';
      if (band) ctx.fillRect(x + mx - ww * 0.4, top + wh + rr * gy, bw - 2 * mx + ww * 0.8, wh * 0.7);
      else ctx.fillRect(x + mx + c * gx, top + wh + rr * gy, ww, wh);
      if (band) break;
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fillRect(x, top, bw * 0.14, bh);
  // Neon sign: a rectangle with a glow (shadowBlur) in the sign's colour.
  if (signs && rng.chance(0.45)) {
    const sw = bw * rng.range(0.5, 0.8), sh = u * rng.range(1.6, 2.6), sy = top + bh - u * rng.range(5, 12);
    ctx.save(); ctx.shadowColor = rng.pick(v.signs); ctx.shadowBlur = u * 3; ctx.fillStyle = ctx.shadowColor;
    ctx.fillRect(x + (bw - sw) / 2, sy, sw, sh); ctx.restore();
  }
}

/* 3 ─ Stained glass (Worley cells) and the rose window */
// Stained glass, computed pixel by pixel into an ImageData: a rose window or panes of Worley cells.
function genGlass(ctx, w, h, rng, v) {
  const img = ctx.createImageData(w, h), d = img.data;
  if (v.rose) roseWindow(d, w, h, rng, v); else worleyGlass(d, w, h, rng, v);
  ctx.putImageData(img, 0, 0);
}
// Worley (cellular) glass: jittered seed points on a grid, and each pixel takes the colour of its
// nearest seed. The difference between the nearest and second-nearest distances (f2 − f1) is small
// near a boundary between two panes, which is where the lead lines are drawn.
function worleyGlass(d, w, h, rng, v) {
  const s = Math.min(w, h) / v.cells, gx = Math.ceil(w / s) + 3, gy = Math.ceil(h / s) + 3;
  const n = gx * gy, sx = new Float32Array(n), sy = new Float32Array(n), cr = new Float32Array(n * 3), gdx = new Float32Array(n), gdy = new Float32Array(n);
  const pal = v.palette.map(hexRgb);
  // Per seed: position, colour (palette × a slight brightness change) and a tilt that shades its pane.
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const k = j * gx + i;
    sx[k] = (i - 1 + 0.5 + rng.range(-0.42, 0.42) * v.jit) * s;
    sy[k] = (j - 1 + 0.5 + rng.range(-0.42, 0.42) * v.jit) * s;
    const c = pal[(rng.next() * pal.length) | 0], b = rng.range(0.86, 1.08);
    cr[k * 3] = c[0] * b; cr[k * 3 + 1] = c[1] * b; cr[k * 3 + 2] = c[2] * b;
    const a = rng.range(0, TAU); gdx[k] = Math.cos(a) * 0.16; gdy[k] = Math.sin(a) * 0.16;
  }
  // manhattan: |dx| + |dy| distances, which give straight-edged panes (Prairie Window).
  const lead = hexRgb(v.lead), lw = s * v.leadW, man = !!v.manhattan;
  // For every pixel, search the 3 × 3 neighbouring grid cells for its two nearest seeds.
  for (let y = 0; y < h; y++) {
    const cy = Math.floor(y / s) + 1;
    for (let x = 0; x < w; x++) {
      const cx = Math.floor(x / s) + 1;
      let f1 = 1e18, f2 = 1e18, best = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const jj = cy + dj; if (jj < 0 || jj >= gy) continue;
        for (let di = -1; di <= 1; di++) {
          const ii = cx + di; if (ii < 0 || ii >= gx) continue;
          const k = jj * gx + ii, dx = x - sx[k], dy = y - sy[k];
          const dd = man ? Math.abs(dx) + Math.abs(dy) : dx * dx + dy * dy;
          if (dd < f1) { f2 = f1; f1 = dd; best = k; } else if (dd < f2) f2 = dd;
        }
      }
      if (!man) { f1 = Math.sqrt(f1); f2 = Math.sqrt(f2); }
      // Lead: m goes from 0 on the line to 1 inside the pane across the lead width.
      const edge = (f2 - f1) * 0.5;
      const m = smooth(lw * 0.5, lw * 0.5 + 1.3, edge);
      // Pane shading: the pane's tilt, light from the top left and a fine hash-based grain.
      const shadeK = 1 + gdx[best] * ((x - sx[best]) / s) * 2 + gdy[best] * ((y - sy[best]) / s) * 2;
      const light = 0.86 + 0.26 * (1 - (x / w) * 0.5 - (y / h) * 0.5);
      const grain = 0.97 + 0.06 * ((((x * 73856093) ^ (y * 19349663)) & 255) / 255);
      const k3 = best * 3, f = shadeK * light * grain;
      // hl: a thin highlight along the edge of the lead.
      const hl = edge < lw * 0.5 + 2 ? 18 * smooth(lw * 0.5 + 2, lw * 0.5, edge) * smooth(0, lw * 0.25, edge) : 0;
      const o = (y * w + x) * 4;
      d[o] = lerp(lead[0] + hl, cr[k3] * f, m);
      d[o + 1] = lerp(lead[1] + hl, cr[k3 + 1] * f, m);
      d[o + 2] = lerp(lead[2] + hl, cr[k3 + 2] * f, m);
      d[o + 3] = 255;
    }
  }
}
// Rose window: concentric rings divided into 8, 16 or 32 sectors with lobed inner shapes, a stone
// frame, and diamond quarry glass outside the circle.
function roseWindow(d, w, h, rng, v) {
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.47, lw = R * 0.012;
  const pal = v.palette.map(hexRgb), stone = hexRgb('#8b8478'), lead = hexRgb(v.lead), quarry = hexRgb('#cfd8c4');
  // Ring radii (fractions of R) and the number of sectors in each ring.
  const rings = [0, 0.15, 0.4, 0.68, 0.93, 1];
  const folds = [1, 8, 16, 16, 32];
  // A pane's colour from its ring, its sector's parity and whether it is an inner lobe.
  const col = (ring, sec, inner) => pal[(ring * 3 + (sec % 2) * 2 + (inner ? 1 : 0) + ring) % pal.length];
  const q = Math.min(w, h) / 22;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), rn = r / R;
    let th = Math.atan2(dy, dx); if (th < 0) th += TAU;
    let c, m = 1, glass = true;
    // Outside the window: diamond quarry glass. Then the stone frame, then the rings.
    if (rn > 1.04) {
      const uu = (x + y) / q, vv = (x - y) / q;
      const fu = Math.abs(uu - Math.round(uu)) * q, fv = Math.abs(vv - Math.round(vv)) * q;
      m = smooth(lw * 0.4, lw * 0.4 + 1.3, Math.min(fu, fv));
      c = quarry; const t = 0.9 + 0.1 * Math.sin(x * 0.05 + y * 0.03);
      c = [c[0] * t, c[1] * t, c[2] * t];
    } else if (rn > 0.985) { glass = false; c = stone; }
    else {
      // Which ring and sector this pixel is in, and how far it is from the nearest lead line (edgeD).
      let ring = 0; while (ring < 4 && rn > rings[ring + 1]) ring++;
      const n = folds[ring], sa = TAU / n, sec = Math.floor(th / sa), local = th - (sec + 0.5) * sa;
      let edgeD = Math.min(Math.abs(rn - rings[ring]), Math.abs(rings[ring + 1] - rn)) * R;
      if (ring > 0) edgeD = Math.min(edgeD, Math.abs(sa / 2 - Math.abs(local)) * r);
      let inner = false;
      // Rings 1 and 3: a round lobe in the middle of each sector.
      if (ring === 1 || ring === 3) {
        const pr = (rings[ring] + rings[ring + 1]) / 2 * R, lr = (rings[ring + 1] - rings[ring]) * R * 0.36;
        const px = cx + Math.cos((sec + 0.5) * sa) * pr, py = cy + Math.sin((sec + 0.5) * sa) * pr;
        const dl = Math.hypot(x - px, y - py);
        inner = dl < lr; edgeD = Math.min(edgeD, Math.abs(dl - lr));
      }
      // Ring 2: a band round its middle. Ring 0 (the centre): a six-petal rosette.
      if (ring === 2) { const mid = (rings[2] + rings[3]) / 2; inner = Math.abs(rn - mid) < 0.06; edgeD = Math.min(edgeD, Math.abs(Math.abs(rn - mid) - 0.06) * R); }
      if (ring === 0) { const k = Math.cos(th * 6) * 0.04 + 0.09; inner = rn < k + 0.0; edgeD = Math.min(edgeD, Math.abs(rn - k) * R); }
      m = smooth(lw * 0.5, lw * 0.5 + 1.3, edgeD);
      const base = col(ring, sec, inner), t = 0.84 + 0.24 * (1 - rn * 0.6) * (0.92 + 0.08 * Math.sin(sec * 12.9));
      c = [base[0] * t, base[1] * t, base[2] * t];
    }
    // Stone gets a faint chiselled texture; glass gets its lead lines.
    const o = (y * w + x) * 4;
    if (!glass) { const t = 0.85 + 0.15 * Math.sin(th * 40) * Math.sin(rn * 90); d[o] = stone[0] * t; d[o + 1] = stone[1] * t; d[o + 2] = stone[2] * t; }
    else { d[o] = lerp(lead[0], c[0], m); d[o + 1] = lerp(lead[1], c[1], m); d[o + 2] = lerp(lead[2], c[2], m); }
    d[o + 3] = 255;
  }
}

/* 4 ─ Mandala */
// Mandala: a large central rosette, quarter rosettes in the corners (and two more on long pictures),
// a faint dot grid behind and a double border.
function genMandala(ctx, w, h, rng, v) {
  const cx = w / 2, cy = h / 2, M = Math.min(w, h) * 0.47, u = Math.min(w, h) / 100;
  const pal = v.palette;
  ctx.fillStyle = radG(ctx, cx, cy, 0, Math.hypot(w, h) / 2, v.bg); ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = hexA(pal[pal.length - 1], 0.08);
  const gs = u * 4;
  // The staggered dot grid.
  for (let y = gs / 2; y < h; y += gs) for (let x = gs / 2 + ((y / gs) % 2) * gs / 2; x < w; x += gs) disc(ctx, x, y, u * 0.35, ctx.fillStyle);
  // One rosette, 'depth' rings from the outside in. Each ring picks a motif (petal, tooth, dots, leaf or
  // scallop) and a petal count, is offset half a petal from the ring outside it, and the next ring starts inside it.
  const rosette = (x, y, R, depth) => {
    let r = R;
    const ringCount = depth;
    for (let k = 0; k < ringCount; k++) {
      const r1 = r, r0 = r * rng.range(0.66, 0.8), n = rng.pick([8, 10, 12, 16, 20, 24]);
      const motif = rng.pick(['petal', 'petal', 'tooth', 'dots', 'leaf', 'scallop']);
      const fill = pal[(k * 2 + 1) % pal.length], stroke = pal[(k * 2 + 4) % pal.length], alt = pal[(k + 3) % pal.length];
      ctx.save(); ctx.translate(x, y);
      disc(ctx, 0, 0, r1, hexA(pal[k % pal.length], 0.92));
      ctx.lineWidth = Math.max(0.6, u * 0.22); ctx.strokeStyle = stroke;
      ctx.beginPath(); ctx.arc(0, 0, r1, 0, TAU); ctx.stroke();
      for (let i = 0; i < n; i++) {
        ctx.save(); ctx.rotate((i * TAU) / n + (k % 2) * (Math.PI / n));
        const wd = ((r1 * TAU) / n) * 0.42;
        ctx.beginPath();
        if (motif === 'petal' || motif === 'leaf') {
          ctx.moveTo(r0, 0);
          ctx.bezierCurveTo(r0 + (r1 - r0) * 0.3, -wd, r0 + (r1 - r0) * 0.8, -wd * 0.6, r1 * 0.98, 0);
          ctx.bezierCurveTo(r0 + (r1 - r0) * 0.8, wd * 0.6, r0 + (r1 - r0) * 0.3, wd, r0, 0);
          ctx.fillStyle = i % 2 ? fill : alt; ctx.fill(); ctx.stroke();
          if (motif === 'leaf') { ctx.beginPath(); ctx.moveTo(r0, 0); ctx.lineTo(r1 * 0.95, 0); ctx.stroke(); }
        } else if (motif === 'tooth') {
          ctx.moveTo(r0, -wd); ctx.lineTo(r1 * 0.98, 0); ctx.lineTo(r0, wd); ctx.closePath();
          ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
        } else if (motif === 'dots') {
          disc(ctx, (r0 + r1) / 2, 0, Math.min(wd, (r1 - r0) / 2) * 0.7, fill); ctx.stroke();
          disc(ctx, (r0 + r1) / 2, 0, Math.min(wd, (r1 - r0) / 2) * 0.3, alt);
        } else {
          ctx.arc(r0 + (r1 - r0) * 0.45, 0, (r1 - r0) * 0.5, -Math.PI / 2, Math.PI / 2);
          ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
      r = r0;
    }
    disc(ctx, x, y, r, pal[1 % pal.length]);
    disc(ctx, x, y, r * 0.5, pal[3 % pal.length]);
  };
  // The main rosette, the corner rosettes, and two extra ones on long pictures.
  rosette(cx, cy, M, 7);
  const cr = Math.min(w, h) * 0.17;
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) rosette(x, y, cr, 3);
  if (w / h > 1.3 || h / w > 1.3) {
    const along = w > h;
    for (const s of [-1, 1]) rosette(along ? cx + s * w * 0.36 : cx, along ? cy : cy + s * h * 0.36, cr * 0.75, 3);
  }
  // Double border.
  ctx.strokeStyle = hexA(pal[pal.length - 1], 0.55); ctx.lineWidth = u * 0.5;
  ctx.strokeRect(u * 2.5, u * 2.5, w - u * 5, h - u * 5);
  ctx.lineWidth = u * 0.2; ctx.strokeRect(u * 4, u * 4, w - u * 8, h - u * 8);
}

/* 5 ─ Bookshelf */
// A wooden bookshelf: shelves of standing, leaning and stacked books, small objects and grained planks.
function genBooks(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9));
  const wood = hexRgb(v.wood);
  ctx.fillStyle = rgbStr(mixRgb(wood, [0, 0, 0], 0.45)); ctx.fillRect(0, 0, w, h);
  const side = u * 3.2, shelfT = u * 2.4;
  const rows = Math.max(3, Math.round(h / (u * 24)));
  const sp = (h - shelfT) / rows;
  // A plank with wavy wood-grain lines (noise-wobbled) and a highlight edge.
  const plank = (x, y, pw, ph, vertical) => {
    ctx.fillStyle = rgbStr(wood); ctx.fillRect(x, y, pw, ph);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, pw, ph); ctx.clip();
    ctx.strokeStyle = rgbStr(mixRgb(wood, [0, 0, 0], 0.22), 0.5); ctx.lineWidth = Math.max(0.5, u * 0.12);
    const n = Math.max(3, Math.round((vertical ? pw : ph) / (u * 0.55)));
    for (let i = 0; i < n; i++) {
      ctx.beginPath();
      if (vertical) { const gx = x + (i + 0.5) * (pw / n); for (let yy = y; yy <= y + ph; yy += u * 2) ctx.lineTo(gx + N.n2(i * 3.1, yy / (u * 20)) * u * 0.5, yy); }
      else { const gy = y + (i + 0.5) * (ph / n); for (let xx = x; xx <= x + pw; xx += u * 2) ctx.lineTo(xx, gy + N.n2(xx / (u * 25), i * 3.7) * u * 0.4); }
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; vertical ? ctx.fillRect(x, y, u * 0.4, ph) : ctx.fillRect(x, y, pw, u * 0.35);
  };
  // Each shelf: a shadow at the back, then books from left to right until the shelf is full.
  for (let r = 0; r < rows; r++) {
    const y0 = shelfT + r * sp, y1 = y0 + sp - shelfT;
    ctx.fillStyle = linG(ctx, 0, y0, 0, y1, ['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.1)']); ctx.fillRect(0, y0, w, sp);
    let x = side + u * rng.range(0.3, 2);
    while (x < w - side - u * 2) {
      // roll picks what comes next: an object (5 %), a stack of lying books (4 %), a gap (3 %), or a standing
      // book that sometimes leans.
      const roll = rng.next();
      if (roll < 0.05 && v.objects) { x += bookshelfObject(ctx, x, y1, sp - shelfT, rng, u, v) + u * 0.6; continue; }
      if (roll < 0.09) {
        const sw = Math.min(u * rng.range(10, 16), w - side - x - u), n = rng.int(3, 6); let yy = y1;
        for (let i = 0; i < n; i++) { const bh = u * rng.range(1.6, 2.6), bw = sw * rng.range(0.82, 1); bookSpine(ctx, x + (sw - bw) / 2, yy - bh, bw, bh, rng.pick(v.palette), rng, u, v, true); yy -= bh; }
        x += sw + u * 0.5; continue;
      }
      if (roll < 0.12) { x += u * rng.range(1, 3); continue; }
      const bw = u * (rng.chance(0.15) ? rng.range(4.5, 6.5) : rng.range(2, 4)), bh = (sp - shelfT) * rng.range(0.6, 0.93);
      if (x + bw > w - side) break;
      if (rng.chance(0.05)) {
        ctx.save(); ctx.translate(x + bw, y1); ctx.rotate(-rng.range(0.08, 0.2)); bookSpine(ctx, -bw, -bh, bw, bh, rng.pick(v.palette), rng, u, v); ctx.restore();
        x += bw + bh * 0.18;
      } else { bookSpine(ctx, x, y1 - bh, bw, bh, rng.pick(v.palette), rng, u, v); x += bw + u * rng.range(0, 0.25); }
    }
    // The shelf planks, the top board and the two side panels.
    plank(0, y1, w, shelfT, false);
  }
  plank(0, 0, w, shelfT, false);
  plank(0, 0, side, h, true); plank(w - side, 0, side, h, true);
}
// One book: shaded like a rounded spine, with gold bands and a title block in one of four styles.
// Lying books show the edge of their pages instead.
function bookSpine(ctx, x, y, bw, bh, hex, rng, u, v, lying) {
  const c = hexRgb(hex);
  ctx.fillStyle = linG(ctx, x, 0, x + bw, 0, [rgbStr(mixRgb(c, [0, 0, 0], 0.3)), rgbStr(mixRgb(c, [255, 255, 255], 0.12)), rgbStr(c), rgbStr(mixRgb(c, [0, 0, 0], 0.35))]);
  if (lying) ctx.fillStyle = linG(ctx, 0, y, 0, y + bh, [rgbStr(mixRgb(c, [255, 255, 255], 0.1)), rgbStr(mixRgb(c, [0, 0, 0], 0.3))]);
  ctx.fillRect(x, y, bw, bh);
  const gold = v.bands || '#d7b46a';
  if (lying) { ctx.fillStyle = 'rgba(245,240,225,0.85)'; ctx.fillRect(x + bw - u * 0.5, y + bh * 0.15, u * 0.4, bh * 0.7); return; }
  const style = rng.int(0, 3);
  ctx.fillStyle = gold;
  if (style === 0 || style === 2) { ctx.fillRect(x, y + bh * 0.08, bw, Math.max(0.6, u * 0.28)); ctx.fillRect(x, y + bh * 0.9, bw, Math.max(0.6, u * 0.28)); }
  if (style === 1) { ctx.fillRect(x, y + bh * 0.12, bw, u * 0.9); ctx.fillRect(x, y + bh * 0.8, bw, u * 0.9); }
  if (style !== 3) {
    const ly = y + bh * rng.range(0.25, 0.4), lh = bh * rng.range(0.18, 0.3);
    ctx.fillStyle = style === 2 ? 'rgba(20,16,12,0.55)' : 'rgba(250,244,228,0.18)';
    ctx.fillRect(x + bw * 0.18, ly, bw * 0.64, lh);
    ctx.fillStyle = style === 2 ? gold : 'rgba(250,244,228,0.7)';
    for (let i = 0, n = Math.max(2, Math.floor(lh / (u * 0.9))); i < n; i++) if (rng.chance(0.75)) ctx.fillRect(x + bw * 0.38, ly + u * 0.4 + i * u * 0.9, bw * 0.24, u * 0.45);
  }
}
// A small object on a shelf (plant, globe, jar, toy blocks or a picture frame). Returns its width.
function bookshelfObject(ctx, x, y1, sh, rng, u, v) {
  const kind = rng.pick(v.objects);
  if (kind === 'plant') {
    const pw = u * 5, ph = u * 4;
    ctx.fillStyle = '#b5653d'; ctx.beginPath(); ctx.moveTo(x, y1 - ph); ctx.lineTo(x + pw, y1 - ph); ctx.lineTo(x + pw * 0.85, y1); ctx.lineTo(x + pw * 0.15, y1); ctx.fill();
    for (let i = 0; i < 9; i++) { ctx.save(); ctx.translate(x + pw / 2, y1 - ph); ctx.rotate(rng.range(-1.3, 1.3)); ctx.fillStyle = rng.pick(['#3f7d4e', '#5a9a5f', '#2f6a42']); ctx.beginPath(); ctx.ellipse(0, -u * 3, u * 1.1, u * 3.2, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    return pw;
  }
  if (kind === 'globe') {
    const r = Math.min(u * 4.2, sh * 0.32);
    ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x + r - u * 0.4, y1 - u * 2.5, u * 0.8, u * 2.5); ctx.fillRect(x + r * 0.4, y1 - u * 0.8, r * 1.2, u * 0.8);
    disc(ctx, x + r, y1 - u * 2.5 - r, r, '#3d7ea6');
    ctx.fillStyle = '#c9b56a'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(x + r + rng.range(-r, r) * 0.5, y1 - u * 2.5 - r + rng.range(-r, r) * 0.5, r * 0.32, r * 0.2, rng.range(0, 3), 0, TAU); ctx.fill(); }
    return r * 2;
  }
  if (kind === 'jar') {
    const jw = u * 4.5, jh = Math.min(sh * 0.62, u * 9);
    ctx.fillStyle = rng.pick(['#e9c46a', '#d1495b', '#edae49', '#8ab17d', '#c97c5d']);
    ctx.fillRect(x + u * 0.4, y1 - jh * 0.75, jw - u * 0.8, jh * 0.75);
    ctx.fillStyle = 'rgba(220,235,240,0.35)'; ctx.fillRect(x, y1 - jh, jw, jh);
    ctx.fillStyle = '#8c8c8c'; ctx.fillRect(x - u * 0.2, y1 - jh - u * 1.2, jw + u * 0.4, u * 1.4);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + u * 0.6, y1 - jh * 0.9, u * 0.5, jh * 0.7);
    return jw;
  }
  if (kind === 'blocks') {
    let yy = y1; const bs = u * 3.4;
    for (let i = 0; i < 3; i++) { ctx.fillStyle = rng.pick(['#ef476f', '#ffd166', '#06d6a0', '#118ab2']); ctx.fillRect(x + (i % 2) * u * 0.6, yy - bs, bs, bs); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x + (i % 2) * u * 0.6 + bs * 0.3, yy - bs * 0.7, bs * 0.4, bs * 0.4); yy -= bs; }
    return bs + u;
  }
  const fw = u * 6, fh = u * 7.5;
  ctx.fillStyle = '#3b2b20'; ctx.fillRect(x, y1 - fh, fw, fh);
  ctx.fillStyle = rng.pick(['#9cc5a1', '#e2b6a1', '#a7c4d8']); ctx.fillRect(x + u * 0.8, y1 - fh + u * 0.8, fw - u * 1.6, fh - u * 1.6);
  disc(ctx, x + fw / 2, y1 - fh / 2, u * 1.4, 'rgba(255,255,255,0.45)');
  return fw;
}

/* 6 ─ Patchwork quilt (real block patterns) */
// Patchwork quilt: a grid of traditional blocks (log cabin, flying geese, Ohio star, nine patch,
// pinwheel) with sashing strips, corner squares, quilting stitches and a binding.
function genQuilt(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100;
  // As many blocks across and down as suit the aspect ratio, at least 3 × 2.
  const across = Math.max(3, Math.round(w / (Math.min(w, h) / v.blocks)));
  const down = Math.max(2, Math.round(h / (Math.min(w, h) / v.blocks)));
  const sash = Math.min(w, h) * 0.018;
  const bw = (w - sash * (across + 1)) / across, bh = (h - sash * (down + 1)) / down;
  const fab = (hex, kind) => fabric(ctx, hex, kind, u, rng);
  ctx.fillStyle = fab(v.sashing, 'solid'); ctx.fillRect(0, 0, w, h);
  for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) {
    const x = sash + c * (bw + sash), y = sash + r * (bh + sash);
    const type = v.block === 'mixed' ? rng.pick(['logcabin', 'geese', 'ohio', 'ninepatch', 'pinwheel']) : v.block;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, bw, bh); ctx.clip();
    quiltBlock(ctx, type, x, y, bw, bh, rng, v, fab);
    ctx.restore();
  }
  // Corner squares where the sashing strips cross.
  ctx.fillStyle = v.corner;
  for (let r = 0; r <= down; r++) for (let c = 0; c <= across; c++) ctx.fillRect(c * (bw + sash), r * (bh + sash), sash, sash);
  // Quilting: dashed stitches round each block and diagonal quilting lines over everything.
  ctx.setLineDash([u * 0.9, u * 0.7]); ctx.lineWidth = Math.max(0.6, u * 0.16); ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) {
    const x = sash + c * (bw + sash), y = sash + r * (bh + sash);
    ctx.strokeRect(x + u * 0.8, y + u * 0.8, bw - u * 1.6, bh - u * 1.6);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  for (let k = -h; k < w; k += u * 4) { ctx.moveTo(k, 0); ctx.lineTo(k + h, h); }
  ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = u * 1.2; ctx.strokeRect(u * 0.6, u * 0.6, w - u * 1.2, h - u * 1.2);
}
// Fabric patterns are small canvases used as repeating fills, cached by colour, kind and size, and per
// canvas context (a pattern can only be used with the context that created it).
const fabricCache = new Map();
// A fill for one piece of fabric: a plain colour, or a repeating pattern (dots, stripe, gingham,
// floral, hatch).
function fabric(ctx, hex, kind, u, rng) {
  if (kind === 'solid') return hex;
  const s = Math.max(6, Math.round(u * 2.4)), key = hex + kind + s;
  let pat = fabricCache.get(key);
  if (pat && pat.ctx === ctx) return pat.p;
  const t = makeCanvas(s, s), g = t.getContext('2d'), c = hexRgb(hex);
  g.fillStyle = hex; g.fillRect(0, 0, s, s);
  const light = rgbStr(mixRgb(c, [255, 255, 255], 0.45)), dark = rgbStr(mixRgb(c, [0, 0, 0], 0.25));
  if (kind === 'dots') { g.fillStyle = light; g.beginPath(); g.arc(s * 0.25, s * 0.25, s * 0.12, 0, TAU); g.arc(s * 0.75, s * 0.75, s * 0.12, 0, TAU); g.fill(); }
  else if (kind === 'stripe') { g.fillStyle = light; g.fillRect(0, 0, s * 0.3, s); }
  else if (kind === 'gingham') { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, s / 2, s); g.fillRect(0, 0, s, s / 2); }
  else if (kind === 'floral') { g.fillStyle = light; for (const [a, b] of [[0.3, 0.3], [0.75, 0.65]]) for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(s * a + Math.cos((i * TAU) / 5) * s * 0.08, s * b + Math.sin((i * TAU) / 5) * s * 0.08, s * 0.06, 0, TAU); g.fill(); } g.fillStyle = dark; g.fillRect(s * 0.28, s * 0.28, s * 0.04, s * 0.04); }
  else if (kind === 'hatch') { g.strokeStyle = dark; g.lineWidth = Math.max(1, s * 0.08); g.beginPath(); g.moveTo(0, s); g.lineTo(s, 0); g.stroke(); }
  const p = ctx.createPattern(t, 'repeat');
  fabricCache.set(key, { ctx, p });
  return p;
}
// Draw one quilt block of the given type inside the rectangle (x, y, bw, bh).
function quiltBlock(ctx, type, x, y, bw, bh, rng, v, fab) {
  const pal = v.palette, kinds = ['solid', 'dots', 'stripe', 'gingham', 'floral', 'hatch'];
  const pick = () => fab(rng.pick(pal), rng.pick(kinds));
  const tri = (pts, f) => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); };
  // Log cabin: a red centre square with strips added round it, light on two sides and dark on the other two.
  if (type === 'logcabin') {
    const lights = v.lights.map(c => fab(c, rng.pick(kinds))), darks = v.darks.map(c => fab(c, rng.pick(kinds)));
    const rings = 3, cw = bw * 0.2, chh = bh * 0.2, sw = (bw - cw) / (2 * rings), shh = (bh - chh) / (2 * rings);
    let x0 = x + (bw - cw) / 2, y0 = y + (bh - chh) / 2, x1 = x0 + cw, y1 = y0 + chh;
    ctx.fillStyle = fab('#b23a3a', 'solid'); ctx.fillRect(x0, y0, cw, chh);
    for (let k = 0; k < rings; k++) {
      ctx.fillStyle = rng.pick(lights); ctx.fillRect(x0, y0 - shh, x1 - x0, shh); y0 -= shh;
      ctx.fillStyle = rng.pick(lights); ctx.fillRect(x1, y0, sw, y1 - y0); x1 += sw;
      ctx.fillStyle = rng.pick(darks); ctx.fillRect(x0, y1, x1 - x0, shh); y1 += shh;
      ctx.fillStyle = rng.pick(darks); ctx.fillRect(x0 - sw, y0, sw, y1 - y0); x0 -= sw;
    }
  } else if (type === 'geese') {
    // Flying geese: a column of triangles pointing up.
    const n = 4, gh = bh / n, sky = fab(v.sky || '#f4f1e8', 'solid');
    ctx.fillStyle = sky; ctx.fillRect(x, y, bw, bh);
    for (let i = 0; i < n; i++) tri([[x, y + (i + 1) * gh], [x + bw / 2, y + i * gh], [x + bw, y + (i + 1) * gh]], pick());
  } else if (type === 'ohio') {
    // Ohio star: a 3 × 3 grid whose edge-middle squares are split into triangles that form the star points.
    const ux = bw / 3, uy = bh / 3, bg = fab(v.sky || '#f4f1e8', 'solid'), star = pick(), star2 = pick(), mid = pick();
    ctx.fillStyle = bg; ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = mid; ctx.fillRect(x + ux, y + uy, ux, uy);
    const qst = (gx, gy, rot) => {
      const X = x + gx * ux, Y = y + gy * uy, cxq = X + ux / 2, cyq = Y + uy / 2;
      const P = [[X, Y], [X + ux, Y], [X + ux, Y + uy], [X, Y + uy]];
      for (let k = 0; k < 4; k++) {
        const a = P[k], b = P[(k + 1) % 4];
        const isPoint = (k + rot) % 2 === 1;
        tri([a, b, [cxq, cyq]], isPoint ? (k % 2 ? star : star2) : bg);
      }
    };
    qst(1, 0, 0); qst(1, 2, 0); qst(0, 1, 1); qst(2, 1, 1);
  } else if (type === 'ninepatch') {
    // Nine patch: a 3 × 3 checkerboard of two fabrics.
    const a = pick(), b = pick();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = (i + j) % 2 ? a : b; ctx.fillRect(x + (i * bw) / 3, y + (j * bh) / 3, bw / 3 + 0.5, bh / 3 + 0.5); }
  } else {
    // Pinwheel: four half-square triangles, each turned a quarter further.
    const a = pick(), b = fab(v.sky || '#f4f1e8', 'solid'), hx = bw / 2, hy = bh / 2;
    const units = [[0, 0, 0], [1, 0, 1], [1, 1, 2], [0, 1, 3]];
    for (const [i, j, r] of units) {
      const X = x + i * hx, Y = y + j * hy, P = [[X, Y], [X + hx, Y], [X + hx, Y + hy], [X, Y + hy]];
      tri([P[r], P[(r + 1) % 4], P[(r + 2) % 4]], a);
      tri([P[(r + 2) % 4], P[(r + 3) % 4], P[r]], b);
    }
  }
}

/* 7 ─ Marbled paper (stone base + combing passes) */
// Marbled paper: paint drops (Worley cells) distorted by combing passes (v.ops) and a noise warp,
// rendered at reduced resolution and scaled up, then speckled and vignetted.
function genMarble(ctx, w, h, rng, v) {
  // Work at about 1400 px on the long side at most: marbling is soft, so scaling up loses nothing visible.
  const sc = Math.min(1, 1400 / Math.max(w, h)) * 0.75 + 0.25 * (Math.max(w, h) < 700 ? 1 : 0);
  const W2 = Math.max(8, Math.round(w * sc)), H2 = Math.max(8, Math.round(h * sc));
  const t = makeCanvas(W2, H2), tg = t.getContext('2d'), img = tg.createImageData(W2, H2), d = img.data;
  const N = makeNoise(rng.int(1, 1e9));
  const s = Math.min(W2, H2) / v.stones, gx = Math.ceil(W2 / s) + 6, gy = Math.ceil(H2 / s) + 6;
  const pal = v.palette.map(hexRgb), vein = hexRgb(v.vein);
  const n = gx * gy, sx = new Float32Array(n), sy = new Float32Array(n), ci = new Uint8Array(n);
  // Paint drops: jittered seed points, each with a palette colour.
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) { const k = j * gx + i; sx[k] = (i - 3 + 0.5 + rng.range(-0.45, 0.45)) * s; sy[k] = (j - 3 + 0.5 + rng.range(-0.45, 0.45)) * s; ci[k] = (rng.next() * pal.length) | 0; }
  const m = Math.min(W2, H2), ops = v.ops;
  // Every combing pass gets its own random phase.
  const phase = ops.map(() => rng.range(0, TAU));
  // A gentle low-frequency warp, precomputed on a coarse 6-px grid.
  const warpG = 6, wgx = Math.ceil(W2 / warpG) + 2, wgy = Math.ceil(H2 / warpG) + 2, wxa = new Float32Array(wgx * wgy), wya = new Float32Array(wgx * wgy);
  for (let j = 0; j < wgy; j++) for (let i = 0; i < wgx; i++) { const X = (i * warpG) / m, Y = (j * warpG) / m; wxa[j * wgx + i] = N.fbm(X * 3, Y * 3, 3) * v.warp * m; wya[j * wgx + i] = N.fbm(X * 3 + 9.1, Y * 3 + 4.7, 3) * v.warp * m; }
  // For each pixel, undo the combing passes in reverse order to find where its paint came from:
  // cx / cy = sine-wave combs, chev = a zig-zag comb, swirl = local swirls.
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    let px = x, py = y;
    for (let o = ops.length - 1; o >= 0; o--) {
      const op = ops[o], ph = phase[o], L = op.l * m, A = op.a * m;
      if (op.t === 'cx') px += A * Math.sin((TAU * py) / L + ph);
      else if (op.t === 'cy') py += A * Math.sin((TAU * px) / L + ph);
      else if (op.t === 'chev') { const q = ((py / L) % 1 + 1) % 1; px += A * (Math.abs(q * 2 - 1) * 2 - 1); }
      else if (op.t === 'swirl') {
        const cxs = (Math.floor(px / L) + 0.5) * L, cys = (Math.floor(py / L) + 0.5) * L, dx = px - cxs, dy = py - cys, rr = Math.hypot(dx, dy) / (L * 0.5);
        if (rr < 1) { const an = op.a * 6 * (1 - rr) * (1 - rr), ca = Math.cos(an), sa = Math.sin(an); px = cxs + dx * ca - dy * sa; py = cys + dx * sa + dy * ca; }
      }
    }
    const wi = Math.min(wgx - 1, (x / warpG) | 0), wj = Math.min(wgy - 1, (y / warpG) | 0);
    px += wxa[wj * wgx + wi]; py += wya[wj * wgx + wi];
    // Then the nearest paint drop gives the colour; drop boundaries become thin veins.
    const cx = Math.floor(px / s) + 3, cy = Math.floor(py / s) + 3;
    let f1 = 1e18, f2 = 1e18, best = 0;
    for (let dj = -1; dj <= 1; dj++) { const jj = cy + dj; if (jj < 0 || jj >= gy) continue; for (let di = -1; di <= 1; di++) { const ii = cx + di; if (ii < 0 || ii >= gx) continue; const k = jj * gx + ii, dx = px - sx[k], dy = py - sy[k], dd = dx * dx + dy * dy; if (dd < f1) { f2 = f1; f1 = dd; best = k; } else if (dd < f2) f2 = dd; } }
    const e = (Math.sqrt(f2) - Math.sqrt(f1)) / s;
    const c = pal[ci[best]];
    const vm2 = smooth(0.0, 0.07, e), ring = 1 - smooth(0.05, 0.12, e) * (1 - smooth(0.12, 0.2, e)) * 0.35;
    const o = (y * W2 + x) * 4;
    d[o] = lerp(vein[0], c[0] * ring, vm2); d[o + 1] = lerp(vein[1], c[1] * ring, vm2); d[o + 2] = lerp(vein[2], c[2] * ring, vm2); d[o + 3] = 255;
  }
  tg.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(t, 0, 0, w, h);
  const u = Math.min(w, h) / 100;
  // Speckles of paint and a warm vignette.
  for (let i = 0, k = Math.floor(((w * h) / (u * u)) * 0.05); i < k; i++) disc(ctx, rng.range(0, w), rng.range(0, h), u * rng.range(0.08, 0.3), rgbStr(hexRgb(rng.pick(v.palette)), 0.55));
  ctx.fillStyle = radG(ctx, w / 2, h / 2, Math.min(w, h) * 0.3, Math.hypot(w, h) * 0.6, ['rgba(0,0,0,0)', 'rgba(60,40,10,0.18)']);
  ctx.fillRect(0, 0, w, h);
}

/* 8 ─ Archipelago map */
// Sea chart: islands from a noise heightmap with contour shading and an inked coastline, a map grid,
// a compass rose, place names, a title cartouche, a scale bar, a dotted route, ships and optional ageing.
function genMap(ctx, w, h, rng, v) {
  // The heightmap is computed at about 1100 px wide at most and scaled up.
  const sc = Math.min(1, 1100 / Math.max(w, h)), W2 = Math.max(8, Math.round(w * sc)), H2 = Math.max(8, Math.round(h * sc));
  const N = makeNoise(rng.int(1, 1e9)), m = Math.max(W2, H2);
  // Island centres, added to the noise as Gaussian bumps.
  const isl = []; for (let i = 0; i < v.islands; i++) isl.push({ x: rng.range(0.12, 0.88) * (W2 / m), y: rng.range(0.15, 0.85) * (H2 / m), r: rng.range(0.05, 0.16), s: rng.range(0.5, 1) });
  const hm = new Float32Array(W2 * H2);
  // Height = noise + island bumps − a falloff near the picture edges (keeps the edges mostly sea).
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const X = x / m, Y = y / m;
    let e = 0.5 + 0.5 * N.fbm(X * 4.2, Y * 4.2, 6);
    let b = 0; for (const c of isl) b += c.s * Math.exp(-((X - c.x) ** 2 + (Y - c.y) ** 2) / (c.r * c.r));
    const ex = Math.min(x / W2, 1 - x / W2, y / H2, 1 - y / H2);
    e = e * 0.62 + Math.min(1, b) * 0.5 - 0.2 - 0.25 * (1 - smooth(0, 0.12, ex));
    hm[y * W2 + x] = e;
  }
  const t = makeCanvas(W2, H2), tg = t.getContext('2d'), img = tg.createImageData(W2, H2), d = img.data;
  const sea = v.sea;
  // Colour each pixel from the height ramp; on land add hill shading from the slope and contour lines
  // every 0.045 of height; in the sea add lighter depth lines near the coast.
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const i = y * W2 + x, e = hm[i];
    const ex = hm[y * W2 + Math.min(W2 - 1, x + 1)] - e, ey = hm[Math.min(H2 - 1, y + 1) * W2 + x] - e;
    let c = ramp(v.ramp, e);
    if (e > sea) {
      const sh = clamp(1 + (-ex * 1.0 - ey * 0.7) * m * 2.4, 0.55, 1.35);
      c = [c[0] * sh, c[1] * sh, c[2] * sh];
      const lv = Math.floor((e - sea) / 0.045), lr = Math.floor((hm[y * W2 + Math.min(W2 - 1, x + 1)] - sea) / 0.045), lb = Math.floor((hm[Math.min(H2 - 1, y + 1) * W2 + x] - sea) / 0.045);
      if (lv !== lr || lv !== lb) c = mixRgb(c, hexRgb(v.ink), 0.28);
    } else {
      const lv = Math.floor((sea - e) / 0.05), lr = Math.floor((sea - hm[y * W2 + Math.min(W2 - 1, x + 1)]) / 0.05), lb = Math.floor((sea - hm[Math.min(H2 - 1, y + 1) * W2 + x]) / 0.05);
      if ((lv !== lr || lv !== lb) && lv < 3) c = mixRgb(c, [255, 255, 255], 0.22);
    }
    // The coastline itself, in ink.
    if (Math.abs(e - sea) < 0.006) c = hexRgb(v.ink);
    const o = i * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
  }
  tg.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(t, 0, 0, w, h);
  const u = Math.min(w, h) / 100;
  // Map grid lines.
  ctx.strokeStyle = hexA(v.ink, 0.22); ctx.lineWidth = Math.max(0.6, u * 0.12);
  const gs = Math.min(w, h) / 6;
  ctx.beginPath();
  for (let x = gs / 2; x < w; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = gs / 2; y < h; y += gs) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  // Compass rose: 16 points in three lengths, a ring and an N.
  const rx = w * 0.87, ry = h * 0.8, rr = u * 7;
  ctx.save(); ctx.translate(rx, ry);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(TAU / 16);
    const long = i % 4 === 3, len = long ? rr : i % 2 ? rr * 0.45 : rr * 0.7;
    ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(rr * 0.09, 0); ctx.lineTo(-rr * 0.09, 0); ctx.closePath();
    ctx.fillStyle = i % 2 ? hexA(v.ink, 0.75) : hexA(v.paper, 0.95); ctx.fill(); ctx.strokeStyle = hexA(v.ink, 0.8); ctx.lineWidth = u * 0.1; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, rr * 1.08, 0, TAU); ctx.stroke();
  ctx.fillStyle = v.ink; ctx.font = `600 ${u * 2.4}px Georgia, 'Times New Roman', serif`; ctx.textAlign = 'center'; ctx.fillText('N', 0, -rr * 1.2);
  ctx.restore();
  // Island names made of two or three random syllables, with optional prefixes.
  const syl = ['ar', 'bel', 'cor', 'dun', 'el', 'fa', 'gar', 'hal', 'is', 'ka', 'lor', 'mir', 'nor', 'os', 'pel', 'quin', 'ros', 'sel', 'tor', 'ul', 'vel', 'wyn', 'yr', 'zan'];
  const name = () => { let s = ''; for (let i = 0, k = rng.int(2, 3); i < k; i++) s += rng.pick(syl); return s[0].toUpperCase() + s.slice(1); };
  ctx.fillStyle = hexA(v.ink, 0.85); ctx.textAlign = 'center';
  for (const c of isl) {
    const x = (c.x * m) / sc, y = (c.y * m) / sc;
    if (x < w * 0.08 || x > w * 0.92 || y < h * 0.1 || y > h * 0.92) continue;
    ctx.font = `italic ${u * rng.range(2, 2.8)}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(rng.pick(['Isle of ', 'Port ', '', 'Cape ', '']) + name(), x, y + u * 6);
  }
  // Title cartouche in the top-left corner.
  const bx = w * 0.06, by = h * 0.07, bwid = u * 34, bht = u * 9;
  ctx.fillStyle = hexA(v.paper, 0.92); ctx.fillRect(bx, by, bwid, bht);
  ctx.strokeStyle = v.ink; ctx.lineWidth = u * 0.25; ctx.strokeRect(bx, by, bwid, bht); ctx.lineWidth = u * 0.1; ctx.strokeRect(bx + u * 0.7, by + u * 0.7, bwid - u * 1.4, bht - u * 1.4);
  ctx.fillStyle = v.ink; ctx.textAlign = 'center';
  ctx.font = `700 ${u * 3.2}px Georgia, 'Times New Roman', serif`; ctx.fillText(v.title, bx + bwid / 2, by + bht * 0.52);
  ctx.font = `italic ${u * 1.7}px Georgia, 'Times New Roman', serif`; ctx.fillText('Charted in the year ' + rng.int(1612, 1788), bx + bwid / 2, by + bht * 0.82);
  // Scale bar.
  const sbx = w * 0.06, sby = h * 0.92;
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? hexA(v.paper, 0.95) : v.ink; ctx.fillRect(sbx + i * u * 4, sby, u * 4, u * 0.9); }
  ctx.strokeStyle = v.ink; ctx.lineWidth = u * 0.1; ctx.strokeRect(sbx, sby, u * 20, u * 0.9);
  ctx.font = `${u * 1.5}px Georgia, serif`; ctx.fillStyle = v.ink; ctx.textAlign = 'left'; ctx.fillText('Leagues', sbx, sby - u * 0.6);
  // A dotted sailing route across the chart.
  ctx.setLineDash([u * 0.8, u * 0.8]); ctx.strokeStyle = hexA(v.route, 0.85); ctx.lineWidth = u * 0.3;
  ctx.beginPath(); ctx.moveTo(w * 0.02, h * 0.6);
  for (let i = 1; i <= 5; i++) ctx.quadraticCurveTo(w * (i * 0.19 - 0.08), h * rng.range(0.25, 0.85), w * (i * 0.19), h * rng.range(0.3, 0.75));
  ctx.stroke(); ctx.setLineDash([]);
  // Three little ships.
  for (let i = 0; i < 3; i++) {
    const x = w * rng.range(0.15, 0.85), y = h * rng.range(0.2, 0.85), k = u * 1.6;
    ctx.fillStyle = hexA(v.ink, 0.85);
    ctx.beginPath(); ctx.moveTo(x - k * 1.6, y); ctx.lineTo(x + k * 1.6, y); ctx.lineTo(x + k, y + k * 0.8); ctx.lineTo(x - k, y + k * 0.8); ctx.fill();
    ctx.fillRect(x - k * 0.08, y - k * 2.2, k * 0.16, k * 2.2);
    ctx.fillStyle = hexA(v.paper, 0.95); ctx.beginPath(); ctx.moveTo(x + k * 0.1, y - k * 2.1); ctx.lineTo(x + k * 1.3, y - k * 0.4); ctx.lineTo(x + k * 0.1, y - k * 0.4); ctx.fill();
  }
  // Ageing: brown stains and a darkened edge. Nn is never used, but creating it draws one number from rng;
  // removing it would move every stain (and change saved puzzles), so it stays.
  if (v.aged) {
    const Nn = makeNoise(rng.int(1, 1e9));
    for (let i = 0; i < 7; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), r = u * rng.range(5, 14);
      ctx.fillStyle = radG(ctx, x, y, 0, r, ['rgba(120,80,30,0.16)', 'rgba(120,80,30,0)']); ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = radG(ctx, w / 2, h / 2, Math.min(w, h) * 0.35, Math.hypot(w, h) * 0.58, ['rgba(80,50,20,0)', 'rgba(80,50,20,0.35)']);
    ctx.fillRect(0, 0, w, h);
    void Nn;
  }
}

/* 9 ─ Meadow, fields and rows */
// Fields: sky, sun, clouds, three bands of hills with bushes (and a farmhouse), then either a wildflower
// meadow or rows of flowers running to a vanishing point (tulips, lavender).
function genMeadow(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9)), hz = h * v.horizon;
  ctx.fillStyle = linG(ctx, 0, 0, 0, hz, v.sky); ctx.fillRect(0, 0, w, hz + 2);
  ctx.fillStyle = radG(ctx, w * v.sun[0], h * v.sun[1], 0, u * 45, ['rgba(255,244,200,0.75)', 'rgba(255,244,200,0)']); ctx.fillRect(0, 0, w, hz);
  disc(ctx, w * v.sun[0], h * v.sun[1], u * 5, '#fff7d6');
  for (let i = 0; i < v.clouds; i++) {
    const cx = rng.range(0, w), cy = rng.range(0.06, 0.6) * hz, cw = u * rng.range(10, 22);
    for (let k = 0; k < 7; k++) disc(ctx, cx + rng.range(-1, 1) * cw * 0.6, cy + rng.range(-0.25, 0.2) * cw * 0.4, cw * rng.range(0.22, 0.4), 'rgba(255,255,255,0.75)');
  }
  // Three hill bands, far to near.
  for (let k = 0; k < 3; k++) {
    const base = hz - h * (0.02 + 0.07 * (2 - k)), amp = h * 0.05;
    ctx.beginPath(); ctx.moveTo(0, hz + 2);
    const ys = [];
    for (let x = 0; x <= w + 4; x += 4) { const y = base - amp * (0.5 + 0.5 * N.fbm((x / w) * 2 + k * 7, k, 4)); ys.push(y); ctx.lineTo(x, y); }
    ctx.lineTo(w, hz + 2); ctx.closePath();
    ctx.fillStyle = mixHex(v.hillFar, v.hillNear, k / 2); ctx.fill();
    if (k > 0) for (let x = rng.range(0, 20) * u; x < w; x += u * rng.range(5, 18)) {
      const y = ys[Math.min(ys.length - 1, Math.round(x / 4))], r = u * rng.range(1.2, 2.6) * (0.6 + 0.4 * k);
      disc(ctx, x, y - r * 0.6, r, shade(v.hillNear, -0.25 - 0.1 * k));
      disc(ctx, x - r * 0.35, y - r * 0.85, r * 0.55, shade(v.hillNear, -0.1));
    }
    if (k === 2 && v.house) {
      const x = w * 0.68, y = ys[Math.round(x / 4)] + u, s = u * 4.2;
      ctx.fillStyle = '#efe6d8'; ctx.fillRect(x, y - s, s * 1.5, s);
      ctx.fillStyle = '#9b3d2e'; ctx.beginPath(); ctx.moveTo(x - s * 0.15, y - s); ctx.lineTo(x + s * 0.75, y - s * 1.65); ctx.lineTo(x + s * 1.65, y - s); ctx.fill();
      ctx.fillStyle = '#4a3b2f'; ctx.fillRect(x + s * 0.6, y - s * 0.55, s * 0.3, s * 0.55);
    }
  }
  // The field.
  ctx.fillStyle = linG(ctx, 0, hz, 0, h, [v.field[0], v.field[1]]); ctx.fillRect(0, hz, w, h - hz);
  // depth(y): 0 at the horizon, 1 at the bottom edge (nearest).
  const depth = y => (y - hz) / (h - hz);
  // Rows: alternating flower and soil strips from a vanishing point on the horizon, then thousands of
  // flower dots that grow with depth.
  if (v.rows) {
    const vp = w * 0.5, nRows = v.rows, colors = v.rowColors;
    for (let i = -nRows; i <= nRows; i++) {
      const x0 = vp + (i - 0.5) * (w * 2.4) / nRows, x1 = vp + (i + 0.5) * (w * 2.4) / nRows;
      ctx.beginPath(); ctx.moveTo(vp + (i - 0.5) * u * 0.8, hz); ctx.lineTo(vp + (i + 0.5) * u * 0.8, hz); ctx.lineTo(x1, h); ctx.lineTo(x0, h); ctx.closePath();
      ctx.fillStyle = (i & 1) === 0 ? colors[((i % colors.length) + colors.length) % colors.length] : v.soil; ctx.fill();
    }
    const n = Math.floor(((w * (h - hz)) / (u * u)) * 0.9);
    for (let k = 0; k < n; k++) {
      const t = Math.pow(rng.next(), 0.9), y = hz + (h - hz) * t;
      const i = rng.int(-nRows, nRows) & ~1, xr = vp + ((i - 0.5) + rng.next()) * u * 0.8 * (1 - t) + ((i - 0.5) + rng.next()) * ((w * 2.4) / nRows) * t;
      const c = colors[((i % colors.length) + colors.length) % colors.length];
      disc(ctx, xr, y, u * (0.15 + 1.5 * t) * rng.range(0.6, 1.1), shade(c, rng.range(-0.15, 0.25)));
    }
  } else {
    // Meadow: grass blades first, then flowers sorted far to near so the near ones are drawn on top.
    for (let k = 0, n = Math.floor(((w * (h - hz)) / (u * u)) * 0.35); k < n; k++) {
      const y = hz + (h - hz) * Math.pow(rng.next(), 0.75), s = depth(y);
      ctx.strokeStyle = shade(v.grass, rng.range(-0.25, 0.2)); ctx.lineWidth = Math.max(0.5, u * 0.18 * (0.3 + s));
      const x = rng.range(0, w), l = u * (0.6 + 4 * s) * rng.range(0.6, 1.2);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + rng.range(-1, 1) * l * 0.3, y - l * 0.6, x + rng.range(-1, 1) * l * 0.4, y - l); ctx.stroke();
    }
    const n = Math.floor(((w * (h - hz)) / (u * u)) * v.density);
    const items = [];
    for (let k = 0; k < n; k++) { const y = hz + (h - hz) * Math.pow(rng.next(), 0.8); items.push(y); }
    items.sort((a, b) => a - b);
    for (const y of items) {
      const s = depth(y), x = rng.range(-2 * u, w + 2 * u), r = u * (0.25 + 2.6 * s * s + 0.5 * s) * rng.range(0.7, 1.25) * (v.big || 1);
      const col = rng.pick(v.flowers);
      ctx.strokeStyle = shade(v.grass, -0.2); ctx.lineWidth = Math.max(0.5, r * 0.18);
      if (s > 0.35) { ctx.beginPath(); ctx.moveTo(x, y + r * 3); ctx.lineTo(x, y); ctx.stroke(); }
      if (v.kind === 'sunflower' && s > 0.25) {
        for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; ctx.fillStyle = shade(col, rng.range(-0.1, 0.12)); ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, r * 0.55, r * 0.2, a, 0, TAU); ctx.fill(); }
        disc(ctx, x, y, r * 0.62, '#4b2e19'); disc(ctx, x - r * 0.15, y - r * 0.15, r * 0.3, '#6b4423');
      } else if (v.kind === 'poppy' && s > 0.2) {
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; disc(ctx, x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.62, shade(col, rng.range(-0.12, 0.08))); }
        disc(ctx, x, y, r * 0.22, '#1c1c1c');
      } else {
        const pet = rng.int(4, 6);
        for (let i = 0; i < pet; i++) { const a = (i / pet) * TAU; disc(ctx, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.45, shade(col, rng.range(-0.1, 0.1))); }
        disc(ctx, x, y, r * 0.28, '#f6d55c');
      }
    }
  }
  // A light band of haze along the horizon.
  ctx.fillStyle = linG(ctx, 0, hz - h * 0.03, 0, hz + h * 0.08, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.25)', 'rgba(255,255,255,0)']);
  ctx.fillRect(0, hz - h * 0.03, w, h * 0.11);
}

/* 10 ─ Challenge: gradients, candy, deep field, confetti */
// Challenge pictures, made hard on purpose: smooth gradients (spectrum, twilight), candy, a deep-space
// field and confetti.
function genChallenge(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100;
  // Gradients are computed at 600 px at most and scaled up (they are smooth, so nothing is lost).
  if (v.kind === 'spectrum' || v.kind === 'twilight') {
    const sc = Math.min(1, 600 / Math.max(w, h)), W2 = Math.max(4, Math.round(w * sc)), H2 = Math.max(4, Math.round(h * sc));
    const t = makeCanvas(W2, H2), tg = t.getContext('2d'), img = tg.createImageData(W2, H2), d = img.data;
    const cs = (v.corners || []).map(hexRgb);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
      const fx = x / (W2 - 1), fy = y / (H2 - 1);
      let c;
      if (v.kind === 'spectrum') c = hslRgb(10 + fx * 320, 0.72, lerp(0.78, 0.32, fy));
      else c = mixRgb(mixRgb(cs[0], cs[1], fx), mixRgb(cs[2], cs[3], fx), fy);
      const o = (y * W2 + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    tg.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(t, 0, 0, w, h);
    return;
  }
  // Candy: hundreds of shiny ellipses with shadows and highlights.
  if (v.kind === 'candy') {
    ctx.fillStyle = '#f7efe6'; ctx.fillRect(0, 0, w, h);
    const n = Math.floor(((w * h) / (u * u)) * 0.11);
    for (let i = 0; i < n; i++) {
      const x = rng.range(-3, w / u + 3) * u, y = rng.range(-3, h / u + 3) * u, rx = u * rng.range(2.6, 3.4), ry = rx * rng.range(0.55, 0.68), a = rng.range(0, TAU);
      const c = hexRgb(rng.pick(v.palette));
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(u * 0.3, u * 0.45, rx, ry, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = radG(ctx, -rx * 0.35, -ry * 0.4, 0, rx * 1.3, [rgbStr(mixRgb(c, [255, 255, 255], 0.45)), rgbStr(c), rgbStr(mixRgb(c, [0, 0, 0], 0.3))]);
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-rx * 0.35, -ry * 0.45, rx * 0.35, ry * 0.18, -0.2, 0, TAU); ctx.fill();
      if (rng.chance(0.2)) { ctx.fillStyle = rgbStr(mixRgb(c, [255, 255, 255], 0.7)); for (let k = 0; k < 5; k++) disc(ctx, rng.range(-rx, rx) * 0.6, rng.range(-ry, ry) * 0.6, u * 0.22, ctx.fillStyle); }
      ctx.restore();
    }
    return;
  }
  // Deep field: nebula colours from two noise fields, stars, small galaxies and a few bright stars with spikes.
  if (v.kind === 'deepfield') {
    ctx.fillStyle = '#04050b'; ctx.fillRect(0, 0, w, h);
    const sc = Math.min(1, 700 / Math.max(w, h)), W2 = Math.max(4, Math.round(w * sc)), H2 = Math.max(4, Math.round(h * sc));
    const N = makeNoise(rng.int(1, 1e9)), t = makeCanvas(W2, H2), tg = t.getContext('2d'), img = tg.createImageData(W2, H2), d = img.data, m = Math.max(W2, H2);
    const [c1, c2, c3] = (v.tints || ['#6a2c70', '#1f4e8c', '#c0587e']).map(hexRgb);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
      const X = x / m, Y = y / m, a = Math.max(0, N.fbm(X * 3, Y * 3, 6) * 1.6 - 0.1), b = Math.max(0, N.fbm(X * 4 + 5, Y * 4 + 2, 5) * 1.5 - 0.2);
      const o = (y * W2 + x) * 4;
      d[o] = 4 + c1[0] * a * 0.55 + c3[0] * b * 0.35; d[o + 1] = 5 + c1[1] * a * 0.55 + c2[1] * b * 0.4; d[o + 2] = 11 + c2[2] * a * 0.6 + c3[2] * b * 0.3; d[o + 3] = 255;
    }
    tg.putImageData(img, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(t, 0, 0, w, h);
    drawStars(ctx, rng, w, h, 2.6, u);
    for (let i = 0; i < 14; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), r = u * rng.range(1.5, 6), a = rng.range(0, Math.PI);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(1, rng.range(0.3, 0.7));
      ctx.fillStyle = radG(ctx, 0, 0, 0, r, ['rgba(255,236,210,0.95)', 'rgba(220,180,255,0.35)', 'rgba(120,120,255,0)']);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.restore();
    }
    for (let i = 0; i < 9; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), r = u * rng.range(1.2, 2.2);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = u * 0.12;
      ctx.beginPath(); ctx.moveTo(x - r * 2, y); ctx.lineTo(x + r * 2, y); ctx.moveTo(x, y - r * 2); ctx.lineTo(x, y + r * 2); ctx.stroke();
      disc(ctx, x, y, r * 0.35, '#fffbe8');
    }
    return;
  }
  // Confetti: rectangles, circles, triangles and squiggles in random colours.
  ctx.fillStyle = '#fbfaf6'; ctx.fillRect(0, 0, w, h);
  const n = Math.floor(((w * h) / (u * u)) * 0.6);
  for (let i = 0; i < n; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), s = u * rng.range(0.6, 1.6), a = rng.range(0, TAU);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = rng.pick(v.palette);
    const k = rng.int(0, 3);
    if (k === 0) ctx.fillRect(-s, -s * 0.4, s * 2, s * 0.8);
    else if (k === 1) { ctx.beginPath(); ctx.arc(0, 0, s * 0.6, 0, TAU); ctx.fill(); }
    else if (k === 2) { ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.9, s * 0.6); ctx.lineTo(-s * 0.9, s * 0.6); ctx.fill(); }
    else { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = s * 0.35; ctx.beginPath(); ctx.moveTo(-s, 0); ctx.bezierCurveTo(-s * 0.3, -s, s * 0.3, s, s, 0); ctx.stroke(); }
    ctx.restore();
  }
}

/* ── catalogue ── */
// The ten families painted in this file, five named variants each. A variant object holds the colours
// and options its family's painter reads; 'level' is the difficulty shown in the gallery.
const SAMPLE_FAMILIES = [
  { id: 'ridge', name: 'Ridgelines', gen: genRidge, variants: [
    { name: 'Alpine Dawn', level: 'Easy', sky: ['#2c3e70', '#8a6fa8', '#f2a07b', '#ffd9a0'], sun: [0.68, 0.22, 4], glow: 'rgba(255,214,160,0.75)', disc: '#fff1d0', far: '#a7a9cf', near: '#1f2a46', layers: 6, top: 0.42, bottom: 0.86, ampFar: 0.3, ampNear: 0.1, mist: 0.5, mistColor: '#f6d4c2', trees: 0.9, snow: true },
    { name: 'Fjord at Dusk', level: 'Medium', sky: ['#171a35', '#4b3f72', '#c46b8f', '#f6b38e'], sun: [0.3, 0.52, 3.2], glow: 'rgba(255,190,150,0.6)', disc: '#ffd9b0', far: '#7a6c9c', near: '#101426', layers: 5, top: 0.4, bottom: 0.64, ampFar: 0.3, ampNear: 0.12, mist: 0.35, mistColor: '#d891a6', trees: 0.8, lake: 0.66, water: '#2b2747' },
    { name: 'Mesa Country', level: 'Easy', sky: ['#2e6aa8', '#7fb2d9', '#f3d6a4'], sun: [0.8, 0.2, 4.5], glow: 'rgba(255,240,200,0.6)', disc: '#fffbe8', far: '#e3b27f', near: '#6b2f1f', layers: 5, top: 0.4, bottom: 0.86, ampFar: 0.2, ampNear: 0.12, mesa: true, mist: 0.18, mistColor: '#f6dcb5', cacti: true },
    { name: 'Misty Pines', level: 'Hard', sky: ['#c9d3d1', '#e9ece6'], sun: [0.5, 0.25, 6], glow: 'rgba(255,255,255,0.5)', disc: '#f6f6ee', far: '#b3c0b8', near: '#1d3a31', layers: 7, top: 0.34, bottom: 0.92, ampFar: 0.18, ampNear: 0.1, mist: 0.8, mistColor: '#e8ede8', trees: 1, treeFrom: 0.3 },
    { name: 'Aurora Night', level: 'Medium', sky: ['#020812', '#0b1f3a', '#173a5e'], stars: 1.4, aurora: ['#39ffb0', '#2fd3c9', '#c85cff'], sun: [0.18, 0.15, 2.6], glow: 'rgba(200,220,255,0.25)', disc: '#e8eefc', far: '#3a5276', near: '#04070d', layers: 5, top: 0.5, bottom: 0.7, ampFar: 0.22, ampNear: 0.08, trees: 1, snow: true, lake: 0.74, water: '#06101f' },
  ] },
  { id: 'city', name: 'Skylines', gen: genSkyline, variants: [
    { name: 'Harbor Lights', level: 'Medium', sky: ['#050a18', '#0f2244', '#2a4774'], stars: 1, moon: [0.82, 0.16], water: 0.72, far: '#1c2b4a', near: '#0a0f1c', haze: '#3b5a8a', lit: 0.55, lights: ['#ffd27a', '#ffe7b0', '#cfe7ff'], minH: 0.2, maxH: 0.5, waterTint: '#08101f' },
    { name: 'Snowy Downtown', level: 'Medium', sky: ['#5b6884', '#a3adc0', '#d6dae2'], water: 0.8, far: '#7d879c', near: '#2f3646', haze: '#e4e7ee', lit: 0.45, lights: ['#ffcf73', '#ffe2a6'], minH: 0.2, maxH: 0.52, snow: true, waterTint: '#4a5468' },
    { name: 'Sunset District', level: 'Easy', sky: ['#2b1d3f', '#a33f5a', '#f08a4b', '#ffd27f'], sun: [0.36, 0.6], water: 0.76, far: '#6e3352', near: '#22142c', haze: '#f2955a', lit: 0.3, lights: ['#ffd27a', '#ffb36b'], minH: 0.18, maxH: 0.46, waterTint: '#3a1f33' },
    { name: 'Midnight Bridge', level: 'Hard', sky: ['#03060f', '#0c1730', '#1d2f55'], stars: 1.2, moon: [0.12, 0.12], water: 0.7, far: '#162340', near: '#070b16', haze: '#2a4373', lit: 0.5, lights: ['#ffd27a', '#cfe7ff'], minH: 0.16, maxH: 0.44, bridge: '#0b1222', waterTint: '#040912' },
    { name: 'Rainy Evening', level: 'Hard', sky: ['#222c38', '#394656', '#55637a'], water: 0.74, far: '#3a4658', near: '#141a24', haze: '#6f7f97', lit: 0.58, lights: ['#ffd27a', '#ffeccc', '#a9d8ff', '#ffb0d0'], minH: 0.2, maxH: 0.5, rain: true, signs: ['#36e2c6', '#ff5fa2', '#ffb347', '#7aa8ff'], waterTint: '#121923' },
  ] },
  { id: 'glass', name: 'Stained Glass', gen: genGlass, variants: [
    { name: 'Rose Window', level: 'Medium', rose: true, palette: ['#1d3d8f', '#b3202a', '#d9a521', '#2c7a4b', '#5b2a86', '#1f6fb8', '#e2c15c'], lead: '#1d1b1a' },
    { name: 'Sea Glass', level: 'Hard', cells: 9, jit: 1, palette: ['#9fd3c7', '#7fb7be', '#cfe8e1', '#5c9ead', '#b6d7a8', '#e0f0ea', '#89c2d9'], lead: '#34444a', leadW: 0.07 },
    { name: 'Autumn Window', level: 'Medium', cells: 7, jit: 1, palette: ['#c8553d', '#f28f3b', '#ffd5c2', '#588b8b', '#93a8ac', '#e5c07b', '#8c5e58'], lead: '#2b2420', leadW: 0.08 },
    { name: 'Jewel Box', level: 'Easy', cells: 6, jit: 1, palette: ['#7b1e3a', '#1f4e79', '#2e7d32', '#b8860b', '#5e2a84', '#0f6e6e', '#a52a2a', '#d4a017'], lead: '#191614', leadW: 0.09 },
    { name: 'Prairie Window', level: 'Medium', cells: 5, jit: 0.6, manhattan: true, palette: ['#ece6d6', '#e3dac4', '#ece6d6', '#8aa29e', '#c1694f', '#e2b94b', '#5b7f6a', '#ece6d6'], lead: '#2e2a26', leadW: 0.06 },
  ] },
  { id: 'mandala', name: 'Mandalas', gen: genMandala, variants: [
    { name: 'Saffron Mandala', level: 'Medium', bg: ['#5a250b', '#2b1406'], palette: ['#f4a259', '#9b2226', '#f7d08a', '#e76f51', '#2a9d8f', '#fefae0'] },
    { name: 'Indigo Bloom', level: 'Hard', bg: ['#f5f3ee', '#dfe4ea'], palette: ['#1d3557', '#a3cef1', '#274c77', '#ffffff', '#6096ba', '#14213d'] },
    { name: 'Peacock Wheel', level: 'Medium', bg: ['#0b3c44', '#06262b'], palette: ['#0f8b8d', '#ffd166', '#2ec4b6', '#ef476f', '#118ab2', '#06d6a0'] },
    { name: 'Rosewood', level: 'Medium', bg: ['#4a1a2a', '#2a0f17'], palette: ['#e4a5b0', '#7a1f3d', '#ffb3c1', '#d4a373', '#c9184a', '#f7e1d7'] },
    { name: 'Midnight Garden', level: 'Hard', bg: ['#1d2d44', '#0d1321'], palette: ['#f0ebd8', '#3e5c76', '#e9c46a', '#748cab', '#c9ada7', '#9a8c98'] },
  ] },
  { id: 'books', name: 'Bookshelves', gen: genBooks, variants: [
    { name: 'Reading Room', level: 'Medium', wood: '#6b452e', palette: ['#7f1d1d', '#14532d', '#1e3a8a', '#78350f', '#3f3f46', '#a16207', '#4c1d95', '#9f1239'], bands: '#d7b46a', objects: ['plant', 'globe', 'frame'] },
    { name: 'Paperback Wall', level: 'Easy', wood: '#c8a27a', palette: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#22d3ee', '#facc15', '#fefce8'], bands: '#1f2937', objects: ['plant', 'frame'] },
    { name: 'Rare Books', level: 'Hard', wood: '#3a251a', palette: ['#4a0d0d', '#1b2f1b', '#14243d', '#3a2410', '#4a3b1b', '#2a1a2f'], bands: '#e2c27a', objects: ['globe'] },
    { name: "Children's Corner", level: 'Easy', wood: '#e6e9ee', palette: ['#fca5a5', '#fdba74', '#fde68a', '#86efac', '#93c5fd', '#c4b5fd', '#f9a8d4', '#5eead4'], bands: '#ffffff', objects: ['blocks', 'plant', 'blocks'] },
    { name: 'Cookbook Shelf', level: 'Medium', wood: '#cdb89a', palette: ['#e76f51', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#9c6644', '#bc4749'], bands: '#fefae0', objects: ['jar', 'jar', 'plant'] },
  ] },
  { id: 'quilt', name: 'Quilts', gen: genQuilt, variants: [
    { name: 'Log Cabin', level: 'Medium', block: 'logcabin', blocks: 4, sashing: '#efe6d2', corner: '#8f2d2d', palette: ['#c08552', '#895737', '#f3e9dc', '#5e3023', '#dab49d'], lights: ['#f3e9dc', '#e9d8a6', '#f1dca7', '#fdf0d5'], darks: ['#5e3023', '#895737', '#6b4226', '#3d2c2e', '#7f5539'] },
    { name: 'Flying Geese', level: 'Medium', block: 'geese', blocks: 4, sashing: '#1d3557', corner: '#e63946', palette: ['#457b9d', '#a8dadc', '#1d3557', '#e63946', '#f1faee', '#2a6f97'], sky: '#f1faee' },
    { name: 'Ohio Star', level: 'Easy', block: 'ohio', blocks: 4, sashing: '#f6f1e7', corner: '#2b5f3f', palette: ['#2b5f3f', '#b23a48', '#e9c46a', '#386641', '#9e2a2b', '#1b4965'], sky: '#fbf7ee' },
    { name: 'Scrappy Nine Patch', level: 'Hard', block: 'ninepatch', blocks: 5, sashing: '#f8f4ec', corner: '#264653', palette: ['#e76f51', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#8ab17d', '#b5838d', '#6d597a'] },
    { name: 'Summer Pinwheels', level: 'Medium', block: 'pinwheel', blocks: 4, sashing: '#fff8e7', corner: '#ff6b6b', palette: ['#ffd166', '#06d6a0', '#118ab2', '#ef476f', '#f78c6b'], sky: '#fffdf6' },
  ] },
  { id: 'marble', name: 'Marbled Paper', gen: genMarble, variants: [
    { name: 'Turkish Stone', level: 'Medium', stones: 7, warp: 0.04, ops: [], palette: ['#1f3b4d', '#c0392b', '#e6b655', '#efe6d2', '#2e6f57', '#0f2533'], vein: '#f4ecd8' },
    { name: 'Nonpareil', level: 'Hard', stones: 9, warp: 0.02, ops: [{ t: 'cx', l: 0.5, a: 0.08 }, { t: 'cy', l: 0.035, a: 0.02 }], palette: ['#173f5f', '#20639b', '#3caea3', '#f6d55c', '#ed553b', '#f4f1de'], vein: '#f4f1de' },
    { name: 'Peacock', level: 'Hard', stones: 9, warp: 0.015, ops: [{ t: 'cx', l: 0.45, a: 0.07 }, { t: 'cy', l: 0.04, a: 0.025 }, { t: 'cy', l: 0.16, a: 0.03 }], palette: ['#0b525b', '#144552', '#e0b84c', '#a3c4bc', '#9d0208', '#f2e8cf'], vein: '#f2e8cf' },
    { name: 'Chevron', level: 'Medium', stones: 8, warp: 0.02, ops: [{ t: 'cy', l: 0.05, a: 0.02 }, { t: 'chev', l: 0.22, a: 0.06 }], palette: ['#3d405b', '#e07a5f', '#f4f1de', '#81b29a', '#f2cc8f'], vein: '#fbf7ee' },
    { name: 'Bouquet', level: 'Medium', stones: 8, warp: 0.02, ops: [{ t: 'cx', l: 0.3, a: 0.05 }, { t: 'swirl', l: 0.18, a: 0.5 }], palette: ['#6d2e46', '#a26769', '#d5b9b2', '#ece2d0', '#2b2d42', '#cfa15b'], vein: '#f5efe6' },
  ] },
  { id: 'map', name: 'Sea Charts', gen: genMap, variants: [
    { name: 'Parchment Isles', level: 'Medium', islands: 6, sea: 0.5, aged: true, title: 'Parchment Isles', ink: '#3b2a1a', paper: '#efe2c4', route: '#7a2e1f', ramp: [[0, '#b8a27b'], [0.42, '#cdb98f'], [0.5, '#d9c69c'], [0.52, '#c9b182'], [0.62, '#a99464'], [0.75, '#8a7550'], [0.9, '#6d5a3c']] },
    { name: 'Atlas Blue', level: 'Easy', islands: 5, sea: 0.5, title: 'Atlas of the Blue Sea', ink: '#1f2d3d', paper: '#f4f1e8', route: '#c0392b', ramp: [[0, '#2f6ea5'], [0.4, '#4f90c4'], [0.5, '#9fd0ea'], [0.505, '#e8d9a8'], [0.56, '#9cc48a'], [0.66, '#6fa36a'], [0.78, '#a68a64'], [0.9, '#f2f2f2']] },
    { name: 'Volcanic Chain', level: 'Hard', islands: 7, sea: 0.52, title: 'The Ember Chain', ink: '#1a1a1a', paper: '#d8d2c8', route: '#ff6b35', ramp: [[0, '#2d3436'], [0.45, '#4b5357'], [0.52, '#75808a'], [0.53, '#3d3d3d'], [0.66, '#2b2b2b'], [0.8, '#5a3a2a'], [0.92, '#e85d2a']] },
    { name: 'Coral Atolls', level: 'Medium', islands: 9, sea: 0.56, title: 'Coral Atolls', ink: '#16404d', paper: '#fbf7ec', route: '#e76f51', ramp: [[0, '#0a6c8a'], [0.42, '#129ab0'], [0.53, '#5fd3d0'], [0.565, '#f7e8c4'], [0.6, '#8fd694'], [0.75, '#3f9b4f']] },
    { name: 'Frozen North', level: 'Hard', islands: 6, sea: 0.5, title: 'Frozen North', ink: '#22313f', paper: '#f2f6f9', route: '#3a6ea5', ramp: [[0, '#1b2838'], [0.45, '#2c4158'], [0.5, '#6f8ba8'], [0.505, '#e9f1f7'], [0.6, '#cfe0ec'], [0.75, '#ffffff']] },
  ] },
  { id: 'meadow', name: 'Fields', gen: genMeadow, variants: [
    { name: 'Wildflower Meadow', level: 'Hard', horizon: 0.42, sky: ['#8ec5ff', '#d6ecff'], sun: [0.8, 0.14], clouds: 4, hillFar: '#a6c9a4', hillNear: '#5c8f4f', field: ['#7aa84f', '#3f6b2b'], grass: '#4f7f35', flowers: ['#f9f7f3', '#ffd23f', '#ee4266', '#9b5de5', '#f15bb5', '#ffa62b'], density: 0.5 },
    { name: 'Tulip Rows', level: 'Medium', horizon: 0.4, sky: ['#7fb7f0', '#e3f1ff'], sun: [0.2, 0.18], clouds: 3, hillFar: '#9cc2a3', hillNear: '#5f8f58', field: ['#6f9b48', '#3b6324'], rows: 14, rowColors: ['#e63946', '#ffb703', '#f28482', '#fb8500', '#c9184a'], soil: '#4f7a2e', house: true },
    { name: 'Lavender Rows', level: 'Medium', horizon: 0.44, sky: ['#f6c7a1', '#fde7d4'], sun: [0.7, 0.3], clouds: 2, hillFar: '#c7b8c9', hillNear: '#8a7a92', field: ['#8f78b0', '#4e3b6b'], rows: 12, rowColors: ['#8e6bbf', '#7b5aa6', '#9d7ccf'], soil: '#6e7d3a', house: true },
    { name: 'Sunflower Patch', level: 'Easy', horizon: 0.36, sky: ['#5aa9e6', '#cfe8ff'], sun: [0.15, 0.12], clouds: 4, hillFar: '#9fc49a', hillNear: '#5d8b3e', field: ['#5d8b3e', '#2f5a1e'], grass: '#3f6b2b', flowers: ['#ffc300', '#ffb000', '#ffd60a'], density: 0.12, kind: 'sunflower', big: 1.6 },
    { name: 'Poppy Hill', level: 'Medium', horizon: 0.5, sky: ['#9cc9ef', '#eef6fd'], sun: [0.55, 0.16], clouds: 5, hillFar: '#b5cfa7', hillNear: '#7aa35c', field: ['#88aa52', '#48702c'], grass: '#4f7f35', flowers: ['#e63946', '#d62828', '#f94144', '#ff6b6b'], density: 0.3, kind: 'poppy' },
  ] },
  { id: 'challenge', name: 'Challenge', gen: genChallenge, variants: [
    { name: 'Spectrum', level: 'Expert', kind: 'spectrum' },
    { name: 'Twilight Gradient', level: 'Expert', kind: 'twilight', corners: ['#1d2b64', '#f8cdda', '#4a3b78', '#f2a65a'] },
    { name: 'Candy Jar', level: 'Expert', kind: 'candy', palette: ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#8338ec', '#ff006e', '#3a86ff', '#06d6a0', '#ffbe0b', '#f1faee'] },
    { name: 'Deep Field', level: 'Expert', kind: 'deepfield' },
    { name: 'Confetti', level: 'Expert', kind: 'confetti', palette: ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#073b4c', '#ff9f1c', '#8338ec'] },
  ] },
];
/* SAMPLES and sampleById are built in 02d-catalog.js, after every family has its variants. */

// Paint one illustration at w × h (at least 8 × 8 px). sample = an entry of SAMPLES (02d-catalog.js),
// which carries its family's painter, its seed and its variant options. If a painter throws, a plain
// gradient is drawn instead so the game keeps working.
function renderSample(sample, w, h) {
  w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h));
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  try {
    sample.family.gen(ctx, w, h, makeRng(sample.seed), sample.v);
  } catch (err) {
    console.error('sample render failed', sample.id, err);
    ctx.fillStyle = linG(ctx, 0, 0, w, h, ['#3d5a80', '#ee6c4d']); ctx.fillRect(0, 0, w, h);
  }
  return c;
}
