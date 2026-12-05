// 05b-music.js — background music generated live with the Web Audio API (nothing is downloaded), plus
// looping an audio file of the player's own.
/* ───────────────────────── background music ─────────────────────────
   Thirteen generative styles (seven of them lo-fi) built from Web Audio nodes and scheduled a little
   ahead of the audio clock (the look-ahead pattern from MDN's "Advanced
   techniques"), plus looping an audio file of the player's own. Nothing is
   downloaded. Every engine only schedules into absolute context time through
   tick(until), so the same code renders live or inside an OfflineAudioContext
   for testing. */

// Menu entries: [id, name, short description, menu group].
const MUSIC_STYLES = [
  ['off', 'Off', 'Silence', ''],
  ['lofi', 'Lo-fi keys', 'Electric piano, soft drums, vinyl', 'Lo-fi'],
  ['rhodes', 'Late-night Rhodes', 'Jazzy electric piano, brushes, upright bass', 'Lo-fi'],
  ['jazzhop', 'Jazz-hop', 'Piano and vibraphone over a boom-bap beat', 'Lo-fi'],
  ['rainkeys', 'Rainy-day keys', 'Lo-fi keys with rain at the window', 'Lo-fi'],
  ['bossa', 'Bossa lo-fi', 'Nylon guitar, rim clicks and shaker', 'Lo-fi'],
  ['felt', 'Felt piano', 'Soft piano and tape hiss, no drums', 'Lo-fi'],
  ['chillhop', 'Sunny chillhop', 'Bright keys, guitar licks, easy beat', 'Lo-fi'],
  ['pads', 'Drifting pads', 'Slow, warm chords', 'Calm'],
  ['musicbox', 'Music box', 'A gentle waltz', 'Calm'],
  ['harp', 'Harp', 'Rolling arpeggios', 'Calm'],
  ['rain', 'Rain on the window', 'Rain with quiet chords', 'Nature'],
  ['forest', 'Forest morning', 'Birdsong and a breeze', 'Nature'],
  ['ocean', 'Ocean shore', 'Waves on the sand', 'Nature'],
  ['own', 'Your own music', 'Loop an audio file from this device', ''],
];
// Key under which a chosen music file is kept (in the same IndexedDB store as uploaded pictures).
const MUSIC_OWN_KEY = 'music:own';
// Display name of a style id.
const musicLabel = id => (MUSIC_STYLES.find(m => m[0] === id) || MUSIC_STYLES[0])[1];

// One AudioContext for the page, created on first use. Browsers only let sound start after a click or
// key press, which is why Music.kick runs on every press.
let audioCtxShared = null;
// The shared AudioContext (resumed if the browser suspended it), or null if Web Audio is unavailable.
function audioCtx() {
  if (!audioCtxShared) { try { audioCtxShared = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (audioCtxShared.state === 'suspended') audioCtxShared.resume().catch(() => {});
  return audioCtxShared;
}

/* ── theory ── */
// MIDI note number → frequency in Hz (69 = A4 = 440 Hz).
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// Scales as semitone steps above the root: major, lydian, dorian, natural minor, mixolydian.
const MSCALES = { major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10] };
// Scale degree d (0 = root; may be negative or past the octave) → MIDI note in scale sc from root.
function degMidi(root, sc, d) { const n = sc.length, o = Math.floor(d / n); return root + o * 12 + sc[d - o * n]; }
// Move MIDI note m by octaves until it lies within six semitones of c (keeps voicings in one register).
const nearPitch = (m, c) => { while (m < c - 6) m += 12; while (m >= c + 6) m -= 12; return m; };
// A random element of a, using the random function rnd.
const pickR = (rnd, a) => a[Math.floor(rnd() * a.length) % a.length];

/* ── buffers, cached per audio context ── */
const musicBufCache = new WeakMap();
// Make a buffer once per audio context and key, then reuse it (noise loops, reverbs, plucked strings).
function cachedBuf(ctx, key, make) {
  let m = musicBufCache.get(ctx);
  if (!m) musicBufCache.set(ctx, (m = new Map()));
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}
/** Seamless stereo noise loop: the tail cross-fades (equal power) into the head. */
function noiseLoop(ctx, kind, secs = 6) {
  return cachedBuf(ctx, `n:${kind}:${secs}`, () => {
    const sr = ctx.sampleRate, n = Math.floor(sr * secs), x = Math.floor(sr * 0.25), b = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(n + x);
      let b0 = 0, b1 = 0, b2 = 0, br = 0;
      for (let i = 0; i < n + x; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'brown') { br = (br + 0.02 * w) / 1.02; raw[i] = br * 3.5; }
        else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11; }
        else raw[i] = w * 0.5;
      }
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = raw[i + x];
      for (let i = 0; i < x; i++) { const t = (i / x) * Math.PI / 2; d[n - x + i] = raw[n + i] * Math.cos(t) + raw[i] * Math.sin(t); }
    }
    return b;
  });
}
/** Synthetic room: decaying stereo noise that darkens as it fades. */
function reverbIR(ctx, secs, decay) {
  return cachedBuf(ctx, `ir:${secs}:${decay}`, () => {
    const sr = ctx.sampleRate, n = Math.floor(sr * secs), b = ctx.createBuffer(2, n, sr), pre = sr * 0.004;
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.8 - 0.72 * t); d[i] = lp * Math.pow(1 - t, decay) * (i < pre ? i / pre : 1); }
    }
    return b;
  });
}
/** Karplus–Strong plucked string, rendered once per pitch; rate corrects the integer delay length. */
function ksPluck(ctx, m) {
  return cachedBuf(ctx, 'ks:' + m, () => {
    const sr = ctx.sampleRate, P = sr / mtof(m), N = Math.max(2, Math.floor(P - 0.5)), len = Math.floor(sr * (m > 74 ? 2.4 : 3.6));
    const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0), line = new Float32Array(N);
    let lp = 0, mean = 0;
    for (let i = 0; i < N; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.5; line[i] = lp; mean += lp; }
    mean /= N; for (let i = 0; i < N; i++) line[i] -= mean;
    const rho = m > 74 ? 0.9978 : 0.9988;
    let k = 0, peak = 1e-6;
    for (let i = 0; i < len; i++) { const a = line[k], c = line[k + 1 === N ? 0 : k + 1]; d[i] = a; line[k] = rho * 0.5 * (a + c); k = k + 1 === N ? 0 : k + 1; if (Math.abs(a) > peak) peak = Math.abs(a); }
    const fade = Math.floor(sr * 0.08), norm = 0.8 / peak;
    for (let i = 0; i < len; i++) d[i] *= norm * (i > len - fade ? (len - i) / fade : 1);
    return { buf: b, rate: (N + 0.5) / P };
  });
}
// Vinyl crackle: faint noise with 70 random clicks and pops, 7 s long, looped under the lo-fi styles.
function crackleBuf(ctx) {
  return cachedBuf(ctx, 'crackle', () => {
    const sr = ctx.sampleRate, n = sr * 7, b = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.006;
      for (let k = 0; k < 70; k++) { const at = Math.floor(Math.random() * (n - 300)), a = (Math.random() < 0.12 ? 0.55 : 0.16) * (Math.random() < 0.5 ? -1 : 1); for (let j = 0; j < 60; j++) d[at + j] += a * Math.exp(-j / 7) * (0.4 + 0.6 * Math.random()); }
    }
    return b;
  });
}
// Rain droplets: 11 s of tiny decaying sine pings at random pitches and stereo positions.
function dropletsBuf(ctx) {
  return cachedBuf(ctx, 'drops', () => {
    const sr = ctx.sampleRate, n = sr * 11, b = ctx.createBuffer(2, n, sr), L = b.getChannelData(0), Rt = b.getChannelData(1);
    for (let k = 0; k < 11 * 75; k++) {
      const f = 1800 + Math.random() * 4800, dec = sr * (0.0015 + Math.random() * 0.005), len = Math.floor(dec * 5), at = Math.floor(Math.random() * (n - len - 1));
      const a = 0.015 + Math.random() * Math.random() * 0.11, pan = Math.random(), w = (2 * Math.PI * f) / sr;
      for (let j = 0; j < len; j++) { const v = a * Math.sin(w * j) * Math.exp(-j / dec); L[at + j] += v * (1 - pan); Rt[at + j] += v * pan; }
    }
    return b;
  });
}

