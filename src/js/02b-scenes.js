// 02b-scenes.js — eight more illustration families (balloons, lighthouses, koi ponds, autumn woods,
// coral reefs, seaside villages, planets, fireworks) and the drawing helpers they share. Their variants
// are listed in 02d-catalog.js. Each painter follows the contract described in 02-samples.js:
// gen<Name>(ctx, w, h, rng, v), with sizes in u = 1 % of the shorter side.
/* ───────────────────────── more sample pictures: scenes ───────────────────────── */

// Fill the whole canvas with a vertical sky gradient that ends at y1.
function skyFill(ctx, w, h, stops, y1 = h) { ctx.fillStyle = linG(ctx, 0, 0, 0, y1, stops); ctx.fillRect(0, 0, w, h); }
// A soft round glow of colour hex centred on (x, y), radius r, peak opacity a.
function glowAt(ctx, x, y, r, hex, a) { const c = hexRgb(hex); ctx.fillStyle = radG(ctx, x, y, 0, r, [rgbStr(c, a), rgbStr(c, a * 0.35), rgbStr(c, 0)]); ctx.fillRect(x - r, y - r, r * 2, r * 2); }
// Sample a ridge line across the picture: [x, y] points every 'step' px at base − amp × noise.
// sharp (0–1) blends in ridged noise for craggy peaks; k shifts the noise so each layer differs.
function ridgeYs(N, w, base, amp, freq, k, step, sharp = 0) {
  const ys = [];
  for (let x = -2; x <= w + step; x += step) {
    const X = (x / w) * freq + k * 7.1;
    let n = 0.5 + 0.5 * N.fbm(X, k * 3.3, 5);
    if (sharp) n = lerp(n, 1 - Math.min(1, Math.abs(N.fbm(X * 1.4, k + 9, 5) * 1.9)), sharp);
    ys.push([x, base - amp * n]);
  }
  return ys;
}
// Fill the area under a ridge line down to y = bottom.
function fillYs(ctx, ys, bottom, fill) { ctx.beginPath(); ctx.moveTo(ys[0][0], bottom); for (const [x, y] of ys) ctx.lineTo(x, y); ctx.lineTo(ys[ys.length - 1][0], bottom); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
// Height of a ridge line at x (nearest sample).
const yOn = (ys, x) => { const s = ys.length > 1 ? ys[1][0] - ys[0][0] : 1; return ys[clamp(Math.round((x - ys[0][0]) / s), 0, ys.length - 1)][1]; };
// n puffy clouds made of overlapping translucent discs, in the top yMax fraction of the picture.
function puffClouds(ctx, rng, w, h, u, n, color, yMax = 0.45) {
  for (let i = 0; i < n; i++) {
    const cx = rng.range(-0.1, 1.1) * w, cy = rng.range(0.05, yMax) * h, cw = u * rng.range(9, 20);
    for (let k = 0; k < 8; k++) disc(ctx, cx + rng.range(-1, 1) * cw * 0.6, cy + rng.range(-0.25, 0.15) * cw * 0.45, cw * rng.range(0.2, 0.38), color);
  }
}
// Snowflakes: white discs of random size and opacity; the count scales with the area × density.
function snowfall(ctx, rng, w, h, u, density) {
  const n = Math.floor(((w * h) / (u * u)) * 0.02 * density);
  for (let i = 0; i < n; i++) disc(ctx, rng.range(0, w), rng.range(0, h), u * rng.range(0.15, 0.6), `rgba(255,255,255,${rng.range(0.45, 0.95).toFixed(2)})`);
}
// Short curved strokes that suggest waves: few and thin near the horizon (y0), longer and thicker
// towards the bottom (y1), alternating light and dark.
function seaStrokes(ctx, rng, w, y0, y1, u, light, dark, density = 1) {
  const n = Math.floor(((w * (y1 - y0)) / (u * u)) * 0.06 * density);
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const t = Math.pow(rng.next(), 1.6), y = y0 + (y1 - y0) * t, x = rng.range(-0.05, 1.05) * w, l = u * (0.6 + 6 * t) * rng.range(0.6, 1.4);
    ctx.strokeStyle = rng.chance(0.55) ? light : dark;
    ctx.lineWidth = Math.max(0.5, u * (0.08 + 0.35 * t));
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - u * 0.25 * (0.3 + t), x + l, y); ctx.stroke();
  }
}

/* 11 ─ Balloon festival */
// Outline of a hot-air balloon envelope centred on (x, y), radius r: two cubic curves narrowing to the mouth.
function balloonPath(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.bezierCurveTo(x + r * 1.38, y - r, x + r * 1.12, y + r * 0.72, x + r * 0.27, y + r * 1.3);
  ctx.lineTo(x - r * 0.27, y + r * 1.3);
  ctx.bezierCurveTo(x - r * 1.12, y + r * 0.72, x - r * 1.38, y - r, x, y - r);
  ctx.closePath();
}
// A balloon: the envelope in a pattern (stripes, band, chevron, checker, top or solid), shaded like a
// sphere, then ropes, a basket and sometimes a burner glow.
function drawBalloon(ctx, x, y, r, cols, pattern, rng) {
  ctx.save();
  balloonPath(ctx, x, y, r);
  ctx.save(); ctx.clip();
  ctx.fillStyle = cols[0]; ctx.fillRect(x - r * 1.5, y - r * 1.1, r * 3, r * 2.6);
  const n = 12;
  // Gores: every other one of 12 vertical panels in a contrasting colour. Spacing them by sin() makes
  // them narrower towards the sides, like the panels of a real round envelope.
  if (pattern !== 'solid' && pattern !== 'top') {
    for (let i = 0; i < n; i++) {
      if (i % 2) continue;
      const a0 = -Math.PI / 2 + (i * Math.PI) / n, a1 = a0 + Math.PI / n;
      const x0 = x + Math.sin(a0) * r * 1.16, x1 = x + Math.sin(a1) * r * 1.16;
      ctx.fillStyle = cols[1 + ((i / 2) | 0) % (cols.length - 1)];
      ctx.fillRect(x0, y - r * 1.1, x1 - x0, r * 2.6);
    }
  }
  // A coloured crown ('top' and 'band').
  if (pattern === 'top' || pattern === 'band') { ctx.fillStyle = cols[cols.length - 1]; ctx.fillRect(x - r * 1.5, y - r * 1.1, r * 3, r * 0.62); }
  // A zig-zag band round the middle ('band' and 'chevron').
  if (pattern === 'band' || pattern === 'chevron') {
    ctx.fillStyle = cols[1];
    ctx.beginPath();
    const yb = y + r * 0.2, z = r * 0.16;
    ctx.moveTo(x - r * 1.5, yb);
    for (let k = 0; k <= 12; k++) ctx.lineTo(x - r * 1.5 + (k * r * 3) / 12, yb + (k % 2 ? -z : z));
    ctx.lineTo(x + r * 1.5, yb + r * 0.32);
    for (let k = 12; k >= 0; k--) ctx.lineTo(x - r * 1.5 + (k * r * 3) / 12, yb + r * 0.32 + (k % 2 ? -z : z));
    ctx.closePath(); ctx.fill();
  }
  // Checkerboard.
  if (pattern === 'checker') {
    const s = r * 0.32;
    for (let yy = y - r * 1.1, j = 0; yy < y + r * 1.4; yy += s, j++) for (let xx = x - r * 1.5, i = 0; xx < x + r * 1.5; xx += s, i++) if ((i + j) % 2) { ctx.fillStyle = cols[1 + ((i + j) >> 1) % (cols.length - 1)]; ctx.fillRect(xx, yy, s + 0.5, s + 0.5); }
  }
  // Sphere shading: a highlight at the top left, darkening towards the edges.
  ctx.fillStyle = radG(ctx, x - r * 0.4, y - r * 0.5, r * 0.05, r * 1.7, [[0, 'rgba(255,255,255,0.35)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.38)']]);
  ctx.fillRect(x - r * 1.5, y - r * 1.1, r * 3, r * 2.6);
  ctx.restore();
  // Ropes from the envelope's mouth to the basket, then the basket.
  const by = y + r * 1.3, bw = r * 0.34, bh = r * 0.28, basketY = by + r * 0.4;
  ctx.strokeStyle = 'rgba(55,40,30,0.85)'; ctx.lineWidth = Math.max(0.5, r * 0.022);
  ctx.beginPath();
  for (const s of [-1, -0.35, 0.35, 1]) { ctx.moveTo(x + s * r * 0.26, by); ctx.lineTo(x + s * bw * 0.45, basketY); }
  ctx.stroke();
  ctx.fillStyle = '#7a5230'; ctx.fillRect(x - bw / 2, basketY, bw, bh);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - bw / 2, basketY + bh * 0.4, bw, bh * 0.18);
  // 30 % of balloons are firing their burner.
  if (rng.chance(0.3)) glowAt(ctx, x, by + r * 0.12, r * 0.35, '#ffb347', 0.75);
  ctx.restore();
}
// Balloon festival: sky, sun, clouds, misty hills, a patchwork of fields, then balloons of many sizes
// spread out so they do not overlap, drawn far (small) to near (large).
function genBalloons(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9));
  skyFill(ctx, w, h, v.sky, h * 0.8);
  if (v.sun) { glowAt(ctx, w * v.sun[0], h * v.sun[1], u * 40, '#fff1c8', 0.75); disc(ctx, w * v.sun[0], h * v.sun[1], u * 4.5, '#fff8e6'); }
  puffClouds(ctx, rng, w, h, u, v.clouds ?? 4, 'rgba(255,255,255,0.55)', 0.4);
  const step = Math.max(1, w / 700);
  let last = null;
  // Hills far to near; 'last' keeps the nearest ridge so the fields and trees can follow its line.
  v.hills.forEach((col, k) => {
    const t = k / (v.hills.length - 1);
    last = ridgeYs(N, w, h * lerp(0.62, 0.84, t), h * lerp(0.16, 0.08, t), lerp(2.2, 1.4, t), k, step);
    fillYs(ctx, last, h, linG(ctx, 0, h * 0.5, 0, h, [col, shade(col, -0.2)]));
    if (v.mist) { ctx.fillStyle = linG(ctx, 0, h * lerp(0.55, 0.8, t), 0, h * lerp(0.7, 0.92, t), ['rgba(255,255,255,0)', `rgba(255,255,255,${v.mist * (1 - t)})`, 'rgba(255,255,255,0)']); ctx.fillRect(0, h * lerp(0.55, 0.8, t), w, h * 0.18); }
  });
  // Patchwork fields: seven rows of random-width strips below the nearest hill.
  const fy = h * 0.86;
  for (let row = 0; row < 7; row++) {
    const y0 = fy + row * (h - fy) / 7, y1 = y0 + (h - fy) / 7 + 1;
    let x = -rng.range(0, 20) * u;
    while (x < w) { const fw = u * rng.range(8, 22) * (1 + row * 0.15); ctx.fillStyle = shade(rng.pick(v.fields), rng.range(-0.08, 0.08)); ctx.fillRect(x, Math.max(y0, yOn(last, x)), fw + 1, y1 - y0); x += fw; }
  }
  // Trees dotted along the fields.
  for (let i = 0; i < 70; i++) { const x = rng.range(0, w), y = Math.max(yOn(last, x), fy + rng.range(-0.02, 0.1) * h), r = u * rng.range(0.6, 1.5); disc(ctx, x, y, r, shade(v.hills[v.hills.length - 1], -0.3)); }
  // Place balloons by trial: a random size (squared, so small balloons are more common) and position,
  // rejected if it would overlap one already placed (up to six tries per balloon).
  const placed = [], n = v.count;
  for (let i = 0; i < n * 6 && placed.length < n; i++) {
    const d = rng.next(), r = u * lerp(2.2, 10, d * d), x = rng.range(0.06, 0.94) * w, y = h * lerp(0.1, 0.62, rng.next()) - r * 0.4;
    if (placed.some(p => Math.hypot(p.x - x, p.y - y) < (p.r + r) * 1.25)) continue;
    placed.push({ x, y, r });
  }
  // Smallest (farthest) first, so nearer balloons overlap them.
  placed.sort((a, b) => a.r - b.r);
  for (const p of placed) {
    const cols = [rng.pick(v.balloons)], k = rng.int(1, 3);
    for (let i = 0; i < k; i++) cols.push(rng.pick(v.balloons));
    drawBalloon(ctx, p.x, p.y, p.r, cols, rng.pick(['stripes', 'stripes', 'band', 'chevron', 'checker', 'top', 'solid']), rng);
  }
}

