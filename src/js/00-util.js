// 00-util.js — small helpers every other file uses: maths, a seeded random generator, Perlin noise,
// colour conversion, formatting, timing and DOM shortcuts.
//
// How the scripts fit together: build.mjs joins every src/js/*.js file, in file-name order, into ONE
// module script element in index.html. They share a single scope, so anything declared here (TAU,
// clamp, el, …) can be used by every later file without imports. Nothing in this file runs on load.
// (Never write an HTML script tag or comment opener inside these files: build.mjs refuses to build.)
/* ───────────────────────── utilities ───────────────────────── */
// Angles: TAU is a full turn in radians (2π); multiply degrees by DEG to get radians.
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
// Clamp v into the range [a, b].
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// Linear interpolation: t = 0 gives a, t = 1 gives b.
const lerp = (a, b, t) => a + (b - a) * t;
// Smoothstep: 0 at or below a, 1 at or above b, an S-shaped ease in between.
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Easing curves for animations, both mapping 0 → 0 and 1 → 1: easeOut slows down towards the end
// (cubic); easeInOut speeds up, then slows down.
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// Normalise an angle in degrees into [0, 360).
const normDeg = d => ((d % 360) + 360) % 360;
/** signed smallest difference a-b in degrees, in (-180, 180] */
const angDiff = (a, b) => { const d = normDeg(a - b); return d > 180 ? d - 360 : d; };
// Length of a vector: hyp(dx, dy).
const hyp = Math.hypot;

// Seeded pseudo-random generator (mulberry32). Returns a function that yields floats in [0, 1).
// The same seed always gives the same sequence: that is what makes a puzzle's cut, scatter and
// illustration reproducible from the numbers stored in a saved puzzle.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 32-bit FNV-1a hash of a string: turns an id or a name into a stable numeric seed.
function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// mulberry32 plus the helpers the cutters and painters need, all drawing from the same sequence.
function makeRng(seed) {
  const r = mulberry32(seed);
  const rng = {
    // next() → a float in [0, 1)
    next: r,
    // range(a, b) → a float in [a, b)
    range: (a, b) => a + (b - a) * r(),
    // int(a, b) → an integer from a to b, both included
    int: (a, b) => a + Math.floor(r() * (b - a + 1)),
    // pick(arr) → one element of arr
    pick: arr => arr[Math.floor(r() * arr.length)],
    // chance(p) → true with probability p
    chance: p => r() < p,
    // sign() → -1 or +1 with equal odds
    sign: () => (r() < 0.5 ? -1 : 1),
    // gauss() → a normally distributed number (mean 0, standard deviation 1), by the Box–Muller method
    gauss: () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); },
    // shuffle(arr) → shuffles arr in place (Fisher–Yates) and returns it
    shuffle: arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; },
  };
  return rng;
}

/* Perlin gradient noise, seeded. n2 ≈ [-1,1]; fbm normalised to ≈ [-1,1]. */
function makeNoise(seed) {
  const r = mulberry32(seed || 1);
  // Permutation table: the numbers 0–255 shuffled with the seed, then repeated to 512 entries so a
  // lookup such as perm[X + 1] never has to wrap around.
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  // Perlin's quintic fade curve 6t⁵ − 15t⁴ + 10t³ (its first and second derivatives are 0 at the cell
  // edges, so the noise has no visible creases).
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  // Dot product of one of eight gradient directions (chosen by the hash h) with the offset (x, y).
  const grad = (h, x, y) => {
    switch (h & 7) {
      case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y;
      case 4: return x; case 5: return -x; case 6: return y; default: return -y;
    }
  };
  // Noise at (x, y): blend the contributions of the four corners of the unit cell around the point.
  // The final × 1.25 stretches the output to roughly [-1, 1].
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const aa = perm[perm[X] + Y], ab = perm[perm[X] + Y + 1], ba = perm[perm[X + 1] + Y], bb = perm[perm[X + 1] + Y + 1];
    const u = fade(xf), v = fade(yf);
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v) * 1.25;
  }
  // Fractal noise: oct layers ('octaves'), each lac times finer and gain times weaker than the last,
  // divided by the total weight so the result stays roughly in [-1, 1]. Gives natural-looking texture.
  function fbm(x, y, oct = 5, lac = 2, gain = 0.5) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * n2(x * f, y * f); n += a; a *= gain; f *= lac; }
    return s / n;
  }
  // n1 and fbm1 are 1-D versions: a horizontal slice through the 2-D noise at an arbitrary y = 0.37.
  return { n2, fbm, n1: x => n2(x, 0.37), fbm1: (x, oct = 5) => fbm(x, 0.37, oct) };
}

