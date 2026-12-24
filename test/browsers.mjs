// test/browsers.mjs: one playthrough of everything that matters, for running in other browsers and in old
// versions of them. It needs little of Playwright itself, so that versions of it from years ago can run it:
// each of them brings the browsers of its time (tools/old-browsers.sh uses that).
//
// How to run it: start the local server (node test/serve.mjs), then in another terminal
//   npx playwright install firefox webkit      once
//   node test/browsers.mjs                     in Chromium, Firefox and WebKit (the engine of Safari)
//   node test/browsers.mjs webkit              only in one of them
// CHROME_PATH plays it in this Chrome, Edge or other Chromium-based browser instead of Playwright's Chromium.
// PLAYWRIGHT names the folder of another Playwright; PIECEWORK_URL another copy of the game.
// EXPECT=refused turns the test round: the browser must be told politely that it is too old.
import { createRequire } from 'module';
import path from 'path';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const url = process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html', refused = process.env.EXPECT === 'refused';
const engines = process.argv.slice(2).length ? process.argv.slice(2) : process.env.BROWSER ? [process.env.BROWSER] : ['chromium', 'firefox', 'webkit'];
const upload = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures/upload.png');
let failed = 0;

for (const name of engines) {
  let browser;
  try { browser = await pw[name].launch(name === 'chromium' ? { args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined } : {}); }
  catch (e) { console.log(`${name}: could not be started: ${String(e.message).split('\n')[0]}`); failed++; continue; }
  const bad = [], good = [], errs = [], tag = `${name} ${browser.version()}`;
  const check = (what, ok, detail = '') => { (ok ? good : bad).push(what); if (!ok) console.log(`FAIL ${tag}: ${what}`, String(detail).slice(0, 300)); };
  const shots = process.env.SHOTS; // a folder for a screenshot of each page at its end
  // A part that throws is one failure, not the end of the run.
  const part = async (what, fn) => { const t = setTimeout(() => {}, 0); clearTimeout(t); try { await Promise.race([fn(), new Promise((_, r) => setTimeout(() => r(new Error('took too long')), 45000))]); } catch (e) { check(what, false, String(e.message).split('\n').slice(0, 4).join(' ')); }
    if (shots && pages[what]) await pages[what].screenshot({ path: `${shots}/${name}-${browser.version()}-${what.replace(/ /g, '-')}.png` }).catch(() => {}); };
  const pages = {};
  const open = async (o = {}, hash = '', hello = false) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, ...o });
    ctx.setDefaultTimeout(9000);
    if (!hello) await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch (e) { /* no storage */ } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message || e)));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto(url + hash);
    return page;
  };
  const ready = (page, not) => page.waitForFunction(id => { const w = window.__piecework; return w && w.Game.pz && w.Game.rec && w.Game.rec.id !== id && document.getElementById('busy').hidden && w.R.sprites; }, not === undefined ? null : not, { timeout: 30000 });
  const id = page => page.evaluate(() => window.__piecework.Game.rec && window.__piecework.Game.rec.id);
  const start = async (page, o) => {
    const prev = await id(page);
    await page.evaluate(o => { const w = window.__piecework, it = (o.photo ? w.photos() : w.drawn()).find(x => x.id === (o.photo || o.id)); w.Game.create({ cut: o.cut || 'classic', N: 24, cols: 6, rows: 4, tab: 0.1, irregular: 0.5, rotation: o.rotation || 'none', frame: true, seed: 5, aspect: 1.5, name: it.name, source: o.photo ? { kind: 'photo', id: it.id, crop: { x: 0, y: 0, w: 1, h: 1 } } : { kind: 'sample', id: it.id } }); }, o);
    await ready(page, prev);
  };
  // Nothing is moving any more: the view has stopped gliding and no piece is in flight. (A fixed pause is not
  // enough where drawing one picture takes a third of a second.)
  const still = page => page.waitForFunction(() => { const R = window.__piecework.R; return !R.camAnim && !R.flights.length; }, null, { timeout: 10000 }).then(() => page.waitForTimeout(60));
  const at = (page, pid) => still(page).then(() => page.evaluate(pid => { const { Game, R } = window.__piecework, p = Game.pz, g = p.groupOf(pid), P = p.pieces[pid], a = p.w(g, P.cx, P.cy); return { x: a[0] * R.cam.z + R.cam.ox, y: a[1] * R.cam.z + R.cam.oy, home: p.atHome(g), tray: g.tray, r: g.r }; }, pid));
  const home = (page, pid) => still(page).then(() => page.evaluate(pid => { const { Game, R } = window.__piecework, P = Game.pz.pieces[pid]; return [P.cx * R.cam.z + R.cam.ox, P.cy * R.cam.z + R.cam.oy]; }, pid));
  const drag = async (page, f, t) => { await page.mouse.move(f[0], f[1]); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(f[0] + ((t[0] - f[0]) * i) / 10, f[1] + ((t[1] - f[1]) * i) / 10); await page.mouse.up(); await page.waitForTimeout(200); };
  const seen = (page, sel) => page.evaluate(sel => { const n = document.querySelector(sel), r = n && n.getBoundingClientRect(); return !!r && r.width > 20 && r.height > 8 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }, sel);

  if (refused) {
    await part('says that the browser is too old', async () => {
      const page = await open({}, '', true); await page.waitForTimeout(1500);
      const text = await page.evaluate(() => { const n = document.getElementById('tooOld'); return n && n.offsetHeight > 40 ? n.textContent : ''; });
      check('says that the browser is too old, and which ones work', /too old/.test(text) && /Firefox/.test(text) && /Safari/.test(text), JSON.stringify(text) + ' ' + errs.slice(0, 2).join(' | '));
    });
    console.log(`${bad.length ? 'FAIL' : 'ok  '} ${tag}: ${bad.length ? 'no proper message' : 'refused politely'}`);
    if (bad.length) failed++;
    await browser.close();
    continue;
  }

  const parts = [
    () => part('first visit', async () => {
      const page = await open({}, '', true); pages['first visit'] = page;
      await page.waitForSelector('#dlgHello[open]'); check('the first-visit question is on screen', await seen(page, '#dlgHello .sheet-in') && await seen(page, '[data-hello=classic]'));
      await page.click('[data-hello=classic]'); await ready(page);
      const g = await page.evaluate(() => { const w = window.__piecework; return { photo: w.Game.rec.source.kind, colours: new Set(w.Game.pz.pieces.map(p => p.bucket)).size, N: w.Game.pz.N }; });
      check('a photo puzzle opens and its colours can be read', g.photo === 'photo' && g.colours > 2 && g.N === 150, JSON.stringify(g));
      // Are the pieces really on the canvas? (Where a piece lies, the table is not just felt.)
      const ink = await page.evaluate(() => { const cv = document.getElementById('table'), c = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, s = new Set(); for (let i = 0; i < c.length; i += 4000) s.add((c[i] >> 5) + ',' + (c[i + 1] >> 5) + ',' + (c[i + 2] >> 5)); return s.size; });
      check('the pieces are drawn', ink > 25, ink + ' colours on the table');
    }),
    () => part('playing', async () => {
      const page = await open(); pages['playing'] = page; await ready(page); await start(page, { id: 'glass-4', cut: 'mixed', rotation: 'quarter' });
      let p = await at(page, 8), n = 0;
      while (p.r % 360 && n++ < 4) { await page.mouse.click(p.x, p.y, { button: 'right' }); await page.waitForTimeout(250); p = await at(page, 8); }
      check('right-click turns a piece', p.r % 360 === 0 && n < 4, p.r);
      const h = await home(page, 8); await drag(page, [p.x, p.y], [h[0] + 5, h[1] - 4]); check('a dragged piece snaps into its place', (await at(page, 8)).home);
      // With the page selected, a browser would rather drag the 'text' than let the game move a piece.
      await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.body); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
      p = await at(page, 14); const o = await at(page, 14); await drag(page, [p.x, p.y], [p.x + 40, p.y + 50]); const m = await at(page, 14);
      check('a piece can be dragged although everything is selected', Math.hypot(m.x - o.x - 40, m.y - o.y - 50) < 8 || m.home, `moved ${Math.round(m.x - o.x)}, ${Math.round(m.y - o.y)}`);
      const z = await page.evaluate(() => window.__piecework.R.cam.z); await page.mouse.move(640, 400);
      await (page.mouse.wheel ? page.mouse.wheel(0, -300) : page.evaluate(() => document.getElementById('table').dispatchEvent(new WheelEvent('wheel', { deltaY: -300, clientX: 640, clientY: 400, bubbles: true, cancelable: true })))); await page.waitForTimeout(200);
      check('the wheel zooms', await page.evaluate(() => window.__piecework.R.cam.z) > z * 1.1);
      await page.keyboard.press('f'); await page.waitForTimeout(500);
      await page.keyboard.press('h'); await page.keyboard.press('h'); check('hints work', await page.evaluate(() => window.__piecework.Tools.hint.level) === 2); await page.keyboard.press('Escape');
      // Trays.
      await page.keyboard.press('y'); await page.waitForTimeout(500); check('the tray panel is on screen', await seen(page, '#trays'));
      const L = await page.evaluate(() => { const r = document.getElementById('trayList').getBoundingClientRect(); return [r.left + 80, r.top + 200]; });
      p = await at(page, 13); await drag(page, [p.x, p.y], L); check('a piece can be dragged into a tray', (await at(page, 13)).tray === 1);
      await page.waitForTimeout(200); const tp = await page.evaluate(() => { const r = document.querySelector('.tp').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      check('its picture is in the tray', await page.evaluate(() => { const c = document.querySelector('.tp canvas'); return !!c && c.getContext('2d').getImageData(50, 50, 28, 28).data.some((v, i) => i % 4 === 3 && v > 200); }));
      await drag(page, tp, [500, 120]); check('and dragged out again', (await at(page, 13)).tray === 0);
      await page.evaluate(() => window.__piecework.Trays.act('color')); await page.waitForTimeout(200); check('sorting by colour fills trays', await page.evaluate(() => window.__piecework.Game.pz.trayList.filter(t => window.__piecework.Game.pz.inTray(t.id).length).length) > 1);
      // Saving.
      const want = await page.evaluate(() => { const w = window.__piecework; return w.Game.flush().then(() => ({ id: w.Game.rec.id, sum: w.sumOf(w.Game.rec), mode: w.Store.mode })); });
      await page.reload(); await ready(page);
      check('everything is there after a reload', want.mode === 'local' && await page.evaluate(() => { const w = window.__piecework; return w.Game.save().then(() => w.Game.rec.id + w.sumOf(w.Game.rec)); }) === want.id + want.sum, want.mode);
      await page.evaluate(() => window.__piecework.Tools.finish('all')); await page.waitForSelector('#done:not([hidden])', { timeout: 15000 }); check('the finish card is on screen', await seen(page, '#done') && await seen(page, '#doneNext'));
      const prev = await id(page); await page.click('#doneNext'); await ready(page, prev); check('Next puzzle opens another one', await id(page) !== prev);
    }),
    () => part('dialogs', async () => {
      const page = await open(); pages['dialogs'] = page; await ready(page);
      await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]');
      await page.waitForFunction(() => { const n = document.querySelectorAll('#gallery .ph'); return n.length > 5; }, null, { timeout: 15000 }).catch(() => {});
      check('the New puzzle dialog fits the screen', await seen(page, '#dlgNew .sheet-in') && await seen(page, '#startBtn') && await seen(page, '#gallery'));
      check('thumbnails show', await page.evaluate(() => { const n = document.querySelector('#gallery .ph'), r = n && n.getBoundingClientRect(); return !!r && r.height > 40 && !document.querySelector('.lid.noimg'); }), await page.evaluate(() => { const n = document.querySelector('#gallery .ph'), l = document.querySelector('#gallery .lid'), o = window.__piecework.NewDlg; return JSON.stringify({ painted: document.querySelectorAll('#gallery .ph').length, failed: document.querySelectorAll('.lid.noimg').length, ph: n && [n.offsetWidth, n.offsetHeight], lid: l && [l.offsetWidth, l.offsetHeight], waiting: o.thumbQ.size, state: window.__piecework.PhotoLib.state }); }));
      await page.click('#srcTabUpload'); await page.setInputFiles('#fileIn', upload); await page.waitForFunction(() => !document.getElementById('startBtn').disabled);
      const prev = await id(page); await page.click('#startBtn'); await ready(page, prev); const up = await id(page); await page.evaluate(() => window.__piecework.Game.save()); await page.reload(); await ready(page);
      check('your own picture works and is stored', await id(page) === up && await page.evaluate(() => window.__piecework.Game.rec.source.kind) === 'upload');
      await page.keyboard.press('o'); await page.waitForSelector('#dlgSessions[open] .sess-item'); check('Saved puzzles fits the screen', await seen(page, '#dlgSessions .sheet-in') && await seen(page, '#sessBackup'));
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sessBackup')]); check('a backup can be downloaded', /^piecework-backup/.test(dl.suggestedFilename()));
      await page.evaluate(() => document.getElementById('dlgSessions').close()); await page.click('#menuBtn'); await page.click('[data-act=settings]'); await page.waitForSelector('#dlgSettings[open]');
      // Colours that carry meaning must not vanish in an older browser.
      const vis = await page.evaluate(() => { const clear = c => c === 'transparent' || /rgba\(.*, 0\)$/.test(c); const off = [...document.querySelectorAll('.switch')].find(x => !x.checked), seg = document.querySelector('.set .seg'), bar = document.querySelector('.prog'), btn = document.getElementById('tGhost'); btn.setAttribute('aria-pressed', 'true'); const o = { switch: !clear(getComputedStyle(off).backgroundColor), segment: !clear(getComputedStyle(seg).backgroundColor), bar: !clear(getComputedStyle(bar).backgroundColor), pressed: !clear(getComputedStyle(btn).backgroundColor) }; btn.setAttribute('aria-pressed', 'false'); return o; });
      check('switches, bars and pressed buttons can be seen', Object.values(vis).every(Boolean), JSON.stringify(vis));
      await page.evaluate(() => document.getElementById('dlgSettings').close());
      await page.mouse.click(640, 20); await page.evaluate(() => window.__piecework.setSetting('music', 'pads')); await page.waitForTimeout(700);
      // Without a sound card some browsers never start any sound at all; then only the composing is checked.
      const sound = await page.evaluate(() => { const a = new AudioContext(); return Promise.race([a.resume().then(() => a.state === 'running'), new Promise(r => setTimeout(() => r(false), 1500))]); });
      if (sound) check('music starts after a click', await page.evaluate(() => window.__piecework.Music.state) === 'playing', await page.evaluate(() => window.__piecework.Music.state));
      else console.log(`     ${tag}: no sound device here, so music was only rendered, not played`);
      await page.evaluate(() => window.__piecework.setSetting('music', 'off'));
      const loud = await page.evaluate(() => window.__piecework.renderMusic('pads', 3).then(r => r.peak));
      check('music can be composed', loud > 0.005 && loud < 2, loud);
      const two = await page.context().newPage(); await two.goto(url); await two.waitForFunction(() => window.__piecework && (window.__piecework.Game.pz || document.querySelector('dialog[open]')) && document.getElementById('busy').hidden, null, { timeout: 30000 });
      check('two tabs keep two puzzles', await id(two) !== await id(page));
    }),
    () => part('kids', async () => {
      const page = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true }, '#kids'); pages['kids'] = page;
      await page.waitForSelector('#dlgKids[open] .kcard'); await page.waitForTimeout(700);
      check('the picture chooser fills the screen', await page.evaluate(() => { const r = document.getElementById('dlgKids').getBoundingClientRect(), c = document.querySelector('.kpic').getBoundingClientRect(); return r.width >= innerWidth - 1 && r.height >= innerHeight - 1 && c.height > 100 && c.width > 150; }));
      await page.click('.kcount[data-n="6"]'); await page.click('.kcard[data-id="reef-1"]'); await ready(page);
      const p = await at(page, 1), h = await home(page, 1); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(250); await page.touchscreen.tap(h[0], h[1]); await page.waitForTimeout(350);
      check('Kids mode: tap a piece, tap its place', (await at(page, 1)).home);
      check('its buttons are on screen', await seen(page, '#kNext') || await seen(page, '#kidsBar'));
      await page.evaluate(() => window.__piecework.Tools.finish('all')); await page.waitForSelector('#kidsDone:not([hidden])', { timeout: 12000 }); check('Kids mode: finished', await seen(page, '#kNext'));
    }),
    () => part('phone', async () => {
      const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, ...(name === 'firefox' ? {} : { isMobile: true }), deviceScaleFactor: 2 }); pages['phone'] = page; await ready(page);
      await page.click('#tTrays'); await page.waitForTimeout(500); check('phone: toolbar and trays fit', await seen(page, '#trays') && await seen(page, '#tHint'));
      await page.click('#menuBtn'); check('phone: the menu fits', await seen(page, '#menuPop')); await page.click('[data-act=sessions]'); await page.waitForSelector('#dlgSessions[open]'); check('phone: dialogs fit', await seen(page, '#dlgSessions .sheet-in'));
    }),
  ];
  // One after another: in Firefox all pages of an automated browser share one mouse, so a click in one page would
  // disturb a piece being dragged in another.
  for (const p of parts) await p();
  check('no errors', !errs.length, [...new Set(errs)].slice(0, 4).join(' | '));
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${tag}: ${good.length} of ${good.length + bad.length} checks`);
  if (bad.length) failed++;
  await browser.close();
}
process.exit(failed ? 1 : 0);
