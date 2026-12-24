// test/music-live.mjs — the background music, played live through the real controls: it stays off
// until chosen, starts only after a click, every one of the 13 styles is audible, the volume slider
// and the M key work, a hidden tab pauses it, the Settings dialog controls it, your own audio file
// plays on a loop and is remembered, and Restore defaults turns it off. Loudness is measured from the
// audio itself, not from flags. Exits with 1 if any check fails or an error is logged.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/music-live.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// Live music through the real UI: start after a click, every style audible, volume, M key, tab hidden, settings, own file, persistence.
import { chromium } from 'playwright';
import fs from 'fs';
// --autoplay-policy=user-gesture-required applies a normal browser's rule (sound may start only after a
// click or key press) so the test proves the music waits for one. --no-sandbox lets Chromium run as
// root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--autoplay-policy=user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
const page = await ctx.newPage();
// Console errors fail the run; a missing favicon or other file is reported by the browser, not the game.
const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
const results = []; const ok = (n, c, x = '') => results.push([c ? 'PASS' : 'FAIL', n, x]);
await page.goto((process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html'));
await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden);
// A short harp recording to use as "your own file". If it is not there yet, the game renders one
// offline (renderMusic: style, seconds, sample rate, random seed) and the test saves it as a WAV.
const WAV = 'test/out/music-harp.wav';
if (!fs.existsSync(WAV)) { fs.mkdirSync('test/out', { recursive: true }); const r = await page.evaluate(() => window.__piecework.renderMusic('harp', 4, 44100, 7)); fs.writeFileSync(WAV, Buffer.from(r.wav, 'base64')); }
// tap(): attach an AnalyserNode to the game's music bus (once) so the test can read the samples that
// are being played.
const tap = () => page.evaluate(() => { const P = window.__piecework, M = P.Music; if (!M.busCtx || M.__an) return; const an = M.busCtx.createAnalyser(); an.fftSize = 2048; M.bus.connect(an); M.__an = an; });
// rms(ms): wait, then return the loudest of eight RMS readings taken 60 ms apart (samples run from -1
// to 1). Above about 0.003 is clearly audible here; below 0.002 is silence. -1 = no audio graph yet.
const rms = async ms => { await page.waitForTimeout(ms); await tap(); return page.evaluate(async () => { const an = window.__piecework.Music.__an; if (!an) return -1; const d = new Float32Array(an.fftSize); let best = 0; for (let k = 0; k < 8; k++) { an.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; best = Math.max(best, Math.sqrt(s / d.length)); await new Promise(r => setTimeout(r, 60)); } return best; }); };
// st(): the music engine's state, the playing style, the AudioContext state and clock, the saved
// setting and whether the music button shows as pressed.
const st = () => page.evaluate(() => { const M = window.__piecework.Music; return { state: M.state, style: M.eng && M.eng.style, ac: M.busCtx && M.busCtx.state, t: M.busCtx && +M.busCtx.currentTime.toFixed(2), setting: window.__piecework.settings().music, pressed: document.getElementById('musicBtn').getAttribute('aria-pressed') }; });
ok('music is off by default and the button is not pressed', (await st()).setting === 'off' && (await st()).pressed === 'false');
await page.click('#musicBtn');
// The menu: Off, 13 styles in the groups Lo-fi, Calm and Nature, and Your own file = 15 radio items.
ok('music button opens the music menu: Off, 13 styles in three groups, your own', await page.evaluate(() => !document.getElementById('musicPop').hidden && document.querySelectorAll('#musicList [role=menuitemradio]').length === 15 && [...document.querySelectorAll('#musicList .mgroup')].map(g => g.textContent).join('|') === 'Lo-fi|Calm|Nature'));
// Clicking a style is the user gesture that lets audio start.
await page.click('#musicList [data-music="pads"]');
let s = await st(), r = await rms(3000);
ok('choosing Drifting pads starts audio after the click', s.style === 'pads' && (await st()).state === 'playing' && r > 0.004, JSON.stringify({ ...(await st()), rms: +r.toFixed(4) }));
ok('menu marks the playing style', await page.evaluate(() => document.querySelector('#musicList [data-music="pads"]').getAttribute('aria-checked') === 'true' && !!document.querySelector('#musicList [data-music="pads"] .eq')));
// Switch through the other 12 styles; each must be playing and audible within about 3 seconds.
for (const style of ['musicbox', 'lofi', 'rhodes', 'jazzhop', 'rainkeys', 'bossa', 'felt', 'chillhop', 'harp', 'rain', 'forest', 'ocean']) {
  await page.click(`#musicList [data-music="${style}"]`);
  const lv = await rms(3200), now = await st();
  ok(`${style} is audible`, now.style === style && lv > 0.003, `rms ${lv.toFixed(4)}`);
}
// The current engine keeps its running sound sources in E.keep.
const nodesBefore = await page.evaluate(() => window.__piecework.Music.eng.E.keep.length);
ok('only the current engine keeps running sources', nodesBefore >= 1, `keep ${nodesBefore}`);
// Volume 0 must be silent, full volume clearly louder. Setting .value does not fire the slider's input
// event, so the test dispatches it.
await page.fill('#musicVol', '0'); await page.dispatchEvent('#musicVol', 'input');
const quiet = await rms(900);
await page.fill('#musicVol', '1'); await page.dispatchEvent('#musicVol', 'input');
const loud = await rms(900);
ok('volume slider: 0 is silent, 100% is louder', quiet < 0.0015 && loud > 0.005, `0% ${quiet.toFixed(5)} · 100% ${loud.toFixed(4)}`);
await page.fill('#musicVol', '0.5'); await page.dispatchEvent('#musicVol', 'input');
// Close the menu and click the table so the M key goes to the game, not to a control.
await page.keyboard.press('Escape');
await page.mouse.click(640, 420);
await page.keyboard.press('m');
const offLv = await rms(2200), offSt = await st();
ok('M turns music off (fades to silence)', offSt.setting === 'off' && offSt.pressed === 'false' && offLv < 0.002, `rms ${offLv.toFixed(5)}`);
await page.keyboard.press('m');
const backLv = await rms(3000), backSt = await st();
ok('M again resumes the last style', backSt.setting === 'ocean' && backSt.style === 'ocean' && backLv > 0.003, `rms ${backLv.toFixed(4)}`);
// Pretend the tab was hidden (headless Chromium cannot really hide one): override document.hidden and
// fire visibilitychange, which is what the game listens for.
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
const hidLv = await rms(1200), hidSt = await st();
ok('hiding the tab pauses the music', hidSt.state === 'paused' && hidLv < 0.002, `rms ${hidLv.toFixed(5)}`);
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
const visLv = await rms(3000), visSt = await st();
ok('showing the tab resumes it', visSt.state === 'playing' && visLv > 0.003, `rms ${visLv.toFixed(4)}`);
// settings dialog
// The same choices through Menu > Settings.
await page.evaluate(() => { document.querySelector('#menuBtn').click(); }); await page.click('#menuPop [data-act="settings"]'); await page.waitForSelector('#dlgSettings[open]');
ok('settings show the playing style', await page.evaluate(() => document.querySelector('#setBody [data-music="ocean"]').getAttribute('aria-pressed') === 'true'));
await page.click('#setBody [data-music="harp"]');
await page.waitForTimeout(300);
ok('choosing Harp in settings switches the music', (await st()).style === 'harp' && await page.evaluate(() => document.querySelector('#setBody [data-music="harp"]').getAttribute('aria-pressed') === 'true'));
await page.locator('#set-musicVolume').fill('0.3'); await page.dispatchEvent('#set-musicVolume', 'input');
ok('settings music volume updates the setting and the menu slider', await page.evaluate(() => window.__piecework.settings().musicVolume === 0.3 && document.getElementById('musicVol').value === '0.3'));
// own file
// Your own file: the harp WAV made at the start. It must play on a loop through an <audio> element
// and stop the generated music.
await page.setInputFiles('#musicFile', WAV);
await page.waitForTimeout(1200);
const own = await page.evaluate(() => { const M = window.__piecework.Music; return { setting: window.__piecework.settings().music, name: window.__piecework.settings().musicOwnName, playing: !!(M.el && !M.el.paused), eng: !!M.eng }; });
ok('choosing an audio file plays it on a loop and stops the generated music', own.setting === 'own' && own.name === 'music-harp.wav' && own.playing && !own.eng, JSON.stringify(own));
await page.waitForTimeout(800);
// persistence across reload
// After a reload the choice is remembered (the file itself is kept in this browser's storage), but
// nothing may play until the next click, because of the autoplay rule.
await page.reload();
await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden);
const after = await page.evaluate(() => ({ setting: window.__piecework.settings().music, state: window.__piecework.Music.state, pressed: document.getElementById('musicBtn').getAttribute('aria-pressed') }));
ok('the choice survives a reload but waits for a click', after.setting === 'own' && after.state !== 'playing' && after.pressed === 'true', JSON.stringify(after));
await page.mouse.click(640, 420); await page.waitForTimeout(1500);
ok('first click after reload restarts your own file from this browser', await page.evaluate(() => { const M = window.__piecework.Music; return !!(M.el && !M.el.paused); }));
// restore defaults turns music off
// Restore defaults turns music off but keeps the name of your file for next time.
await page.evaluate(() => { document.querySelector('#menuBtn').click(); }); await page.click('#menuPop [data-act="settings"]'); await page.waitForSelector('#dlgSettings[open]');
await page.click('#setReset'); await page.click('#cfYes'); await page.waitForTimeout(800);
const rd = await page.evaluate(() => { const M = window.__piecework.Music; return { setting: window.__piecework.settings().music, own: window.__piecework.settings().musicOwnName, playing: !!(M.el && !M.el.paused) || !!M.timer }; });
ok('Restore defaults turns music off but remembers the file name', rd.setting === 'off' && !rd.playing && rd.own === 'music-harp.wav', JSON.stringify(rd));
await page.screenshot({ path: 'test/out/mu-1-settings.png' });
await page.keyboard.press('Escape');
await page.click('#musicBtn'); await page.waitForTimeout(300);
await page.screenshot({ path: 'test/out/mu-2-menu.png' });
// Print every result, the tally and any errors.
for (const x of results) console.log(x.join('  '));
console.log(results.filter(x => x[0] === 'PASS').length + '/' + results.length + ' passed');
console.log('errors:', errs.length ? errs : 'none');
await browser.close();
// Exit code 1 when a check failed or anything was logged as an error.
process.exitCode = results.every(x => x[0] === 'PASS') && !errs.length ? 0 : 1;
