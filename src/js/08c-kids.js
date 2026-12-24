// 08c-kids.js: Kids mode, a simpler game on the same table, for children who cannot read yet.
//
// What it changes, and why (sources in docs/RESEARCH.md):
//   - pick a picture, tap it, play. Four sizes (6, 12, 24, 48 pieces), chosen by a drawing of the size;
//   - pieces never turn, lie beside the frame instead of around it, and are as big as the screen allows;
//   - drag a piece, or tap it and tap where it goes: small children find precise dragging hard;
//   - the view never moves, so no piece can get lost; pieces click in from further away;
//   - the picture shows faintly in the frame, and help comes by itself after a quiet while;
//   - no timer, no scores, no messages to read; the finished picture stays until the child moves on;
//   - leaving takes a long press, so small hands do not end up in the settings.
// It is the same engine: Kids mode replaces some settings while it is on (KIDS_SETTINGS) and puts them back
// afterwards. Its puzzles are saved like any other, marked rec.kids, and kept off the grown-ups' table.
/* ───────────────────────── kids mode ───────────────────────── */

const KIDS_COUNTS = [6, 12, 24, 48];
const KIDS_CUTS = ['classic', 'organic', 'mixed'];
const KIDS_SETTINGS = {
  snap: 'loose', snapPreview: true, joinFlash: true, snapFrame: true, lockPlaced: true, ghost: 0.3, frameOutline: true,
  pickup: 'click', touchPickup: 'tap', emptyDrag: 'pan', edges: 'pronounced', autoUpright: false, hintPan: false, showTimer: false,
};
// Chosen by eye: one clear, friendly subject, bright, and different from edge to edge.
const KIDS_PHOTOS = ['tiger-at-rest', 'sea-turtle', 'toucan', 'kitten-in-a-basket', 'strawberries', 'rusty-truck', 'jellyfish', 'fetch', 'superb-parrot',
  'leaf-garland', 'cheetah', 'pineapple-pool', 'river-otters', 'spaniel-in-autumn', 'yellow-daisy', 'blue-and-yellow-macaw', 'rocket-launch', 'walrus-beach',
  'pug-in-a-blanket', 'little-owl', 'apricots', 'open-road', 'lion-s-mane', 'happy-dog', 'gouldian-finch', 'little-pumpkin', 'polar-bear', 'harbour-cat',
  'hummingbird', 'picture-frames', 'elephant', 'windswept-pony', 'daisies', 'blueberries', 'red-fox', 'pony-herd', 'crimson-rosella', 'emerald-gorge',
  'seal-on-the-rocks', 'chestnut-horse', 'limes', 'bubble-nebula', 'orange-facade', 'beach-road-from-above'];
const KIDS_DRAWN = ['balloons-2', 'reef-1', 'planets-1', 'lighthouse-1', 'snowvillage-2', 'fireworks-3', 'koi-1', 'regatta-2', 'balloons-4', 'reef-8',
  'planets-8', 'village-1', 'lanterns-9', 'meadow-2', 'books-1'];

