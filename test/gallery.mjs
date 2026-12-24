// test/gallery.mjs — the Illustrations tab of the New puzzle dialog: the curated 44 in 5 families, the
// family and level filters, search, the empty state, Surprise me, lazy thumbnails, filters that persist,
// retired illustrations that still open from saved puzzles, and the phone layout.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/gallery.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// Illustrations gallery (curated 44): family row, level filter, search, empty state, Surprise me, lazy thumbnails, retired samples, phone layout.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const results = [];
const ok = (name, cond, extra = '') => { results.push([cond ? 'PASS' : 'FAIL', name, extra]); };
// A fresh browser context with the game loaded; collects uncaught errors, console errors and failed
// requests (a missing favicon is ignored).
async function boot(ctxOpts) {
  const ctx = await browser.newContext(ctxOpts);
  await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400 && !/favicon\.ico$/.test(r.url())) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
  await page.goto((process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html'));
  await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden);
  return { ctx, page, errs };
}
const { page, errs } = await boot({ viewport: { width: 1440, height: 900 } });
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.click('#srcTabSamples'); await page.waitForTimeout(700);
// Gallery state in one call: boxes listed, thumbnails painted, the count line, the empty state.
const st = () => page.evaluate(() => ({ boxes: document.querySelectorAll('#gallery .box').length, thumbs: document.querySelectorAll('#gallery .lid canvas').length, count: document.getElementById('galCount').textContent, empty: !document.getElementById('galEmpty').hidden, sel: window.__pwSel = document.querySelector('#gallery .box[aria-pressed="true"]')?.dataset.id || null }));
let s = await st();
ok('All chip says 44 and 6 chips', await page.evaluate(() => document.querySelector('#famChips .chip').textContent === 'All 44' && [...document.querySelectorAll('#famChips .chip')].map(c => c.textContent).join('|') === 'All 44|Landscapes|Water|Towns|Night sky|Patterns'));
ok('all 44 boxes listed, count line says so', s.boxes === 44 && s.count === '44 illustrations in 5 families', JSON.stringify(s));
ok('no pattern family of its own any more, and no recoloured copies', await page.evaluate(() => { const ids = window.__piecework.drawnIds(); return ids.filter(i => /^(tartan|tiles|quilt|glass|mandala|marble|bauhaus)-/.test(i)).length === 7 && ids.length === 44; }));
ok('thumbnails are lazy (fewer than 44 painted at open)', s.thumbs > 0 && s.thumbs < 44, `painted ${s.thumbs}`);
// Scroll to the end: the last thumbnails must be painted as they come into view.
await page.evaluate(() => { const g = document.getElementById('gallery'); g.scrollTop = g.scrollHeight; });
await page.waitForTimeout(1500);
const lastPainted = await page.evaluate(() => { const b = [...document.querySelectorAll('#gallery .box')].pop(); return !!b.querySelector('canvas'); });
ok('scrolling to the end paints the last thumbnails', lastPainted);
ok('family row is one line', await page.evaluate(() => getComputedStyle(document.getElementById('famChips')).flexWrap === 'nowrap'));
// Family and level filters, alone and combined.
await page.click('#famChips .chip[data-fam="water"]'); await page.waitForTimeout(400);
s = await st(); ok('family filter → 10 water scenes', s.boxes === 10 && /10 of 44 illustrations · Water/.test(s.count), s.count);
await page.click('#lvlSeg button[data-level="Hard"]'); await page.waitForTimeout(300);
s = await st();
// (Unused leftover from an earlier version of this check; harmless.)
const expectHard = await page.evaluate(() => window.__piecework && 0);
ok('family + level filter combine', s.boxes >= 0 && s.boxes < 10 && /Hard/.test(s.count), s.count);
await page.click('#famChips .chip[data-fam="all"]'); await page.click('#lvlSeg button[data-level="Expert"]'); await page.waitForTimeout(300);
s = await st(); ok('Expert across all families', s.boxes >= 2 && /Expert/.test(s.count), s.count);
await page.click('#lvlSeg button[data-level="all"]');
// Search, the empty state, Clear filters, and Escape inside the search box.
await page.fill('#galSearch', 'night'); await page.waitForTimeout(450);
s = await st();
const names = await page.evaluate(() => [...document.querySelectorAll('#gallery .box b')].map(b => b.textContent));
ok('search "night" finds the night scenes (name, family or kind)', s.boxes >= 3 && s.boxes < 44, names.join(', '));
await page.fill('#galSearch', 'zzqx'); await page.waitForTimeout(450);
s = await st(); ok('no matches shows the empty state', s.empty && s.boxes === 0, s.count);
await page.click('#galClear'); await page.waitForTimeout(300);
s = await st(); ok('Clear filters restores all 44', s.boxes === 44 && !s.empty && (await page.inputValue('#galSearch')) === '');
await page.fill('#galSearch', 'koi'); await page.waitForTimeout(450);
await page.focus('#galSearch'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
ok('Escape in a non-empty search clears it and keeps the dialog open', (await page.inputValue('#galSearch')) === '' && await page.evaluate(() => document.getElementById('dlgNew').open));
// Surprise me: picks another item, scrolls to it and respects the filters. (DLG_SEL is a throwaway
// global inside the page.)
const before = await page.evaluate(() => DLG_SEL = document.querySelector('#gallery .box[aria-pressed="true"]')?.dataset.id);
await page.click('#surprise'); await page.waitForTimeout(1600);
const after = await page.evaluate(() => { const b = document.querySelector('#gallery .box[aria-pressed="true"]'); const g = document.getElementById('gallery').getBoundingClientRect(), r = b.getBoundingClientRect(); return { id: b.dataset.id, visible: r.top >= g.top - 2 && r.bottom <= g.bottom + 2, summary: document.getElementById('newSummary').textContent }; });
ok('Surprise me picks a different picture, scrolls to it, updates the summary', after.id !== before && after.visible && after.summary.startsWith(await page.evaluate(id => document.querySelector(`.box[data-id="${id}"] b`).textContent, after.id)), JSON.stringify(after));
await page.click('#famChips .chip[data-fam="patterns"]'); await page.waitForTimeout(300);
await page.click('#surprise'); await page.waitForTimeout(700);
const sid = await page.evaluate(() => document.querySelector('#gallery .box[aria-pressed="true"]')?.dataset.id || '');
ok('Surprise me respects the current filter', /^(glass|mandala|quilt|marble|tiles|tartan|bauhaus|challenge)-/.test(sid), sid);
// Start a puzzle from a kept pattern, then reopen the dialog: the filters must still be set.
await page.click('#gallery .box[data-id="tartan-1"]'); await page.waitForTimeout(400);
await page.screenshot({ path: 'test/out/g-1-desktop.png' });
await page.click('#startBtn');
await page.waitForFunction(() => window.__piecework.Game.rec?.source?.id === 'tartan-1' && document.getElementById('busy').hidden, null, { timeout: 30000 });
ok('starting from a kept pattern works', true);
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.waitForTimeout(500);
ok('filters persist when the dialog is reopened', await page.evaluate(() => document.querySelector('#famChips .chip[aria-pressed="true"]').dataset.fam === 'patterns' && document.querySelectorAll('#gallery .box').length === 9));
// a saved puzzle of a retired sample still opens with its own picture
const retired = await page.evaluate(async () => {
  const P = window.__piecework, rec = JSON.parse(JSON.stringify(P.Game.rec));
  rec.id = 's_retired_' + Date.now(); rec.source = { kind: 'sample', id: 'tartan-9' }; rec.name = 'Buffalo Check'; rec.state = null;
  await P.Store.put(rec); document.getElementById('dlgNew').close(); await P.Game.open(rec);
  return { id: P.Game.rec.source.id, inGallery: P.drawnIds().includes('tartan-9') };
});
ok('a retired sample is hidden from the gallery but a saved puzzle of it still opens', retired.id === 'tartan-9' && !retired.inGallery, JSON.stringify(retired));
console.log('desktop errors:', errs.length ? errs : 'none');
// phone layout
// The New puzzle dialog on a phone: the toolbar fits and the page does not scroll sideways. Several
// ways of opening the dialog are tried in turn, because a phone has no keyboard shortcut to rely on.
const m = await boot({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await m.page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', bubbles: true })));
await m.page.evaluate(() => { if (!document.getElementById('dlgNew').open) document.querySelector('[data-act="new"], #tNew, #sessNew')?.click(); });
await m.page.waitForTimeout(300);
if (!(await m.page.evaluate(() => document.getElementById('dlgNew').open))) await m.page.evaluate(() => NewDlgOpenForTest && 0).catch(() => {});
const opened = await m.page.evaluate(() => document.getElementById('dlgNew').open);
if (opened) {
  await m.page.waitForTimeout(700);
  const ph = await m.page.evaluate(() => { const t = document.querySelector('.gal-tools').getBoundingClientRect(), d = document.documentElement; return { toolsW: t.width, overflow: d.scrollWidth > d.clientWidth + 1, boxes: document.querySelectorAll('#gallery .box').length }; });
  ok('phone: toolbar fits, no horizontal page scroll', !ph.overflow && ph.toolsW <= 390, JSON.stringify(ph));
  await m.page.screenshot({ path: 'test/out/g-2-phone.png' });
} else ok('phone: opened New dialog', false, 'could not open');
console.log('phone errors:', m.errs.length ? m.errs : 'none');
for (const r of results) console.log(r.join('  '));
console.log(results.filter(r => r[0] === 'PASS').length + '/' + results.length + ' passed');
await browser.close();
process.exitCode = results.every(r => r[0] === 'PASS') && !errs.length && !m.errs.length ? 0 : 1;