/* 12 ─ Lighthouses */
// Lighthouse on a cliff: sky (day or night), distant land, sea with wave strokes, a cliff with cracks
// and a grassy or snowy top, surf, the keeper's house, the striped tower and its lantern, gulls, and
// optional fog or snow.
function genLighthouse(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9)), hz = h * v.horizon, night = !!v.night;
  skyFill(ctx, w, h, v.sky, hz);
  if (v.stars) drawStars(ctx, rng, w, hz * 0.8, v.stars, u);
  if (v.sun) { glowAt(ctx, w * v.sun[0], h * v.sun[1], u * 45, v.sunGlow || '#ffd8a0', 0.7); disc(ctx, w * v.sun[0], h * v.sun[1], u * 5, v.disc || '#fff2d0'); }
  puffClouds(ctx, rng, w, h, u, v.clouds ?? 3, v.cloudColor || 'rgba(255,255,255,0.5)', 0.4);
  // Distant land on the horizon, then the sea.
  const fy = ridgeYs(N, w, hz, h * 0.04, 3, 2, Math.max(1, w / 600));
  fillYs(ctx, fy, hz + 1, v.far);
  ctx.fillStyle = linG(ctx, 0, hz, 0, h, v.sea); ctx.fillRect(0, hz, w, h - hz);
  seaStrokes(ctx, rng, w, hz, h, u, v.waveLight || 'rgba(255,255,255,0.28)', v.waveDark || 'rgba(0,20,40,0.25)', 1.2);
  // The cliff, on the left or the right: a noisy top that falls away steeply near its outer edge.
  const left = v.side === 'left', cx0 = left ? 0 : w, edge = w * rng.range(0.42, 0.55);
  const topY = h * v.cliff, step = Math.max(1, w / 500), pts = [];
  for (let x = 0; x <= edge; x += step) {
    const t = x / edge, fall = smooth(0.78, 1, t);
    pts.push([left ? x : w - x, topY + h * 0.03 * N.fbm(t * 4, 1.2, 4) + fall * (h - topY) * 0.9]);
  }
  ctx.beginPath(); ctx.moveTo(cx0, h);
  for (const p of pts) ctx.lineTo(p[0], p[1]);
  ctx.lineTo(left ? edge + u * 4 : w - edge - u * 4, h); ctx.closePath();
  ctx.fillStyle = linG(ctx, 0, topY, 0, h, [v.rock, shade(v.rock, -0.35)]); ctx.fill();
  ctx.save(); ctx.clip();
  // Cracks in the rock (drawn while clipped to the cliff).
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = Math.max(0.6, u * 0.25);
  for (let i = 0; i < 40; i++) { const x = rng.range(0, edge) * (left ? 1 : -1) + cx0, y = rng.range(topY + u * 3, h); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rng.range(-1, 1) * u * 6, y + u * rng.range(2, 8)); ctx.stroke(); }
  // grass (or snow) only on the flat top, not running down the cliff face
  const topPts = pts.filter((p, i) => (i * step) / edge < 0.8);
  ctx.fillStyle = v.grass;
  ctx.beginPath(); ctx.moveTo(topPts[0][0], topPts[0][1] - u * 1.4);
  for (const p of topPts) ctx.lineTo(p[0], p[1] - u * 1.2);
  for (let i = topPts.length - 1; i >= 0; i--) ctx.lineTo(topPts[i][0], topPts[i][1] + u * 1.6 * (1 - smooth(0.7, 0.8, (i * step) / edge)));
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Surf: white arcs at the foot of the cliff.
  for (let i = 0; i < 60; i++) {
    const t = rng.range(0.7, 1.05), x = left ? edge * t : w - edge * t, y = h * rng.range(0.82, 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.6, u * 0.3);
    ctx.beginPath(); ctx.arc(x, y, u * rng.range(0.6, 2), Math.PI, TAU); ctx.stroke();
  }
  // The tower stands 42 % of the way along the cliff top, on the cliff line.
  const lx = left ? edge * 0.42 : w - edge * 0.42, base = yOn(pts.map(p => p).sort((a, b) => a[0] - b[0]), lx) - u * 0.5;
  const th = h * v.tower, bw = u * 8, tw = u * 5.4;
  // At night: two light beams from the lantern.
  if (night) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const ly = base - th - u * 3.5;
    for (const dir of [-1, 1]) {
      const g = ctx.createLinearGradient(lx, ly, lx + dir * w * 0.6, ly);
      g.addColorStop(0, 'rgba(255,240,180,0.55)'); g.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + dir * w * 0.65, ly - h * 0.12 * (dir > 0 ? 1 : 0.6)); ctx.lineTo(lx + dir * w * 0.65, ly + h * 0.06); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // The keeper's house beside the tower (windows lit at night).
  ctx.fillStyle = v.house || '#efe7da';
  const hx = lx + (left ? u * 5 : -u * 13);
  ctx.fillRect(hx, base - u * 6, u * 8, u * 6);
  ctx.fillStyle = v.roof || '#7a2e22'; ctx.beginPath(); ctx.moveTo(hx - u, base - u * 6); ctx.lineTo(hx + u * 4, base - u * 9.5); ctx.lineTo(hx + u * 9, base - u * 6); ctx.fill();
  ctx.fillStyle = night ? '#ffd27a' : 'rgba(40,50,60,0.75)'; ctx.fillRect(hx + u * 1.5, base - u * 4.2, u * 1.6, u * 1.8); ctx.fillRect(hx + u * 5, base - u * 4.2, u * 1.6, u * 1.8);
  // The tower: a tapering outline, clipped, painted with bands (or a spiral) and shaded.
  ctx.save();
  ctx.beginPath(); ctx.moveTo(lx - bw / 2, base); ctx.lineTo(lx - tw / 2, base - th); ctx.lineTo(lx + tw / 2, base - th); ctx.lineTo(lx + bw / 2, base); ctx.closePath();
  ctx.fillStyle = v.tower1 || '#f4f1ea'; ctx.fill(); ctx.clip();
  ctx.fillStyle = v.tower2 || '#c0392b';
  const bands = v.bands || 4;
  for (let i = 0; i < bands; i++) {
    const y0 = base - th * ((i * 2 + 1) / (bands * 2)), hh = th / (bands * 2);
    if (v.spiral) { ctx.beginPath(); ctx.moveTo(lx - bw, y0 + hh); ctx.lineTo(lx + bw, y0 - hh * 0.6); ctx.lineTo(lx + bw, y0 - hh * 1.6); ctx.lineTo(lx - bw, y0); ctx.fill(); }
    else ctx.fillRect(lx - bw, y0 - hh, bw * 2, hh);
  }
  ctx.fillStyle = linG(ctx, lx - bw / 2, 0, lx + bw / 2, 0, ['rgba(255,255,255,0.18)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.3)']); ctx.fillRect(lx - bw, base - th, bw * 2, th);
  ctx.restore();
  // Gallery with railings, the lantern room (glowing at night), the domed cap and its vent.
  const gy = base - th;
  ctx.fillStyle = '#2b2b2b'; ctx.fillRect(lx - tw * 0.75, gy - u * 0.7, tw * 1.5, u * 0.9);
  ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = Math.max(0.5, u * 0.15);
  for (let i = 0; i <= 6; i++) { const x = lx - tw * 0.7 + (i * tw * 1.4) / 6; ctx.beginPath(); ctx.moveTo(x, gy - u * 0.7); ctx.lineTo(x, gy - u * 2); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(lx - tw * 0.72, gy - u * 2); ctx.lineTo(lx + tw * 0.72, gy - u * 2); ctx.stroke();
  ctx.fillStyle = night ? '#fff2b8' : '#bcd3dd'; ctx.fillRect(lx - tw * 0.38, gy - u * 4.6, tw * 0.76, u * 3.9);
  if (night) glowAt(ctx, lx, gy - u * 2.8, u * 14, '#fff0a8', 0.8);
  ctx.strokeStyle = '#2b2b2b'; ctx.strokeRect(lx - tw * 0.38, gy - u * 4.6, tw * 0.76, u * 3.9);
  ctx.fillStyle = v.cap || '#222'; ctx.beginPath(); ctx.moveTo(lx - tw * 0.5, gy - u * 4.6); ctx.quadraticCurveTo(lx, gy - u * 8, lx + tw * 0.5, gy - u * 4.6); ctx.fill();
  ctx.fillRect(lx - u * 0.2, gy - u * 8.6, u * 0.4, u * 1.6);
  // Gulls: two little arcs each.
  ctx.strokeStyle = night ? 'rgba(230,230,240,0.6)' : 'rgba(40,40,45,0.8)'; ctx.lineWidth = Math.max(0.6, u * 0.22);
  for (let i = 0; i < (v.gulls ?? 5); i++) { const x = rng.range(0.1, 0.9) * w, y = rng.range(0.1, 0.45) * h, s = u * rng.range(1, 2.2); ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s / 2, y - s * 0.6, x, y); ctx.quadraticCurveTo(x + s / 2, y - s * 0.6, x + s, y); ctx.stroke(); }
  // Fog over everything, or snow.
  if (v.fog) { ctx.fillStyle = linG(ctx, 0, h * 0.2, 0, h, ['rgba(235,238,240,0)', `rgba(235,238,240,${v.fog})`, `rgba(235,238,240,${v.fog * 0.6})`]); ctx.fillRect(0, 0, w, h); }
  if (v.snow) snowfall(ctx, rng, w, h, u, v.snow);
}

