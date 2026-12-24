// 08b-new.js — the New puzzle dialog: three sources (Pictures, Illustrations, Your picture), a gallery
// with filters, search and lazily painted thumbnails, a cropping preview with the cut drawn on top, and
// the piece count, cut style, knob size, irregularity, rotation and frame options. Start hands the
// options to Game.create (09-main.js).
/* ───────────────────────── new puzzle dialog ───────────────────────── */

// localStorage key for the dialog's last choices (v2 since the Pictures tab; v1 is migrated in load()).
const NEW_KEY = 'piecework:newopts:v2';
// Piece-count presets offered as chips.
const PIECE_PRESETS = [24, 48, 100, 150, 300, 500, 750, 1000, 1500, 2000];
// Picture shapes on offer: [label, width / height]. 'Original' (the picture's own shape) is added for
// pictures and uploads.
const ASPECTS = [['3:2', 1.5], ['4:3', 4 / 3], ['1:1', 1], ['16:9', 16 / 9], ['21:9', 21 / 9], ['2:3', 2 / 3], ['3:4', 0.75], ['9:16', 9 / 16]];
// The piece-count slider is logarithmic from NMIN to NMAX: n2v maps a count to 0–1000, v2n maps back.
const NMIN = 6, NMAX = 2500;
const n2v = n => Math.round((1000 * Math.log(n / NMIN)) / Math.log(NMAX / NMIN));
const v2n = v => Math.round(NMIN * Math.pow(NMAX / NMIN, v / 1000));
// One-line explanations under the rotation choice.
const ROT_NOTES = {
  none: 'Every piece starts the right way up.',
  quarter: 'Pieces start turned by 0°, 90°, 180° or 270°; each turn is a quarter.',
  free: 'Pieces start at any angle and must be turned to within a few degrees to join.',
};

// The Pictures and Illustrations tabs share one gallery panel; each keeps its own filters, search and selection.
const CATALOGS = {
  // Per tab: its items and families, which option keys hold its family filter, level filter and selection,
  // the words used in text, and how to make a thumbnail.
  photos: { key: 'photos', items: PHOTO_SHOWN, families: PHOTO_FAMILIES, fam: 'pfam', level: 'plevel', sel: 'photoId', noun: 'pictures', search: 'Search pictures', thumb: id => photoThumb(photoById(id)) },
  samples: { key: 'samples', items: Mix.order(DRAWN, 7), families: DRAWN_FAMILIES, fam: 'fam', level: 'level', sel: 'sampleId', noun: 'illustrations', search: 'Search illustrations', thumb: id => sampleThumb(id) },
};
// The old storage key, from before the Pictures tab existed.
const NEW_KEY_V1 = 'piecework:newopts:v1';

