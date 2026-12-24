// test/photos.mjs — everything about the Pictures (photograph and painting) side of the game, in five
// parts: A the first run, B the Pictures tab of the New puzzle dialog, C reopening and recutting, D the
// phone layout, E a copy of the game without its photos/ folder. Needs photos/ to be served next to
// index.html. Results are also written to test/out/photos.json. Exits with 1 if any check fails.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/photos.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// Pictures: first-run default, Pictures tab gallery (12 families, levels, search, lazy sprite-sheet thumbs that show
// the right picture, Surprise me), crop + aspect, start → picture matches the chosen crop, reopen is pixel-identical,
// recut, import, sessions thumb, Illustrations tab, per-tab filter memory, painting and licence credits, 1024-px bird
// warning, portrait photo, hidden and retired pictures still open, missing photo files, phone layout.
import { chromium } from 'playwright';
import fs from 'fs';
// --no-sandbox lets Chromium run as root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const results = [];
// ok() records one named result and prints it straight away; the tally at the end sets the exit code.
const ok = (name, cond, extra = '') => { results.push([cond ? 'PASS' : 'FAIL', name, extra]); console.log(cond ? 'PASS' : 'FAIL', name, extra); };
const URL_ = (process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html');
// boot(): a fresh browser context (so a fresh, empty browser storage), the page loaded and the first
// puzzle ready. `route`, when given, intercepts every request under photos/ (part E uses it to fake a
// copy with no photos).
async function boot(ctxOpts = {}, route) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...ctxOpts });
  await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
  if (route) await ctx.route('**/photos/**', route);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  // "Failed to load resource" lines are the browser reporting a missing file, not a game error.
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL_);
  await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden, null, { timeout: 60000 });
  return { ctx, page, errs };
}
// ev() runs a function inside the page. window.__piecework is the game's test hook.
const ev = (page, f, a) => page.evaluate(f, a);
// The 12 picture families and how many pictures each holds; they must add up to the catalogue's 282.
// Update these when pictures are added or removed (see src/js/02e-photos.js).
const FAMS = [['animals', 20], ['pets', 14], ['birds', 29], ['wild', 61], ['coast', 25], ['towns', 17], ['cities', 33], ['flowers', 23], ['food', 7], ['space', 13], ['things', 21], ['paintings', 19]];
const TOTAL = FAMS.reduce((a, [, n]) => a + n, 0);

/* ── A. first run ── */
// Fresh storage, so this is the very first run: a landscape window opens Tiger at Rest.
let { ctx, page, errs } = await boot();
// Pieces from a real photo have many different average colours. If the image were unreadable (a
// cross-origin "tainted" canvas) they would all come out the same and colour sorting would not work.
let g = await ev(page, () => { const G = window.__piecework.Game, P = G.pz; const avg = new Set(P.pieces.map(p => p.hsl.map(v => v.toFixed(2)).join(','))); return { src: G.rec.source, W: G.img.width, H: G.img.height, distinct: avg.size, N: P.N }; });
ok('first run opens a photo puzzle (Tiger at Rest)', g.src.kind === 'photo' && g.src.id === 'tiger-at-rest', JSON.stringify(g.src));
ok('photo pixels are readable (colour sorting has real colours)', g.distinct > g.N * 0.5, `${g.distinct} distinct averages for ${g.N} pieces`);

