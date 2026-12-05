// test/hash-samples.mjs — proves that a code change did not alter any illustration's pixels.
//
// Saved puzzles store only an illustration's id and size, and redraw it from code when reopened.
// If an edit to the painting code (src/js/02*.js) changed even one pixel, the pieces of an old saved
// puzzle would no longer match their picture. This tool fingerprints every illustration so that
// can be checked before and after a change.
//
// Usage (needs the local server: node test/serve.mjs):
//   node test/hash-samples.mjs --write   before your change: save fingerprints to test/out/sample-hashes.json
//   node test/hash-samples.mjs           after your change: compare against them; exit 1 on any difference
//   node test/hash-samples.mjs --write 20   only the first 20 illustrations (quicker)
//
// Fingerprints are only comparable on the same machine and browser version: canvas drawing differs
// slightly between GPUs, operating systems and Chromium releases. That is why no fingerprint file is
// committed and why test/run-all.mjs does not run this tool; it is a before/after check.
import { chromium } from 'playwright';
import fs from 'fs';

const FILE = 'test/out/sample-hashes.json';
const write = process.argv.includes('--write');
// An optional number limits the run to the first N illustrations.
const limitArg = process.argv.slice(2).find(a => /^\d+$/.test(a));
const limit = limitArg ? Number(limitArg) : Infinity;
if (!write && !fs.existsSync(FILE)) { console.error(`no ${FILE} yet: run with --write before your change`); process.exit(2); }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto((process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html'));
await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden);
// In --check mode, hash exactly the ids that were saved, so a limited --write is compared like for like.
const saved = write ? null : JSON.parse(fs.readFileSync(FILE, 'utf8'));
const ids = saved ? [...new Set(Object.keys(saved).map(k => k.split('@')[0]))] : null;

const hashes = await page.evaluate(async ([ids, limit]) => {
  const out = {};
  // Every illustration, including the ones retired from the gallery that saved puzzles may still use.
  const list = ids || window.__piecework.sampleIds().slice(0, limit);
  for (const id of list) {
    // The gallery thumbnail size, a typical landscape puzzle and a typical portrait puzzle.
    for (const [w, h] of [[360, 240], [2942, 1961], [1563, 2084]]) {
      const c = window.__piecework.renderSample(id, w, h);
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const buf = await crypto.subtle.digest('SHA-256', d);
      // The first 12 bytes of the SHA-256 of the raw RGBA pixels are plenty to detect a change.
      out[`${id}@${w}x${h}`] = Array.from(new Uint8Array(buf).slice(0, 12)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
  }
  return out;
}, [ids, limit]);
await browser.close();

if (write) {
  fs.mkdirSync('test/out', { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(hashes, null, 1));
  console.log(Object.keys(hashes).length, 'fingerprints saved to', FILE);
} else {
  const diff = Object.keys(saved).filter(k => saved[k] !== hashes[k]);
  for (const k of diff) console.log('FAIL', k, 'changed');
  console.log(`${Object.keys(saved).length - diff.length}/${Object.keys(saved).length} passed`);
  process.exitCode = diff.length ? 1 : 0;
}
