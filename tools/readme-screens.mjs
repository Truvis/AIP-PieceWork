// tools/readme-screens.mjs — the screenshots shown in README.md, written to docs/images/ as JPEGs:
//
//   hero.jpg          a 150-piece photo puzzle with its border and most of the picture assembled
//   gallery.jpg       the New puzzle dialog on the Pictures tab
//   illustrations.jpg the New puzzle dialog on the Illustrations tab
//   cut-styles.jpg    the seven cut styles side by side, each puzzle half assembled, and the mixed one close up
//   trays.jpg         the tray panel, with the loose pieces sorted into it by colour
//   kids.jpg          Kids mode on a tablet: choosing a picture, and playing
//   finished.jpg      a solved puzzle with the finish card
//   mobile.jpg        the phone layout (iPhone-sized, touch)
//
// Usage (needs the local server: node test/serve.mjs):  node tools/readme-screens.mjs
// CHROME_PATH picks the browser binary; PIECEWORK_URL points it at another copy of the game.
// Every puzzle uses a fixed seed, so a rerun after a change shows the same cuts and scatter.
import { chromium, devices } from 'playwright';
import fs from 'fs';
import vm from 'vm';

const url = process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html';
const OUT = 'docs/images/';
fs.mkdirSync(OUT, { recursive: true });

// fitGrid() and countFor() from the game's own geometry source, so the cols/rows/N given to
// Game.create match what the New puzzle dialog would choose (same approach as test/geom.test.cjs).
const geoSrc = ['00-util.js', '01-geometry.js'].map(f => fs.readFileSync('src/js/' + f, 'utf8')).join('\n');
const G = {};
vm.runInNewContext(geoSrc + '\n;G.fitGrid = fitGrid; G.countFor = countFor; G.cutKind = cutKind;', { G, Math, console });

// Picture sizes from the catalogue rows: ["id", "Name", "category", "difficulty", width, height, ...].
const PHOTOS = {};
for (const m of fs.readFileSync('src/js/02e-photos.js', 'utf8').matchAll(/^\s*\["([a-z0-9-]+)", "([^"]+)", "[a-z]+", "\w+", (\d+), (\d+)/gm)) {
  PHOTOS[m[1]] = { name: m[2], w: Number(m[3]), h: Number(m[4]) };
}

/** Options for Game.create: a photo (or an illustration when `sample` is set) cut into about N pieces. */
function opts({ photo, sample, aspect, cut = 'classic', N = 150, rotation = 'none', seed = 7, name }) {
  const P = photo ? PHOTOS[photo] : null;
  if (photo && !P) throw new Error('unknown photo ' + photo);
  const A = P ? P.w / P.h : aspect || 1.5;
  const f = G.fitGrid(cut, N, A * 1000, 1000);
  return {
    cut, N: f.count, cols: f.cols, rows: f.rows, tab: 0.1, irregular: 0.5, rotation, frame: true, seed, aspect: A,
    source: P ? { kind: 'photo', id: photo, crop: { x: 0, y: 0, w: 1, h: 1 } } : { kind: 'sample', id: sample },
    name: name || (P ? P.name : SAMPLE_NAMES[sample] || sample),
  };
}
// Illustration display names (id → name), filled in from the gallery during the desktop shots.
const SAMPLE_NAMES = {};

// --no-sandbox lets Chromium run as root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const errs = [];

/** A fresh page (fresh storage) with the game loaded and its first puzzle on the table. */
async function open(ctxOpts) {
  // Reduced motion makes auto-finish and sorting land at once instead of animating.
  const ctx = await browser.newContext({ reducedMotion: 'reduce', ...ctxOpts });
  await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.stack));
  await page.goto(url);
  await ready(page);
  // Toasts ("150 pieces are on the table…") would sit on top of every screenshot.
  await page.addStyleTag({ content: '#toasts { display: none !important; }' });
  return page;
}
const ready = page => page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites, null, { timeout: 60000 });