/* 13 ─ Koi pond */
// Trace a koi: a curved spine of 15 points (bending more towards the tail) and a smooth outline round
// it. Builds the path on ctx and returns the spine as [x, y, angle] points for fins, spots and eyes.
function koiBody(ctx, x, y, ang, L, bend) {
  const n = 14, pts = [];
  let a = ang, px = x, py = y;
  for (let i = 0; i <= n; i++) { pts.push([px, py, a]); a += (bend / n) * (0.4 + (i / n) * 1.2); px -= Math.cos(a) * (L / n); py -= Math.sin(a) * (L / n); }
  // Half-width of the body along the spine: zero at the nose, widest about a third of the way down,
  // tapering to the tail.
  const wid = t => L * 0.125 * Math.pow(Math.sin(Math.PI * clamp(t * 0.95 + 0.06, 0, 1)), 0.7) * (1 - 0.35 * t);
  const left = [], right = [];
  pts.forEach(([px2, py2, a2], i) => { const t = i / n, wd = wid(t); left.push([px2 + Math.cos(a2 + Math.PI / 2) * wd, py2 + Math.sin(a2 + Math.PI / 2) * wd]); right.push([px2 - Math.cos(a2 + Math.PI / 2) * wd, py2 - Math.sin(a2 + Math.PI / 2) * wd]); });
  // Outline = down one side of the spine and back up the other, smoothed with quadratic curves
  // through the midpoints.
  const ring = [...left, ...right.reverse()];
  ctx.beginPath(); ctx.moveTo((ring[0][0] + ring[ring.length - 1][0]) / 2, (ring[0][1] + ring[ring.length - 1][1]) / 2);
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  ctx.closePath();
  return pts;
}
// One koi: a shadow, translucent tail and fins, the body in its variety's base colour with spots
// (clipped to the body), a sheen and two eyes.
function drawKoi(ctx, x, y, ang, L, bend, kind, rng) {
  const tail = () => { const pts = koiBodyPts; const [tx, ty, ta] = pts[pts.length - 1]; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(tx - Math.cos(ta + s * 0.5) * L * 0.1, ty - Math.sin(ta + s * 0.5) * L * 0.1, L * 0.14, L * 0.06, ta + s * 0.5, 0, TAU); ctx.fill(); } };
  ctx.save(); ctx.translate(L * 0.05, L * 0.07); ctx.fillStyle = 'rgba(0,10,15,0.3)'; koiBody(ctx, x, y, ang, L, bend); ctx.fill(); ctx.restore();
  let koiBodyPts = koiBody(ctx, x, y, ang, L, bend);
  ctx.fillStyle = 'rgba(255,240,230,0.45)'; tail();
  const [fx, fy, fa] = koiBodyPts[3];
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + Math.cos(fa + s * Math.PI / 2) * L * 0.12, fy + Math.sin(fa + s * Math.PI / 2) * L * 0.12, L * 0.09, L * 0.035, fa + s * 0.9, 0, TAU); ctx.fill(); }
  koiBodyPts = koiBody(ctx, x, y, ang, L, bend);
  ctx.fillStyle = kind.base; ctx.fill();
  ctx.save(); ctx.clip();
  for (const [col, count, sz] of kind.spots) for (let i = 0; i < count; i++) { const p = koiBodyPts[rng.int(1, 11)]; disc(ctx, p[0] + rng.range(-1, 1) * L * 0.06, p[1] + rng.range(-1, 1) * L * 0.06, L * sz * rng.range(0.7, 1.3), col); }
  ctx.fillStyle = linG(ctx, x - L * 0.1, y - L * 0.1, x + L * 0.1, y + L * 0.1, ['rgba(255,255,255,0.25)', 'rgba(0,0,0,0.12)']); ctx.fillRect(x - L * 1.5, y - L * 1.5, L * 3, L * 3);
  ctx.restore();
  const [hx, hy, ha] = koiBodyPts[1];
  for (const s of [-1, 1]) disc(ctx, hx + Math.cos(ha + s * Math.PI / 2) * L * 0.055, hy + Math.sin(ha + s * Math.PI / 2) * L * 0.055, L * 0.012, '#111');
}
// Koi varieties: base colour, and spots as [colour, count, size as a fraction of the fish's length].
const KOI = {
  kohaku: { base: '#fbf7f2', spots: [['#e0462d', 4, 0.09]] },
  showa: { base: '#1b1b1b', spots: [['#e0462d', 3, 0.08], ['#fbf7f2', 3, 0.06]] },
  sanke: { base: '#fbf7f2', spots: [['#e0462d', 3, 0.08], ['#1b1b1b', 4, 0.035]] },
  ogon: { base: '#f2b632', spots: [['#ffd76a', 3, 0.07]] },
  orange: { base: '#f27a1e', spots: [['#ffb15c', 2, 0.06]] },
  platinum: { base: '#e8eef2', spots: [['#cfd9e0', 2, 0.07]] },
};
// Koi pond: noise-shaded water with caustic glints, pebbles round the edge, half the fish under the
// lily pads and half above them, floating leaves, ripples and an optional night tint.
function genKoi(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9));
  const sc = Math.min(1, 520 / Math.max(w, h)), W2 = Math.max(8, Math.round(w * sc)), H2 = Math.max(8, Math.round(h * sc)), m = Math.max(W2, H2);
  const t = makeCanvas(W2, H2), tg = t.getContext('2d'), img = tg.createImageData(W2, H2), d = img.data;
  // Water at 520 px at most: a colour ramp over fractal noise, brightened where |sin(noise × 9)| is close
  // to 1 (thin wandering caustic lines).
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const X = x / m, Y = y / m, n = 0.5 + 0.5 * N.fbm(X * 3, Y * 3, 5), c = Math.abs(Math.sin(N.fbm(X * 6, Y * 6, 3) * 9));
    const col = ramp(v.water, n), k = 1 + (c > 0.92 ? (c - 0.92) * 3 : 0);
    const o = (y * W2 + x) * 4; d[o] = col[0] * k; d[o + 1] = col[1] * k; d[o + 2] = col[2] * k; d[o + 3] = 255;
  }
  tg.putImageData(img, 0, 0);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(t, 0, 0, w, h);
  // Pebbles along the four edges.
  if (v.pebbles) for (let i = 0; i < 260; i++) { const edge = rng.pick([0, 1, 2, 3]), r = u * rng.range(1, 3); const x = edge === 0 ? rng.range(0, u * 6) : edge === 1 ? w - rng.range(0, u * 6) : rng.range(0, w), y = edge === 2 ? rng.range(0, u * 6) : edge === 3 ? h - rng.range(0, u * 6) : rng.range(0, h); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.75, rng.range(0, 3), 0, TAU); ctx.fillStyle = shade(rng.pick(['#9a9187', '#b5aca1', '#6f6862', '#cfc6ba']), rng.range(-0.1, 0.1)); ctx.fill(); }
  // Fish: odd ones now (under the pads), even ones after the pads (on top of them).
  const fish = [];
  for (let i = 0; i < v.fish; i++) fish.push({ x: rng.range(0.1, 0.9) * w, y: rng.range(0.1, 0.9) * h, a: rng.range(0, TAU), L: u * rng.range(13, 24), b: rng.range(-1.1, 1.1), k: KOI[rng.pick(v.koi)] });
  for (const f of fish.filter((_, i) => i % 2)) drawKoi(ctx, f.x, f.y, f.a, f.L, f.b, f.k, rng);
  // Lily pads: a disc with a notch, a shadow, veins, and sometimes a flower.
  for (let i = 0; i < v.pads; i++) {
    const x = rng.range(-0.05, 1.05) * w, y = rng.range(-0.05, 1.05) * h, r = u * rng.range(4, 9), a = rng.range(0, TAU);
    ctx.fillStyle = 'rgba(0,20,15,0.25)'; ctx.beginPath(); ctx.arc(x + r * 0.12, y + r * 0.16, r, a + 0.25, a + TAU - 0.25); ctx.lineTo(x + r * 0.12, y + r * 0.16); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, a + 0.25, a + TAU - 0.25); ctx.lineTo(x, y); ctx.closePath();
    ctx.fillStyle = radG(ctx, x - r * 0.3, y - r * 0.3, r * 0.1, r * 1.2, [shade(v.pad, 0.25), v.pad, shade(v.pad, -0.25)]); ctx.fill();
    ctx.strokeStyle = shade(v.pad, -0.3); ctx.lineWidth = Math.max(0.5, r * 0.03);
    for (let k = 0; k < 9; k++) { const aa = a + 0.4 + (k * (TAU - 0.8)) / 8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(aa) * r * 0.9, y + Math.sin(aa) * r * 0.9); ctx.stroke(); }
    if (rng.chance(v.flowers)) {
      const fx = x + rng.range(-0.3, 0.3) * r, fy = y + rng.range(-0.3, 0.3) * r, fr = r * 0.45;
      for (let k = 0; k < 10; k++) { const aa = (k * TAU) / 10 + rng.range(0, 0.3); ctx.beginPath(); ctx.ellipse(fx + Math.cos(aa) * fr * 0.5, fy + Math.sin(aa) * fr * 0.5, fr * 0.55, fr * 0.24, aa, 0, TAU); ctx.fillStyle = shade(v.flower, rng.range(-0.1, 0.2)); ctx.fill(); }
      disc(ctx, fx, fy, fr * 0.25, '#f6d55c');
    }
  }
  for (const f of fish.filter((_, i) => !(i % 2))) drawKoi(ctx, f.x, f.y, f.a, f.L, f.b, f.k, rng);
  // Floating leaves, ripples, and a moonlit tint at night.
  if (v.leaves) for (let i = 0; i < v.leaves; i++) { const x = rng.range(0, w), y = rng.range(0, h), r = u * rng.range(0.8, 1.8); ctx.save(); ctx.translate(x, y); ctx.rotate(rng.range(0, TAU)); ctx.fillStyle = rng.pick(v.leafCols || ['#d1495b', '#edae49', '#c1440e', '#f4a259']); ctx.beginPath(); ctx.ellipse(0, 0, r * 1.4, r * 0.7, 0, 0, TAU); ctx.fill(); ctx.restore(); }
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = Math.max(0.5, u * 0.15);
  for (let i = 0; i < 10; i++) { const x = rng.range(0, w), y = rng.range(0, h); for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(x, y, u * k * 2.2, 0, TAU); ctx.stroke(); } }
  if (v.night) { ctx.fillStyle = 'rgba(5,10,30,0.45)'; ctx.fillRect(0, 0, w, h); glowAt(ctx, w * 0.7, h * 0.3, u * 30, '#dfe8ff', 0.35); }
}