/* ── voices ── */
// Connect node to out, through a stereo panner when pan is non-zero and the browser has one.
function toOut(ctx, node, out, pan) {
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); p.connect(out); }
  else node.connect(out);
}
// A bell or music-box note: a few sine partials (one slightly detuned, some inharmonic, as in a real
// bell), each with a quick attack and its own decay.
function bellNote(ctx, out, t, m, vel, len = 2.4, pan = 0) {
  const f = mtof(m), g = ctx.createGain();
  g.gain.value = vel;
  toOut(ctx, g, out, pan);
  for (const [r, a, k] of [[1, 1, 1], [1.0018, 0.45, 0.9], [2, 0.2, 0.42], [3, 0.07, 0.22], [6.13, 0.045, 0.07]]) {
    if (f * r > ctx.sampleRate * 0.45) continue;
    const o = ctx.createOscillator(), pg = ctx.createGain(), T = len * k;
    o.frequency.value = f * r;
    pg.gain.setValueAtTime(0, t); pg.gain.linearRampToValueAtTime(a, t + 0.003); pg.gain.setTargetAtTime(0, t + 0.003, T / 5);
    o.connect(pg); pg.connect(g); o.start(t); o.stop(t + T * 1.2 + 0.05);
  }
}
// A pad note: two detuned sawtooth waves and a triangle an octave down, with a slow attack and release.
function padNote(ctx, out, t, m, dur, vel, att = 2.5, rel = 1.6) {
  const f = mtof(m), g = ctx.createGain();
  att = Math.min(att, dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + att); g.gain.setValueAtTime(vel, t + dur); g.gain.setTargetAtTime(0, t + dur, rel);
  g.connect(out);
  for (const [type, mul, det, k] of [['sawtooth', 1, -6, 0.35], ['sawtooth', 1, 7, 0.35], ['triangle', 0.5, 0, 0.9]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = type; o.frequency.value = f * mul; o.detune.value = det; og.gain.value = k;
    o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + rel * 6);
  }
}
// Electric piano by FM synthesis: a sine carrier modulated by a sine at the same frequency; the
// modulation (brightness) dies down after the attack. wow, if given, wobbles the pitch like old tape.
function epNote(ctx, out, t, m, dur, vel, wow) {
  const f = mtof(m), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  car.frequency.value = f; mod.frequency.value = f;
  mg.gain.setValueAtTime(f * 1.5, t); mg.gain.setTargetAtTime(f * 0.15, t, 0.3);
  mod.connect(mg); mg.connect(car.frequency);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.006); g.gain.setTargetAtTime(vel * 0.3, t + 0.006, 0.55); g.gain.setTargetAtTime(0, t + dur, 0.16);
  car.connect(g); g.connect(out);
  if (wow) { wow.connect(car.detune); car.onended = () => { try { wow.disconnect(car.detune); } catch { /* already gone */ } }; }
  const end = t + dur + 1.1;
  car.start(t); mod.start(t); car.stop(end); mod.stop(end);
}
// A plucked string (the Karplus–Strong buffer from ksPluck) through a gentle low-pass filter.
function pluckNote(ctx, out, t, m, vel, pan) {
  const { buf, rate } = ksPluck(ctx, m), s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vel;
  // a harp's low strings are warm: keep roughly the first eight harmonics
  lp.type = 'lowpass'; lp.frequency.value = Math.min(ctx.sampleRate * 0.45, Math.max(700, mtof(m) * 8)); lp.Q.value = 0.5;
  s.connect(lp); lp.connect(g); toOut(ctx, g, out, pan); s.start(t);
}
// A soft bass note: triangle + sine through a low-pass filter.
function bassNote(ctx, out, t, m, dur, vel) {
  const f = mtof(m), o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f;
  lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.4;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.012); g.gain.setTargetAtTime(vel * 0.55, t + 0.02, 0.4); g.gain.setTargetAtTime(0, t + dur, 0.07);
  o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(out);
  o.start(t); o2.start(t); o.stop(t + dur + 0.6); o2.stop(t + dur + 0.6);
}
// Kick drum: a sine sweeping down from 115 Hz to 44 Hz with a short decay.
function kickDrum(ctx, out, t, vel) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.004); g.gain.setTargetAtTime(0, t + 0.012, 0.085);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.6);
}
// Noise percussion: filtered white noise with a fast attack and a quick decay (hats, snares, shakers).
function noiseHit(ctx, out, t, vel, type, freq, q, tau, pan = 0) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseLoop(ctx, 'white'); f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.002); g.gain.setTargetAtTime(0, t + 0.004, tau);
  s.connect(f); f.connect(g); toOut(ctx, g, out, pan);
  s.start(t, Math.random() * 5); s.stop(t + tau * 7 + 0.02);
}
// Start a looping buffer at a random offset and register it so the engine can stop it later.
function loopSource(ctx, E, buf, rate = 1) {
  const s = ctx.createBufferSource();
  s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
  s.start(ctx.currentTime + 0.02, Math.random() * buf.duration);
  E.keep.push(s);
  return s;
}
// A low-frequency oscillator moving param by ±depth at hz (tremolo, filter sweeps); registered for stopping.
function lfo(ctx, E, hz, depth, param, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = hz; g.gain.value = depth;
  o.connect(g); g.connect(param); o.start(ctx.currentTime + 0.01);
  E.keep.push(o);
  return g;
}
/** Gust-like wandering of a gain: re-aimed every few seconds inside tick(). */
function wander(param, t, lo, hi, rnd, tau) { param.setTargetAtTime(lo + (hi - lo) * rnd(), t, tau); }

/* ── lo-fi family: jazz chords and more voices ── */
// Chord tones above the chord root, in semitones (the root itself is left to the bass, as jazz pianists do).
const QUAL = {
  maj7: [4, 7, 11], maj9: [4, 7, 11, 14], six9: [4, 9, 14], add9: [4, 7, 14], m7: [3, 7, 10], m9: [3, 7, 10, 14],
  m11: [3, 10, 14, 17], madd9: [3, 7, 14], m7b5: [3, 6, 10], dom9: [4, 10, 14], dom13: [4, 10, 14, 21], sus9: [5, 10, 14],
};
/** Close voicing of a chord quality around a centre pitch, low to high. */
const voicing = (root, q, centre) => QUAL[q].map(iv => nearPitch(root + iv, centre)).sort((a, b) => a - b);
/** Swung eighth-note position p (0–7) in a bar starting at t0. */
const swung = (t0, p, beat, swing) => t0 + (Math.floor(p / 2) + (p % 2 ? swing : 0)) * beat;