/* ── B. Pictures tab ── */
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.waitForTimeout(1500);
// st(): counts and labels of the gallery as shown. .box = a gallery card, .ph = a painted thumbnail,
// .lid.noimg = a card whose thumbnail failed to load, sel = the selected picture's id.
const st = () => ev(page, () => ({ boxes: document.querySelectorAll('#gallery .box').length, tiles: document.querySelectorAll('#gallery .ph').length, broken: document.querySelectorAll('#gallery .lid.noimg').length, count: document.getElementById('galCount').textContent, empty: !document.getElementById('galEmpty').hidden, sel: document.querySelector('#gallery .box[aria-pressed="true"]')?.dataset.id || null }));
// sheets(): which sprite sheets (photos/atlas-N.jpg) the page has downloaded so far. Each sheet holds
// 24 thumbnails (6 x 4) in catalogue order, so 282 pictures need sheets 0 to 11.
const sheets = () => ev(page, () => [...new Set(performance.getEntriesByType('resource').map(e => (e.name.match(/photos\/atlas-(\d+)\.jpg/) || [])[1]).filter(Boolean).map(Number))].sort((a, b) => a - b));
let s = await st();
ok('dialog opens on the Pictures tab', await ev(page, () => document.getElementById('srcTabPhotos').getAttribute('aria-selected') === 'true' && document.getElementById('srcTabPhotos').textContent.trim() === 'Pictures' && document.getElementById('srcSamples').getAttribute('aria-labelledby') === 'srcTabPhotos'));
ok(`count line: ${TOTAL} pictures in 12 families`, s.count === `${TOTAL} pictures in 12 families`, s.count);
ok('chips: All + 12 families', await ev(page, n => [...document.querySelectorAll('#famChips .chip')].map(c => c.textContent).join('|') === `All ${n}|Wild animals|Pets & farm|Birds|Wilderness|Coast & water|Houses & towns|Cities|Flowers & plants|Food|Space|Close-ups|Paintings`, TOTAL));
let sh = await sheets();
const ids0 = await ev(page, () => window.__piecework.photoIds());
// Thumbnails load lazily: only the cards on screen are painted, so only the first sheet or two is fetched.
ok('thumbnails are lazy: a few tiles painted, one or two sprite sheets fetched', s.tiles >= 8 && s.tiles < TOTAL / 2 && s.broken === 0 && sh.length >= 1 && sh.length <= 3, JSON.stringify({ ...s, sheets: sh }));
// Scroll to the very end; the last cards must paint from the last sheet.
await ev(page, () => { const gl = document.getElementById('gallery'); gl.scrollTop = gl.scrollHeight; });
await page.waitForTimeout(1500);
sh = await sheets();
ok('scrolling to the end paints the last tiles from the last sheet', await ev(page, () => !![...document.querySelectorAll('#gallery .box')].pop().querySelector('.ph')) && sh.includes(11) && (await st()).broken === 0, JSON.stringify(sh));
ok('the whole catalogue fits 12 sprite sheets (sheet numbers 0–11 only)', ids0.length === TOTAL && sh.every(i => i <= 11), JSON.stringify(sh));