/* 14 ─ Autumn woods */
// A tree crown: nine overlapping discs, then forty small leaf dots, in the variant's leaf colours.
function canopy(ctx, x, y, r, pal, rng, u) {
  for (let i = 0; i < 9; i++) disc(ctx, x + rng.range(-1, 1) * r * 0.55, y + rng.range(-0.8, 0.5) * r * 0.5, r * rng.range(0.42, 0.62), shade(rng.pick(pal), rng.range(-0.15, 0.05)));
  for (let i = 0; i < 40; i++) { const a = rng.range(0, TAU), q = Math.sqrt(rng.next()) * r * 0.9; disc(ctx, x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8, u * rng.range(0.3, 0.8), shade(rng.pick(pal), rng.range(-0.2, 0.25))); }
}
// Autumn woods: sky, a distant tree line, ground, an optional winding path, trees sorted far to near
// (birch or plain trunks with leafy crowns), sun rays, fallen leaves, and optional mist, frost or rain.
function genWoods(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9)), gy = h * v.ground;
  skyFill(ctx, w, h, v.sky, gy);
  const back = ridgeYs(N, w, gy - h * 0.05, h * 0.18, 4, 1, Math.max(1, w / 500));
  fillYs(ctx, back, gy + 2, v.far);
  for (let i = 0; i < 70; i++) { const x = rng.range(0, w); disc(ctx, x, yOn(back, x) + u * 2, u * rng.range(2, 5), shade(v.far, rng.range(-0.08, 0.1))); }
  ctx.fillStyle = linG(ctx, 0, gy, 0, h, v.groundCols); ctx.fillRect(0, gy, w, h - gy);
  if (v.path) {
    ctx.fillStyle = linG(ctx, 0, gy, 0, h, [shade(v.path, -0.1), v.path]);
    ctx.beginPath(); ctx.moveTo(w * 0.47, gy); ctx.lineTo(w * 0.53, gy); ctx.bezierCurveTo(w * 0.6, gy + (h - gy) * 0.4, w * 0.75, h * 0.9, w * 0.82, h); ctx.lineTo(w * 0.22, h); ctx.bezierCurveTo(w * 0.32, h * 0.9, w * 0.42, gy + (h - gy) * 0.4, w * 0.47, gy); ctx.fill();
  }
  const trees = [];
  // Trees at random positions and depths; d = 0 is far (small, high up), d = 1 is near (big, low down).
  for (let i = 0; i < v.trees; i++) trees.push({ x: rng.range(-0.05, 1.05) * w, d: rng.next() });
  trees.sort((a, b) => a.d - b.d);
  for (const t of trees) {
    const s = 0.45 + t.d * 0.9, base = gy + (h - gy) * t.d * 0.55, tw = u * 1.6 * s, th = h * 0.42 * s;
    // Keep the path clear of trees.
    if (v.path && Math.abs(t.x - w * 0.52) < w * 0.12 * (0.4 + t.d)) continue;
    ctx.fillStyle = v.birch ? '#ece8df' : shade(v.trunk, -0.15 * (1 - t.d));
    ctx.beginPath(); ctx.moveTo(t.x - tw, base); ctx.lineTo(t.x - tw * 0.55, base - th); ctx.lineTo(t.x + tw * 0.55, base - th); ctx.lineTo(t.x + tw, base); ctx.fill();
    if (v.birch) { ctx.fillStyle = '#2b2b2b'; for (let k = 0; k < 7; k++) ctx.fillRect(t.x - tw * 0.8 + rng.range(0, tw * 0.6), base - rng.range(0, th), tw * rng.range(0.4, 1), u * 0.25 * s); }
    canopy(ctx, t.x, base - th * 1.05, u * 9 * s, v.leaves, rng, u * s);
  }
  // Sun rays: translucent slanting beams added with the 'lighter' blend.
  if (v.rays) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { const x = rng.range(0.2, 1) * w, g = ctx.createLinearGradient(x, 0, x - w * 0.3, h); g.addColorStop(0, 'rgba(255,230,170,0.18)'); g.addColorStop(1, 'rgba(255,230,170,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + u * 6, 0); ctx.lineTo(x - w * 0.3 + u * 14, h); ctx.lineTo(x - w * 0.3, h); ctx.fill(); }
    ctx.restore();
  }
  // Fallen leaves, bigger towards the bottom (nearer).
  const leafN = Math.floor(((w * (h - gy)) / (u * u)) * 0.3 * v.fallen);
  for (let i = 0; i < leafN; i++) { const y = gy + (h - gy) * Math.pow(rng.next(), 0.6), s = (y - gy) / (h - gy), r = u * (0.25 + 1.1 * s); ctx.save(); ctx.translate(rng.range(0, w), y); ctx.rotate(rng.range(0, TAU)); ctx.fillStyle = shade(rng.pick(v.leaves), rng.range(-0.2, 0.15)); ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r * 0.65, 0, 0, TAU); ctx.fill(); ctx.restore(); }
  // Weather and atmosphere.
  if (v.mist) { ctx.fillStyle = linG(ctx, 0, gy - h * 0.25, 0, gy + h * 0.1, ['rgba(255,255,255,0)', `rgba(240,240,236,${v.mist})`, 'rgba(255,255,255,0)']); ctx.fillRect(0, gy - h * 0.25, w, h * 0.35); }
  if (v.frost) { for (let i = 0; i < 1600; i++) disc(ctx, rng.range(0, w), rng.range(gy, h), u * rng.range(0.1, 0.3), 'rgba(240,248,255,0.7)'); }
  if (v.rain) { ctx.strokeStyle = 'rgba(220,230,240,0.25)'; ctx.lineWidth = Math.max(0.6, u * 0.15); ctx.beginPath(); for (let i = 0, n = Math.floor(((w * h) / (u * u)) * 0.02); i < n; i++) { const x = rng.range(0, w), y = rng.range(0, h), l = u * rng.range(2, 5); ctx.moveTo(x, y); ctx.lineTo(x - l * 0.2, y + l); } ctx.stroke(); }
}