/** Tape wobble: a slow pitch drift in cents shared by the keys of one engine. */
function tapeWow(ctx, E, hz, cents) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = hz; g.gain.value = cents; o.connect(g); o.start(ctx.currentTime + 0.01); E.keep.push(o);
  return g;
}
/** Vinyl crackle and tape hiss under a whole engine. */
function vinylBed(ctx, E, crackle, hiss) {
  if (crackle) {
    const v = loopSource(ctx, E, crackleBuf(ctx)), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 900; g.gain.value = crackle;
    v.connect(hp); hp.connect(g); g.connect(E.dry);
  }
  if (hiss) {
    const h = loopSource(ctx, E, noiseLoop(ctx, 'pink')), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 3800; g.gain.value = hiss;
    h.connect(hp); hp.connect(g); g.connect(E.dry);
  }
}
/** Suitcase electric piano: a soft FM body whose bark follows velocity, plus the tine's short ping. */
function rhodesNote(ctx, out, t, m, dur, vel, wow) {
  const f = mtof(m), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  car.frequency.value = f; mod.frequency.value = f;
  mg.gain.setValueAtTime(f * (0.45 + vel * 9), t); mg.gain.setTargetAtTime(f * 0.05, t, 0.2);
  mod.connect(mg); mg.connect(car.frequency);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.005); g.gain.setTargetAtTime(vel * 0.42, t + 0.005, 0.75); g.gain.setTargetAtTime(0, t + dur, 0.24);
  car.connect(g); g.connect(out);
  const tine = ctx.createOscillator(), tg = ctx.createGain();
  tine.frequency.value = Math.min(f * 7, ctx.sampleRate * 0.4);
  tg.gain.setValueAtTime(0, t); tg.gain.linearRampToValueAtTime(vel * 0.08, t + 0.002); tg.gain.setTargetAtTime(0, t + 0.002, 0.04);
  tine.connect(tg); tg.connect(out);
  if (wow) { wow.connect(car.detune); car.onended = () => { try { wow.disconnect(car.detune); } catch { /* already gone */ } }; }
  const end = t + dur + 1.3;
  car.start(t); mod.start(t); tine.start(t); car.stop(end); mod.stop(end); tine.stop(t + 0.35);
}
/** Vibraphone bar: fundamental with the bar's 4th and 10th partials (motor tremolo lives on the bus). */
function vibeNote(ctx, out, t, m, vel, len = 2.8, pan = 0) {
  const f = mtof(m), g = ctx.createGain();
  g.gain.value = vel; toOut(ctx, g, out, pan);
  for (const [r, a, k] of [[1, 1, 1], [3.98, 0.3, 0.3], [9.92, 0.06, 0.1]]) {
    if (f * r > ctx.sampleRate * 0.45) continue;
    const o = ctx.createOscillator(), pg = ctx.createGain(), T = len * k;
    o.frequency.value = f * r;
    pg.gain.setValueAtTime(0, t); pg.gain.linearRampToValueAtTime(a, t + 0.004); pg.gain.setTargetAtTime(0, t + 0.004, T / 4);
    o.connect(pg); pg.connect(g); o.start(t); o.stop(t + T * 1.5 + 0.05);
  }
}
/** Felt piano: slightly stretched partials that die away faster the higher they are, a dark filter and a soft hammer. */
function feltNote(ctx, out, t, m, dur, vel, bright = 1) {
  const f = mtof(m), g = ctx.createGain(), lp = ctx.createBiquadFilter(), sr = ctx.sampleRate, low = m < 55 ? 1.35 : 1;
  lp.type = 'lowpass'; lp.frequency.value = Math.min(sr * 0.45, (850 + 5600 * vel) * bright); lp.Q.value = 0.2;
  g.gain.value = vel; lp.connect(g); g.connect(out);
  for (let k = 1; k <= 6; k++) {
    const fk = f * k * Math.sqrt(1 + 0.00035 * k * k);
    if (fk > sr * 0.42) break;
    const o = ctx.createOscillator(), pg = ctx.createGain(), a = 1 / Math.pow(k, 1.45), tau = (1.9 * low) / Math.pow(k, 0.75);
    o.frequency.value = fk; o.detune.value = k === 1 ? 0 : ((k * 7) % 5) - 2;
    pg.gain.setValueAtTime(0, t); pg.gain.linearRampToValueAtTime(a, t + 0.007); pg.gain.setTargetAtTime(0, t + 0.007, tau); pg.gain.setTargetAtTime(0, t + dur, 0.32);
    o.connect(pg); pg.connect(lp); o.start(t); o.stop(t + dur + 2);
  }
  noiseHit(ctx, out, t, vel * 0.3, 'lowpass', 260 + m * 3, 0.7, 0.012);
}
/** Nylon-string guitar: the Karplus–Strong string, darker than the harp; damp > 0 mutes it after that many seconds. */
function nylonNote(ctx, out, t, m, vel, pan = 0, damp = 0) {
  const { buf, rate } = ksPluck(ctx, m), s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; s.playbackRate.value = rate;
  lp.type = 'lowpass'; lp.frequency.value = Math.min(ctx.sampleRate * 0.45, Math.max(650, mtof(m) * 4.5)); lp.Q.value = 0.4;
  g.gain.setValueAtTime(vel, t);
  if (damp) g.gain.setTargetAtTime(0, t + damp, 0.05);
  s.connect(lp); lp.connect(g); toOut(ctx, g, out, pan);
  s.start(t); if (damp) s.stop(t + damp + 0.5);
}
/** Upright bass: a plucked string for the attack and a sine for the body. */
function uprightNote(ctx, out, t, m, dur, vel) {
  const f = mtof(m), { buf, rate } = ksPluck(ctx, m), s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; s.playbackRate.value = rate;
  lp.type = 'lowpass'; lp.frequency.value = 480; lp.Q.value = 0.6;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.006); g.gain.setTargetAtTime(vel * 0.55, t + 0.01, 0.3); g.gain.setTargetAtTime(0, t + dur, 0.07);
  s.connect(lp); lp.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.6);
  const o = ctx.createOscillator(), og = ctx.createGain();
  o.frequency.value = f;
  og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(vel * 0.6, t + 0.012); og.gain.setTargetAtTime(vel * 0.3, t + 0.02, 0.35); og.gain.setTargetAtTime(0, t + dur, 0.07);
  o.connect(og); og.connect(out); o.start(t); o.stop(t + dur + 0.6);
}
/** Brushed snare: a short swish of filtered noise. */
function brushSwish(ctx, out, t, vel, len = 0.2, pan = 0) {
  const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseLoop(ctx, 'white'); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.55;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.014); g.gain.setTargetAtTime(0, t + 0.02, len / 3);
  s.connect(bp); bp.connect(g); toOut(ctx, g, out, pan); s.start(t, Math.random() * 5); s.stop(t + len * 2.5 + 0.05);
}
/** Rim click: a woody tick. */
function rimClick(ctx, out, t, vel, pan = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = 1720;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.001); g.gain.setTargetAtTime(0, t + 0.002, 0.011);
  o.connect(g); toOut(ctx, g, out, pan); o.start(t); o.stop(t + 0.1);
  noiseHit(ctx, out, t, vel * 0.5, 'bandpass', 2600, 2.5, 0.008, pan);
}
/** Shaker: a soft burst of high noise with a slower attack than a hi-hat. */
function shakerHit(ctx, out, t, vel, pan = 0.2) {
  const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseLoop(ctx, 'white'); hp.type = 'highpass'; hp.frequency.value = 6200;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.012); g.gain.setTargetAtTime(0, t + 0.016, 0.022);
  s.connect(hp); hp.connect(g); toOut(ctx, g, out, pan); s.start(t, Math.random() * 5); s.stop(t + 0.2);
}
/** Boom-bap snare: noise crack plus a short tone for the drum's body. */
function snareHit(ctx, out, t, vel) {
  noiseHit(ctx, out, t, vel, 'bandpass', 1800, 0.7, 0.07);
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(205, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.6, t + 0.002); g.gain.setTargetAtTime(0, t + 0.004, 0.045);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
}
/** Rain at the window (shared by the rainy styles): hiss, a low roof rumble and droplets; returns a gust ticker. */
function rainLayer(ctx, E, rnd, level) {
  const bed = loopSource(ctx, E, noiseLoop(ctx, 'pink')), bhp = ctx.createBiquadFilter(), blp = ctx.createBiquadFilter(), bg = ctx.createGain();
  bhp.type = 'highpass'; bhp.frequency.value = 380; blp.type = 'lowpass'; blp.frequency.value = 3800; bg.gain.value = 0.2 * level;
  bed.connect(bhp); bhp.connect(blp); blp.connect(bg); bg.connect(E.dry);
  const roof = loopSource(ctx, E, noiseLoop(ctx, 'brown')), rlp = ctx.createBiquadFilter(), rg = ctx.createGain();
  rlp.type = 'lowpass'; rlp.frequency.value = 240; rg.gain.value = 0.14 * level;
  roof.connect(rlp); rlp.connect(rg); rg.connect(E.dry);
  const drops = loopSource(ctx, E, dropletsBuf(ctx)), dg = ctx.createGain();
  dg.gain.value = 0.5 * level; drops.connect(dg); dg.connect(E.dry);
  let gust = ctx.currentTime + 1;
  return until => { while (gust < until) { wander(bg.gain, gust, 0.14 * level, 0.26 * level, rnd, 1.6); wander(blp.frequency, gust, 2800, 4600, rnd, 2); gust += 2.5 + rnd() * 3.5; } };
}

/* ── engines ── */
// A random key for an engine: C3, D3, E♭3, F3, G3 or A3 (as MIDI note numbers).
function musicKey(rnd) { return pickR(rnd, [48, 50, 51, 53, 55, 57]); }
// Build one style's engine. E.g = its output, fading in over 2.5 s to the style's loudness trim;
// E.mix feeds both a dry path (E.dry) and a shared reverb send (E.wet → E.rev). The returned object's
// tick(until) schedules notes up to audio time 'until'; stop(at, fade) fades it out.
function makeEngine(style, ctx, out, rnd) {
  const now = ctx.currentTime;
  const E = { g: ctx.createGain(), dry: ctx.createGain(), wet: ctx.createGain(), rev: ctx.createConvolver(), mix: ctx.createGain(), keep: [], style };
  E.g.gain.setValueAtTime(0, now); E.g.gain.linearRampToValueAtTime(MUSIC_TRIM[style] || 1, now + 2.5);
  E.g.connect(out);
  E.rev.buffer = reverbIR(ctx, 3.4, 2.4);
  E.dry.connect(E.g); E.wet.connect(E.rev); E.rev.connect(E.g);
  E.mix.connect(E.dry); E.mix.connect(E.wet);
  E.wet.gain.value = 0.35;
  const make = MUSIC_ENGINES[style] || MUSIC_ENGINES.pads;
  const eng = make(ctx, E, rnd);
  return {
    style, E,
    tick: until => eng.tick(until),
    // Fade out from audio time 'at', stop every looping source, and disconnect afterwards (live only).
    stop(at, fade = 1.2) {
      const p = E.g.gain;
      if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(at); else { p.cancelScheduledValues(at); p.setValueAtTime(p.value, at); }
      p.linearRampToValueAtTime(0, at + fade);
      for (const n of E.keep) { try { n.stop(at + fade + 0.1); } catch { /* not started */ } }
      if (!(window.OfflineAudioContext && ctx instanceof OfflineAudioContext)) setTimeout(() => { try { E.g.disconnect(); } catch { /* gone */ } }, (fade + 3) * 1000);
    },
  };
}