// Dialog state: o = current options; upload = the player's own picture; photo = the chosen picture and its
// loading state; pv* = preview caches; queries = search text per tab; io, thumbQ, pumping = lazy thumbnail
// painting; chipsFor = the tab the family chips were built for.
const NewDlg = {
  o: null, upload: null, photo: null, pvSrc: null, pvKey: '', pvGeo: null, raf: 0, queries: { photos: '', samples: '' }, io: null, thumbQ: new Map(), pumping: false, chipsFor: null, runSearch: null,
  // Options for a first visit. The seed decides the cut's randomness; a new one is drawn on every open.
  defaults() { return { src: 'photos', photoId: 'tiger-at-rest', pfam: 'all', plevel: 'all', sampleId: 'ridge-1', fam: 'all', level: 'all', N: 150, cut: 'classic', tab: 0.1, irregular: 0.5, aspect: 'orig', aspectTouched: false, rotation: 'quarter', frame: true, seed: (Math.random() * 2 ** 31) >>> 0 }; },
  // Load the last choices, then repair anything that no longer exists (a retired picture or family, an
  // upload from an earlier visit, an unknown shape) so a stale value can never break the dialog.
  load() {
    let o = this.defaults();
    try {
      const saved = lsGet(NEW_KEY);
      if (saved) o = { ...o, ...JSON.parse(saved) };
      else {
        // Settings from before the photos arrived: keep the cut choices, open on the new Photos tab.
        const old = JSON.parse(lsGet(NEW_KEY_V1) || '{}');
        delete old.src; delete old.aspect;
        o = { ...o, ...old };
      }
    } catch { /* keep defaults */ }
    if (!['photos', 'samples', 'upload'].includes(o.src) || (o.src === 'upload' && !this.upload)) o.src = 'photos';
    const p = photoById(o.photoId);
    if (!p || p.hidden) o.photoId = this.defaults().photoId;
    if (!DRAWN_INDEX.has(o.sampleId)) o.sampleId = 'ridge-1';
    if (o.fam !== 'all' && !DRAWN_FAMILIES.some(f => f.id === o.fam)) o.fam = 'all';
    if (o.pfam !== 'all' && !PHOTO_FAMILIES.some(f => f.id === o.pfam)) o.pfam = 'all';
    if (o.aspect === 'orig' && o.src === 'samples') o.aspect = '3:2';
    if (o.aspect !== 'orig' && !ASPECTS.some(a => a[0] === o.aspect)) o.aspect = '3:2';
    o.seed = (Math.random() * 2 ** 31) >>> 0;
    this.o = o;
  },
  // Set preferences from outside the dialog (the first-visit question).
  prefer(p) { if (!this.o) this.load(); Object.assign(this.o, p); this.save(); },
  // Save the choices (not the seed) for next time.
  save() {
    const { src, photoId, pfam, plevel, sampleId, fam, level, N, cut, tab, irregular, aspect, aspectTouched, rotation, frame } = this.o;
    lsSet(NEW_KEY, JSON.stringify({ src, photoId, pfam, plevel, sampleId, fam, level, N, cut, tab, irregular, aspect, aspectTouched, rotation, frame }));
  },
  // the catalogue behind the gallery tab that is showing (or last showed)
  cat() { return CATALOGS[this.o && this.o.src === 'samples' ? 'samples' : 'photos']; },
  // the picture that gets cropped: an upload or a photo
  pic() { return this.o.src === 'upload' ? this.upload : this.o.src === 'photos' ? this.photo : null; },
  // Width / height of the puzzle: the picture's own shape for 'Original', otherwise the chosen shape.
  aspectValue() {
    const u = this.pic();
    if (this.o.aspect === 'orig' && u) return u.w / u.h;
    return (ASPECTS.find(a => a[0] === this.o.aspect) || ASPECTS[0])[1];
  },
  // The grid this piece count and cut give (fitGrid, 01-geometry.js).
  fit() { const a = this.aspectValue(); return fitGrid(this.o.cut, this.o.N, a * 1000, 1000); },

  // Wire up every control in the dialog, once.
  init() {
    $('#srcTabPhotos').addEventListener('click', () => this.setSrc('photos'));
    $('#srcTabSamples').addEventListener('click', () => this.setSrc('samples'));
    $('#srcTabUpload').addEventListener('click', () => this.setSrc('upload'));
    const fams = $('#famChips');
    // a mouse wheel scrolls the one-line family row sideways
    fams.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && fams.scrollWidth > fams.clientWidth + 1) { fams.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    const lvl = $('#lvlSeg');
    for (const L of ['all', ...SAMPLE_LEVELS]) {
      const b = el('button', { type: 'button', 'data-level': L, text: L === 'all' ? 'Any level' : L });
      b.addEventListener('click', () => { this.o[this.cat().level] = L; this.renderGallery(); });
      lvl.append(b);
    }
    const q = $('#galSearch'), runSearch = debounce(() => { this.queries[this.cat().key] = q.value.trim(); this.renderGallery(); }, 140);
    this.runSearch = runSearch;
    q.addEventListener('input', runSearch);
    q.addEventListener('keydown', e => { if (e.key === 'Escape' && q.value) { e.preventDefault(); e.stopPropagation(); q.value = ''; runSearch.flush(); } if (e.key === 'Enter') { e.preventDefault(); runSearch.flush(); } });
    $('#surprise').addEventListener('click', () => this.surprise());
    $('#mystery').addEventListener('click', () => this.mystery());
    $('#today').addEventListener('click', () => { $('#dlgNew').close(); Game.daily(); });
    $('#galFresh').addEventListener('click', () => { this.freshOnly = !this.freshOnly; this.renderGallery(); });
    $('#galClear').addEventListener('click', () => this.clearFilters());
    const r = $('#pcRange');
    r.addEventListener('input', () => { this.o.N = v2n(Number(r.value)); this.refresh(); });
    const chips = $('#pcChips');
    for (const n of PIECE_PRESETS) {
      const b = el('button', { type: 'button', class: 'chip', 'data-n': n, text: fmtInt(n) });
      b.addEventListener('click', () => { this.o.N = n; this.refresh(); });
      chips.append(b);
    }
    const cuts = $('#cutChips');
    for (const c of CUTS) {
      const cv = makeCanvas(92, 92);
      const b = el('button', { type: 'button', class: 'cut', 'data-cut': c.id, title: c.note }, cv, el('span', { text: c.label }));
      b.addEventListener('click', () => { this.o.cut = c.id; this.refresh(); });
      cuts.append(b);
      this.drawCutIcon(cv, c.id);
    }
    $('#tabRange').addEventListener('input', e => { this.o.tab = Number(e.target.value); this.refresh(); this.redrawCutIcons(); });
    $('#irrRange').addEventListener('input', e => { this.o.irregular = Number(e.target.value); this.refresh(); this.redrawCutIcons(); });
    const rot = $('#rotSeg');
    for (const [v, label] of [['none', 'None'], ['quarter', '90° turns'], ['free', 'Any angle']]) {
      const b = el('button', { type: 'button', 'data-rot': v, text: label });
      b.addEventListener('click', () => { this.o.rotation = v; this.refresh(); });
      rot.append(b);
    }
    $('#optFrame').addEventListener('change', e => { this.o.frame = e.target.checked; this.refresh(); });
    $('#reroll').addEventListener('click', () => { this.o.seed = (Math.random() * 2 ** 31) >>> 0; this.pvGeo = null; this.refresh(); });
    $('#startBtn').addEventListener('click', () => this.start());
    const fin = $('#fileIn');
    fin.addEventListener('change', () => { const f = fin.files[0]; fin.value = ''; if (f) this.loadFile(f); });
    const dz = $('#dropZone');
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); dz.classList.remove('over'); const f = Array.from(e.dataTransfer.files).find(x => x.type.startsWith('image/')); if (f) this.loadFile(f); else UI.toast('Drop a picture file (JPEG, PNG, WebP, GIF or AVIF).'); });
    this.initCrop();
    window.addEventListener('resize', () => { if ($('#dlgNew').open) this.schedulePreview(); });
  },
  // Draw one sample piece of a cut style on its button, with the current knob size and irregularity.
  drawCutIcon(cv, cut) {
    const g = cv.getContext('2d'), W = 300, H = 300;
    const spec = { cut, W, H, cols: 3, rows: 3, seed: 11, tab: this.o ? this.o.tab : 0.1, irregular: this.o ? this.o.irregular : 0.5 };
    if (cut === 'hex') Object.assign(spec, { cols: 2, rows: 2 });
    if (cut === 'triangle') Object.assign(spec, { cols: 2, rows: 2 });
    const geo = buildCut(spec);
    let best = geo.pieces[0], bd = Infinity;
    for (const p of geo.pieces) { const d = Math.hypot(p.cx - W / 2, p.cy - H / 2); if (d < bd) { bd = d; best = p; } }
    g.clearRect(0, 0, cv.width, cv.height);
    const path = new Path2D(); traceLoop(path, best.loop, geo.edges);
    const [x0, y0, x1, y1] = best.bbox, k = (cv.width * 0.8) / Math.max(x1 - x0, y1 - y0);
    g.setTransform(k, 0, 0, k, cv.width / 2 - ((x0 + x1) / 2) * k, cv.height / 2 - ((y0 + y1) / 2) * k);
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#333';
    g.globalAlpha = 0.85; g.fill(path);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  },
  // Redraw the cut icons shortly after a slider stops moving.
  redrawCutIcons() { clearTimeout(this.iconT); this.iconT = setTimeout(() => { for (const b of $$('#cutChips .cut')) this.drawCutIcon($('canvas', b), b.dataset.cut); }, 120); },

  // Open with fresh randomness (a new seed) on the last tab used.
  open() {
    if (!this.o) this.load(); else this.o.seed = (Math.random() * 2 ** 31) >>> 0;
    this.pvGeo = null;
    // Do not open on a picture that has been played already: suggest one that has not.
    for (const [key, items] of [['photoId', PHOTO_SHOWN], ['sampleId', DRAWN]]) {
      const at = items.find(it => it.id === this.o[key]);
      if (at && Played.shows(at)) { const it = Mix.next(items.filter(x => !Played.has(x)).length ? items.filter(x => !Played.has(x)) : items); if (it) this.o[key] = it.id; }
    }
    const day = Mix.daily();
    $('#today').title = `Today’s puzzle: ${day.item ? day.item.name : ''}`;
    const d = $('#dlgNew');
    if (!d.open) d.showModal();
    $('#tabRange').value = this.o.tab; $('#irrRange').value = this.o.irregular; $('#optFrame').checked = this.o.frame;
    this.redrawCutIcons();
    this.setSrc(this.o.src);
  },
  // Remember the choices when the dialog closes.
  onClose() { if (this.o) this.save(); },
  // Switch tabs: show the gallery or the upload panel, keep each tab's own search, choose a sensible shape
  // (Original for pictures and uploads, 3:2 for illustrations, unless the player picked one) and refresh.
  setSrc(src) {
    if (this.runSearch && this.o.src !== src) this.runSearch.flush(); // a half-typed search stays with its own tab
    this.o.src = src;
    const gal = src !== 'upload';
    for (const [id, s] of [['#srcTabPhotos', 'photos'], ['#srcTabSamples', 'samples'], ['#srcTabUpload', 'upload']]) $(id).setAttribute('aria-selected', String(src === s));
    $('#srcSamples').hidden = !gal;
    $('#srcSamples').style.display = gal ? 'flex' : 'none';
    $('#srcSamples').setAttribute('aria-labelledby', src === 'samples' ? 'srcTabSamples' : 'srcTabPhotos');
    $('#srcUpload').hidden = gal;
    $('#srcUpload').style.display = gal ? 'none' : 'flex';
    if (src === 'samples' && this.o.aspect === 'orig') this.o.aspect = '3:2';
    if (((src === 'upload' && this.upload) || src === 'photos') && !this.o.aspectTouched) this.o.aspect = 'orig';
    if (gal) {
      const C = this.cat(), q = $('#galSearch');
      this.buildChips();
      q.value = this.queries[C.key]; q.placeholder = C.search; q.setAttribute('aria-label', C.search);
      this.renderGallery();
    }
    if (src === 'photos') { this.preparePhoto(); this.checkPhotos(); }
    else $('#galNote').hidden = true;
    this.refresh();
  },
  // Build the family chips for the current tab (only when the tab changed).
  buildChips() {
    const C = this.cat(), fams = $('#famChips');
    if (this.chipsFor === C.key) return;
    this.chipsFor = C.key;
    fams.replaceChildren();
    for (const f of [{ id: 'all', name: `All ${C.items.length}` }, ...C.families]) {
      const b = el('button', { type: 'button', class: 'chip', 'data-fam': f.id, text: f.name });
      b.addEventListener('click', () => { this.o[C.fam] = f.id; this.renderGallery(); });
      fams.append(b);
    }
    fams.scrollLeft = 0;
  },
  // Picture files sit beside the page; a copy opened without them still plays the illustrations.
  checkPhotos() {
    PhotoLib.available().then(ok => {
      const note = $('#galNote');
      if (this.o.src !== 'photos') return;
      note.hidden = ok;
      if (!ok) {
        const go = el('button', { type: 'button', class: 'btn sm', text: 'Show the illustrations' });
        go.addEventListener('click', () => this.setSrc('samples'));
        note.replaceChildren(el('span', { text: 'The picture files are not reachable from this copy of Piecework, so these pictures cannot be played here. The online version has every picture; the illustrations work everywhere. ' }), go);
      }
      this.refresh();
    });
  },
  // The current tab's items that pass the family, level and search filters. Every search word must appear
  // in the name, family, level or tags.
  filtered() {
    const o = this.o, C = this.cat(), words = (this.queries[C.key] || '').toLowerCase().split(/\s+/).filter(Boolean);
    const fam = o[C.fam] || 'all', lvl = o[C.level] || 'all';
    return C.items.filter(s => (!this.freshOnly || !Played.shows(s)) && (fam === 'all' || s.family.id === fam) && (lvl === 'all' || s.level === lvl) &&
      (!words.length || words.every(wd => `${s.name} ${s.family.name} ${s.level} ${s.tags || ''}`.toLowerCase().includes(wd))));
  },
  // Clear the current tab's filters and search.
  clearFilters() { const C = this.cat(); this.o[C.fam] = 'all'; this.o[C.level] = 'all'; this.queries[C.key] = ''; this.freshOnly = false; $('#galSearch').value = ''; this.renderGallery(); },
  // Rebuild the gallery for the current filters: one button per item, the count line, the empty state,
  // and thumbnails painted lazily as their boxes come near the visible part of the list.
  renderGallery() {
    const o = this.o, C = this.cat(), famId = o[C.fam] || 'all', lvl = o[C.level] || 'all', query = this.queries[C.key] || '';
    for (const b of $$('#famChips .chip')) b.setAttribute('aria-pressed', String(b.dataset.fam === famId));
    for (const b of $$('#lvlSeg button')) b.setAttribute('aria-pressed', String(b.dataset.level === lvl));
    const pressed = $('#famChips .chip[aria-pressed="true"]');
    if (pressed) { const row = $('#famChips'), l = pressed.offsetLeft - row.offsetLeft, r = l + pressed.offsetWidth; if (l < row.scrollLeft + 16 || r > row.scrollLeft + row.clientWidth - 28) row.scrollLeft = l - 40; }
    $('#galFresh').setAttribute('aria-pressed', String(!!this.freshOnly));
    // How far the best unfinished puzzle of each picture has got, for the badges.
    const going = new Map();
    for (const r of Store.list()) { const k = pictureKey(r.source); if (k && !r.kids && !(r.stats && r.stats.completedAt) && r.progress > 0 && !isSecret(r)) going.set(k, Math.max(going.get(k) || 0, r.progress)); }
    const gal = $('#gallery'), list = this.filtered();
    if (this.io) this.io.disconnect();
    this.thumbQ.clear();
    gal.replaceChildren();
    gal.dataset.cat = C.key;
    // Thumbnails are painted (or fetched) only once their box is near the visible part of the gallery.
    this.io = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (en.isIntersecting && !en.target.dataset.done) this.thumbQ.set(en.target, en.target.dataset.id);
        else this.thumbQ.delete(en.target);
      }
      this.pumpThumbs();
    }, { root: gal, rootMargin: '260px 0px' });
    for (const s of list) {
      const lid = el('div', { class: 'lid', 'data-id': s.id }, el('span', { class: 'lvl', text: s.level }));
      const at = going.get(itemKey(s)), done = Played.isDone(s);
      if (at) lid.append(el('span', { class: 'pbadge', text: Math.max(1, Math.round(at * 100)) + '%', title: 'Started: ' + Math.round(at * 100) + '% done' }));
      else if (done) { const b = el('span', { class: 'pbadge done', title: 'Finished before' }, el('span', { class: 'vh', text: 'Finished before' })); b.insertAdjacentHTML('afterbegin', icon('check')); lid.append(b); }
      const b = el('button', { type: 'button', class: 'box', 'aria-pressed': String(s.id === o[C.sel]), 'data-id': s.id }, lid, el('b', { text: s.name }), el('small', { text: s.family.name }));
      b.addEventListener('click', () => this.select(s.id, false));
      gal.append(b);
      if (C.key === 'samples' && thumbCache.has(s.id + '@1.500@240')) { lid.prepend(sampleThumb(s.id)); lid.dataset.done = '1'; }
      else this.io.observe(lid);
    }
    const fam = famId === 'all' ? null : C.families.find(f => f.id === famId);
    const filteredBy = fam || lvl !== 'all' || query || this.freshOnly;
    $('#galCount').textContent = filteredBy ? `${list.length} of ${C.items.length} ${C.noun}${fam ? ' · ' + fam.name : ''}${lvl !== 'all' ? ' · ' + lvl : ''}${query ? ` · “${query}”` : ''}${this.freshOnly ? ' · not played yet' : ''}` : `${C.items.length} ${C.noun} in ${C.families.length} families`;
    $('#galEmpty').hidden = list.length > 0;
    gal.hidden = !list.length;
    const sel = $('.box[aria-pressed="true"]', gal);
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  },
  // Paint queued thumbnails a few at a time (12 ms per frame) so scrolling stays smooth.
  pumpThumbs() {
    if (this.pumping) return;
    this.pumping = true;
    const step = () => {
      const t0 = performance.now(), C = CATALOGS[$('#gallery').dataset.cat] || this.cat();
      for (const [lid, id] of this.thumbQ) {
        if (performance.now() - t0 > 12) break;
        this.thumbQ.delete(lid);
        if (!lid.isConnected || lid.dataset.done) continue;
        lid.prepend(C.thumb(id)); lid.dataset.done = '1';
        if (this.io) this.io.unobserve(lid);
      }
      if (this.thumbQ.size) requestAnimationFrame(step); else this.pumping = false;
    };
    requestAnimationFrame(step);
  },
  // Select an item. reveal = also clear the filters if it is hidden, scroll it into view and flash it.
  select(id, reveal) {
    const C = this.cat();
    this.o[C.sel] = id;
    const gal = $('#gallery');
    let box = null;
    for (const x of $$('.box', gal)) { const on = x.dataset.id === id; x.setAttribute('aria-pressed', String(on)); if (on) box = x; }
    if (reveal && !box) { this.clearFilters(); box = $(`.box[data-id="${id}"]`, gal); }
    if (reveal && box) {
      const gr = gal.getBoundingClientRect(), br = box.getBoundingClientRect(), far = Math.abs(br.top - gr.top) > gr.height * 2.5;
      box.scrollIntoView({ block: 'center', behavior: motionOK() && !far ? 'smooth' : 'auto' });
      if (motionOK()) { box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); }
    }
    if (C.key === 'photos') this.preparePhoto();
    this.refresh();
  },
  // Surprise me: another item, from the filtered list when that has more than one. Never the same one twice
  // until all have been shown, and each time something different (02g-mix.js).
  surprise() {
    const C = this.cat(), shown = this.filtered(), pool = (shown.length > 1 ? shown : C.items).filter(s => s.id !== this.o[C.sel]);
    const s = Mix.next(pool);
    if (s) this.select(s.id, true);
  },
  // Mystery puzzle: one of the pictures shown (not the one in the preview), with the options chosen here.
  mystery() {
    const C = this.cat(), shown = this.filtered(), o = this.o, pool = (shown.length > 1 ? shown : C.items).filter(s => s.id !== o[C.sel]);
    this.save();
    $('#dlgNew').close();
    Game.mystery({ N: o.N, cut: o.cut, tab: o.tab, irregular: o.irregular, rotation: o.rotation, frame: o.frame }, pool);
  },
  // The chosen picture: the preview says 'Fetching the photo…' until the full picture has loaded, or
  // explains why it could not be loaded (the Start button stays disabled in that case).
  preparePhoto() {
    const p = photoById(this.o.photoId) || PHOTO_SHOWN[0];
    if (this.photo && this.photo.id === p.id && !this.photo.failed) return;
    const ph = { id: p.id, item: p, name: p.name, w: p.w, h: p.h, img: null, full: false, failed: '', crop: { x: 0, y: 0, w: p.w, h: p.h } };
    this.photo = ph;
    PhotoLib.load(p).then(img => {
      if (this.photo !== ph) return;
      ph.img = img; ph.full = true;
      if (this.o.src === 'photos') this.refresh();
    }, e => {
      if (this.photo !== ph) return;
      ph.failed = (e && e.message) || PHOTO_MISSING;
      if (this.o.src === 'photos') this.refresh();
    });
  },
  // Use the player's own picture: decode it (HEIC photos must be converted first), cap it at 6,000 px on
  // the long side, name the puzzle after the file, and switch to the Your picture tab.
  async loadFile(file) {
    if (!file.type.startsWith('image/')) { UI.toast('That file is not a picture.'); return; }
    let bmp;
    try { bmp = await createImageBitmap(file); }
    catch {
      const heic = /heic|heif/i.test(file.type + file.name);
      UI.toast(heic ? 'This browser cannot open HEIC photos. Export the photo as JPEG and try again.' : 'This picture could not be opened. Try a JPEG or PNG.', 6000);
      return;
    }
    let img = bmp, w = bmp.width, h = bmp.height;
    const cap = 6000;
    if (Math.max(w, h) > cap) {
      const k = cap / Math.max(w, h), c = makeCanvas(w * k, h * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close && bmp.close();
      img = c; w = c.width; h = c.height;
    }
    this.upload = { img, w, h, name: (file.name || 'My picture').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 60) || 'My picture', crop: { x: 0, y: 0, w, h } };
    const di = $('#dropImg');
    if (di.dataset.url) URL.revokeObjectURL(di.dataset.url);
    di.dataset.url = URL.createObjectURL(file); di.src = di.dataset.url; di.hidden = false;
    $('#dropTitle').textContent = this.upload.name;
    $('#dropNote').textContent = `${fmtInt(w)} × ${fmtInt(h)} pixels. Drag the box in the preview to choose the part to cut. Drop or choose another picture to replace it.`;
    this.o.aspect = 'orig'; this.o.aspectTouched = false;
    this.setSrc('upload');
  },
  // Fit the crop box to the chosen shape, keeping its centre and as much of its size as fits.
  fitCrop() {
    const u = this.pic();
    if (!u) return;
    const a = this.aspectValue(), c = u.crop, cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    let w = u.w, h = w / a;
    if (h > u.h) { h = u.h; w = h * a; }
    const keep = Math.min(1, Math.max(c.w / w, c.h / h));
    w *= keep; h *= keep;
    u.crop = { w, h, x: clamp(cx - w / 2, 0, u.w - w), y: clamp(cy - h / 2, 0, u.h - h) };
  },
  // Bring every control up to date (piece count, cut, rotation, shapes, the size line, warnings, the
  // picture credit and the Start button), then redraw the preview.
  refresh() {
    const o = this.o;
    $('#pcRange').value = n2v(o.N);
    for (const b of $$('#pcChips .chip')) b.setAttribute('aria-pressed', String(Number(b.dataset.n) === o.N));
    for (const b of $$('#cutChips .cut')) b.setAttribute('aria-pressed', String(b.dataset.cut === o.cut));
    for (const b of $$('#rotSeg button')) b.setAttribute('aria-pressed', String(b.dataset.rot === o.rotation));
    $('#rotNote').textContent = ROT_NOTES[o.rotation];
    const asp = $('#aspChips');
    asp.replaceChildren();
    const cropping = o.src === 'photos' || (o.src === 'upload' && this.upload);
    if (!cropping && o.aspect === 'orig') o.aspect = '3:2';
    const opts = (cropping ? [['orig', 'Original']] : []).concat(ASPECTS.map(a => [a[0], a[0]]));
    for (const [v, label] of opts) {
      const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(o.aspect === v), text: label });
      b.addEventListener('click', () => { o.aspect = v; o.aspectTouched = true; this.refresh(); });
      asp.append(b);
    }
    if (cropping) this.fitCrop();
    const f = this.fit();
    $('#pcOut').textContent = fmtInt(o.N);
    const kind = cutKind(o.cut);
    const grid = kind === 'grid' ? `${f.cols} × ${f.rows} grid` : kind === 'hex' ? `${f.rows + 1} rows of hexagons` : `${f.rows} rows of triangles`;
    $('#pcActual').textContent = `This cut makes ${fmtInt(f.count)} pieces (${grid}).`;
    // Cardboard size: about 3.31 cm² per piece, a typical jigsaw piece, shaped like the picture.
    const a = this.aspectValue(), areaCm = f.count * 3.31, wcm = Math.sqrt(areaCm * a), hcm = wcm / a;
    const ph = o.src === 'photos' ? this.photo : null;
    const name = o.src === 'samples' ? sampleById(o.sampleId).name : ph ? ph.name : this.upload ? this.upload.name : 'your picture';
    $('#newSummary').textContent = `${name} · ${fmtInt(f.count)} pieces · about ${Math.round(wcm)} × ${Math.round(hcm)} cm (${Math.round(wcm / 2.54)} × ${Math.round(hcm / 2.54)} in) if it were cardboard.`;
    const warn = [];
    if (ph && ph.failed && PhotoLib.state !== 'missing') warn.push(ph.failed); // (when every photo is missing the gallery note says so)
    if (f.count > 1200 && matchMedia('(pointer: coarse)').matches) warn.push('Puzzles this large can feel slow on phones and tablets.');
    const u = this.pic();
    // Warn when the crop has fewer pixels than this many pieces deserve (see workingSize).
    if (u && !(ph && ph.failed)) {
      const [W] = workingSize(f.count, a), c = u.crop;
      if (c.w < W / 1.6) warn.push(ph ? `This picture is ${fmtInt(ph.item.w)} pixels wide, so it looks a little soft when you zoom in close.` : 'The picture is small for this many pieces, so it will look soft up close.');
    }
    const note = $('#pvNote');
    note.textContent = warn.join(' ');
    note.className = 'note' + (warn.length ? ' warn' : '');
    const credit = $('#pvCredit');
    credit.hidden = !ph || !!ph.failed;
    if (ph) credit.textContent = `${ph.item.family.id === 'paintings' ? 'Painting' : 'Photo'}: ${ph.item.credit}. Drag the box to choose the part to cut.`;
    $('#startBtn').disabled = (o.src === 'upload' && !this.upload) || (o.src === 'photos' && (!ph || !!ph.failed || PhotoLib.state === 'missing'));
    this.schedulePreview();
  },
  // Redraw the preview on the next animation frame (at most once per frame).
  schedulePreview() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.drawPreview(); }); },
  // The preview. For pictures and uploads: the whole picture with the crop box (darkened outside, corner
  // handles). For illustrations: the illustration at the chosen shape. The cut is drawn on top of either.
  drawPreview() {
    const wrap = $('#pvWrap'), cv = $('#pv'), o = this.o;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const boxW = Math.max(200, wrap.clientWidth || 420), maxH = 300;
    if (o.src === 'upload' || o.src === 'photos') {
      const u = this.pic();
      const message = t => { cv.width = boxW * dpr; cv.height = 160 * dpr; cv.style.width = boxW + 'px'; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink-2'); g.font = `${14 * dpr}px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = 'center'; g.fillText(t, cv.width / 2, cv.height / 2); };
      if (!u) { message('Your picture will appear here'); return; }
      if (!u.img) { message(u.failed ? 'This photo is not available here' : 'Fetching the photo…'); this.pvScale = 0; return; }
      const ia = u.w / u.h;
      let cw = boxW, ch = cw / ia;
      if (ch > maxH) { ch = maxH; cw = ch * ia; }
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.width = cw + 'px'; cv.style.margin = '0 auto';
      const g = cv.getContext('2d'), k = cv.width / u.w;
      g.imageSmoothingQuality = 'high';
      g.drawImage(u.img, 0, 0, cv.width, cv.height);
      const c = u.crop, rx = c.x * k, ry = c.y * k, rw = c.w * k, rh = c.h * k;
      g.fillStyle = 'rgba(10,12,10,0.55)';
      g.fillRect(0, 0, cv.width, ry); g.fillRect(0, ry + rh, cv.width, cv.height - ry - rh); g.fillRect(0, ry, rx, rh); g.fillRect(rx + rw, ry, cv.width - rx - rw, rh);
      this.strokeCut(g, rx, ry, rw, rh, dpr);
      g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; g.strokeRect(rx, ry, rw, rh);
      g.fillStyle = '#fff';
      const hs = 9 * dpr;
      for (const [x, y] of [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]]) g.fillRect(x - hs / 2, y - hs / 2, hs, hs);
      this.pvScale = k / dpr;
      return;
    }
    const a = this.aspectValue();
    let cw = boxW, ch = cw / a;
    if (ch > maxH) { ch = maxH; cw = ch * a; }
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.width = cw + 'px'; cv.style.margin = '0 auto';
    const key = o.sampleId + '@' + cv.width + 'x' + cv.height;
    if (this.pvKey !== key) { this.pvSrc = renderSample(sampleById(o.sampleId), cv.width, cv.height); this.pvKey = key; }
    const g = cv.getContext('2d');
    g.drawImage(this.pvSrc, 0, 0);
    this.strokeCut(g, 0, 0, cv.width, cv.height, dpr);
  },
  // Draw the inner cut lines for the current options over the preview (same seed as the real cut).
  strokeCut(g, x, y, w, h, dpr) {
    const o = this.o, f = this.fit();
    const geo = buildCut({ cut: o.cut, W: w, H: h, cols: f.cols, rows: f.rows, seed: o.seed, tab: o.tab, irregular: o.irregular });
    const path = new Path2D();
    for (const e of geo.edges) {
      if (e.border) continue;
      path.moveTo(e.va[0], e.va[1]);
      if (!e.segs) path.lineTo(e.vb[0], e.vb[1]);
      else for (const s of e.segs) path.bezierCurveTo(s[0], s[1], s[2], s[3], s[4], s[5]);
    }
    g.save(); g.translate(x, y);
    const thin = f.count > 600 ? 0.7 : 1;
    g.lineWidth = 2.2 * dpr * thin; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke(path);
    g.lineWidth = 1 * dpr * thin; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke(path);
    g.restore();
  },
  // Crop box: drag inside it to move it, or a corner to resize it (keeping the chosen shape, at least 40 px).
  initCrop() {
    const cv = $('#pv');
    ownDrag(cv);
    let drag = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / this.pvScale, (e.clientY - r.top) / this.pvScale]; };
    cv.addEventListener('pointerdown', e => {
      const u = this.pic();
      if (!u || !u.img || !this.pvScale) return;
      const [x, y] = pos(e), c = u.crop, tol = 18 / this.pvScale;
      const corners = [[c.x, c.y, c.x + c.w, c.y + c.h], [c.x + c.w, c.y, c.x, c.y + c.h], [c.x, c.y + c.h, c.x + c.w, c.y], [c.x + c.w, c.y + c.h, c.x, c.y]];
      const hit = corners.find(k => Math.hypot(k[0] - x, k[1] - y) < tol);
      if (hit) drag = { kind: 'size', ax: hit[2], ay: hit[3] };
      else if (x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h) drag = { kind: 'move', dx: x - c.x, dy: y - c.y };
      else return;
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', e => {
      const u = this.pic();
      if (!drag || !u) return;
      const [x, y] = pos(e), c = u.crop, a = this.aspectValue();
      if (drag.kind === 'move') { c.x = clamp(x - drag.dx, 0, u.w - c.w); c.y = clamp(y - drag.dy, 0, u.h - c.h); }
      else {
        let w = Math.abs(x - drag.ax), h = w / a;
        if (Math.abs(y - drag.ay) * a > w) { h = Math.abs(y - drag.ay); w = h * a; }
        const sx = x < drag.ax ? -1 : 1, sy = y < drag.ay ? -1 : 1;
        const maxW = sx < 0 ? drag.ax : u.w - drag.ax, maxH = sy < 0 ? drag.ay : u.h - drag.ay;
        const k = Math.min(1, maxW / w, maxH / h);
        w = Math.max(40, w * k); h = w / a;
        c.w = w; c.h = h; c.x = sx < 0 ? drag.ax - w : drag.ax; c.y = sy < 0 ? drag.ay - h : drag.ay;
      }
      this.schedulePreview();
    });
    const end = () => { if (drag) { drag = null; this.refresh(); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  },
  // Start: work out the final options and the picture source (a crop is stored as rounded fractions of the
  // picture), save the choices, close the dialog and make the puzzle.
  async start() {
    const o = this.o;
    if (o.src === 'upload' && !this.upload) { UI.toast('Choose a picture first.'); return; }
    if (o.src === 'photos' && (!this.photo || this.photo.failed)) { UI.toast((this.photo && this.photo.failed) || 'Choose a photo first.', 7000); return; }
    const f = this.fit(), a = this.aspectValue();
    const opts = { cut: o.cut, N: f.count, cols: f.cols, rows: f.rows, tab: o.tab, irregular: o.irregular, rotation: o.rotation, frame: o.frame, seed: o.seed, aspect: a };
    if (o.src === 'samples') { const s = sampleById(o.sampleId); opts.source = { kind: 'sample', id: s.id }; opts.name = s.name; }
    else if (o.src === 'photos') {
      const ph = this.photo, c = ph.crop, r = v => Math.round(v * 1e5) / 1e5;
      opts.source = { kind: 'photo', id: ph.id, crop: { x: r(c.x / ph.w), y: r(c.y / ph.h), w: r(c.w / ph.w), h: r(c.h / ph.h) } };
      opts.name = ph.name;
    } else { opts.source = { kind: 'upload' }; opts.name = this.upload.name; opts.upload = this.upload; }
    opts.goal = o.N;
    // The same picture is already half done: offer to go on with it. Either way nothing is lost.
    const had = Store.unfinished(opts.source).find(r => r.progress > 0);
    if (had) {
      const ans = await UI.choose('You have already started this one', `“${had.name}” with ${fmtInt(had.params.N)} pieces is ${Math.max(1, Math.round(had.progress * 100))}% done (${fmtAgo(had.updated || had.created)}). Go on with it, or cut a new one? The puzzle you started stays in Saved puzzles.`, 'Go on with it', 'Cut a new one');
      if (!ans) return;
      if (ans === 'yes') { this.save(); $('#dlgNew').close(); if (!(Game.rec && Game.rec.id === had.id)) Game.openHere(had); return; }
    }
    this.save();
    $('#dlgNew').close();
    Game.create(opts);
  },
};