/* 15 ─ Coral reef */
// Branching coral: a line that splits into two smaller branches, recursively, 'depth' levels deep.
function branchCoral(ctx, x, y, len, ang, depth, wd, col) {
  if (depth <= 0 || len < 1) return;
  const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
  ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
  branchCoral(ctx, x2, y2, len * 0.74, ang - 0.42 - depth * 0.02, depth - 1, wd * 0.72, col);
  branchCoral(ctx, x2, y2, len * 0.7, ang + 0.38 + depth * 0.03, depth - 1, wd * 0.72, col);
}
// A small reef fish facing dir (+1 right, -1 left): tail, body, optional stripes, eye.
function reefFish(ctx, x, y, s, dir, col, stripe, rng) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(-s * 0.9, 0); ctx.lineTo(-s * 1.5, -s * 0.45); ctx.lineTo(-s * 1.5, s * 0.45); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.48, 0, 0, TAU); ctx.fill();
  if (stripe) { ctx.save(); ctx.clip(); ctx.fillStyle = stripe; for (const k of [-0.45, 0.15]) ctx.fillRect(s * k, -s, s * 0.2, s * 2); ctx.restore(); }
  disc(ctx, s * 0.55, -s * 0.08, s * 0.1, '#111');
  ctx.restore();
}
// Coral reef: water with light rays, a distant reef, a sandy floor with ripples, kelp, five kinds of
// coral (branch, brain, fan, tube, anemone) sorted far to near, schools of fish, an optional turtle,
// bubbles, and glowing jellyfish at night.
function genReef(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9)), fy = h * 0.8;
  skyFill(ctx, w, h, v.water);
  // Light rays from the surface.
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) { const x = rng.range(-0.1, 1) * w, g = ctx.createLinearGradient(x, 0, x + w * 0.1, h * 0.8); g.addColorStop(0, `rgba(200,240,255,${v.rays})`); g.addColorStop(1, 'rgba(200,240,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + u * rng.range(4, 9), 0); ctx.lineTo(x + w * 0.16, h * 0.85); ctx.lineTo(x + w * 0.08, h * 0.85); ctx.fill(); }
  ctx.restore();
  // The distant reef, then the sandy floor and its ripple lines.
  const back = ridgeYs(N, w, fy - h * 0.08, h * 0.16, 3, 3, Math.max(1, w / 500));
  fillYs(ctx, back, h, v.backReef);
  ctx.fillStyle = linG(ctx, 0, fy, 0, h, v.sand); ctx.beginPath(); ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += w / 60) ctx.lineTo(x, fy + h * 0.03 * N.n2(x / w * 4, 2));
  ctx.lineTo(w, h); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = Math.max(0.5, u * 0.2);
  for (let i = 0; i < 30; i++) { const y = rng.range(fy, h); ctx.beginPath(); for (let x = 0; x <= w; x += w / 40) ctx.lineTo(x, y + Math.sin(x / (u * 4) + i) * u * 0.6); ctx.stroke(); }
  // Kelp: a swaying stalk with leaves on alternate sides.
  if (v.kelp) for (let i = 0; i < v.kelp; i++) {
    const x0 = rng.range(-0.02, 1.02) * w, y0 = fy + rng.range(0, 0.12) * h, top = h * rng.range(0.05, 0.4), ph = rng.range(0, TAU), col = shade(v.kelpCol || '#4f7f3a', rng.range(-0.15, 0.12)), wd = u * rng.range(0.6, 1.2);
    ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.lineCap = 'round';
    ctx.beginPath(); const pts = [];
    for (let k = 0; k <= 24; k++) { const t = k / 24, y = lerp(y0, top, t), x = x0 + Math.sin(t * 5 + ph) * u * 2.5 * t; pts.push([x, y]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.fillStyle = col;
    for (let k = 2; k < pts.length; k += 2) { const [x, y] = pts[k], s = k % 4 ? 1 : -1; ctx.beginPath(); ctx.ellipse(x + s * u * 1.4, y, u * 1.8, u * 0.6, s * 0.5, 0, TAU); ctx.fill(); }
  }
  // Corals at random positions and depths, far ones first. At night they glow ('lighter' blend).
  const items = [];
  for (let i = 0; i < v.coral; i++) items.push({ x: rng.range(-0.05, 1.05) * w, d: rng.next(), t: rng.pick(['branch', 'brain', 'fan', 'tube', 'anemone']) });
  items.sort((a, b) => a.d - b.d);
  ctx.save(); if (v.night) ctx.globalCompositeOperation = 'lighter';
  for (const c of items) {
    const s = 0.5 + c.d * 0.9, y = fy - h * 0.04 + c.d * h * 0.2, col = rng.pick(v.corals);
    if (c.t === 'branch') branchCoral(ctx, c.x, y, u * 7 * s, -Math.PI / 2 + rng.range(-0.3, 0.3), 5, u * 1.3 * s, col);
    else if (c.t === 'brain') { const r = u * 6 * s; ctx.beginPath(); ctx.ellipse(c.x, y, r, r * 0.7, 0, Math.PI, TAU); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = shade(col, -0.25); ctx.lineWidth = Math.max(0.5, u * 0.25 * s); for (let k = 1; k < 5; k++) { ctx.beginPath(); for (let a = Math.PI; a <= TAU; a += 0.15) ctx.lineTo(c.x + Math.cos(a) * r * k / 5 + Math.sin(a * 9) * u * 0.3, y + Math.sin(a) * r * 0.7 * k / 5); ctx.stroke(); } }
    else if (c.t === 'fan') { ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.5, u * 0.3 * s); const r = u * 9 * s; for (let k = 0; k < 13; k++) { const a = -Math.PI * 0.9 + (k / 12) * Math.PI * 0.8; ctx.beginPath(); ctx.moveTo(c.x, y); ctx.quadraticCurveTo(c.x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.6, c.x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke(); } for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.arc(c.x, y, (r * k) / 5, -Math.PI * 0.9, -Math.PI * 0.1); ctx.stroke(); } }
    else if (c.t === 'tube') { for (let k = 0; k < 5; k++) { const tx = c.x + (k - 2) * u * 1.6 * s, th = u * rng.range(4, 9) * s; ctx.fillStyle = shade(col, rng.range(-0.15, 0.1)); ctx.fillRect(tx - u * 0.7 * s, y - th, u * 1.4 * s, th); disc(ctx, tx, y - th, u * 0.7 * s, shade(col, -0.35)); } }
    else { ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.5, u * 0.35 * s); for (let k = 0; k < 18; k++) { const a = -Math.PI / 2 + rng.range(-1.1, 1.1); ctx.beginPath(); ctx.moveTo(c.x, y); ctx.quadraticCurveTo(c.x + Math.cos(a) * u * 3 * s, y + Math.sin(a) * u * 3 * s + u, c.x + Math.cos(a) * u * 5 * s, y + Math.sin(a) * u * 6 * s); ctx.stroke(); } }
  }
  ctx.restore();
  // Schools of 4–14 fish, all swimming the same way.
  for (let k = 0; k < v.schools; k++) {
    const cx = rng.range(0.1, 0.9) * w, cy = rng.range(0.15, 0.7) * h, dir = rng.sign(), s = u * rng.range(1.2, 3), col = rng.pick(v.fish), stripe = rng.chance(0.35) ? '#ffffff' : null, n = rng.int(4, 14);
    for (let i = 0; i < n; i++) reefFish(ctx, cx + rng.range(-1, 1) * u * 14, cy + rng.range(-1, 1) * u * 7, s * rng.range(0.85, 1.15), dir, col, stripe, rng);
  }
  // Sea turtle: flippers, head, shell and shell plates.
  if (v.turtle) {
    const x = w * 0.62, y = h * 0.32, s = u * 9;
    ctx.fillStyle = '#5b7f4a';
    for (const [dx, dy, a] of [[-0.8, -0.6, -0.6], [0.8, -0.6, 0.6], [-0.7, 0.6, 0.5], [0.7, 0.6, -0.5]]) { ctx.beginPath(); ctx.ellipse(x + dx * s, y + dy * s, s * 0.5, s * 0.18, a, 0, TAU); ctx.fill(); }
    disc(ctx, x + s * 1.05, y, s * 0.28, '#6b8f55');
    ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.75, 0, 0, TAU); ctx.fillStyle = '#7a5a2f'; ctx.fill();
    ctx.strokeStyle = '#4a3418'; ctx.lineWidth = u * 0.3; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(x + (i % 3 - 1) * s * 0.5, y + (i < 3 ? -0.3 : 0.3) * s, s * 0.25, s * 0.22, 0, 0, TAU); ctx.stroke(); }
  }
  // Bubbles, then jellyfish.
  for (let i = 0; i < 40; i++) { const x = rng.range(0, w), y = rng.range(0, h * 0.85), r = u * rng.range(0.3, 1.2); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(0.5, u * 0.12); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); disc(ctx, x - r * 0.3, y - r * 0.3, r * 0.25, 'rgba(255,255,255,0.6)'); }
  if (v.jelly) for (let i = 0; i < v.jelly; i++) { const x = rng.range(0.1, 0.9) * w, y = rng.range(0.1, 0.55) * h, r = u * rng.range(2.5, 5); ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowAt(ctx, x, y, r * 2.2, '#c77dff', 0.35); ctx.fillStyle = 'rgba(220,180,255,0.45)'; ctx.beginPath(); ctx.arc(x, y, r, Math.PI, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(220,190,255,0.4)'; ctx.lineWidth = u * 0.15; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(x - r + (k * 2 * r) / 5, y); ctx.bezierCurveTo(x - r + (k * 2 * r) / 5 + u, y + r, x - r + (k * 2 * r) / 5 - u, y + r * 2, x - r + (k * 2 * r) / 5, y + r * 2.8); ctx.stroke(); } ctx.restore(); }
}

/* 16 ─ Hillside village */
// Hillside village by the sea: sky, sun, clouds, sea, a hill, rows of houses climbing it (walls, tiled
// roofs, domes or flat tops, windows lit at dusk, shutters, doors, flowers), cypresses, boats, optional rain.
function genVillage(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9)), dusk = !!v.dusk;
  skyFill(ctx, w, h, v.sky, h * 0.6);
  if (v.sun) { glowAt(ctx, w * v.sun[0], h * v.sun[1], u * 40, '#ffe2b0', 0.6); disc(ctx, w * v.sun[0], h * v.sun[1], u * 4.5, '#fff4dc'); }
  puffClouds(ctx, rng, w, h, u, v.clouds ?? 3, dusk ? 'rgba(255,200,170,0.35)' : 'rgba(255,255,255,0.6)', 0.3);
  const seaY = h * v.sea;
  ctx.fillStyle = linG(ctx, 0, seaY, 0, h, v.seaCols); ctx.fillRect(0, seaY, w, h - seaY);
  seaStrokes(ctx, rng, w, seaY, h, u, 'rgba(255,255,255,0.25)', 'rgba(0,30,60,0.2)', 0.8);
  // The hill, optionally tilted by v.slope so the village climbs to one side.
  const hill = ridgeYs(N, w, h * 0.3, h * 0.12, 1.4, 4, Math.max(1, w / 500));
  for (const p of hill) p[1] += ((p[0] / w) * (v.slope || 0)) * h;
  fillYs(ctx, hill, seaY + h * 0.06, linG(ctx, 0, h * 0.2, 0, seaY, [v.hill, shade(v.hill, -0.2)]));
  // Rows of houses from the top of the hill down to the sea. Each slot on the hill holds a house or a
  // clump of bushes (and maybe a cypress); a slot off the hill holds nothing, or a cypress.
  const rowH = u * 6.2;
  for (let y = h * 0.24; y < seaY + h * 0.04; y += rowH * rng.range(0.85, 1)) {
    let x = -rng.range(0, 8) * u;
    while (x < w) {
      const hw = u * rng.range(5, 10), hh = u * rng.range(4.5, 7.5);
      const top = y + rowH - hh, onHill = top > yOn(hill, x + hw / 2) + u && y + rowH < seaY + h * 0.05;
      if (onHill && !rng.chance(v.density ?? 0.8)) {
        for (let k = 0; k < 5; k++) disc(ctx, x + rng.range(0.1, 0.9) * hw, y + rowH - rng.range(0.6, 2.8) * u, u * rng.range(1, 2.1), shade(v.hill, rng.range(-0.45, -0.2)));
        if (rng.chance(0.55)) { ctx.fillStyle = shade(v.hill, -0.55); ctx.beginPath(); ctx.ellipse(x + hw / 2, y + rowH - u * 4, u * 1.1, u * 4.4, 0, 0, TAU); ctx.fill(); }
      } else if (onHill) {
        const wall = rng.pick(v.walls);
        ctx.fillStyle = wall; ctx.fillRect(x, top, hw, hh + 1);
        ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + hw * 0.82, top, hw * 0.18, hh);
        const roof = rng.pick(v.roofs);
        if (roof === 'tile') { ctx.fillStyle = v.tile || '#b5532f'; ctx.beginPath(); ctx.moveTo(x - u * 0.6, top); ctx.lineTo(x + hw / 2, top - hh * 0.38); ctx.lineTo(x + hw + u * 0.6, top); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = Math.max(0.5, u * 0.12); for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x + (hw * k) / 4, top); ctx.lineTo(x + hw / 2, top - hh * 0.38); ctx.stroke(); } }
        else if (roof === 'dome') { ctx.fillStyle = v.dome || '#2f5aa8'; ctx.beginPath(); ctx.arc(x + hw / 2, top, hw * 0.32, Math.PI, TAU); ctx.fill(); disc(ctx, x + hw / 2, top - hw * 0.34, u * 0.35, '#f2f2f2'); }
        else { ctx.fillStyle = shade(wall, -0.12); ctx.fillRect(x - u * 0.2, top - u * 0.6, hw + u * 0.4, u * 0.7); }
        const nw = Math.max(1, Math.floor(hw / (u * 2.6)));
        for (let k = 0; k < nw; k++) {
          const wx = x + (hw * (k + 0.5)) / nw - u * 0.65, wy = top + hh * 0.25;
          ctx.fillStyle = dusk && rng.chance(0.6) ? '#ffd27a' : 'rgba(30,35,45,0.75)'; ctx.fillRect(wx, wy, u * 1.3, u * 1.7);
          if (v.shutters) { ctx.fillStyle = rng.pick(v.shutters); ctx.fillRect(wx - u * 0.6, wy, u * 0.55, u * 1.7); ctx.fillRect(wx + u * 1.35, wy, u * 0.55, u * 1.7); }
        }
        if (rng.chance(0.4)) { ctx.fillStyle = rng.pick(v.shutters || ['#3d5a80']); ctx.fillRect(x + hw * 0.4, top + hh - u * 2.6, u * 1.5, u * 2.6); }
        if (v.flowers && rng.chance(0.25)) for (let k = 0; k < 14; k++) disc(ctx, x + rng.range(0, hw), top + rng.range(0, hh * 0.5), u * rng.range(0.25, 0.6), rng.pick(v.flowers));
      } else if (rng.chance(0.2) && top > yOn(hill, x + hw / 2)) {
        ctx.fillStyle = '#2f4a2a'; ctx.beginPath(); ctx.ellipse(x + hw / 2, y + rowH - u * 4, u * 1.2, u * 4.5, 0, 0, TAU); ctx.fill();
      }
      x += hw + rng.range(-0.5, 0.8) * u;
    }
  }
  // Boats, bigger nearer the bottom.
  for (let i = 0; i < (v.boats ?? 8); i++) {
    const x = rng.range(0.05, 0.95) * w, y = rng.range(seaY + h * 0.06, h * 0.97), s = u * (1.5 + 2.5 * ((y - seaY) / (h - seaY)));
    ctx.fillStyle = rng.pick(['#f4f1ea', '#c0392b', '#2e86ab', '#f6c85f']);
    ctx.beginPath(); ctx.moveTo(x - s * 1.6, y); ctx.lineTo(x + s * 1.6, y); ctx.lineTo(x + s * 1.1, y + s * 0.7); ctx.lineTo(x - s * 1.1, y + s * 0.7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - s * 1.4, y + s * 0.9, s * 2.8, s * 0.15);
  }
  // Rain: streaks plus a grey wash.
  if (v.rain) { ctx.strokeStyle = 'rgba(210,220,235,0.3)'; ctx.lineWidth = Math.max(0.6, u * 0.15); ctx.beginPath(); for (let i = 0, n = Math.floor(((w * h) / (u * u)) * 0.025); i < n; i++) { const x = rng.range(0, w), y = rng.range(0, h), l = u * rng.range(2, 5); ctx.moveTo(x, y); ctx.lineTo(x - l * 0.2, y + l); } ctx.stroke(); ctx.fillStyle = 'rgba(80,90,105,0.18)'; ctx.fillRect(0, 0, w, h); }
}

