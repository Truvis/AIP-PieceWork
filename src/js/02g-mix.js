// 02g-mix.js: keeps puzzles varied. Remembers which pictures have been played, and picks the next one so
// that no picture comes back before the others have had their turn and neighbours in time differ in
// subject, colour and cut.
//
// Why not simply pick at random: the catalogue is uneven (61 of its 282 pictures are wilderness, 7 are
// food) and a random draw repeats early: after 21 draws from 282 pictures the odds are better than even
// that some picture has come up twice.
/* ───────────────────────── variety ───────────────────────── */

// Attach each picture's main colour (02g-mix-data.js). A table of another length belongs to another
// catalogue and is ignored: colours then simply play no part in the choice.
if (PHOTO_TONES.length === PHOTOS.length) PHOTOS.forEach((p, i) => { p.tone = PHOTO_TONES[i]; });

// The key a picture is remembered by: 'photo:tiger-at-rest', 'sample:ridge-1'. Uploads are not tracked.
const pictureKey = src => (src && (src.kind === 'photo' || src.kind === 'sample') ? src.kind + ':' + src.id : null);
const itemKey = it => (PHOTO_INDEX.get(it.id) === it ? 'photo:' : 'sample:') + it.id;

const HISTORY_KEY = 'piecework:history:v1';
// Everything played in this browser, kept apart from the saved puzzles so that deleting a finished puzzle
// does not make its picture look new. seen: key → { at: last started, done: last finished, n: times started }.
// recent: the last 24 pictures and cuts started, oldest first (more than there are families, 16 with the
// illustrations, so that every family gets its turn).
const Played = {
  seen: {}, recent: [], loaded: false,
  load() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const h = JSON.parse(lsGet(HISTORY_KEY) || '{}');
      if (h.seen && typeof h.seen === 'object') this.seen = h.seen;
      if (Array.isArray(h.recent)) this.recent = h.recent.filter(r => r && typeof r === 'object').slice(-24);
    } catch { /* start afresh */ }
  },
  save() { lsSet(HISTORY_KEY, JSON.stringify({ seen: this.seen, recent: this.recent })); },
  // A puzzle was started, or finished.
  started(src, cut) {
    this.load();
    const key = pictureKey(src);
    if (key) { const s = this.seen[key] || { n: 0 }; this.seen[key] = { ...s, at: Date.now(), n: (s.n || 0) + 1 }; }
    const it = src && (src.kind === 'photo' ? photoById(src.id) : src.kind === 'sample' ? DRAWN_INDEX.get(src.id) : null);
    this.recent.push({ key, fam: it ? it.family.id : null, tone: (it && it.tone) || null, cut: cut || null });
    this.recent = this.recent.slice(-24);
    this.save();
  },
  finished(src) {
    this.load();
    const key = pictureKey(src);
    if (key) { this.seen[key] = { n: 1, at: Date.now(), ...this.seen[key], done: Date.now() }; this.save(); }
  },
  // Learn from saved puzzles made before this list existed (or synced from another device).
  learn(recs) {
    this.load();
    let any = false;
    for (const r of recs) {
      const key = pictureKey(r.source);
      if (!key || this.seen[key]) continue;
      this.seen[key] = { n: 1, at: r.created || r.updated || 1, ...(r.stats && r.stats.completedAt ? { done: r.stats.completedAt } : {}) };
      any = true;
    }
    if (any) this.save();
  },
  has(it) { this.load(); return !!this.seen[itemKey(it)]; },
  // The same as far as the gallery may tell: the picture of a mystery puzzle must not be the one that has just
  // been marked as played (unless it had been played before).
  shows(it) { const k = itemKey(it); return this.has(it) && !(this.seen[k].n <= 1 && Store.list().some(r => isSecret(r) && pictureKey(r.source) === k)); },
  isDone(it) { this.load(); const s = this.seen[itemKey(it)]; return !!(s && s.done); },
};