// sprite tiles at the four corners of a sheet and on the last sheet show their own picture
// The level badge would spoil the screenshot comparison below, so hide it.
await page.addStyleTag({ content: '#gallery .lvl { visibility: hidden !important; }' });
const ids = await ev(page, () => window.__piecework.photoIds());
// tileDiff(id, other): screenshot one gallery card's thumbnail and compare it, shrunk to 36x24, with the
// full photo file cropped the way the sprite sheets are cropped, and with a different photo as a
// control. Returns the mean difference per colour channel (0-255) for each.
const tileDiff = async (id, other) => {
  await page.fill('#galSearch', ''); await page.waitForTimeout(150);
  await ev(page, id => document.querySelector(`#gallery .box[data-id="${id}"]`).scrollIntoView({ block: 'center' }), id);
  await page.waitForFunction(id => !!document.querySelector(`#gallery .box[data-id="${id}"] .ph`), id, { timeout: 15000 });
  await page.waitForTimeout(900);
  const png = (await page.locator(`#gallery .box[data-id="${id}"] .ph`).screenshot()).toString('base64');
  return ev(page, async ([png, id, other]) => {
    // A 3-pixel margin is ignored, because the card's rounded corners and border differ from the photo.
    const n = 36, m = 24, cut = 3;
    const shot = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
    const draw = (src, sx, sy, sw, sh) => { const c = document.createElement('canvas'); c.width = n; c.height = m; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, sx, sy, sw, sh, 0, 0, n, m); return x.getImageData(0, 0, n, m).data; };
    // The sprite-sheet crop: a photo wider than 3:2 loses equal strips from both sides; a taller one keeps
    // the full width and is cut to 3:2 with 40% of the spare height taken above (faces and horizons tend
    // to sit above the middle). tools/atlas.py uses the same rule.
    const cover = async pid => { const b = await createImageBitmap(await (await fetch('photos/' + pid + '.jpg')).blob()), w = b.width, h = b.height; if (w / h > 1.5) { const cw = Math.round(h * 1.5); return draw(b, (w - cw) >> 1, 0, cw, h); } const ch = Math.round(w / 1.5), y0 = Math.round((h - ch) * 0.4); return draw(b, 0, y0, w, ch); };
    const a = draw(shot, 0, 0, shot.width, shot.height), e = await cover(id), o = await cover(other);
    // Mean absolute difference over R, G and B, inside the margin.
    const md = (p, q) => { let s = 0, k = 0; for (let y = cut; y < m - cut; y++) for (let x = cut; x < n - cut; x++) { const i = (y * n + x) * 4; s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); k += 3; } return +(s / k).toFixed(1); };
    return { own: md(a, e), other: md(a, o), shot: shot.width + 'x' + shot.height };
  }, [png, id, other]);
};
// One tile at each corner of a sheet and the very last tile: catches an off-by-one row or column in
// the sheet layout. A tile passes when it is close to its own photo and at least twice as far from
// the neighbouring picture.
for (const [k, why] of [[0, 'sheet 0, top left'], [29, 'sheet 1, top right'], [138, 'sheet 5, bottom left'], [191, 'sheet 7, bottom right'], [281, 'last sheet, last tile']]) {
  const d = await tileDiff(ids[k], ids[k === 0 ? 1 : k - 1]);
  ok(`gallery tile shows its own picture (${why}: ${ids[k]})`, d.own < 12 && d.other > d.own * 2, JSON.stringify(d));
}
await page.fill('#galSearch', ''); await page.waitForTimeout(300);

// Each family chip shows exactly that family's pictures, and the count line says so.
for (const [fam, n] of FAMS) {
  await page.click(`#famChips .chip[data-fam="${fam}"]`); await page.waitForTimeout(250);
  s = await st();
  ok(`family ${fam} → ${n}`, s.boxes === n && s.count.startsWith(`${n} of ${TOTAL} pictures`), s.count);
}
// Family and difficulty level filter together.
await page.click('#famChips .chip[data-fam="birds"]'); await page.click('#lvlSeg button[data-level="Easy"]'); await page.waitForTimeout(300);
s = await st();
const lvlNames = await ev(page, () => [...document.querySelectorAll('#gallery .box .lvl')].map(x => x.textContent));
ok('family + level combine (Birds · Easy)', s.boxes > 0 && s.boxes < 29 && lvlNames.every(l => l === 'Easy') && /Birds · Easy/.test(s.count), s.count);
await page.click('#galClear').catch(() => {});
await page.click('#famChips .chip[data-fam="all"]'); await page.click('#lvlSeg button[data-level="all"]');
// Search matches names and tags.
await page.fill('#galSearch', 'dog'); await page.waitForTimeout(450);
let names = await ev(page, () => [...document.querySelectorAll('#gallery .box b')].map(b => b.textContent));
ok('search "dog" finds the dogs through tags', ['Golden Retriever', 'Happy Dog', 'Spaniel in Autumn', 'Pug in a Blanket', 'Fetch!'].every(n => names.includes(n)) && names.length === 5, names.join(', '));
await page.fill('#galSearch', 'castle'); await page.waitForTimeout(450);
names = await ev(page, () => [...document.querySelectorAll('#gallery .box b')].map(b => b.textContent));
ok('search "castle"', names.length === 1 && names[0] === 'Neuschwanstein Castle', names.join(', '));
await page.fill('#galSearch', 'fog'); await page.waitForTimeout(450);
names = await ev(page, () => [...document.querySelectorAll('#gallery .box b')].map(b => b.textContent));
ok('search reaches the paintings too ("fog")', names.length === 9 && names.includes('Wanderer above the Sea of Fog'), names.join(', '));
await page.fill('#galSearch', 'zzqx'); await page.waitForTimeout(450);
s = await st(); ok('no matches shows the empty state', s.empty && s.boxes === 0);
await page.click('#galClear'); await page.waitForTimeout(300);
s = await st(); ok(`Clear filters restores all ${TOTAL}`, s.boxes === TOTAL && (await page.inputValue('#galSearch')) === '');
// Surprise me must pick a different picture, scroll it into view and load it into the preview.
const before = s.sel;
await page.click('#surprise'); await page.waitForTimeout(1500);
const sur = await ev(page, () => { const b = document.querySelector('#gallery .box[aria-pressed="true"]'), gr = document.getElementById('gallery').getBoundingClientRect(), r = b.getBoundingClientRect(); return { id: b.dataset.id, visible: r.top >= gr.top - 2 && r.bottom <= gr.bottom + 2, ph: window.__piecework.NewDlg.photo.id, summary: document.getElementById('newSummary').textContent }; });
ok('Surprise me picks another picture, scrolls to it, and the preview follows', sur.id !== before && sur.visible && sur.ph === sur.id, JSON.stringify(sur));

