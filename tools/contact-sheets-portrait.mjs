// tools/contact-sheets-portrait.mjs — the same review as contact-sheets.mjs at portrait (3:4) and square
// thumbnail shapes, to catch illustrations whose layout only works in landscape, plus full-size draw
// times for a landscape and a portrait puzzle.
//
// Usage: run  node tools/contact-sheets.mjs  first (it writes test/out/sheet.html, which this tool
// loads), then  node tools/contact-sheets-portrait.mjs
// Writes test/out/sheet-portrait-N.png and test/out/sheet-square-N.png.
// Portrait (3:4) and square contact sheets of the new families, to catch layouts that only work landscape.
import { chromium } from 'playwright';
// --no-sandbox lets Chromium run as root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
const errs = []; page.on('pageerror', e => errs.push(String(e)));
await page.goto('file://' + process.cwd() + '/test/out/sheet.html');
// The families to review, five per sheet.
const fams = ['balloons', 'lighthouse', 'koi', 'woods', 'reef', 'village', 'planets', 'fireworks', 'tiles', 'tartan', 'bauhaus', 'lanterns', 'aerial', 'regatta', 'snowvillage'];
// [shape name, thumbnail width, thumbnail height, columns].
for (const [tag, tw, th, cols] of [['portrait', 150, 200, 10], ['square', 170, 170, 10]]) {
  for (let k = 0; k < 3; k++) {
    const r = await page.evaluate(([tw, th, cols, f]) => run(tw, th, cols, 0, 999, f), [tw, th, cols, fams.slice(k * 5, k * 5 + 5)]);
    await page.locator('#c').screenshot({ path: `test/out/sheet-${tag}-${k + 1}.png` });
    console.log(tag, k + 1, r.n);
  }
}
// Draw times at full puzzle size, in milliseconds per illustration: a landscape set at 2942x1961, then
// a portrait set at 1563x2084 (only the five slowest are printed).
const big = await page.evaluate(() => big(2942, 1961, ['village', 'snowvillage', 'tiles', 'tartan', 'aerial', 'lanterns']));
console.log('full-res ms:', big.map(t => t.join(':')).join(' '));
const big2 = await page.evaluate(() => big(1563, 2084, ['balloons', 'lighthouse', 'koi', 'woods', 'reef', 'planets', 'fireworks', 'bauhaus', 'regatta']));
console.log('portrait full-res max ms:', big2.sort((a, b) => b[1] - a[1]).slice(0, 5).map(t => t.join(':')).join(' '));
console.log('errors:', errs.length ? errs : 'none');
await browser.close();
