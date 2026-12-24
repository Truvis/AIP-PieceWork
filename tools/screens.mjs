// tools/screens.mjs — two screenshots of the New puzzle dialog for checking its layout by eye: the dialog
// as it opens (test/out/n-1-top.png) and the Your picture tab with a 16:9 crop of the test picture
// (test/out/n-2-crop.png).
//
// Usage (needs the local server: node test/serve.mjs):  node tools/screens.mjs
// CHROME_PATH picks the browser binary; PIECEWORK_URL points it at another copy of the game.
import { chromium } from 'playwright';
// --no-sandbox lets Chromium run as root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
const page = await ctx.newPage();
await page.goto((process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html'));
await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites);
// N opens the dialog; the pause lets the gallery thumbnails paint.
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.waitForTimeout(900);
await page.screenshot({ path: 'test/out/n-1-top.png' });
// Your picture tab: load the test picture from test/fixtures/ and choose a 16:9 crop.
await page.click('#srcTabUpload'); await page.setInputFiles('#fileIn', 'test/fixtures/upload.png');
await page.waitForFunction(() => document.getElementById('dropTitle').textContent === 'upload');
await page.click('#aspChips >> text=16:9');
// Scroll the options column back to its top before the second screenshot.
await page.evaluate(() => document.querySelector('.new-opts .scroll').scrollTop = 0);
await page.waitForTimeout(300);
await page.screenshot({ path: 'test/out/n-2-crop.png' });
await browser.close();
