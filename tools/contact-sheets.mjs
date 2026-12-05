// tools/contact-sheets.mjs — draws the illustrations as thumbnails on contact sheets (50 per image) so
// they can be reviewed by eye, and reports any that take more than 60 ms to draw. It does not use the
// built page: it loads the drawing code straight into a bare test page, test/out/sheet.html, which
// tools/contact-sheets-portrait.mjs then reuses. No server needed.
//
// Usage:
//   node tools/contact-sheets.mjs                   every illustration (retired ones included)
//   node tools/contact-sheets.mjs koi,reef          only these families (family ids, comma separated)
//   node tools/contact-sheets.mjs koi,reef big      the same, plus draw times at full size (2942x1961)
//   node tools/contact-sheets.mjs "" big            every illustration, plus full-size draw times
// Writes test/out/sheet-N.png (or sheet-<families>-N.png).
// Contact sheets for every sample (50 per sheet) plus full-resolution render timings.
import { chromium } from 'playwright';
import fs from 'fs';
// Source files 00 to 02f: utilities, geometry and everything that draws the illustrations (SAMPLES,
// renderSample and the families).
const files = fs.readdirSync('src/js').filter(f => /^0[0-2]/.test(f)).sort();
const js = files.map(f => fs.readFileSync('src/js/' + f, 'utf8')).join('\n');
const only = process.argv[2] || '';           // optional family id filter, comma separated
// The bare page: those files plus three helpers the tool calls. run() draws one contact sheet and
// times each thumbnail, big() times full-size renders, counts() summarises the catalogue.
const html = `<!doctype html><html><body style="margin:0;background:#222"><canvas id=c></canvas><script>${js}
window.run = (tw, th, cols, from, to, fams) => {
  const list = SAMPLES.filter(s => !fams.length || fams.includes(s.family.id)).slice(from, to);
  const rows = Math.ceil(list.length / cols), c = document.getElementById('c');
  c.width = cols * (tw + 6); c.height = rows * (th + 22);
  const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height); g.font = '12px sans-serif';
  const times = [];
  list.forEach((s, i) => { const t0 = performance.now(); const im = renderSample(s, tw, th); times.push([s.id, (performance.now() - t0) | 0]); const x = (i % cols) * (tw + 6), y = Math.floor(i / cols) * (th + 22); g.drawImage(im, x, y); g.fillStyle = '#ddd'; g.fillText(s.id + ' ' + s.name + ' · ' + s.level, x + 2, y + th + 14); });
  return { n: list.length, times };
};
window.big = (w, h, fams) => SAMPLES.filter(s => !fams.length || fams.includes(s.family.id)).map(s => { const t0 = performance.now(); renderSample(s, w, h); return [s.id, (performance.now() - t0) | 0]; });
window.counts = () => ({ total: SAMPLES.length, ids: new Set(SAMPLES.map(s => s.id)).size, fams: SAMPLE_FAMILIES.length, perFam: SAMPLE_FAMILIES.map(f => f.id + ':' + f.variants.length).join(' '), levels: SAMPLES.reduce((a, s) => (a[s.level] = (a[s.level] || 0) + 1, a), {}) });
</script></body></html>`;
fs.writeFileSync('test/out/sheet.html', html);
// --no-sandbox lets Chromium run as root, as it does in containers and CI.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
// Opened as a file:// page, so no server is involved.
await page.goto('file://' + process.cwd() + '/test/out/sheet.html');
console.log(await page.evaluate(() => counts()));
const fams = only ? only.split(',') : [];
const per = 50;
// One sheet per 50 illustrations, five across at 300x200, until the list runs out.
for (let k = 0; ; k++) {
  const r = await page.evaluate(([a, b, f]) => run(300, 200, 5, a, b, f), [k * per, (k + 1) * per, fams]);
  if (!r.n) break;
  await page.locator('#c').screenshot({ path: `test/out/sheet-${only ? only.replace(/,/g, '_') + '-' : ''}${k + 1}.png` });
  const slow = r.times.filter(t => t[1] > 60).map(t => t.join(':'));
  console.log(`sheet ${k + 1}: ${r.n} thumbs, slow(>60ms): ${slow.join(' ') || 'none'}`);
  if (r.n < per) break;
}
// Optional second argument 'big': time every selected illustration at a full puzzle size.
if (process.argv[3] === 'big') {
  const big = await page.evaluate(f => big(2942, 1961, f), fams);
  const sorted = big.slice().sort((a, b) => b[1] - a[1]);
  console.log('full-res 2942x1961 slowest:', sorted.slice(0, 12).map(t => t.join(':')).join(' '));
  console.log('full-res total ms:', big.reduce((a, t) => a + t[1], 0), 'max:', sorted[0].join(':'));
}
console.log('errors:', errs.length ? errs.slice(0, 10) : 'none');
await browser.close();