/* ── credits: a painting, a licence that asks for attribution ── */
// credit(id): select a picture, wait until its full-size file has loaded, and read the credit line
// under the preview.
const credit = async id => {
  await page.fill('#galSearch', ''); await page.waitForTimeout(200);
  await page.click(`#gallery .box[data-id="${id}"]`);
  await page.waitForFunction(id => window.__piecework.NewDlg.photo?.id === id && window.__piecework.NewDlg.photo.full, id, { timeout: 30000 });
  await page.waitForTimeout(150);
  return ev(page, () => ({ text: document.getElementById('pvCredit').textContent, shown: !document.getElementById('pvCredit').hidden, start: !document.getElementById('startBtn').disabled }));
};
// Paintings name the painter and year, say "(detail)" when the picture is a crop of the painting, and
// say public domain. Wallpapers under LGPL-3.0 or CC BY-SA 4.0 must name their author and licence.
let cr = await credit('girl-with-a-pearl-earring');
ok('painting credit names the painter, says it is a detail and public domain', cr.shown && cr.start && /^Painting: Johannes Vermeer, about 1665 \(detail\) · public domain\./.test(cr.text), cr.text);
cr = await credit('the-gleaners');
ok('a whole painting is not called a detail', /^Painting: Jean-François Millet, 1857 · public domain\./.test(cr.text), cr.text);
cr = await credit('forest-path');
ok('LGPL wallpaper credits its photographer and licence', /^Photo: Risto Saukonpää, LGPL-3\.0 \(KDE wallpapers\)\./.test(cr.text), cr.text);
cr = await credit('mountain-at-dusk');
ok('CC BY-SA wallpaper credits its author and licence', /^Photo: Andy Betts, CC BY-SA 4\.0/.test(cr.text), cr.text);