const Kids = {
  helpedAt: 0, holdT: 0, peekT: 0, laidFor: 0,
  // The pictures on offer. Without the photo files only the illustrations are.
  pool(photos = true) {
    const p = photos ? KIDS_PHOTOS.map(photoById).filter(x => x && !x.hidden) : [];
    return [...p, ...KIDS_DRAWN.map(id => DRAWN_INDEX.get(id)).filter(Boolean)];
  },
  // The screen area the big buttons cover: below the table, or at its left side on a phone held sideways.
  insets() {
    const n = [$('#kidsBar'), $('#kidsDone')].find(x => x && !x.hidden && x.offsetWidth);
    const o = { top: 14, bottom: 14, left: 14, right: 14 };
    if (n) { const r = n.getBoundingClientRect(); if (r.width > r.height) o.bottom = Math.max(14, R.h - r.top + 10); else o.left = r.right + 10; }
    return o;
  },
  viewAspect() { const i = this.insets(); return Math.max(0.2, (R.w - i.left - i.right) / Math.max(50, R.h - i.top - i.bottom)); },

  // The screen changed shape. After a real change (a tablet turned round) the loose pieces are laid out
  // again, because what fitted beside the frame now belongs below it.
  resized() {
    if (!Game.pz) return;
    const a = this.viewAspect();
    if (this.laidFor && Math.max(a / this.laidFor, this.laidFor / a) > 1.35 && this.onTable() && !Game.pz.complete && !Input.held) this.tidy();
    fitAll(false);
  },
  // Lay the loose pieces out for the screen as it is now.
  tidy() { this.laidFor = this.viewAspect(); Game.pz.besideFrame(makeRng((Date.now() & 0x7fffffff) >>> 0), this.laidFor); R.cacheOK = false; },

  init() {
    $('#kPics').addEventListener('click', () => this.pick());
    $('#kHelp').addEventListener('click', () => this.help());
    $('#kPeek').addEventListener('click', () => this.peek());
    $('#kSound').addEventListener('click', () => { setSetting('sound', !S.sound); this.paint(); Sound.snap(); });
    $('#kNext').addEventListener('click', () => this.next());
    $('#kMore').addEventListener('click', () => this.pick());
    const d = $('#dlgKids');
    // Escape goes back to the puzzle on the table, but only if it is one of the child's.
    d.addEventListener('cancel', e => { if (!this.onTable()) e.preventDefault(); });
    $('#kidsBack').addEventListener('click', () => d.close());
    for (const n of KIDS_COUNTS) {
      const b = el('button', { type: 'button', class: 'kcount', role: 'radio', 'data-n': n, 'aria-label': `${n} pieces` }, el('span', { class: 'kgrid', 'aria-hidden': 'true' }), el('b', { text: String(n) }));
      const [c, r] = { 6: [3, 2], 12: [4, 3], 24: [6, 4], 48: [8, 6] }[n], g = $('.kgrid', b);
      g.style.gridTemplateColumns = `repeat(${c}, 1fr)`;
      for (let i = 0; i < c * r; i++) g.append(el('i'));
      b.addEventListener('click', () => { S.kidsN = n; saveSettings(S); this.marks(); });
      $('#kidsCounts').append(b);
    }
    for (const b of $$('.kexit')) this.holdButton(b);
  },
  // Leaving needs a press of a second and a half (mouse, touch, or Enter / Space held down).
  holdButton(b) {
    const start = e => { if (e.type === 'keydown' && (e.repeat || !['Enter', 'Space'].includes(e.code))) return; e.preventDefault(); clearTimeout(this.holdT); b.classList.add('holding'); this.holdT = setTimeout(() => { b.classList.remove('holding'); this.leave(); }, 1500); };
    const stop = () => { clearTimeout(this.holdT); b.classList.remove('holding'); };
    for (const ev of ['pointerdown', 'keydown']) b.addEventListener(ev, start);
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(ev, stop);
    b.addEventListener('contextmenu', e => e.preventDefault());
  },
  onTable() { return !!(Game.pz && Game.rec && Game.rec.kids && !Game.away); },
  // Reflect the state of the mode: the page class, the bar or the finish buttons, the sound button.
  paint() {
    document.body.classList.toggle('kids', S.kids);
    const done = S.kids && this.onTable() && Game.pz.complete;
    $('#kidsBar').hidden = !S.kids || !!done;
    $('#kidsDone').hidden = !done;
    const b = $('#kSound');
    b.replaceChildren(); b.insertAdjacentHTML('afterbegin', icon(S.sound ? 'sound' : 'soundOff'));
    b.setAttribute('aria-pressed', String(S.sound)); b.setAttribute('aria-label', S.sound ? 'Sound is on' : 'Sound is off');
    Trays.layout();
  },

  // Switch the mode on. The puzzle on the table is saved and waits for the grown-up's return.
  async enter() {
    if (!S.kids) {
      if (Input.held) dropHeld();
      if (Game.rec && !Game.rec.kids) lsSet('piecework:adultlast', Game.rec.id);
      await Game.flush();
      S.adult = Object.fromEntries(Object.keys(KIDS_SETTINGS).map(k => [k, S[k]]));
      Object.assign(S, KIDS_SETTINGS, { kids: true });
      saveSettings(S);
    }
    UI.closePops();
    for (const d of $$('dialog[open]')) d.close();
    if (document.body.classList.contains('zen')) UI.toggleZen();
    UI.toggleBox(false);
    $('#toasts').replaceChildren();
    $('#done').hidden = true;
    applyAllSettings();
    this.paint();
  },
  // Switch it off: the old settings and the old puzzle come back.
  async leave() {
    if (!S.kids) return;
    if (Input.held) dropHeld();
    await Game.flush();
    Object.assign(S, S.adult || {}, { kids: false, adult: null });
    saveSettings(S);
    try { if (location.hash === '#kids') history.replaceState(null, '', location.pathname + location.search); } catch { /* not allowed here */ }
    if ($('#dlgKids').open) $('#dlgKids').close();
    this.stopConfetti();
    applyAllSettings();
    this.paint();
    const id = lsGet('piecework:adultlast'), rec = (id && await Store.get(id)) || Store.list().find(r => !r.kids);
    if (rec) await Game.open(rec); else UI.openNew();
  },

  // The picture chooser: puzzles in progress first, then pictures not done yet, then finished ones.
  async pick() {
    if (Input.held) dropHeld();
    await Game.flush();
    const d = $('#dlgKids'), box = $('#kidsPics'), photos = await PhotoLib.available(), mine = Store.list().filter(r => r.kids);
    const open = mine.filter(r => !(r.stats && r.stats.completedAt) && (r.progress || 0) > 0).slice(0, 8);
    const doneKeys = new Set(mine.filter(r => r.stats && r.stats.completedAt).map(r => pictureKey(r.source)));
    const busy = new Set(open.map(r => pictureKey(r.source)));
    const card = (it, opts) => {
      const isPhoto = PHOTO_INDEX.has(it.id), pic = el('span', { class: 'kpic' }, isPhoto ? photoThumb(it) : sampleThumb(it.id));
      if (opts.rec) pic.append(el('span', { class: 'kprog' }, el('i', { style: { width: Math.round((opts.rec.progress || 0) * 100) + '%' } })), badge('play'));
      else if (opts.done) pic.append(badge('star'));
      const b = el('button', { type: 'button', class: 'kcard' + (opts.done ? ' won' : ''), 'data-id': it.id, 'aria-label': it.name + (opts.rec ? `, carry on, ${opts.rec.params.N} pieces` : opts.done ? ', done before' : '') }, pic, el('b', { text: it.name }));
      b.addEventListener('click', () => { d.close(); if (opts.rec) this.reopen(opts.rec); else this.start(it); });
      return b;
    };
    const badge = name => { const s = el('span', { class: 'kbadge ' + name, 'aria-hidden': 'true' }); s.insertAdjacentHTML('afterbegin', icon(name)); return s; };
    const item = r => (r.source.kind === 'photo' ? photoById(r.source.id) : DRAWN_INDEX.get(r.source.id));
    const rest = Mix.order(this.pool(photos), hashStr('kids')).filter(it => !busy.has(itemKey(it)));
    box.replaceChildren(
      ...open.filter(item).map(r => card(item(r), { rec: r })),
      ...rest.filter(it => !doneKeys.has(itemKey(it))).map(it => card(it, {})),
      ...rest.filter(it => doneKeys.has(itemKey(it))).map(it => card(it, { done: true })));
    $('#kidsStars').textContent = String(doneKeys.size);
    $('#kidsStarBox').hidden = !doneKeys.size;
    $('#kidsBack').hidden = !this.onTable();
    this.marks();
    if (!d.open) d.showModal();
    $('#kidsCounts [aria-checked="true"]')?.focus({ preventScroll: true });
    box.scrollTop = 0;
  },
  // (48 pieces on a phone would be smaller than a fingertip, so that size is for larger screens.)
  marks() {
    const small = Math.min(R.w, R.h) < 600;
    if (small && S.kidsN > 24) S.kidsN = 24;
    $('#kidsCounts [data-n="48"]').hidden = small;
    for (const b of $$('#kidsCounts .kcount')) b.setAttribute('aria-checked', String(Number(b.dataset.n) === S.kidsN));
  },
  async reopen(rec) { await Game.open(rec); this.paint(); },
  // Cut a picture for a child. If the photo cannot be fetched, an illustration takes its place.
  async start(it) {
    const opts = { N: S.kidsN, cut: Mix.nextCut(KIDS_CUTS), rotation: 'none', frame: true, kids: true };
    if (!(await Game.create(pictureOpts(it, opts), true))) await Game.create(pictureOpts(Mix.next(this.pool(false)), opts));
    this.paint();
  },
  async next() { await this.start(Mix.next(this.pool(await PhotoLib.available()))); },

  // Help: the first press circles a piece and points to its place, the next one puts it there.
  help() {
    if (!Game.pz || Game.pz.complete || Input.held) return;
    if (Tools.hint.pid == null) Tools.hintStep();
    Tools.hintStep();
    Game.lastTouch = Date.now(); this.helpedAt = Game.lastTouch;
  },
  // Once a second: after 20 quiet seconds show where one piece goes (once, until the child plays on).
  tick() {
    if (!S.kids || !Game.pz || Game.pz.complete || Input.held || document.hidden || UI.anyDialog() || UI.busy) return;
    if (Tools.hint.pid == null && Game.lastTouch && this.helpedAt !== Game.lastTouch && Date.now() - Game.lastTouch > 20000) { this.helpedAt = Game.lastTouch; Tools.hintStep(); Tools.hintStep(); }
  },
  // Show the whole picture in the frame for three seconds.
  peek() {
    if (!Game.pz) return;
    clearTimeout(this.peekT);
    S.ghost = 0.92; requestDraw();
    this.peekT = setTimeout(() => { if (S.kids) { S.ghost = KIDS_SETTINGS.ghost; requestDraw(); } }, 3000);
  },
  // A piece dropped at the edge or under the buttons comes back to where it can be reached.
  keepInView(groups) {
    const i = this.insets(), [x0, y0] = s2w(i.left, i.top), [x1, y1] = s2w(R.w - i.right, R.h - i.bottom);
    for (const g of groups) {
      const b = Game.pz.outlineBox(g), hw = Math.min((b[2] - b[0]) / 2, (x1 - x0) / 2), hh = Math.min((b[3] - b[1]) / 2, (y1 - y0) / 2);
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      Game.pz.move(g, clamp(cx, x0 + hw, x1 - hw) - cx, clamp(cy, y0 + hh, y1 - hh) - cy);
    }
  },
  // Finished: confetti, and two big buttons. Nothing goes away by itself.
  done() { this.paint(); fitAll(true); this.confetti(); $('#kNext').focus({ preventScroll: true }); },
  confetti() {
    if (!motionOK()) return;
    this.stopConfetti();
    const cv = el('canvas', { id: 'confetti', 'aria-hidden': 'true' }), g = cv.getContext('2d'), d = Math.min(2, window.devicePixelRatio || 1);
    cv.width = R.w * d; cv.height = R.h * d;
    $('#app').append(cv);
    const piece = new Path2D('M-6-6H-2a2.4 2.4 0 1 1 4 0H6V-2a2.4 2.4 0 1 1 0 4V6H-6Z');
    const bits = Array.from({ length: 110 }, () => ({ x: Math.random() * R.w, y: -20 - Math.random() * R.h * 0.5, vx: (Math.random() - 0.5) * 70, vy: 150 + Math.random() * 190, a: Math.random() * TAU, va: (Math.random() - 0.5) * 7, k: 0.8 + Math.random() * 1.1, c: TRAY_COLORS[Math.floor(Math.random() * 5)] }));
    const t0 = performance.now();
    let last = t0;
    const step = now => {
      const dt = Math.min(0.05, (now - last) / 1000), age = (now - t0) / 1000;
      last = now;
      if (age > 4.2 || !cv.isConnected) { cv.remove(); return; }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.globalAlpha = clamp((4.2 - age) / 0.8, 0, 1);
      for (const b of bits) {
        b.x += (b.vx + Math.sin(age * 3 + b.a) * 25) * dt; b.y += b.vy * dt; b.a += b.va * dt;
        const c = Math.cos(b.a) * b.k * d, s = Math.sin(b.a) * b.k * d;
        g.setTransform(c, s, -s, c, b.x * d, b.y * d); g.fillStyle = b.c; g.fill(piece);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  stopConfetti() { const c = $('#confetti'); if (c) c.remove(); },
};