// Output trims that bring the styles to similar loudness (measured from offline renders: RMS ≈ 0.065 at 70 % volume).
const MUSIC_TRIM = { pads: 1.8, musicbox: 1.7, lofi: 0.5, harp: 1.25, rain: 1.4, forest: 4.5, ocean: 1.7, rhodes: 0.96, jazzhop: 0.64, rainkeys: 0.57, bossa: 1.85, felt: 0.83, chillhop: 0.49 };
// One factory per style: (ctx, E, rnd) → { tick(until) }, which schedules everything up to 'until'.
const MUSIC_ENGINES = {
  // Drifting pads: slow chords from a random progression in major or lydian under a slowly sweeping
  // low-pass filter, with an occasional high bell.
  pads(ctx, E, rnd) {
    const root = musicKey(rnd), sc = rnd() < 0.5 ? MSCALES.major : MSCALES.lydian;
    const progs = [[0, 4, 5, 3], [0, 3, 5, 4], [5, 3, 0, 4], [0, 5, 3, 4], [0, 2, 3, 0], [3, 0, 4, 5]];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1300; lp.Q.value = 0.5; lp.connect(E.mix);
    lfo(ctx, E, 0.043, 450, lp.frequency);
    E.wet.gain.value = 0.55;
    let prog = pickR(rnd, progs), step = 0, next = ctx.currentTime + 0.1, sparkle = next + 4;
    return {
      tick(until) {
        while (next < until) {
          const dur = 8.5 + rnd() * 3, deg = prog[step % prog.length];
          padNote(ctx, lp, next, degMidi(root, sc, deg) - 12, dur, 0.05);
          for (const k of [2, 4, 8]) padNote(ctx, lp, next + rnd() * 0.4, nearPitch(degMidi(root, sc, deg + k), 64), dur, 0.032);
          step++;
          if (step % prog.length === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += dur;
        }
        while (sparkle < until) {
          bellNote(ctx, E.mix, sparkle, degMidi(root + 24, sc, pickR(rnd, [0, 1, 2, 4, 5, 7])), 0.035 + rnd() * 0.03, 3.2, rnd() * 1.2 - 0.6);
          sparkle += 2.5 + rnd() * 5.5;
        }
      },
    };
  },

  // Music box: a waltz in 3/4, an arpeggiated accompaniment under a melody made up phrase by phrase
  // (16 bars in four sections), each phrase ending on the tonic.
  musicbox(ctx, E, rnd) {
    const root = musicKey(rnd) + 24, sc = MSCALES.major, beat = 60 / (84 + rnd() * 14), bar = beat * 3;
    const progs = [[0, 3, 4, 0], [0, 5, 3, 4], [0, 4, 5, 3], [0, 3, 0, 4]];
    const rhythms = [[1, 1, 1], [2, 1], [1, 2], [0.5, 0.5, 1, 1], [1.5, 0.5, 1], [3], [1, 0.5, 0.5, 1]];
    E.wet.gain.value = 0.32;
    let next = ctx.currentTime + 0.15, phrase = null, pi = 0;
    const makePhrase = () => {
      const chords = pickR(rnd, progs), notes = [];
      let cur = 9 + Math.floor(rnd() * 3); // scale steps above the root (upper octave)
      const bars = [];
      for (let b = 0; b < 4; b++) {
        const tones = [0, 2, 4].map(k => chords[b] + k);
        const rh = b === 3 ? pickR(rnd, [[2, 1], [3], [1, 2]]) : pickR(rnd, rhythms);
        let pos = 0;
        const out = [];
        rh.forEach((d, i) => {
          if (i === 0 || d >= 1 && rnd() < 0.5) { // land on a chord tone near the current note
            let best = cur, bd = 99;
            for (const tt of tones) for (const o of [-7, 0, 7]) { const c = tt + o; if (c < 5 || c > 15) continue; const dd = Math.abs(c - cur) + rnd() * 0.8; if (dd < bd) { bd = dd; best = c; } }
            cur = best;
          } else cur = clamp(cur + pickR(rnd, [-2, -1, -1, 1, 1, 2]), 5, 15);
          out.push([pos, d, cur]); pos += d;
        });
        bars.push(out);
      }
      bars[3][bars[3].length - 1][2] = 7; // phrase ends on the tonic
      notes.push(...bars);
      return { chords, bars: notes };
    };
    const playBar = (t, chordDeg, mel) => {
      const pattern = [0, 4, 9, 4, 9, 4];
      pattern.forEach((k, i) => bellNote(ctx, E.mix, t + i * beat * 0.5 + rnd() * 0.006, degMidi(root - 12, sc, chordDeg + k), (i === 0 ? 0.075 : 0.05) * (0.85 + rnd() * 0.3), 2.1, -0.25));
      for (const [pos, d, step] of mel) bellNote(ctx, E.mix, t + pos * beat + rnd() * 0.008, degMidi(root, sc, step - 7), 0.12 * (pos === 0 ? 1 : 0.85) * (0.9 + rnd() * 0.2), 2.6 + d * 0.3, 0.2);
    };
    return {
      tick(until) {
        while (next < until) {
          if (!phrase || pi >= 16) { phrase = makePhrase(); pi = 0; }
          const b = pi % 4, section = Math.floor(pi / 4);
          let mel = phrase.bars[b];
          if (section === 2) mel = mel.map(([p, d, s]) => [p, d, clamp(s + (b < 3 ? 2 : 0), 5, 16)]); // B section lifts
          if (section === 1 && b === 3) mel = [[0, 3, 7]];
          playBar(next, phrase.chords[b], mel);
          next += bar; pi++;
        }
      },
    };
  },

  // Lo-fi keys: swung electric-piano chords with tape wobble, vinyl crackle, a bass line with approach
  // notes, kick, snare and hi-hats.
  lofi(ctx, E, rnd) {
    const root = musicKey(rnd), sc = rnd() < 0.5 ? MSCALES.major : MSCALES.dorian, beat = 60 / (70 + rnd() * 9), bar = beat * 4, swing = 0.58;
    const progs = [[1, 4, 0, 5], [0, 5, 1, 4], [3, 2, 1, 0], [0, 3, 1, 4], [5, 3, 0, 4]];
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 4200; tone.Q.value = 0.4; tone.connect(E.mix);
    E.wet.gain.value = 0.22;
    const wowOsc = ctx.createOscillator(), wowG = ctx.createGain();
    wowOsc.frequency.value = 0.31; wowG.gain.value = 6; wowOsc.connect(wowG); wowOsc.start(ctx.currentTime + 0.01); E.keep.push(wowOsc);
    const vinyl = loopSource(ctx, E, crackleBuf(ctx)), vhp = ctx.createBiquadFilter(), vg = ctx.createGain();
    vhp.type = 'highpass'; vhp.frequency.value = 900; vg.gain.value = 0.22;
    vinyl.connect(vhp); vhp.connect(vg); vg.connect(E.dry);
    const drums = ctx.createGain(); drums.gain.value = 0.9; drums.connect(tone);
    const at8 = (t0, p) => t0 + (Math.floor(p / 2) + (p % 2 ? swing : 0)) * beat;
    const comps = [[[0, 3], [3, 5]], [[0, 6], [7, 1]], [[0, 2], [3, 2], [6, 2]], [[1, 3], [5, 3]]];
    const kicks = [[0, 5], [0, 3, 5], [0, 4], [0, 5, 7]];
    let prog = pickR(rnd, progs), n = 0, next = ctx.currentTime + 0.15;
    return {
      tick(until) {
        while (next < until) {
          const t0 = next, deg = prog[n % 4], nextDeg = prog[(n + 1) % 4];
          const chord = [2, 4, 6, rnd() < 0.5 ? 8 : 7].map(k => nearPitch(degMidi(root, sc, deg + k), 62)).sort((a, b) => a - b);
          for (const [p, len] of pickR(rnd, comps)) {
            const t = at8(t0, p) + rnd() * 0.012, dur = len * beat * 0.5;
            chord.forEach((m, i) => epNote(ctx, tone, t + i * 0.012 * (rnd() < 0.5 ? 1 : 0), m, dur, 0.06 * (0.85 + rnd() * 0.25), wowG));
          }
          if (rnd() < 0.45) { // a short pentatonic lick on top
            const pent = [0, 1, 2, 4, 5].map(k => degMidi(root + 12, sc, k));
            let p = 4 + Math.floor(rnd() * 2);
            for (let i = 0; i < 3 + Math.floor(rnd() * 3) && p < 8; i++, p++) epNote(ctx, tone, at8(t0, p), pickR(rnd, pent), beat * 0.45, 0.05, wowG);
          }
          const bassRoot = degMidi(root - 12, sc, deg), approach = degMidi(root - 12, sc, nextDeg) + (rnd() < 0.5 ? -1 : 2);
          bassNote(ctx, tone, at8(t0, 0), bassRoot, beat * 1.4, 0.2);
          bassNote(ctx, tone, at8(t0, 5), rnd() < 0.5 ? bassRoot + 7 : bassRoot + 12, beat * 0.9, 0.16);
          if (rnd() < 0.5) bassNote(ctx, tone, at8(t0, 7), approach, beat * 0.4, 0.13);
          for (const p of pickR(rnd, kicks)) kickDrum(ctx, drums, at8(t0, p), p ? 0.42 : 0.5);
          for (const p of [2, 6]) { noiseHit(ctx, drums, at8(t0, p), 0.16, 'bandpass', 1900, 0.8, 0.05); noiseHit(ctx, drums, at8(t0, p), 0.05, 'lowpass', 900, 0.5, 0.09); }
          for (let p = 0; p < 8; p++) if (rnd() < 0.92) noiseHit(ctx, drums, at8(t0, p), p % 2 ? 0.035 : 0.055, 'highpass', 7200, 0.7, 0.018, 0.25);
          n++;
          if (n % 8 === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += bar;
        }
      },
    };
  },

  // Harp: rolling arpeggios, alternately up and down, over a bass note, with an occasional glissando.
  harp(ctx, E, rnd) {
    const root = musicKey(rnd), sc = rnd() < 0.7 ? MSCALES.major : MSCALES.lydian, beat8 = 60 / (66 + rnd() * 12) / 2;
    const progs = [[0, 5, 3, 4], [0, 3, 0, 4], [0, 4, 5, 3], [5, 3, 0, 4]];
    E.wet.gain.value = 0.42;
    let prog = pickR(rnd, progs), n = 0, next = ctx.currentTime + 0.1;
    return {
      tick(until) {
        while (next < until) {
          const deg = prog[Math.floor(n / 2) % 4], up = n % 2 === 0;
          const tones = [0, 4, 7, 9, 11, 14].map(k => degMidi(root, sc, deg + k));
          const seq = up ? tones : tones.slice().reverse();
          pluckNote(ctx, E.mix, next, degMidi(root - 12, sc, deg), 0.5, -0.3);
          seq.forEach((m, i) => pluckNote(ctx, E.mix, next + i * beat8 + rnd() * 0.01, m, 0.32 * (i ? 0.85 + rnd() * 0.2 : 1), (m - 66) / 30));
          if (n % 8 === 7 && rnd() < 0.6) { // a quick glissando into the next phrase
            for (let i = 0; i < 9; i++) pluckNote(ctx, E.mix, next + 5 * beat8 + i * 0.045, degMidi(root, sc, 14 - i), 0.14, 0.3 - i * 0.05);
          }
          n++;
          if (n % 8 === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += beat8 * 6;
        }
      },
    };
  },

  // Rain on the window: filtered noise beds (rain and a roof rumble), droplets, little plinks, quiet minor
  // chords, and distant thunder every 45–105 s.
  rain(ctx, E, rnd) {
    E.wet.gain.value = 0.4;
    const bed = loopSource(ctx, E, noiseLoop(ctx, 'pink')), bhp = ctx.createBiquadFilter(), blp = ctx.createBiquadFilter(), bg = ctx.createGain();
    bhp.type = 'highpass'; bhp.frequency.value = 350; blp.type = 'lowpass'; blp.frequency.value = 4200; bg.gain.value = 0.26;
    bed.connect(bhp); bhp.connect(blp); blp.connect(bg); bg.connect(E.dry);
    const roof = loopSource(ctx, E, noiseLoop(ctx, 'brown')), rlp = ctx.createBiquadFilter(), rg = ctx.createGain();
    rlp.type = 'lowpass'; rlp.frequency.value = 260; rg.gain.value = 0.2;
    roof.connect(rlp); rlp.connect(rg); rg.connect(E.dry);
    const drops = loopSource(ctx, E, dropletsBuf(ctx)), dg = ctx.createGain();
    dg.gain.value = 0.7; drops.connect(dg); dg.connect(E.dry);
    const padBus = ctx.createBiquadFilter();
    padBus.type = 'lowpass'; padBus.frequency.value = 850; padBus.connect(E.mix);
    const root = musicKey(rnd), sc = MSCALES.minor, prog = pickR(rnd, [[0, 5, 2, 6], [0, 3, 5, 4], [5, 3, 0, 4]]);
    let gust = ctx.currentTime + 1, plink = ctx.currentTime + 1.5, chord = ctx.currentTime + 1, k = 0, thunder = ctx.currentTime + 25 + rnd() * 30;
    return {
      tick(until) {
        while (gust < until) { wander(bg.gain, gust, 0.18, 0.34, rnd, 1.6); wander(blp.frequency, gust, 3000, 5200, rnd, 2); gust += 2.5 + rnd() * 3.5; }
        while (plink < until) {
          const o = ctx.createOscillator(), g = ctx.createGain(), f = 1300 + rnd() * 1400;
          o.frequency.setValueAtTime(f, plink); o.frequency.exponentialRampToValueAtTime(f * 0.7, plink + 0.07);
          g.gain.setValueAtTime(0, plink); g.gain.linearRampToValueAtTime(0.05 + rnd() * 0.05, plink + 0.003); g.gain.setTargetAtTime(0, plink + 0.005, 0.025);
          o.connect(g); toOut(ctx, g, E.mix, rnd() * 1.6 - 0.8); o.start(plink); o.stop(plink + 0.25);
          plink += 0.8 + rnd() * 3;
        }
        while (chord < until) {
          const deg = prog[k % prog.length], dur = 11 + rnd() * 3;
          padNote(ctx, padBus, chord, degMidi(root, sc, deg) - 12, dur, 0.03, 4, 2.2);
          for (const s of [2, 4]) padNote(ctx, padBus, chord + 0.3, nearPitch(degMidi(root, sc, deg + s), 60), dur, 0.018, 4, 2.2);
          k++; chord += dur;
        }
        while (thunder < until) {
          const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), t = thunder;
          s.buffer = noiseLoop(ctx, 'brown'); lp.type = 'lowpass'; lp.frequency.value = 140;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5 + rnd() * 0.3, t + 1.2 + rnd()); g.gain.setTargetAtTime(0, t + 2.4, 1.5);
          s.connect(lp); lp.connect(g); toOut(ctx, g, E.mix, rnd() - 0.5); s.start(t, rnd() * 4); s.stop(t + 12);
          thunder += 45 + rnd() * 60;
        }
      },
    };
  },

  // Forest morning: a breeze and a brook (filtered noise) and birds — chirp runs, whistled phrases,
  // trills and a distant dove — at random distances and positions.
  forest(ctx, E, rnd) {
    E.wet.gain.value = 0.5;
    const breeze = loopSource(ctx, E, noiseLoop(ctx, 'pink')), bbp = ctx.createBiquadFilter(), bg = ctx.createGain();
    bbp.type = 'bandpass'; bbp.frequency.value = 520; bbp.Q.value = 0.6; bg.gain.value = 0.1;
    breeze.connect(bbp); bbp.connect(bg); bg.connect(E.dry);
    const brook = loopSource(ctx, E, noiseLoop(ctx, 'white')), kbp = ctx.createBiquadFilter(), kg = ctx.createGain();
    kbp.type = 'bandpass'; kbp.frequency.value = 2300; kbp.Q.value = 0.7; kg.gain.value = 0.018;
    brook.connect(kbp); kbp.connect(kg); kg.connect(E.dry);
    lfo(ctx, E, 6.1, 0.0035, kg.gain); lfo(ctx, E, 9.7, 0.003, kg.gain);
    let gust = ctx.currentTime + 1, bird = ctx.currentTime + 0.8;
    const tone = (dest, t0, dur, f0, f1, amp) => {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(amp, t0 + dur * 0.18); e.gain.setTargetAtTime(0, t0 + dur * 0.62, dur * 0.18);
      o.connect(e); e.connect(dest); o.start(t0); o.stop(t0 + dur * 1.8);
    };
    const call = t => {
      const dist = 0.35 + rnd() * 0.65, g = ctx.createGain(), send = ctx.createGain(), r = rnd();
      g.gain.value = dist; send.gain.value = (1.15 - dist) * 0.9;
      toOut(ctx, g, E.dry, rnd() * 1.6 - 0.8); g.connect(send); send.connect(E.wet);
      if (r < 0.38) { // a run of quick chirps
        const n = 3 + Math.floor(rnd() * 6), base = 2900 + rnd() * 1700, upward = rnd() < 0.5;
        for (let i = 0; i < n; i++) { const tt = t + i * (0.085 + rnd() * 0.05), d = 0.05 + rnd() * 0.035; tone(g, tt, d, upward ? base : base * 1.45, upward ? base * 1.45 : base, 0.06); }
        return t + n * 0.14;
      }
      if (r < 0.7) { // a short whistled phrase
        const n = 3 + Math.floor(rnd() * 3), set = [2050, 2350, 2700, 3050, 3400].map(f => f * (0.92 + rnd() * 0.16));
        let tt = t;
        for (let i = 0; i < n; i++) { const d = 0.14 + rnd() * 0.16, f = pickR(rnd, set); tone(g, tt, d, f, f * (0.9 + rnd() * 0.25), 0.07); tt += d + 0.05 + rnd() * 0.08; }
        return tt;
      }
      if (r < 0.9) { // a fast trill
        const n = 14 + Math.floor(rnd() * 14), f = 3600 + rnd() * 900;
        for (let i = 0; i < n; i++) tone(g, t + i * 0.034, 0.026, f * (i % 2 ? 1.07 : 1), f * (i % 2 ? 1.02 : 1.04), 0.045);
        return t + n * 0.034;
      }
      g.gain.value = 0.32; send.gain.value = 0.9; // a distant dove
      for (let i = 0; i < 3; i++) tone(g, t + i * 0.55, 0.38, 540, 470, 0.14);
      return t + 1.8;
    };
    return {
      tick(until) {
        while (gust < until) { wander(bg.gain, gust, 0.05, 0.16, rnd, 1.8); wander(bbp.frequency, gust, 380, 760, rnd, 2.5); gust += 3 + rnd() * 4; }
        while (bird < until) { const end = call(bird); bird = Math.max(end, bird) + 0.4 + rnd() * 2.6; }
      },
    };
  },

  // Ocean shore: a low rumble, wind, and waves. Each wave is filtered noise whose cutoff and level rise
  // and fall, plus a hiss of foam as it breaks; sometimes a smaller wave follows.
  ocean(ctx, E, rnd) {
    E.wet.gain.value = 0.3;
    const rumble = loopSource(ctx, E, noiseLoop(ctx, 'brown')), rlp = ctx.createBiquadFilter(), rg = ctx.createGain();
    rlp.type = 'lowpass'; rlp.frequency.value = 190; rg.gain.value = 0.22;
    rumble.connect(rlp); rlp.connect(rg); rg.connect(E.dry);
    const wind = loopSource(ctx, E, noiseLoop(ctx, 'pink')), wbp = ctx.createBiquadFilter(), wg = ctx.createGain();
    wbp.type = 'bandpass'; wbp.frequency.value = 700; wbp.Q.value = 0.5; wg.gain.value = 0.04;
    wind.connect(wbp); wbp.connect(wg); wg.connect(E.dry);
    let next = ctx.currentTime + 0.3, gust = ctx.currentTime + 2;
    const wave = (t, strength) => {
      const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), rise = 2.3 + rnd() * 1.8, fall = 3.4 + rnd() * 3;
      s.buffer = noiseLoop(ctx, 'pink'); s.loop = true; lp.type = 'lowpass'; lp.Q.value = 0.3;
      lp.frequency.setValueAtTime(170, t); lp.frequency.exponentialRampToValueAtTime(800 + 1700 * strength, t + rise); lp.frequency.exponentialRampToValueAtTime(240, t + rise + fall);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.42 * strength, t + rise); g.gain.setTargetAtTime(0, t + rise + 0.15, fall / 3.2);
      s.connect(lp); lp.connect(g); toOut(ctx, g, E.mix, (rnd() - 0.5) * 0.7);
      s.start(t, rnd() * 5); s.stop(t + rise + fall * 2.4);
      const f = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), fg = ctx.createGain();
      f.buffer = noiseLoop(ctx, 'white'); f.loop = true; hp.type = 'highpass'; hp.frequency.value = 3600;
      fg.gain.setValueAtTime(0, t + rise * 0.8); fg.gain.linearRampToValueAtTime(0.06 * strength, t + rise + 0.3); fg.gain.setTargetAtTime(0, t + rise + 0.45, fall / 4);
      f.connect(hp); hp.connect(fg); toOut(ctx, fg, E.dry, (rnd() - 0.5) * 0.9);
      f.start(t + rise * 0.8, rnd() * 5); f.stop(t + rise + fall * 1.6);
      return rise;
    };
    return {
      tick(until) {
        while (gust < until) { wander(wg.gain, gust, 0.02, 0.07, rnd, 2); gust += 3 + rnd() * 4; }
        while (next < until) {
          const strength = 0.6 + rnd() * 0.4, rise = wave(next, strength);
          if (rnd() < 0.25) wave(next + rise + 0.9 + rnd(), strength * 0.6);
          next += 6.5 + rnd() * 5;
        }
      },
    };
  },

  /* ── the lo-fi family ── */
  // Slow minor-key jazz: rootless Rhodes voicings with a stereo tremolo, brushes, walking-ish upright bass.
  rhodes(ctx, E, rnd) {
    const root = musicKey(rnd), beat = 60 / (62 + rnd() * 8), bar = beat * 4, swing = 0.6;
    const progs = [
      [[0, 'm9'], [5, 'm9'], [10, 'dom13'], [3, 'maj9']],
      [[2, 'm7b5'], [7, 'dom9'], [0, 'm9'], [0, 'm11']],
      [[0, 'maj9'], [9, 'm9'], [2, 'm9'], [7, 'dom13']],
      [[5, 'maj9'], [4, 'm7'], [2, 'm9'], [0, 'maj9']],
      [[0, 'm9'], [8, 'maj9'], [10, 'dom9'], [0, 'm11']],
    ];
    const keys = ctx.createBiquadFilter();
    keys.type = 'lowpass'; keys.frequency.value = 3000; keys.Q.value = 0.3;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); keys.connect(p); p.connect(E.mix); lfo(ctx, E, 3.6, 0.45, p.pan); } else keys.connect(E.mix);
    E.wet.gain.value = 0.32;
    const wow = tapeWow(ctx, E, 0.27, 5);
    vinylBed(ctx, E, 0.13, 0.012);
    const kit = ctx.createBiquadFilter(), low = ctx.createGain();
    kit.type = 'lowpass'; kit.frequency.value = 6500; kit.connect(E.mix); low.gain.value = 1; low.connect(E.mix);
    const at8 = (t0, p) => swung(t0, p, beat, swing);
    const comps = [[[0, 7]], [[0, 3], [3, 5]], [[0, 5], [6, 2]], [[1, 6]], [[0, 2], [3, 5]]];
    let prog = pickR(rnd, progs), n = 0, next = ctx.currentTime + 0.15;
    return {
      tick(until) {
        while (next < until) {
          const t0 = next, [cr, q] = prog[n % 4], [ncr] = prog[(n + 1) % 4], r = root + cr;
          const chord = voicing(r, q, 63);
          for (const [p, len] of pickR(rnd, comps)) {
            const t = at8(t0, p) + rnd() * 0.015, vel = 0.05 * (0.8 + rnd() * 0.35);
            chord.forEach((m, i) => rhodesNote(ctx, keys, t + i * 0.016, m, len * beat * 0.5, vel, wow));
          }
          if (rnd() < 0.5) { // a short answering phrase on top
            const pool = QUAL[q].map(iv => nearPitch(r + iv, 74));
            let p = 2 + Math.floor(rnd() * 3);
            for (let i = 0; i < 2 + Math.floor(rnd() * 3) && p < 8; i++, p += 1 + (rnd() < 0.4 ? 1 : 0)) rhodesNote(ctx, keys, at8(t0, p), pickR(rnd, pool), beat * 0.6, 0.055, wow);
          }
          const bassM = nearPitch(r, 42), nextBass = nearPitch(root + ncr, 42);
          uprightNote(ctx, low, at8(t0, 0), bassM, beat * 1.7, 0.3);
          uprightNote(ctx, low, at8(t0, 4), rnd() < 0.6 ? bassM + 7 - (bassM + 7 > 50 ? 12 : 0) : bassM, beat * 1.2, 0.26);
          if (rnd() < 0.55) uprightNote(ctx, low, at8(t0, 7), nextBass + (rnd() < 0.5 ? -1 : 1), beat * 0.45, 0.2);
          kickDrum(ctx, kit, at8(t0, 0), 0.34);
          if (rnd() < 0.4) kickDrum(ctx, kit, at8(t0, 5), 0.22);
          brushSwish(ctx, kit, at8(t0, 2), 0.12, 0.24, -0.15); brushSwish(ctx, kit, at8(t0, 6), 0.13, 0.24, -0.15);
          for (let p = 0; p < 8; p++) if (p % 2 === 0 || rnd() < 0.6) noiseHit(ctx, kit, at8(t0, p), p % 2 ? 0.018 : 0.03, 'highpass', 5200, 0.6, 0.05, 0.3);
          n++;
          if (n % 8 === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += bar;
        }
      },
    };
  },

  // Head-nod tempo: piano stabs, a recurring vibraphone motif, walking upright bass and a dusty boom-bap kit.
  jazzhop(ctx, E, rnd) {
    const root = musicKey(rnd), beat = 60 / (84 + rnd() * 8), bar = beat * 4, swing = 0.62;
    const progs = [
      [[0, 'm9'], [5, 'dom9'], [0, 'm9'], [5, 'dom9']],
      [[2, 'm9'], [7, 'dom13'], [0, 'maj9'], [9, 'dom9']],
      [[0, 'm11'], [10, 'dom9'], [8, 'maj9'], [7, 'sus9']],
      [[5, 'maj9'], [4, 'm7'], [2, 'm9'], [7, 'dom13']],
    ];
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 5200; tone.Q.value = 0.3; tone.connect(E.mix);
    E.wet.gain.value = 0.24;
    const vib = ctx.createGain();
    vib.gain.value = 0.78; vib.connect(tone); lfo(ctx, E, 5.2, 0.22, vib.gain);
    vinylBed(ctx, E, 0.16, 0);
    const at8 = (t0, p) => swung(t0, p, beat, swing);
    const stabs = [[[3, 1], [6, 1]], [[0, 1], [3, 1], [7, 1]], [[1, 1], [4, 2]], [[3, 1], [5, 1], [6, 1]]];
    const kicks = [[0, 5], [0, 3, 5], [0, 4, 5], [0, 5, 7]];
    let prog = pickR(rnd, progs), n = 0, next = ctx.currentTime + 0.15, motif = null;
    const makeMotif = () => { const m = []; let p = Math.floor(rnd() * 2); while (p < 16) { m.push([p, Math.floor(rnd() * 5)]); p += 1 + Math.floor(rnd() * 3); } return m; };
    return {
      tick(until) {
        while (next < until) {
          const t0 = next, [cr, q] = prog[n % 4], [ncr] = prog[(n + 1) % 4], r = root + cr;
          const chord = voicing(r, q, 62);
          for (const [p, len] of pickR(rnd, stabs)) {
            const t = at8(t0, p) + rnd() * 0.01;
            chord.forEach((m, i) => feltNote(ctx, tone, t + i * 0.008, m, len * beat * 0.42, 0.075 * (0.85 + rnd() * 0.3), 1.7));
          }
          if (n % 8 === 0 || !motif) motif = makeMotif();
          if (Math.floor(n / 2) % 2 === 1) { // the vibes answer every other two bars, in the key's pentatonic
            const minorKey = prog.some(([c, qq]) => c === 0 && qq.startsWith('m'));
            const pent = (minorKey ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map(k => nearPitch(root + k, 76));
            for (const [p, k] of motif) if ((p >> 3) === n % 2) vibeNote(ctx, vib, at8(t0, p % 8), pent[k], 0.085 * (0.85 + rnd() * 0.3), 2.4, 0.25);
          }
          // walking bass: root, chord tones, then a step into the next root
          const b0 = nearPitch(r, 41), tones = QUAL[q].map(iv => nearPitch(r + iv, 44)), nb = nearPitch(root + ncr, 41);
          const walk = [b0, pickR(rnd, tones), pickR(rnd, tones), nb + (rnd() < 0.5 ? -1 : 1)];
          walk.forEach((m, i) => uprightNote(ctx, tone, at8(t0, i * 2), m, beat * 0.85, i ? 0.24 : 0.3));
          for (const p of pickR(rnd, kicks)) kickDrum(ctx, tone, at8(t0, p), p ? 0.45 : 0.55);
          snareHit(ctx, tone, at8(t0, 2), 0.2); snareHit(ctx, tone, at8(t0, 6), 0.21);
          for (let p = 0; p < 8; p++) noiseHit(ctx, tone, at8(t0, p), p % 2 ? 0.03 : 0.05, 'highpass', 7400, 0.7, p === 7 && rnd() < 0.3 ? 0.09 : 0.02, 0.3);
          n++;
          if (n % 8 === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += bar;
        }
      },
    };
  },

  // The lo-fi keys sound slowed down under steady rain: long chords, rim clicks, no hi-hats.
  rainkeys(ctx, E, rnd) {
    const root = musicKey(rnd), beat = 60 / (64 + rnd() * 6), bar = beat * 4, swing = 0.58;
    const progs = [[[0, 'm9'], [8, 'maj9'], [3, 'maj9'], [10, 'dom9']], [[0, 'm9'], [5, 'm9'], [0, 'm9'], [7, 'sus9']], [[9, 'm9'], [5, 'maj9'], [0, 'maj9'], [7, 'dom9']], [[0, 'm11'], [3, 'maj9'], [5, 'm9'], [10, 'dom13']]];
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 2800; tone.Q.value = 0.3; tone.connect(E.mix);
    E.wet.gain.value = 0.36;
    const wow = tapeWow(ctx, E, 0.22, 8);
    vinylBed(ctx, E, 0.18, 0);
    const rain = rainLayer(ctx, E, rnd, 0.85);
    const at8 = (t0, p) => swung(t0, p, beat, swing);
    let prog = pickR(rnd, progs), n = 0, next = ctx.currentTime + 0.2;
    return {
      tick(until) {
        rain(until);
        while (next < until) {
          const t0 = next, [cr, q] = prog[n % 4], r = root + cr;
          const chord = voicing(r, q, 62);
          const hits = pickR(rnd, [[[0, 8]], [[0, 5], [5, 3]], [[0, 3], [4, 4]]]);
          for (const [p, len] of hits) chord.forEach((m, i) => epNote(ctx, tone, at8(t0, p) + i * 0.02 + rnd() * 0.01, m, len * beat * 0.5, 0.055 * (0.85 + rnd() * 0.25), wow));
          if (rnd() < 0.35) {
            const pool = QUAL[q].map(iv => nearPitch(r + iv, 73));
            for (let i = 0, p = 4 + Math.floor(rnd() * 2); i < 3 && p < 8; i++, p++) epNote(ctx, tone, at8(t0, p), pickR(rnd, pool), beat * 0.55, 0.045, wow);
          }
          const bm = nearPitch(r, 40);
          bassNote(ctx, tone, at8(t0, 0), bm, beat * 2.6, 0.18);
          if (rnd() < 0.6) bassNote(ctx, tone, at8(t0, 5), bm + 7 > 47 ? bm - 5 : bm + 7, beat * 1.2, 0.13);
          kickDrum(ctx, tone, at8(t0, 0), 0.36);
          if (rnd() < 0.5) kickDrum(ctx, tone, at8(t0, 5), 0.24);
          rimClick(ctx, tone, at8(t0, 2), 0.07, -0.1); rimClick(ctx, tone, at8(t0, 6), 0.07, -0.1);
          n++;
          if (n % 8 === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += bar;
        }
      },
    };
  },

  // Bossa nova at lo-fi volume: nylon-string comping on the classic syncopation, thumb bass, rim clave, shaker.
  bossa(ctx, E, rnd) {
    const root = musicKey(rnd), beat = 60 / (124 + rnd() * 12), bar = beat * 4;
    const progs = [[[0, 'maj9'], [2, 'm9'], [7, 'dom9'], [0, 'six9']], [[0, 'maj9'], [0, 'maj9'], [2, 'm9'], [7, 'dom13']], [[2, 'm9'], [7, 'dom9'], [0, 'maj9'], [9, 'dom9']], [[0, 'm9'], [5, 'dom9'], [10, 'maj9'], [3, 'maj9']]];
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 4400; tone.Q.value = 0.3; tone.connect(E.mix);
    E.wet.gain.value = 0.26;
    vinylBed(ctx, E, 0.14, 0.008);
    const at8 = (t0, p) => t0 + p * beat * 0.5, at16 = (t0, p) => t0 + p * beat * 0.25;
    const hitA = [0, 2, 5, 7], hitB = [1, 4, 6]; // the two-bar comping figure, in eighths
    const clave = [[0, 3, 6], [2, 4]];
    let prog = pickR(rnd, progs), n = 0, next = ctx.currentTime + 0.15;
    return {
      tick(until) {
        while (next < until) {
          const t0 = next, [cr, q] = prog[n % 4], r = root + cr, half = n % 2;
          const chord = voicing(r, q, 60);
          for (const p of half ? hitB : hitA) {
            const t = at8(t0, p);
            chord.forEach((m, i) => nylonNote(ctx, tone, t + i * 0.011, m, 0.17 * (0.85 + rnd() * 0.25), 0.15 - i * 0.05, beat * 0.42));
          }
          const bm = nearPitch(r, 40);
          nylonNote(ctx, tone, at8(t0, 0), bm, 0.3, -0.1, beat * 1.7);
          nylonNote(ctx, tone, at8(t0, 4), bm + 7 > 47 ? bm - 5 : bm + 7, 0.26, -0.1, beat * 1.7);
          kickDrum(ctx, tone, at8(t0, 0), 0.2); kickDrum(ctx, tone, at8(t0, 4), 0.16);
          for (const p of clave[half]) rimClick(ctx, tone, at8(t0, p), 0.055, 0.2);
          for (let p = 0; p < 16; p++) shakerHit(ctx, tone, at16(t0, p), p % 4 === 0 ? 0.03 : p % 2 ? 0.014 : 0.02, 0.35);
          if (half === 1 && rnd() < 0.4) { // a soft vibraphone line answers now and then
            const pool = QUAL[q].map(iv => nearPitch(r + iv, 74));
            for (let i = 0; i < 3; i++) vibeNote(ctx, tone, at8(t0, 2 + i * 2), pickR(rnd, pool), 0.05, 2.2, -0.2);
          }
          n++;
          if (n % 8 === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += bar;
        }
      },
    };
  },

  // Quiet solo piano: rolling left hand, a simple tune on top, tape hiss, no drums.
  felt(ctx, E, rnd) {
    const root = musicKey(rnd), beat = 60 / (56 + rnd() * 8), bar = beat * 4;
    const progs = [[[0, 'add9'], [7, 'sus9'], [9, 'madd9'], [5, 'maj7']], [[5, 'maj7'], [0, 'add9'], [7, 'sus9'], [9, 'madd9']], [[0, 'maj7'], [4, 'm7'], [5, 'maj7'], [7, 'sus9']], [[9, 'madd9'], [5, 'maj7'], [0, 'add9'], [7, 'add9']]];
    E.wet.gain.value = 0.42;
    vinylBed(ctx, E, 0, 0.016);
    const out = ctx.createGain(); out.gain.value = 1; out.connect(E.mix);
    const scale = [0, 2, 4, 5, 7, 9, 11];
    let prog = pickR(rnd, progs), n = 0, next = ctx.currentTime + 0.2, mel = 72 + (root % 12);
    return {
      tick(until) {
        while (next < until) {
          const t0 = next, [cr, q] = prog[n % 4], r = root + cr;
          const lo = nearPitch(r, 45), fifth = lo + 7, top = QUAL[q][QUAL[q].length - 1];
          [lo, fifth, nearPitch(r + top, 57), fifth].forEach((m, i) => feltNote(ctx, out, t0 + i * beat + rnd() * 0.02, m, beat * 2.2, (i ? 0.1 : 0.13) * (0.9 + rnd() * 0.2)));
          if (rnd() < 0.82) {
            const tones = QUAL[q].map(iv => nearPitch(r + iv, mel)), rhythm = pickR(rnd, [[0, 2], [0, 1.5, 3], [1, 2, 3], [0, 3], [0]]);
            for (const b of rhythm) {
              let m = rnd() < 0.6 ? pickR(rnd, tones) : nearPitch(root + pickR(rnd, scale), mel);
              m = clamp(m, 67, 84); mel = m;
              feltNote(ctx, out, t0 + b * beat + rnd() * 0.02, m, beat * (rhythm.length === 1 ? 3.5 : 1.6), 0.12 * (0.85 + rnd() * 0.25));
            }
          }
          n++;
          if (n % 8 === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += bar;
        }
      },
    };
  },

  // Brighter and a little quicker: major-key Rhodes, muted guitar licks, shaker and an easy beat.
  chillhop(ctx, E, rnd) {
    const root = musicKey(rnd), beat = 60 / (88 + rnd() * 8), bar = beat * 4, swing = 0.55;
    const progs = [[[0, 'maj9'], [9, 'm9'], [2, 'm9'], [7, 'dom13']], [[5, 'maj9'], [7, 'dom9'], [4, 'm7'], [9, 'm9']], [[0, 'six9'], [5, 'maj9'], [2, 'm9'], [7, 'sus9']], [[2, 'm9'], [7, 'dom9'], [0, 'maj9'], [0, 'six9']]];
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 6800; tone.Q.value = 0.3; tone.connect(E.mix);
    E.wet.gain.value = 0.2;
    const wow = tapeWow(ctx, E, 0.31, 3);
    vinylBed(ctx, E, 0.1, 0);
    const at8 = (t0, p) => swung(t0, p, beat, swing), at16 = (t0, p) => t0 + p * beat * 0.25 + (p % 2 ? (swing - 0.5) * beat * 0.5 : 0);
    const majPent = [0, 2, 4, 7, 9];
    let prog = pickR(rnd, progs), n = 0, next = ctx.currentTime + 0.15;
    return {
      tick(until) {
        while (next < until) {
          const t0 = next, [cr, q] = prog[n % 4], r = root + cr;
          const chord = voicing(r, q, 64);
          for (const [p, len] of pickR(rnd, [[[0, 3], [3, 5]], [[0, 6], [7, 1]], [[1, 3], [4, 4]]])) chord.forEach((m, i) => rhodesNote(ctx, tone, at8(t0, p) + i * 0.012 + rnd() * 0.01, m, len * beat * 0.5, 0.055 * (0.85 + rnd() * 0.3), wow));
          if (n % 2 === 1) { // a muted-guitar lick in the second bar of each pair
            let p = 2 + Math.floor(rnd() * 4);
            for (let i = 0; i < 4 + Math.floor(rnd() * 4) && p < 16; i++, p += 1 + (rnd() < 0.3 ? 1 : 0)) nylonNote(ctx, tone, at16(t0, p), nearPitch(root + pickR(rnd, majPent), 69), 0.13 * (0.85 + rnd() * 0.3), 0.35, 0.1);
          }
          const bm = nearPitch(r, 40);
          bassNote(ctx, tone, at8(t0, 0), bm, beat * 1.2, 0.2);
          bassNote(ctx, tone, at8(t0, 3), bm + 12, beat * 0.4, 0.13);
          bassNote(ctx, tone, at8(t0, 5), bm + 7 > 47 ? bm - 5 : bm + 7, beat * 0.8, 0.16);
          for (const p of pickR(rnd, [[0, 3, 5], [0, 5], [0, 3, 4]])) kickDrum(ctx, tone, at8(t0, p), p ? 0.42 : 0.5);
          snareHit(ctx, tone, at8(t0, 2), 0.17); snareHit(ctx, tone, at8(t0, 6), 0.18);
          for (let p = 0; p < 16; p++) noiseHit(ctx, tone, at16(t0, p), p % 4 === 0 ? 0.04 : p % 2 ? 0.016 : 0.026, 'highpass', 7600, 0.7, 0.016, 0.3);
          for (let p = 0; p < 8; p++) if (p % 2) shakerHit(ctx, tone, at8(t0, p), 0.02, -0.3);
          n++;
          if (n % 8 === 0 && rnd() < 0.5) prog = pickR(rnd, progs);
          next += bar;
        }
      },
    };
  },
};

/** Music bus: volume → gentle compressor → speakers. Shared by live and offline renders. */
function musicBus(ctx, level) {
  const comp = ctx.createDynamicsCompressor(), v = ctx.createGain(), hp = ctx.createBiquadFilter();
  comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.02; comp.release.value = 0.35;
  hp.type = 'highpass'; hp.frequency.value = 24; hp.Q.value = 0.6; // keeps DC and sub-bass rumble out
  v.gain.value = level; v.connect(hp); hp.connect(comp); comp.connect(ctx.destination);
  return v;
}
// Volume slider (0–1) → gain. Squaring it makes the slider feel even to the ear.
const musicLevel = v => Math.pow(clamp(v, 0, 1), 2);

/** Test hook: render a style offline and describe the result (and a small WAV for listening or spectrograms). */
async function renderMusicOffline(style, secs = 12, sr = 44100, seed = 7, wavRate = 22050) {
  const oac = new OfflineAudioContext(2, Math.round(secs * sr), sr), r = makeRng(seed);
  const bus = musicBus(oac, musicLevel(0.7));
  const eng = makeEngine(style, oac, bus, () => r.next());
  eng.tick(secs);
  const t0 = performance.now(), buf = await oac.startRendering(), ms = performance.now() - t0;
  const L = buf.getChannelData(0), Rr = buf.getChannelData(1), n = L.length;
  let peak = 0, sum = 0, nan = 0, clip = 0, dc = 0;
  const perSec = [];
  for (let s = 0; s < Math.floor(secs); s++) {
    let a = 0;
    for (let i = s * sr; i < (s + 1) * sr; i++) a += L[i] * L[i] + Rr[i] * Rr[i];
    perSec.push(Math.sqrt(a / (2 * sr)));
  }
  for (let i = 0; i < n; i++) {
    const a = L[i], b = Rr[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) { nan++; continue; }
    const m = Math.max(Math.abs(a), Math.abs(b));
    if (m > peak) peak = m;
    if (m >= 0.999) clip++;
    sum += a * a + b * b; dc += a + b;
  }
  const out = { style, secs, renderMs: Math.round(ms), peak: +peak.toFixed(4), rms: +Math.sqrt(sum / (2 * n)).toFixed(4), dc: +(dc / (2 * n)).toFixed(5), nan, clip, quietestSecond: +Math.min(...perSec.slice(3)).toFixed(4), loudestSecond: +Math.max(...perSec).toFixed(4) };
  // mono WAV at a lower rate for spectrograms (box-filter decimation is fine for a picture)
  const k = Math.max(1, Math.round(sr / wavRate)), m = Math.floor(n / k), pcm = new Int16Array(m);
  for (let i = 0; i < m; i++) { let a = 0; for (let j = 0; j < k; j++) a += (L[i * k + j] + Rr[i * k + j]) * 0.5; pcm[i] = clamp(Math.round((a / k) * 32767), -32768, 32767); }
  const head = new DataView(new ArrayBuffer(44)), rate = Math.round(sr / k), w = (o, s) => { for (let i = 0; i < s.length; i++) head.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); head.setUint32(4, 36 + m * 2, true); w(8, 'WAVE'); w(12, 'fmt '); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true); w(36, 'data'); head.setUint32(40, m * 2, true);
  const bytes = new Uint8Array(44 + m * 2);
  bytes.set(new Uint8Array(head.buffer), 0); bytes.set(new Uint8Array(pcm.buffer), 44);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  out.wav = btoa(bin);
  return out;
}

/* ── player ── */
// The music player: owns the live engine, the shared bus and the <audio> element for a file of the
// player's own. state is 'off', 'waiting' (for a click), 'playing' or 'paused'.
const Music = {
  eng: null, bus: null, busCtx: null, timer: 0, el: null, elURL: '', state: 'off', ownBlob: null,
  // Start (or keep) the chosen style: build the bus once per audio context, set the volume, and run
  // the engine's scheduler every 250 ms, always 1.4 s ahead of the audio clock.
  async start() {
    if (S.music === 'off' || document.hidden) return;
    if (S.music === 'own') { this.startOwn(); return; }
    if (this.el && !this.el.paused) this.el.pause();
    const ac = audioCtx();
    if (!ac) { UI.toast('This browser cannot play generated music.'); return; }
    if (!this.bus || this.busCtx !== ac) { this.bus = musicBus(ac, 0); this.busCtx = ac; }
    this.bus.gain.setTargetAtTime(musicLevel(S.musicVolume), ac.currentTime, 0.12);
    if (this.eng && this.eng.style === S.music && this.timer) { this.refreshState(); return; }
    this.dropEngine(1.2);
    this.eng = makeEngine(S.music, ac, this.bus, Math.random);
    clearInterval(this.timer);
    const run = () => { if (this.eng) this.eng.tick(ac.currentTime + 1.4); this.refreshState(); };
    run();
    this.timer = setInterval(run, 250);
  },
  // Work out the current state; refresh the music button and menu when it changed.
  refreshState() {
    const was = this.state;
    if (S.music === 'off') this.state = 'off';
    else if (S.music === 'own') this.state = this.el && !this.el.paused ? 'playing' : 'waiting';
    else this.state = this.timer && this.busCtx && this.busCtx.state === 'running' ? 'playing' : this.timer ? 'waiting' : 'paused';
    if (was !== this.state) UI.updateMusic();
  },
  // Fade the current engine out and forget it.
  dropEngine(fade) {
    if (!this.eng) return;
    const e = this.eng;
    this.eng = null;
    e.stop(this.busCtx.currentTime, fade);
  },
  // Stop everything: the scheduler, the engine and the audio file.
  halt(fade = 1.2) { clearInterval(this.timer); this.timer = 0; this.dropEngine(fade); if (this.el && !this.el.paused) this.el.pause(); },
  // Play the player's own file on a loop (from memory, else from IndexedDB); ask for one if there is none.
  async startOwn() {
    this.halt(0.8);
    if (!this.el) {
      let blob = this.ownBlob;
      if (!blob) blob = await Local.getImg(MUSIC_OWN_KEY).catch(() => null);
      if (!blob) { UI.toast('Choose a music file to play.', 5000, { label: 'Choose', run: () => this.pickFile() }); this.refreshState(); return; }
      this.ownBlob = blob;
      this.el = new Audio();
      this.el.loop = true;
      this.elURL = URL.createObjectURL(blob);
      this.el.src = this.elURL;
      this.el.addEventListener('play', () => this.refreshState());
      this.el.addEventListener('pause', () => this.refreshState());
      this.el.addEventListener('error', () => { UI.toast('That music file could not be played here. Try an MP3 or M4A.', 6000); this.refreshState(); });
    }
    this.el.volume = musicLevel(S.musicVolume);
    try { await this.el.play(); } catch { /* waits for the next tap or click */ }
    this.refreshState();
  },
  // Choose a style ('off' stops the music), remember it, and start or stop accordingly.
  set(style) {
    if (!MUSIC_STYLES.some(m => m[0] === style)) style = 'off';
    S.music = style;
    if (style !== 'off') S.musicLast = style;
    saveSettings(S);
    if (style === 'off') this.halt();
    else this.start();
    this.refreshState();
    UI.updateMusic();
  },
  // Set the volume (0–1) for generated music and the audio file alike.
  setVolume(v) {
    S.musicVolume = clamp(Number(v) || 0, 0, 1);
    saveSettings(S);
    if (this.bus) this.bus.gain.setTargetAtTime(musicLevel(S.musicVolume), this.busCtx.currentTime, 0.06);
    if (this.el) this.el.volume = musicLevel(S.musicVolume);
    UI.updateMusic();
  },
  // M key and the music button: turn music off, or back on to the last style.
  toggle() {
    this.set(S.music === 'off' ? (S.musicLast && S.musicLast !== 'off' ? S.musicLast : 'pads') : 'off');
    UI.toast(S.music === 'off' ? 'Music off' : `Music: ${musicLabel(S.music)}`, 1800);
  },
  /** called on every pointer or key press: browsers only let sound start after one */
  kick() {
    if (S.music === 'off' || document.hidden) return;
    if (S.music === 'own') { if (!this.el || this.el.paused) this.startOwn(); return; }
    const ac = this.busCtx;
    if (!this.timer || !ac) { this.start(); return; }
    if (ac.state !== 'running') ac.resume().then(() => this.refreshState(), () => {});
  },
  // Pause while the tab is hidden; resume when it is shown again.
  visibility() {
    if (document.hidden) { if (this.timer || (this.el && !this.el.paused)) { this.halt(0.3); this.state = 'paused'; UI.updateMusic(); } }
    else if (S.music !== 'off' && this.state === 'paused') this.start();
  },
  // Open the file picker for a music file.
  pickFile() { const f = $('#musicFile'); if (f) f.click(); },
  // Use a chosen file: check it is audio and under 60 MB, play it, and keep it for next time.
  useFile(file) {
    if (!file) return;
    if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(file.name)) { UI.toast('That file is not an audio file.'); return; }
    if (file.size > 60e6) { UI.toast('Pick a music file under 60 MB.'); return; }
    if (this.el) { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); this.el = null; }
    if (this.elURL) { URL.revokeObjectURL(this.elURL); this.elURL = ''; }
    this.ownBlob = file;
    S.musicOwnName = (file.name || 'My music').slice(0, 80);
    this.set('own'); // starts playing inside the same user gesture where browsers require it
    Store.putImage(MUSIC_OWN_KEY, file).then(ok => { if (!ok) UI.toast('This browser could not keep the file, so choose it again next time.', 6000); });
  },
  // Re-apply the settings (after the Settings dialog changed or restored them).
  apply() { if (S.music === 'off') this.halt(); else if (this.timer || (this.el && !this.el.paused)) this.start(); this.setVolume(S.musicVolume); },
};