/* ── crop + aspect + start ── */
// Pick Red Canoe (a 2560x1696 photo): the credit line appears, the aspect starts at Original and
// Start is enabled.
await page.fill('#galSearch', ''); await page.waitForTimeout(200);
await page.click('#gallery .box[data-id="red-canoe"]');
await page.waitForFunction(() => window.__piecework.NewDlg.photo?.id === 'red-canoe' && window.__piecework.NewDlg.photo.full, null, { timeout: 20000 });
await page.waitForTimeout(200);
let pv = await ev(page, () => ({ credit: document.getElementById('pvCredit').textContent, creditShown: !document.getElementById('pvCredit').hidden, orig: document.querySelector('#aspChips .chip[aria-pressed="true"]')?.textContent, summary: document.getElementById('newSummary').textContent, start: !document.getElementById('startBtn').disabled, note: document.getElementById('pvNote').textContent, cw: document.getElementById('pv').width, ch: document.getElementById('pv').height }));
ok('selected photo: credit line, Original aspect, summary, Start enabled', pv.creditShown && /^Photo: Unsplash/.test(pv.credit) && pv.orig === 'Original' && pv.summary.startsWith('Red Canoe') && pv.start && !pv.note, JSON.stringify(pv));
// A 1:1 aspect must give the largest square, centred.
await page.click('#aspChips .chip:has-text("1:1")'); await page.waitForTimeout(250);
let crop = await ev(page, () => ({ ...window.__piecework.NewDlg.photo.crop, W: window.__piecework.NewDlg.photo.w, H: window.__piecework.NewDlg.photo.h }));
ok('1:1 makes a centred square crop', Math.abs(crop.w - crop.h) < 1 && Math.abs(crop.h - crop.H) < 1 && Math.abs(crop.x - (crop.W - crop.w) / 2) < 2, JSON.stringify(crop));
// drag the crop box all the way left (the options column may have scrolled the preview away)
await page.locator('#pv').scrollIntoViewIfNeeded(); await page.waitForTimeout(150);
const box = await page.locator('#pv').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
await page.mouse.move(box.x + 5, box.y + box.height / 2, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(200);
crop = await ev(page, () => ({ ...window.__piecework.NewDlg.photo.crop }));
ok('dragging the crop box moves it to the left edge', crop.x === 0, JSON.stringify(crop));
// Start a 100-piece puzzle from the square crop that was dragged to the left edge.
await page.click('#pcChips .chip[data-n="100"]');
await page.click('#startBtn');
await page.waitForFunction(() => window.__piecework.Game.rec?.source?.id === 'red-canoe' && document.getElementById('busy').hidden, null, { timeout: 60000 });
g = await ev(page, () => { const G = window.__piecework.Game; return { src: G.rec.source, W: G.img.width, H: G.img.height, name: G.rec.name }; });
// The saved puzzle records the photo id and the crop as fractions of the photo's width and height,
// so a square crop of a 2560x1696 photo has w x 2560 = h x 1696.
ok('started puzzle records photo id + fractional crop, square picture', g.src.kind === 'photo' && g.src.crop.x === 0 && Math.abs(g.src.crop.w * 2560 - g.src.crop.h * 1696) < 3 && Math.abs(g.W - g.H) <= 1 && g.name === 'Red Canoe', JSON.stringify(g));
// picture content equals the crop of the photo file
const diff = await ev(page, async () => {
  const G = window.__piecework.Game, c = G.rec.source.crop;
  const bmp = await createImageBitmap(await (await fetch('photos/red-canoe.jpg')).blob());
  const n = 96, a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = b.width = n; a.height = b.height = n;
  const ga = a.getContext('2d'), gb = b.getContext('2d'); ga.imageSmoothingQuality = gb.imageSmoothingQuality = 'high';
  ga.drawImage(G.img, 0, 0, n, n);
  gb.drawImage(bmp, c.x * bmp.width, c.y * bmp.height, c.w * bmp.width, c.h * bmp.height, 0, 0, n, n);
  const da = ga.getImageData(0, 0, n, n).data, db = gb.getImageData(0, 0, n, n).data;
  let s = 0; for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
  // control: the un-cropped photo should differ clearly
  gb.drawImage(bmp, 0, 0, n, n); const dc = gb.getImageData(0, 0, n, n).data; let s2 = 0; for (let i = 0; i < da.length; i += 4) s2 += Math.abs(da[i] - dc[i]) + Math.abs(da[i + 1] - dc[i + 1]) + Math.abs(da[i + 2] - dc[i + 2]);
  return { crop: s / (n * n * 3), whole: s2 / (n * n * 3) };
});
ok('puzzle picture matches the chosen crop of the photo', diff.crop < 3 && diff.whole > diff.crop * 4, JSON.stringify(diff));

/* ── C. reopen is pixel-identical; recut keeps the photo ── */
// hashImg(): a quick hash (FNV-1a over every 7th byte) of the puzzle picture's pixels plus its size.
const hashImg = () => ev(page, () => { const G = window.__piecework.Game, c = document.createElement('canvas'); c.width = G.img.width; c.height = G.img.height; const x = c.getContext('2d'); x.drawImage(G.img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let h = 2166136261; for (let i = 0; i < d.length; i += 7) { h ^= d[i]; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + c.width + 'x' + c.height; });
const h1 = await hashImg(), recId = await ev(page, () => window.__piecework.Game.rec.id);
// flush() saves now instead of waiting for the autosave timer.
await ev(page, () => window.__piecework.Game.flush());
// open an illustration, then reopen the photo puzzle
// Switch to the Illustrations tab and start an illustration, then reopen the photo puzzle from storage.
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]');
await page.click('#srcTabSamples'); await page.waitForTimeout(500);
s = await st();
ok('Illustrations tab: 44 illustrations in 5 families, canvas thumbnails', s.count === '44 illustrations in 5 families' && await ev(page, () => document.querySelectorAll('#gallery .lid canvas').length > 0 && document.querySelectorAll('#famChips .chip').length === 6 && document.getElementById('galSearch').placeholder === 'Search illustrations'), s.count);
await page.click('#gallery .box[data-id="ridge-1"]');
await page.click('#pcChips .chip[data-n="24"]');
await page.click('#startBtn');
await page.waitForFunction(() => window.__piecework.Game.rec?.source?.kind === 'sample' && document.getElementById('busy').hidden, null, { timeout: 60000 });
ok('illustration puzzle still starts', await ev(page, () => window.__piecework.Game.rec.source.id === 'ridge-1'));
// Reopening rebuilds the picture from the photo file and the saved crop: it must hash the same.
await ev(page, async id => { const P = window.__piecework; await P.Game.open(P.Store.index.get(id)); }, recId);
await page.waitForFunction(() => document.getElementById('busy').hidden);
const h2 = await hashImg();
ok('reopening the photo puzzle rebuilds an identical picture', h1 === h2, `${h1} vs ${h2}`);
// Recut (a new cut of the same picture) must keep the photo and the crop.
await ev(page, () => window.__piecework.Game.recut());
await page.waitForFunction(id => window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden, recId, { timeout: 60000 });
ok('recut keeps the photo and crop', await ev(page, () => { const s = window.__piecework.Game.rec.source; return s.kind === 'photo' && s.id === 'red-canoe' && s.crop.x === 0; }) && (await hashImg()) === h1);

/* ── hidden picture and retired illustration: saved puzzles still open ── */
// Saved puzzles must keep opening even when their picture has left the gallery: green-heron is still
// in the catalogue but hidden from the gallery, and tartan-9 is an illustration retired from it.
const old = await ev(page, async () => {
  const P = window.__piecework, base = JSON.parse(JSON.stringify(P.Game.rec)), out = {};
  const heron = { ...JSON.parse(JSON.stringify(base)), id: 's_heron_' + Date.now(), name: 'Green Heron', state: null, source: { kind: 'photo', id: 'green-heron', crop: { x: 0, y: 0, w: 1, h: 1 } } };
  await P.Store.put(heron); await P.Game.open(heron);
  out.heron = P.Game.rec.source.id === 'green-heron' && !!P.Game.pz && P.Game.img.width > 100;
  out.heronHidden = !P.photoIds().includes('green-heron');
  const tartan = { ...JSON.parse(JSON.stringify(base)), id: 's_tartan_' + Date.now(), name: 'Buffalo Check', state: null, source: { kind: 'sample', id: 'tartan-9' } };
  await P.Store.put(tartan); await P.Game.open(tartan);
  out.tartan = P.Game.rec.source.id === 'tartan-9' && !!P.Game.pz;
  out.tartanHidden = !P.drawnIds().includes('tartan-9');
  return out;
});
ok('a hidden photo and a retired illustration stay out of the galleries but their saved puzzles open', old.heron && old.heronHidden && old.tartan && old.tartanHidden, JSON.stringify(old));
// Back to the Red Canoe puzzle.
await ev(page, async id => { const P = window.__piecework; await P.Game.open(P.Store.index.get(id)); }, await ev(page, () => [...window.__piecework.Store.list()].find(r => r.source?.id === 'red-canoe')?.id));
await page.waitForFunction(() => document.getElementById('busy').hidden);

/* ── sessions list + import ── */
// The saved-puzzles list shows a photo thumbnail for the photo puzzle.
await page.keyboard.press('Escape');
await ev(page, () => window.__piecework.UI.openSessions()); await page.waitForTimeout(1500);
ok('sessions list shows the photo thumbnail tile', await ev(page, () => [...document.querySelectorAll('#sessList .sess-item')].some(it => /Red Canoe/.test(it.textContent) && it.querySelector('.th .ph') && !it.querySelector('.th.noimg'))));
// Import: a valid export file adds a session; one naming a photo this copy does not have is refused
// with a message.
const imp = await ev(page, async () => {
  const P = window.__piecework, rec = JSON.parse(JSON.stringify(P.Game.rec));
  // The export file format: { format: 'piecework-session', version: 1, record }.
  const mk = r => new File([JSON.stringify({ format: 'piecework-session', version: 1, record: r })], 'x.json', { type: 'application/json' });
  const n0 = P.Store.list().length;
  await P.Game.importFile(mk(rec));
  const n1 = P.Store.list().length;
  const bad = JSON.parse(JSON.stringify(rec)); bad.source.id = 'no-such-photo'; bad.name = 'Bad photo';
  await P.Game.importFile(mk(bad));
  const n2 = P.Store.list().length;
  return { n0, n1, n2, toast: document.querySelector('#toasts')?.textContent || document.body.innerText.match(/This export uses a picture[^.]*\./)?.[0] || '' };
});
ok('importing a photo puzzle adds it; an unknown photo id is refused with a message', imp.n1 === imp.n0 + 1 && imp.n2 === imp.n1 && /does not have/.test(imp.toast), JSON.stringify(imp));
await ev(page, () => document.getElementById('dlgSessions').close());

/* ── per-tab memory, bird warning, portrait photo ── */
// Each tab remembers its own family filter: Birds on Pictures, Water on Illustrations.
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]');
await page.click('#srcTabPhotos'); await page.waitForTimeout(300);
await page.click('#famChips .chip[data-fam="birds"]'); await page.waitForTimeout(200);
await page.click('#srcTabSamples'); await page.waitForTimeout(300);
await page.click('#famChips .chip[data-fam="water"]'); await page.waitForTimeout(200);
await page.click('#srcTabPhotos'); await page.waitForTimeout(300);
s = await st();
ok('each tab keeps its own family filter', new RegExp(`of ${TOTAL} pictures · Birds`).test(s.count) && await ev(page, () => window.__piecework.NewDlg.o.fam === 'water'), s.count);
// The Gouldian finch photo is only 1,024 px wide, so a 500-piece puzzle warns that it will look soft.
await page.click('#gallery .box[data-id="gouldian-finch"]');
await page.waitForFunction(() => window.__piecework.NewDlg.photo?.id === 'gouldian-finch' && window.__piecework.NewDlg.photo.full, null, { timeout: 20000 });
await page.click('#pcChips .chip[data-n="500"]'); await page.waitForTimeout(200);
pv = await ev(page, () => ({ note: document.getElementById('pvNote').textContent, credit: document.getElementById('pvCredit').textContent }));
ok('1024-px bird photo warns about softness and credits FaunaMap', /This picture is 1,024 pixels wide/.test(pv.note) && /FaunaMap/.test(pv.credit), JSON.stringify(pv));
// A portrait photo (1707x2560): Original aspect is 2:3 and the preview is taller than wide.
await page.click('#famChips .chip[data-fam="all"]'); await page.fill('#galSearch', 'buck'); await page.waitForTimeout(450);
await page.click('#gallery .box[data-id="resting-buck"]');
await page.waitForFunction(() => window.__piecework.NewDlg.photo?.id === 'resting-buck', null, { timeout: 20000 }); await page.waitForTimeout(300);
await page.click('#aspChips .chip:has-text("Original")'); await page.waitForTimeout(250);
pv = await ev(page, () => ({ cw: document.getElementById('pv').width, ch: document.getElementById('pv').height, a: window.__piecework.NewDlg.aspectValue() }));
ok('portrait photo: Original aspect is 2:3 and the preview is tall', Math.abs(pv.a - 1707 / 2560) < 0.01 && pv.ch > pv.cw, JSON.stringify(pv));
await page.screenshot({ path: 'test/out/ph-1-desktop.png' });
await page.fill('#galSearch', ''); await page.waitForTimeout(300);
ok('no page errors in the main run', errs.length === 0, errs.join(' | '));
await ctx.close();

/* ── D. phone layout ── */
// A phone-sized touch screen, with fresh storage: a portrait screen opens the portrait photo first.
({ ctx, page, errs } = await boot({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }));
ok('phone: first run uses the portrait photo', await ev(page, () => window.__piecework.Game.rec.source.id === 'resting-buck'));
await ev(page, () => window.__piecework.UI.openNew()); await page.waitForTimeout(1800);
await page.screenshot({ path: 'test/out/ph-2-phone.png' });
ok('phone: gallery tiles visible, no horizontal page scroll', await ev(page, () => document.querySelectorAll('#gallery .ph').length > 0 && !document.querySelector('#gallery .lid.noimg') && document.documentElement.scrollWidth <= window.innerWidth + 1));
ok('no page errors on phone', errs.length === 0, errs.join(' | '));
await ctx.close();

/* ── E. photo files missing (single-file copy) ── */
// Every request under photos/ answers 404, as for a copy of index.html without its photos/ folder.
({ ctx, page, errs } = await boot({}, r => r.fulfill({ status: 404, body: 'nope' })));
ok('missing photos: first run falls back to an illustration', await ev(page, () => window.__piecework.Game.rec.source.kind === 'sample'));
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.waitForTimeout(2500);
const miss = await ev(page, () => ({ note: !document.getElementById('galNote').hidden && document.getElementById('galNote').textContent, start: document.getElementById('startBtn').disabled, broken: document.querySelectorAll('#gallery .lid.noimg').length }));
ok('missing photos: note shown, Start disabled, empty thumbnails marked', !!miss.note && miss.start && miss.broken > 0, JSON.stringify(miss));
await page.screenshot({ path: 'test/out/ph-3-missing.png' });
// The note's button switches to the Illustrations tab.
await page.click('#galNote button');  await page.waitForTimeout(400);
ok('missing photos: the note\'s button opens the Illustrations tab, which hides the note and can start', await ev(page, () => document.getElementById('srcTabSamples').getAttribute('aria-selected') === 'true' && document.getElementById('galNote').hidden && !document.getElementById('startBtn').disabled));
// A saved photo puzzle cannot open without its photo: the game must say why and keep the current
// puzzle on the table.
const t = await ev(page, async () => {
  const P = window.__piecework, rec = JSON.parse(JSON.stringify(P.Game.rec));
  rec.id = 's_fakephoto'; rec.source = { kind: 'photo', id: 'red-canoe', crop: { x: 0, y: 0, w: 1, h: 1 } }; rec.state = null; rec.name = 'Red Canoe';
  await P.Store.put(rec);
  document.getElementById('dlgNew').close();
  await P.Game.open(rec);
  return { toast: document.body.innerText.includes('not included in this copy'), stillPlaying: !!P.Game.pz };
});
ok('missing photos: opening a saved photo puzzle explains why it cannot open', t.toast && t.stillPlaying, JSON.stringify(t));
// This part logs 404s and a deliberate "picture is not included" error; anything else fails.
ok('no page errors with photos missing (404s and the logged "not included" message expected)', errs.filter(e => !/404|photo|picture is not included/i.test(e)).length === 0, errs.join(' | '));
await ctx.close();

await browser.close();
// Results are also kept as JSON for later inspection.
fs.writeFileSync('test/out/photos.json', JSON.stringify(results, null, 1));
const fails = results.filter(r => r[0] === 'FAIL');
console.log(`\n${results.length - fails.length}/${results.length} passed`);
process.exit(fails.length ? 1 : 0);