/* colour helpers — colours are [r,g,b] 0..255 */
// '#rgb' or '#rrggbb' → [r, g, b].
function hexRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// [r, g, b] (and an optional alpha) → a CSS colour string.
const rgbStr = (c, a = 1) => (a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
// Blend two [r, g, b] colours; t = 0 gives a, t = 1 gives b.
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// Blend two hex colours and return a CSS colour string.
const mixHex = (a, b, t, alpha = 1) => rgbStr(mixRgb(hexRgb(a), hexRgb(b), t), alpha);
// Darken (f < 0, towards black) or lighten (f > 0, towards white) a hex colour by the fraction |f|.
const shade = (hex, f) => { const c = hexRgb(hex); return f < 0 ? rgbStr(mixRgb(c, [0, 0, 0], -f)) : rgbStr(mixRgb(c, [255, 255, 255], f)); };
// HSL → [r, g, b]: h in degrees, s and l from 0 to 1.
function hslRgb(h, s, l) {
  h = normDeg(h) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
// [r, g, b] → [h, s, l] with h in degrees and s, l from 0 to 1 (colour sorting uses it).
function rgbHsl(c) {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
/** colour ramp: stops = [[t, '#hex'], ...] → returns [r,g,b] */
function ramp(stops, t) {
  if (t <= stops[0][0]) return hexRgb(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const a = stops[i - 1], b = stops[i];
      return mixRgb(hexRgb(a[1]), hexRgb(b[1]), (t - a[0]) / (b[0] - a[0]));
    }
  }
  return hexRgb(stops[stops.length - 1][1]);
}

// An id that is unique in practice: optional prefix + the time in base 36 + five random base-36
// characters. Saved puzzles get ids like 's_lq3x8k2f9ab'.
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// A whole number with thousands separators, e.g. 1,000.
const fmtInt = n => Math.round(n).toLocaleString('en-US');
// Milliseconds → 'm:ss', or 'h:mm:ss' from one hour up (the play timer).
function fmtTime(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
// A timestamp → 'just now', '5 min ago', '3 h ago', '2 d ago', or a date once it is a week old
// (the saved-puzzles list).
function fmtAgo(t) {
  const d = (Date.now() - t) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  if (d < 86400 * 7) return `${Math.floor(d / 86400)} d ago`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
// Wait until ms milliseconds after the LAST call before running fn (for example, save only once
// dragging stops). d.flush(...) runs it now and cancels the wait; d.cancel() drops the pending call.
function debounce(fn, ms) {
  let t = 0;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  d.flush = (...a) => { clearTimeout(t); fn(...a); };
  d.cancel = () => clearTimeout(t);
  return d;
}
// A promise that resolves on the next animation frame (lets the browser paint before heavy work).
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
// A promise that resolves after ms milliseconds.
const sleep = ms => new Promise(r => setTimeout(r, ms));
// A canvas of at least 1 × 1 px, with sizes rounded up to whole pixels.
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
// querySelector and querySelectorAll shorthands ($$ returns a real array).
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
// Build a DOM element in one call: el('button', { class: 'chip', text: 'Go', onclick: fn }, ...children).
// Attributes: null or false are skipped; class → className; text → textContent (safe for any string);
// html → innerHTML (unused today; never give it text that came from a user or a file); on<event> →
// an event listener; a style object is merged into .style; true → an empty attribute (e.g. hidden).
// Children can be nodes, strings or nested arrays; null and false children are skipped.
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}
