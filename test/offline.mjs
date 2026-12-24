// test/offline.mjs — proves the page never contacts another server. Every script, style, font,
// illustration and music style is inside index.html; the only files the page ever asks for are the
// photographs in photos/ next to it, on the same site.
//
// Part A, served with photos/: every request the page makes is recorded, and any request to another
// origin (a different host, port or scheme) is blocked and fails the run. The test then uses the
// features that could plausibly load something: the Pictures gallery and a full-size photo, an
// illustration puzzle, generated music, Help (which links to licence pages), Settings, Saved puzzles,
// Export and loading a picture of your own.
// Part B, index.html on its own: a copy of just that one file is opened from disk with the browser's
// network switched off. The game must still start (on an illustration, as the photos are not there),
// open the New puzzle dialog, start a puzzle and play music.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/offline.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Part B needs a built index.html (node
// build.mjs). CHROME_PATH picks the browser binary; PIECEWORK_URL points part A at another copy.
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const url = (process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html');
const results = [];
const check = (name, ok, detail = '') => { results.push([ok ? 'PASS' : 'FAIL', name, detail]); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
// --no-sandbox lets Chromium run as root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
// Ready = the game object exists, a puzzle is built and the busy card has gone.
const ready = page => page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden, null, { timeout: 60000 });
// Wait for a puzzle different from the one with id `prev`.
const readyNew = (page, prev) => page.waitForFunction(id => { const w = window.__piecework; return w.Game.rec && w.Game.rec.id !== id && document.getElementById('busy').hidden; }, prev, { timeout: 60000 });
const recId = page => page.evaluate(() => window.__piecework.Game.rec.id);

/* ── A. served, with photos/ ── */
{
  const origin = new URL(url).origin;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
  // Everything that goes over the network passes through here. data: and blob: URLs never reach
  // the network, so they are not seen (and need not be).
  const outside = [], same = [];
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.origin === origin) { same.push(u.pathname); return r.continue(); }
    outside.push(u.href);
    return r.abort('blockedbyclient');
  });
  const page = await ctx.newPage();
  await page.goto(url);
  await ready(page);

  // Pictures gallery (sprite sheets), then a full-size photo in the preview.
  await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.waitForTimeout(1500);
  await page.click('#gallery .box[data-id="red-canoe"]');
  await page.waitForFunction(() => window.__piecework.NewDlg.photo?.id === 'red-canoe' && window.__piecework.NewDlg.photo.full, null, { timeout: 30000 });
  // An illustration puzzle: drawn by the code, no file involved.
  await page.click('#srcTabSamples'); await page.waitForTimeout(300);
  await page.click('#gallery .box[data-id="ridge-1"]');
  await page.click('#pcChips .chip[data-n="24"]');
  let prev = await recId(page);
  await page.click('#startBtn');
  await readyNew(page, prev);
  // Generated music: synthesised in the page.
  await page.click('#musicBtn'); await page.click('#musicList [data-music="lofi"]'); await page.waitForTimeout(1500);
  const music = await page.evaluate(() => window.__piecework.Music.state);
  await page.keyboard.press('Escape'); await page.mouse.click(5, 450); await page.keyboard.press('m');
  // Help, including the credits section that links to the licence pages (links are only followed
  // if someone clicks them).
  await page.keyboard.press('?'); await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
  await page.waitForTimeout(300); await page.keyboard.press('Escape');
  // Settings, Saved puzzles and Export (a download made in the page from a blob: URL).
  await page.click('#menuBtn'); await page.click('#menuPop [data-act="settings"]'); await page.waitForSelector('#dlgSettings[open]');
  await page.evaluate(() => document.getElementById('dlgSettings').close());
  await page.keyboard.press('o'); await page.waitForSelector('#dlgSessions[open]'); await page.waitForTimeout(400);
  await page.evaluate(() => document.getElementById('dlgSessions').close());
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), (async () => { await page.click('#menuBtn'); await page.click('#menuPop [data-act="export"]'); })()]);
  // A picture of your own: read from the chosen file, shown through a blob: URL.
  await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]');
  await page.click('#srcTabUpload'); await page.setInputFiles('#fileIn', 'test/fixtures/upload.png');
  await page.waitForFunction(() => document.getElementById('dropTitle').textContent === 'upload');
  prev = await recId(page);
  await page.click('#startBtn');
  await readyNew(page, prev);

  // Sort what was requested from the page's own site: the page itself, sprite sheets, photos, other.
  const dir = new URL('.', url).pathname;
  const kinds = { page: 0, sheets: 0, photos: 0, other: [] };
  for (const p of same) {
    if (p === new URL(url).pathname || p === dir) kinds.page++;
    else if (p.startsWith(dir + 'photos/atlas-') && p.endsWith('.jpg')) kinds.sheets++;
    else if (p.startsWith(dir + 'photos/') && p.endsWith('.jpg')) kinds.photos++;
    else kinds.other.push(p);
  }
  check('no request to any other server', outside.length === 0, outside.slice(0, 5).join(' '));
  check('requests to its own site are only the page and files in photos/', kinds.other.length === 0, JSON.stringify(kinds));
  check('features used: gallery sheets and a photo loaded, music played, export downloaded', kinds.sheets >= 1 && kinds.photos >= 1 && music === 'playing' && !!download.suggestedFilename(), `music ${music}, export ${download.suggestedFilename()}`);
  await ctx.close();
}

/* ── B. index.html alone, from disk, offline ── */
{
  // Copy only index.html into an empty folder, so there is no photos/ next to it.
  const dir = path.resolve('test/out/offline-copy');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync('index.html', path.join(dir, 'index.html'));
  const fileUrl = pathToFileURL(path.join(dir, 'index.html')).href;
  // offline: true makes every network request fail, as with no connection at all.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, offline: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
  const page = await ctx.newPage();
  // Record every URL the page asks for, whatever its scheme.
  const asked = [];
  page.on('request', r => asked.push(r.url()));
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(fileUrl);
  await ready(page);
  const first = await page.evaluate(() => window.__piecework.Game.rec.source.kind);
  // The New puzzle dialog notices the missing photos and offers the Illustrations tab.
  await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.waitForTimeout(2000);
  const note = await page.evaluate(() => !document.getElementById('galNote').hidden);
  await page.click('#galNote button'); await page.waitForTimeout(300);
  await page.click('#gallery .box[data-id="ridge-1"]');
  await page.click('#pcChips .chip[data-n="24"]');
  const prev = await recId(page);
  await page.click('#startBtn');
  await readyNew(page, prev);
  const N = await page.evaluate(() => window.__piecework.Game.pz.N);
  await page.click('#musicBtn'); await page.click('#musicList [data-music="felt"]'); await page.waitForTimeout(1500);
  const music = await page.evaluate(() => window.__piecework.Music.state);

  // Anything that is not the page itself or a (missing) local photo would be a call out.
  const network = asked.filter(u => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:'));
  const local = asked.filter(u => u.startsWith('file:') && u !== fileUrl);
  check('single file, offline: no network request at all', network.length === 0, network.slice(0, 5).join(' '));
  check('single file, offline: the only other files asked for are photos/ (absent here)', local.every(u => u.startsWith(new URL('photos/', fileUrl).href)), `${local.length} photo request(s)`);
  check('single file, offline: starts on an illustration and says the photos are missing', first === 'sample' && note);
  check('single file, offline: an illustration puzzle starts and music plays', N >= 20 && N <= 30 && music === 'playing', `${N} pieces, music ${music}`);
  check('single file, offline: no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

await browser.close();
const fails = results.filter(r => r[0] === 'FAIL').length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