const Mix = {
  // Pictures suggested on this visit but not (yet) started, so pressing Surprise me again and again also
  // walks through everything before repeating.
  offered: new Set(), trail: [],

  // The next picture from a list of catalogue items:
  //   1. one never played or offered; once those run out, one of the third played longest ago;
  //   2. from a family not seen for the longest time (so 61 wilderness pictures do not drown 7 of food);
  //   3. preferably in another main colour than the last two.
  next(items, rnd = Math.random) {
    Played.load();
    if (!items.length) return null;
    let pool = items.filter(it => !Played.has(it) && !this.offered.has(itemKey(it)));
    if (!pool.length) {
      // Everything here has been played or offered: go by age. Never the picture that was on last.
      const last = this.trail.length ? this.trail[this.trail.length - 1].key : (Played.recent.length ? Played.recent[Played.recent.length - 1].key : null);
      const rest = items.filter(it => !this.offered.has(itemKey(it)));
      if (!rest.length) for (const it of items) this.offered.delete(itemKey(it));
      const old = (rest.length ? rest : items).filter(it => items.length === 1 || itemKey(it) !== last);
      const at = it => (Played.seen[itemKey(it)] || {}).at || 0;
      old.sort((a, b) => at(a) - at(b));
      pool = old.slice(0, Math.max(1, Math.ceil(old.length / 3)));
      if (!pool.length) pool = items;
    }
    const past = [...Played.recent, ...this.trail].slice(-24);
    // How long ago (in puzzles) a value was last seen; never = beyond the end of the list.
    const age = (field, v) => { for (let i = past.length - 1; i >= 0; i--) if (past[i][field] === v) return past.length - 1 - i; return 99; };
    const fams = [...new Set(pool.map(it => it.family.id))];
    const oldest = Math.max(...fams.map(f => age('fam', f)));
    const fam = pickFrom(fams.filter(f => age('fam', f) === oldest), rnd);
    let cand = pool.filter(it => it.family.id === fam);
    const other = cand.filter(it => !it.tone || age('tone', it.tone) >= 2);
    if (other.length) cand = other;
    const it = pickFrom(cand, rnd);
    this.offered.add(itemKey(it));
    this.trail.push({ key: itemKey(it), fam: it.family.id, tone: it.tone || null });
    this.trail = this.trail.slice(-24);
    return it;
  },
  // The next cut style: one of those not used for the longest time.
  nextCut(ids = CUTS.map(c => c.id), rnd = Math.random) {
    Played.load();
    const age = c => { for (let i = Played.recent.length - 1; i >= 0; i--) if (Played.recent[i].cut === c) return Played.recent.length - 1 - i; return 99; };
    const oldest = Math.max(...ids.map(age));
    return pickFrom(ids.filter(c => age(c) === oldest), rnd);
  },
  // A puzzle was started: what was merely offered before no longer steers the choice.
  began() { this.trail = []; },

  // A fixed order that mixes the families evenly: each step takes from the family with the largest share
  // still to come, never one of the last two. Used for the gallery's first page and for the puzzle of the day.
  order(items, seed) {
    const rng = makeRng(seed), by = new Map();
    for (const it of items) { if (!by.has(it.family.id)) by.set(it.family.id, []); by.get(it.family.id).push(it); }
    const q = [...by.entries()].map(([id, list]) => ({ id, list: rng.shuffle(list.slice()), total: list.length }));
    const out = [];
    let a = null, b = null;
    while (out.length < items.length) {
      const live = q.filter(f => f.list.length), free = live.filter(f => f.id !== a && f.id !== b);
      const from = free.length ? free : live.filter(f => f.id !== a).length ? live.filter(f => f.id !== a) : live;
      // (the small random part keeps the families from falling into a fixed rhythm)
      let best = from[0], bs = -1;
      for (const f of from) { const s = f.list.length / f.total + rng.range(0, 0.06); if (s > bs) { bs = s; best = f; } }
      out.push(best.list.pop());
      b = a; a = best.id;
    }
    // Towards the end the biggest family can be left over and follow itself. Swap such a picture with one
    // from elsewhere (the end counts as next to the start, because the puzzle of the day goes round).
    const n = out.length, fam = i => out[(i + n) % n].family.id, clash = i => fam(i) === fam(i - 1) || fam(i) === fam(i + 1);
    for (let i = 0; n > 3 && i < n; i++) if (fam(i) === fam(i + 1)) {
      for (let j = 0; j < n; j++) {
        [out[i], out[j]] = [out[j], out[i]];
        if (!clash(i) && !clash(j)) break;
        [out[i], out[j]] = [out[j], out[i]];
      }
    }
    return out;
  },
  // Today's puzzle: the same picture and cut for everyone with this version on the same calendar day, and
  // no picture twice until every one has had its day.
  daily(date = new Date()) {
    const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5);
    this.days ||= this.order(PHOTO_SHOWN, 20260101);
    const n = this.days.length;
    return { day, item: this.days[((day % n) + n) % n], cut: CUTS[(day * 3 + Math.floor(day / n)) % CUTS.length].id, seed: hashStr('day:' + day) };
  },
};
const pickFrom = (arr, rnd) => arr[Math.min(arr.length - 1, Math.floor(rnd() * arr.length))];
