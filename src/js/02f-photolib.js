// 02f-photolib.js — loading the picture files: full-size pictures on demand, sprite-sheet previews for
// the gallery, and crop maths.
/* ───────────────────────── photo loading ───────────────────────── */
// Full photos load on demand. fetch → blob → bitmap keeps the canvas readable (colour sorting reads pixels).
// When fetch is not allowed (a page opened from disk, a strict viewer) an <img> is tried instead; if that
// image taints the canvas the puzzle still works and only colour sorting loses its colours.

// Shown when a picture file cannot be found, e.g. a copy of index.html opened without its photos/ folder.
const PHOTO_MISSING = 'This picture is not included in this copy of Piecework. The online version has every picture; the illustrations work everywhere.';

// Picture loading with small caches. state records whether the photos/ folder has been found.
const PhotoLib = {
  // Where the picture files live, relative to the page.
  dir: 'photos/',
  cache: new Map(), // id → Promise of something drawImage accepts
  state: 'unknown', // 'unknown' | 'ok' | 'missing'
  // The pending availability check (see available()), so only one runs at a time.
  probing: null,
  // URL of a picture file (the id is encoded in case it ever contains special characters).
  url(p) { return this.dir + encodeURIComponent(p.id) + '.jpg'; },
  // URL of sprite sheet number i. build.mjs replaces the placeholder with a fingerprint of the sheets, so a
  // browser never pairs a sheet it cached earlier with a newer catalogue (a blob: URL, made once, when the page carries the sheet itself).
  atlasURL(i) {
    if (!EMBED) return this.dir + 'atlas-' + i + '.jpg?v=__ATLAS_VERSION__';
    if (!this.sheets.has(i)) { const b = embeddedBlob('pw-a-' + i); this.sheets.set(i, b ? URL.createObjectURL(b) : ''); }
    return this.sheets.get(i);
  },
  sheets: new Map(), // sprite sheet index → blob: URL (standalone build only)
  atlases: new Map(), // sprite sheet index → Promise of the loaded sheet
  // Load sprite sheet i once (20-second timeout). A failed load is forgotten so the next call retries.
  atlas(i) {
    let pr = this.atlases.get(i);
    if (!pr) { pr = loadImg(this.atlasURL(i), 20000); this.atlases.set(i, pr); pr.catch(() => { if (this.atlases.get(i) === pr) this.atlases.delete(i); }); }
    return pr;
  },
  // A picture, loaded once and cached. Full-size pictures are large, so only the 4 most recently
  // requested are kept; a failed load is dropped so it can be retried.
  load(p) {
    let pr = this.cache.get(p.id);
    if (!pr) {
      pr = this.fetchPicture(p);
      pr.catch(() => { if (this.cache.get(p.id) === pr) this.cache.delete(p.id); });
      this.cache.set(p.id, pr);
      while (this.cache.size > 4) this.cache.delete(this.cache.keys().next().value);
    }
    return pr;
  },
  // Download and decode one picture (see the note at the top of this file for why it is done this way).
  async fetchPicture(p) {
    const url = this.url(p);
    let blob = embeddedBlob('pw-p-' + p.id);
    if (EMBED && !blob) throw new Error(PHOTO_MISSING);
    // A 404 or 410 means the picture is not in this copy: stop with a clear message. Any other failure
    // (network error, fetch refused on a file:// page) falls through to the <img> attempt below.
    if (!blob) try {
      const res = await withTimeout(fetch(url), 45000, 'The picture took too long to download.');
      if (res.ok) blob = await res.blob();
      else if (res.status === 404 || res.status === 410) { this.state = 'missing'; throw new Error(PHOTO_MISSING); }
    } catch (e) {
      if (e && e.message === PHOTO_MISSING) throw e;
      /* fetch not allowed here: fall back to an <img> below */
    }
    // Decode straight from the downloaded bytes.
    if (blob && blob.size) {
      try { const bmp = await createImageBitmap(blob); this.state = 'ok'; return bmp; } catch { /* decode through an <img> instead */ }
    }
    // (a blob: URL is kept alive on purpose: the browser may need it again to re-decode the image)
    const src = blob && blob.size ? URL.createObjectURL(blob) : url;
    try {
      const img = await loadImg(src);
      this.state = 'ok';
      return img;
    } catch {
      if (!blob) this.state = 'missing';
      throw new Error(blob ? 'This picture could not be decoded.' : PHOTO_MISSING);
    }
  },
  // Resolves true when the photo files can be reached (the first preview sheet is tried, once).
  available() {
    if (this.state === 'ok') return Promise.resolve(true);
    if (!this.probing) {
      this.probing = this.atlas(0).then(() => true, () => false).then(ok => {
        if (this.state === 'unknown' || !ok) this.state = ok ? 'ok' : 'missing';
        if (!ok) this.probing = null; // try again next time the dialog opens
        return ok;
      });
    }
    return this.probing;
  },
};

// Load an image URL into an <img>; rejects on an error, an empty image, or after ms milliseconds.
function loadImg(src, ms = 45000) {
  return new Promise((res, rej) => {
    const im = new Image();
    const t = setTimeout(() => { im.src = ''; rej(new Error('timeout')); }, ms);
    im.decoding = 'async';
    im.onload = () => { clearTimeout(t); if (im.naturalWidth > 0) res(im); else rej(new Error('empty image')); };
    im.onerror = () => { clearTimeout(t); rej(new Error('image failed')); };
    im.src = src;
  });
}

// Gallery and saved-puzzle thumbnail: one 3:2 tile of a sprite sheet (the boxes are 3:2 as well).
function photoThumb(p) {
  const d = el('div', { class: 'ph', 'aria-hidden': 'true' }), { cols, rows } = PHOTO_ATLAS, c = p.tile % cols, r = Math.floor(p.tile / cols);
  d.style.backgroundImage = `url("${PhotoLib.atlasURL(p.atlas)}")`;
  d.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
  d.style.backgroundPosition = `${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`;
  PhotoLib.atlas(p.atlas).catch(() => { const box = d.parentElement; d.remove(); if (box) box.classList.add('noimg'); });
  return d;
}

// A crop is stored as fractions of the photo, so it survives the photo file being re-encoded at another size.
function photoCropPx(crop, w, h) {
  const c = crop && [crop.x, crop.y, crop.w, crop.h].every(v => typeof v === 'number' && isFinite(v)) ? crop : { x: 0, y: 0, w: 1, h: 1 };
  const cw = clamp(c.w, 0.01, 1) * w, ch = clamp(c.h, 0.01, 1) * h;
  return { x: clamp(c.x * w, 0, w - cw), y: clamp(c.y * h, 0, h - ch), w: cw, h: ch };
}
