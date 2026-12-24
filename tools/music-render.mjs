// tools/music-render.mjs — renders every generated music style offline (faster than real time, with a
// fixed random seed) and saves, for each style, a WAV file (mono, 16-bit, 22,050 Hz) and its loudness
// statistics: peak, RMS, DC offset, clipped and invalid samples, the quietest second. Use it to check a
// new or changed style for clipping, gaps or drift, and as the input for tools/spectrograms.py.
//
// Usage (needs the local server: node test/serve.mjs):
//   node tools/music-render.mjs [seconds]      16 seconds per style unless given
// Writes test/out/music-<style>.wav and test/out/music-stats.json.
// Offline renders of every music style (stats + WAV for spectrograms). Live playback is tested by test/music-live.mjs.
import { chromium } from 'playwright';
import fs from 'fs';
// The autoplay flag makes no difference to offline rendering. --no-sandbox lets Chromium run as root,
// as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--autoplay-policy=user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
await page.goto((process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html'));
await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden);
// Every style the game offers except the two that are not generated: Off and your own file.
const styles = (await page.evaluate(() => window.__piecework.musicStyles())).filter(s => s !== 'off' && s !== 'own');
const secs = Number(process.argv[2] || 16);
const rows = [];
for (const st of styles) {
  // renderMusic(style, seconds, sample rate, seed) plays the style into an OfflineAudioContext and returns
  // the statistics plus the WAV as base64.
  const r = await page.evaluate(([st, secs]) => window.__piecework.renderMusic(st, secs, 44100, 7), [st, secs]);
  fs.writeFileSync(`test/out/music-${st}.wav`, Buffer.from(r.wav, 'base64'));
  delete r.wav;
  rows.push(r);
  console.log(JSON.stringify(r));
}
// All statistics in one file, then any page errors.
fs.writeFileSync('test/out/music-stats.json', JSON.stringify(rows, null, 1));
console.log('errors:', errs.length ? errs : 'none');
await browser.close();