/** Start a new puzzle and wait until it is on the table. */
async function create(page, o) {
  const ok = await page.evaluate(o => window.__piecework.Game.create(o), o);
  if (!ok) throw new Error('could not create ' + o.name);
  await ready(page);
}
/** Auto-finish: 'all', 'border' or a number of pieces. */
async function finish(page, kind) {
  await page.evaluate(k => window.__piecework.Tools.finish(k), kind);
  await page.waitForFunction(() => !window.__piecework.Tools.finishing);
}
const settle = (page, ms = 700) => page.waitForTimeout(ms);
const shot = (page, name, extra = {}) => page.screenshot({ path: OUT + name, type: 'jpeg', quality: 86, ...extra });

// ── Desktop: 1440 × 900 at 2× ──────────────────────────────────────────────────────────────────
{
  const page = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

  // hero: the border and most of the picture assembled, the rest of the pieces still loose.
  await create(page, opts({ photo: 'tiger-at-rest', N: 150, rotation: 'none', seed: 11 }));
  await finish(page, 'border');
  await finish(page, 64);
  await page.keyboard.press('0'); // 0 = fit everything on screen
  await settle(page);
  await shot(page, 'hero.jpg');

  // gallery: N opens the New puzzle dialog on the Pictures tab. The pause lets the sprite-sheet
  // thumbnails paint; every scrolled box in the dialog goes back to its top first.
  const scrollTop = () => page.evaluate(() => { for (const e of document.querySelectorAll('#dlgNew *')) if (e.scrollTop) e.scrollTop = 0; });
  await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]');
  await page.click('#srcTabPhotos');
  await page.evaluate(() => window.__piecework.NewDlg.select('toucan'));
  await scrollTop(); await settle(page, 1500);
  await shot(page, 'gallery.jpg');

  // illustrations: the 44 pictures the code draws itself. Their display names are read from the
  // gallery tiles here and used to caption the cut-style sheet below.
  await page.click('#srcTabSamples');
  await scrollTop(); await settle(page, 1500);
  await shot(page, 'illustrations.jpg');
  Object.assign(SAMPLE_NAMES, await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#dlgNew .box[data-id]')].map(b => [b.dataset.id, b.querySelector('b').textContent]))));
  await page.keyboard.press('Escape'); await page.waitForSelector('#dlgNew[open]', { state: 'hidden' });

  // trays: the border and some more is done, the rest is in trays by colour, a few pieces are in play.
  await create(page, opts({ photo: 'peacock', N: 96, rotation: 'none', seed: 5 }));
  await finish(page, 'border');
  await finish(page, 14);
  await page.evaluate(() => { const T = window.__piecework.Trays; T.toggle(true); T.act('color'); for (const g of window.__piecework.Game.pz.inTray(1).slice(0, 4)) T.putOut(g); });
  await page.keyboard.press('0');
  await settle(page, 900);
  await shot(page, 'trays.jpg');
  await page.evaluate(() => window.__piecework.Trays.toggle(false));

  // finished: solve everything and let the finish card appear.
  await create(page, opts({ photo: 'wanderer-above-the-sea-of-fog', N: 100, rotation: 'none', seed: 3 }));
  await finish(page, 'all');
  await page.waitForSelector('#done:not([hidden])', { timeout: 10000 });
  await settle(page, 1800);
  await shot(page, 'finished.jpg');
  await page.context().close();
}