/* 17 ─ Planets */
// A gas giant: wavy horizontal bands of colour, maybe a storm spot, and shading from the light
// direction, all clipped to the disc.
function bandedPlanet(ctx, x, y, R, pal, rng, N, light) {
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.clip();
  let yy = y - R;
  while (yy < y + R) {
    const bh = R * rng.range(0.05, 0.16), col = rng.pick(pal);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - R, yy);
    for (let xx = x - R; xx <= x + R; xx += R / 30) ctx.lineTo(xx, yy + Math.sin(xx / R * 6 + yy) * R * 0.012 + N.n2(xx / R * 3, yy / R * 5) * R * 0.02);
    ctx.lineTo(x + R, yy + bh + R * 0.03); ctx.lineTo(x - R, yy + bh + R * 0.03); ctx.fill();
    yy += bh;
  }
  if (rng.chance(0.6)) { ctx.beginPath(); ctx.ellipse(x + R * rng.range(-0.4, 0.4), y + R * rng.range(-0.2, 0.4), R * 0.16, R * 0.09, 0, 0, TAU); ctx.fillStyle = shade(pal[0], -0.25); ctx.fill(); }
  ctx.fillStyle = radG(ctx, x + light[0] * R * 0.5, y + light[1] * R * 0.5, R * 0.1, R * 1.25, [[0, 'rgba(255,255,255,0.15)'], [0.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,8,0.85)']]);
  ctx.fillRect(x - R, y - R, R * 2, R * 2);
  ctx.restore();
}
// A rocky planet: a noise texture coloured through the palette, a few crater rings, and shading.
function rockyPlanet(ctx, x, y, R, pal, rng, N, light) {
  const s = Math.max(8, Math.round(R * 0.5)), t = makeCanvas(s * 2, s * 2), g = t.getContext('2d'), img = g.createImageData(s * 2, s * 2), d = img.data;
  for (let j = 0; j < s * 2; j++) for (let i = 0; i < s * 2; i++) { const n = 0.5 + 0.5 * N.fbm(i / s * 2, j / s * 2, 5), c = ramp(pal.map((p, k) => [k / (pal.length - 1), p]), n), o = (j * s * 2 + i) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
  g.putImageData(img, 0, 0);
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.clip();
  ctx.drawImage(t, x - R, y - R, R * 2, R * 2);
  for (let i = 0; i < 9; i++) { const cx = x + rng.range(-0.7, 0.7) * R, cy = y + rng.range(-0.7, 0.7) * R, cr = R * rng.range(0.04, 0.12); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = cr * 0.25; ctx.beginPath(); ctx.arc(cx, cy, cr, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = radG(ctx, x + light[0] * R * 0.5, y + light[1] * R * 0.5, R * 0.1, R * 1.25, [[0, 'rgba(255,255,255,0.12)'], [0.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,8,0.88)']]);
  ctx.fillRect(x - R, y - R, R * 2, R * 2);
  ctx.restore();
}
// A planet's ring, drawn in two halves: the back half before the planet, the front half after it, so
// the planet sits inside the ring.
function planetRing(ctx, x, y, R, tilt, cols, front) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  ctx.beginPath(); front ? ctx.rect(-R * 3, 0, R * 6, R * 3) : ctx.rect(-R * 3, -R * 3, R * 6, R * 3); ctx.clip();
  cols.forEach((c, i) => { ctx.strokeStyle = c; ctx.lineWidth = R * 0.07; ctx.beginPath(); ctx.ellipse(0, 0, R * (1.45 + i * 0.12), R * (0.32 + i * 0.03), 0, 0, TAU); ctx.stroke(); });
  ctx.restore();
}
// Planets: a deep-space gradient, a two-colour nebula, stars, an optional asteroid belt, the planets
// (with atmospheres and rings), and an optional comet or eclipse.
function genPlanets(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, N = makeNoise(rng.int(1, 1e9));
  skyFill(ctx, w, h, v.space);
  // Nebula at 480 px at most: two noise fields in two colours, added to the sky with the 'lighter' blend.
  const sc = Math.min(1, 480 / Math.max(w, h)), W2 = Math.max(8, Math.round(w * sc)), H2 = Math.max(8, Math.round(h * sc)), m = Math.max(W2, H2);
  const t = makeCanvas(W2, H2), tg = t.getContext('2d'), img = tg.createImageData(W2, H2), d = img.data, nc = v.nebula.map(hexRgb);
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const a = Math.max(0, N.fbm(x / m * 3, y / m * 3, 6) * 1.5 - 0.15) * v.nebulaK, b = Math.max(0, N.fbm(x / m * 4 + 7, y / m * 4, 5) * 1.4 - 0.2) * v.nebulaK, o = (y * W2 + x) * 4; d[o] = nc[0][0] * a + nc[1][0] * b; d[o + 1] = nc[0][1] * a + nc[1][1] * b; d[o + 2] = nc[0][2] * a + nc[1][2] * b; d[o + 3] = 255; }
  tg.putImageData(img, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(t, 0, 0, w, h); ctx.restore();
  drawStars(ctx, rng, w, h, 2.2, u);
  const light = v.light || [-0.6, -0.5];
  // Asteroid belt: hundreds of small rocks on a wide, flattened ellipse.
  if (v.belt) for (let i = 0; i < 500; i++) { const a = rng.range(0, TAU), rr = rng.range(0.9, 1.1), x = w * 0.5 + Math.cos(a) * w * 0.55 * rr, y = h * 0.7 + Math.sin(a) * h * 0.12 * rr, s = u * rng.range(0.15, 0.7); ctx.fillStyle = rng.pick(['#8a7f74', '#a59a8e', '#6e655c']); ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.7, a, 0, TAU); ctx.fill(); }
  // Each planet: the back of its ring, a faint atmosphere glow, the planet, the front of its ring.
  for (const p of v.planets) {
    const x = w * p.x, y = h * p.y, R = Math.min(w, h) * p.r;
    if (p.ring) planetRing(ctx, x, y, R, p.tilt || -0.25, p.ring, false);
    glowAt(ctx, x, y, R * 1.3, p.atmo || '#8fb8ff', 0.18);
    (p.kind === 'rock' ? rockyPlanet : bandedPlanet)(ctx, x, y, R, p.pal, rng, N, light);
    if (p.ring) planetRing(ctx, x, y, R, p.tilt || -0.25, p.ring, true);
  }
  // Comet: a tapering tail and a bright head. Eclipse: a dark disc in front of a bright glow.
  if (v.comet) { const [cx, cy] = [w * v.comet[0], h * v.comet[1]], L = w * 0.35; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(cx, cy, cx + L, cy - L * 0.35); g.addColorStop(0, 'rgba(210,240,255,0.8)'); g.addColorStop(1, 'rgba(210,240,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy - u); ctx.lineTo(cx + L, cy - L * 0.35 - u * 6); ctx.lineTo(cx + L, cy - L * 0.35 + u * 6); ctx.lineTo(cx, cy + u); ctx.fill(); glowAt(ctx, cx, cy, u * 4, '#e6f6ff', 0.95); ctx.restore(); }
  if (v.eclipse) { const x = w * 0.5, y = h * 0.45, R = Math.min(w, h) * 0.18; ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowAt(ctx, x, y, R * 1.9, '#ffd9a0', 0.8); ctx.restore(); disc(ctx, x, y, R, '#05060a'); }
}

/* 18 ─ Fireworks */
// One firework burst at (x, y), radius R: 'peony' and 'ring' are glowing dots, 'willow' and 'palm'
// droop along curves, other types are straight streaks, and 'crackle' adds sparkles. Everything uses the
// 'lighter' blend, so overlapping light adds up.
function burstFw(ctx, x, y, R, col, type, rng, u) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const c = hexRgb(col), n = type === 'ring' ? 48 : type === 'palm' ? 9 : rng.int(60, 110);
  glowAt(ctx, x, y, R * 0.6, col, 0.18);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng.range(-0.04, 0.04), rr = R * (type === 'ring' ? 1 : rng.range(0.75, 1));
    const ex = x + Math.cos(a) * rr, ey = y + Math.sin(a) * rr * (type === 'ring' ? 0.55 : 1) + (type === 'willow' ? R * 0.35 * Math.pow(Math.abs(Math.cos(a)), 0.5) : 0);
    if (type === 'peony' || type === 'ring') { glowAt(ctx, ex, ey, u * 1.2, col, 0.9); disc(ctx, ex, ey, u * 0.35, '#ffffff'); }
    else {
      const g = ctx.createLinearGradient(x, y, ex, ey);
      g.addColorStop(0, rgbStr(c, 0)); g.addColorStop(0.6, rgbStr(c, 0.45)); g.addColorStop(1, rgbStr(c, 0.95));
      ctx.strokeStyle = g; ctx.lineWidth = type === 'palm' ? u * 0.9 : u * 0.3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * R * 0.08, y + Math.sin(a) * R * 0.08);
      if (type === 'willow' || type === 'palm') ctx.quadraticCurveTo(x + Math.cos(a) * rr * 0.7, y + Math.sin(a) * rr * 0.6 - R * 0.1, ex, ey); else ctx.lineTo(ex, ey);
      ctx.stroke();
      disc(ctx, ex, ey, u * 0.4, rgbStr(mixRgb(c, [255, 255, 255], 0.6)));
    }
  }
  if (type === 'crackle') for (let i = 0; i < 80; i++) { const a = rng.range(0, TAU), q = Math.sqrt(rng.next()) * R * 1.1; disc(ctx, x + Math.cos(a) * q, y + Math.sin(a) * q, u * 0.25, '#fffbe0'); }
  ctx.restore();
}
// Fireworks over water: dusk sky, faint stars and smoke, bursts spread out so they do not overlap too
// much (each with a rising trail), a city or wooded silhouette, floating lanterns, and the reflection.
function genFireworks(ctx, w, h, rng, v) {
  const u = Math.min(w, h) / 100, wl = h * v.water;
  skyFill(ctx, w, h, v.sky, wl);
  drawStars(ctx, rng, w, wl * 0.7, 0.4, u);
  for (let i = 0; i < 6; i++) glowAt(ctx, rng.range(0, w), rng.range(0.2, 0.6) * h, u * rng.range(15, 30), '#8a8fa8', 0.06);
  const bursts = [];
  // Place bursts by trial, rejecting ones that overlap too much (up to four tries each).
  for (let i = 0; i < v.bursts * 4 && bursts.length < v.bursts; i++) {
    const R = u * rng.range(8, 20), x = rng.range(0.1, 0.9) * w, y = rng.range(0.12, 0.5) * h;
    if (bursts.some(b => Math.hypot(b.x - x, b.y - y) < (b.R + R) * 0.75)) continue;
    bursts.push({ x, y, R, col: rng.pick(v.colors), type: rng.pick(v.types) });
  }
  // A rising trail from the water to each burst, then the burst.
  for (const b of bursts) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,220,180,0.25)'; ctx.lineWidth = u * 0.2;
    ctx.beginPath(); ctx.moveTo(b.x + rng.range(-1, 1) * u * 3, wl); ctx.quadraticCurveTo(b.x, (b.y + wl) / 2, b.x, b.y + b.R * 0.1); ctx.stroke(); ctx.restore();
    burstFw(ctx, b.x, b.y, b.R, b.col, b.type, rng, u);
  }
  // Silhouette: city blocks with lit windows, or a wooded ridge with pines.
  if (v.city) { let x = -u * 5; while (x < w) { const bw = u * rng.range(4, 11), bh = h * rng.range(0.05, 0.2); ctx.fillStyle = v.silhouette; ctx.fillRect(x, wl - bh, bw, bh + 1); for (let k = 0; k < 6; k++) if (rng.chance(0.5)) { ctx.fillStyle = 'rgba(255,214,140,0.8)'; ctx.fillRect(x + rng.range(0.1, 0.8) * bw, wl - rng.range(0.1, 0.9) * bh, u * 0.6, u * 0.8); } x += bw; } }
  else { const N = makeNoise(rng.int(1, 1e9)), ys = ridgeYs(N, w, wl, h * 0.08, 2, 1, Math.max(1, w / 500)); fillYs(ctx, ys, wl + 1, v.silhouette); for (let x = 0; x < w; x += u * rng.range(1.5, 4)) drawPine(ctx, x, yOn(ys, x) + u, u * rng.range(2, 5), v.silhouette); }
  // Floating lanterns, then the reflection of everything above the waterline.
  if (v.lanterns) for (let i = 0; i < v.lanterns; i++) { const x = rng.range(0, w), y = rng.range(wl * 0.5, wl), r = u * rng.range(0.5, 1.2); glowAt(ctx, x, y, r * 4, '#ffb347', 0.5); disc(ctx, x, y, r, '#ffd27a'); }
  reflectBelow(ctx, w, h, wl, v.waterTint, rng, u, 0.6);
}