// Pixel size to cut a puzzle at: enough for crisp pieces (44–340 px each) within a memory budget that is
// smaller on touch devices and on devices reporting 4 GB of memory or less, never over 4,096 px a side.
function workingSize(count, aspect) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mem = navigator.deviceMemory || 8;
  const budget = (coarse ? 7e6 : 15e6) * (mem <= 4 ? 0.6 : 1);
  const cellPx = clamp(Math.sqrt(budget / (count * 2.6)), 44, 340);
  let W = Math.sqrt(count * cellPx * cellPx * aspect), H = W / aspect;
  const k = Math.min(1, 4096 / Math.max(W, H));
  return [Math.max(64, Math.round(W * k)), Math.max(64, Math.round(H * k))];
}
// Scale part of an image down to W × H in halving steps (sharper than one big downscale).
function resample(src, sx, sy, sw, sh, W, H) {
  let cur = src, cx = sx, cy = sy, cw = sw, ch = sh;
  while (cw / W > 2.1 && ch / H > 2.1) {
    const t = makeCanvas(Math.round(cw / 2), Math.round(ch / 2)), g = t.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, cx, cy, cw, ch, 0, 0, t.width, t.height);
    cur = t; cx = 0; cy = 0; cw = t.width; ch = t.height;
  }
  const out = makeCanvas(W, H), g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, cx, cy, cw, ch, 0, 0, W, H);
  return out;
}