// ── Cut styles: one half-built puzzle per style in zen mode, then a 4 × 2 contact sheet ────────
{
  const page = await open({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
  await page.evaluate(() => window.__piecework.UI.toggleZen());
  await page.addStyleTag({ content: '#zenOut { display: none !important; }' });
  const CUTS = [
    ['classic', 'Classic', { photo: 'neuschwanstein-castle' }],
    ['organic', 'Organic', { photo: 'the-ninth-wave' }],
    ['wavy', 'Wavy', { sample: 'koi-1', aspect: 1.5 }],
    ['square', 'Square', { photo: 'machu-picchu' }],
    ['hex', 'Hexagon', { photo: 'girl-with-a-pearl-earring' }],
    ['triangle', 'Triangle', { sample: 'mandala-3', aspect: 1.5 }],
    ['mixed', 'Mixed', { photo: 'toucan' }],
    ['mixed', 'Mixed, close up', { photo: 'leaf-garland' }, 4],
  ];
  const tiles = [];
  for (const [cut, label, src, zoom = 0] of CUTS) {
    const o = opts({ ...src, cut, N: 48, rotation: 'none', seed: 21 });
    await create(page, o);
    await finish(page, Math.round(o.N * 0.55));
    await page.keyboard.press('0'); // 0 = fit everything on screen
    for (let i = 0; i < zoom; i++) await page.keyboard.press('Equal');
    await settle(page, 500);
    const png = await page.screenshot({ type: 'png' });
    tiles.push({ label, note: `${o.N} pieces · ${o.name}`, src: 'data:image/png;base64,' + png.toString('base64') });
  }
  // Lay the eight tiles out on a plain page and photograph that page.
  const sheet = await (await browser.newContext({ viewport: { width: 1800, height: 700 }, deviceScaleFactor: 2 })).newPage();
  await sheet.setContent(`<!doctype html><style>
    body { margin: 0; padding: 18px; background: #1d2a26; font: 15px/1.3 system-ui, sans-serif; color: #f2efe6; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
    figure { margin: 0; border-radius: 10px; overflow: hidden; background: #000; }
    img { display: block; width: 100%; }
    figcaption { padding: 8px 12px; background: #26352f; }
    b { font-size: 16px; margin-right: 8px; } span { opacity: .75; }
  </style><div class="grid">${tiles.map(t => `<figure><img src="${t.src}"><figcaption><b>${t.label}</b><span>${t.note}</span></figcaption></figure>`).join('')}</div>`);
  await sheet.waitForFunction(() => [...document.images].every(i => i.complete));
  await sheet.locator('.grid').screenshot({ path: OUT + 'cut-styles.jpg', type: 'jpeg', quality: 86 });
  await sheet.context().close();
  await page.context().close();
}

// ── Phone: the touch layout ────────────────────────────────────────────────────────────────────
{
  const page = await open({ ...devices['iPhone 13'] });
  await create(page, opts({ photo: 'resting-buck', N: 60, rotation: 'none', seed: 9 }));
  await finish(page, 'border');
  await finish(page, 18);
  await settle(page);
  await shot(page, 'mobile.jpg');
  await page.context().close();
}

// ── Kids mode on a tablet: the picture chooser and a puzzle, side by side ──────────────────────
{
  const page = await open({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1.5, hasTouch: true });
  await page.evaluate(() => window.__piecework.Kids.enter().then(() => window.__piecework.Kids.pick()));
  await page.waitForSelector('#dlgKids[open] .kcard'); await settle(page, 1500);
  await page.evaluate(() => document.activeElement.blur());
  const a = await page.screenshot({ type: 'png' });
  await page.click('.kcard[data-id="kitten-in-a-basket"]'); await ready(page);
  await finish(page, 5); await page.click('#kHelp'); await settle(page, 900);
  const b = await page.screenshot({ type: 'png' });
  const sheet = await (await browser.newContext({ viewport: { width: 1640, height: 640 }, deviceScaleFactor: 1.5 })).newPage();
  await sheet.setContent(`<!doctype html><style>body { margin: 0; background: #fff; } .g { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; } img { display: block; width: 100%; border-radius: 12px; }</style><div class="g">${[a, b].map(x => `<img src="data:image/png;base64,${x.toString('base64')}">`).join('')}</div>`);
  await sheet.waitForFunction(() => [...document.images].every(i => i.complete));
  await sheet.locator('.g').screenshot({ path: OUT + 'kids.jpg', type: 'jpeg', quality: 86 });
  await sheet.context().close();
  await page.context().close();
}

await browser.close();
if (errs.length) { console.error('console errors:\n' + errs.join('\n')); process.exitCode = 1; }
else console.log('wrote', fs.readdirSync(OUT).join(', '));
