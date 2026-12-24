// test/run-all.mjs — builds the page, starts the local server and runs every test suite in turn.
//
// Usage:   node test/run-all.mjs                 build, then run all suites
//          node test/run-all.mjs photos e2e      run only the named suites
//          node test/run-all.mjs --no-build      skip the build step
//          BROWSER=webkit node test/run-all.mjs browsers sync sessions mix mystery standalone
//                                                in another browser (only these suites can do that)
//
// Environment:
//   CHROME_PATH    use this browser binary instead of Playwright's own Chromium
//   PIECEWORK_URL  test an already-running copy (for example your GitHub Pages site) instead of
//                  starting the local server; most suites only need a URL
//
// Each suite is a standalone Node script that prints PASS/FAIL lines and exits with 0 (all passed)
// or 1 (something failed). Full output of each suite goes to test/out/<suite>.log; this runner
// prints one summary line per suite and exits non-zero if any suite failed, so it works in CI.
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT); // the suites use repository-relative paths such as test/out/…
fs.mkdirSync('test/out', { recursive: true });

// Every suite, quickest and most basic first, so a broken build fails fast. Times are rough
// figures from a typical laptop; the limit is what the runner allows before killing a suite.
const SUITES = [
  { name: 'geom', file: 'test/geom.test.cjs', limit: 300, browser: false }, // cut geometry, no browser
  { name: 'smoke', file: 'test/smoke.mjs', limit: 120 },                   // first load, no console errors
  { name: 'offline', file: 'test/offline.mjs', limit: 300 },               // nothing is loaded from another server
  { name: 'settings-migrate', file: 'test/settings-migrate.mjs', limit: 120 },
  { name: 'gallery', file: 'test/gallery.mjs', limit: 300 },               // Illustrations tab
  { name: 'photos', file: 'test/photos.mjs', limit: 600 },                 // Pictures tab, crops, credits
  { name: 'e2e', file: 'test/e2e.mjs', limit: 600 },                       // play a puzzle end to end
  { name: 'mix', file: 'test/mix.mjs', limit: 120 },                       // variety: no repeats, puzzle of the day
  { name: 'mystery', file: 'test/mystery.mjs', limit: 180 },               // the picture stays a secret until the end
  { name: 'trays', file: 'test/trays.mjs', limit: 180 },                   // putting pieces aside
  { name: 'sessions', file: 'test/sessions.mjs', limit: 180 },             // many puzzles, two tabs, backup
  { name: 'sync-model', file: 'test/sync-model.cjs', limit: 120, browser: false }, // the sync rules under random conditions
  { name: 'sync', file: 'test/sync.mjs', limit: 300 },                     // devices sharing puzzles through a server
  { name: 'kids', file: 'test/kids.mjs', limit: 180 },                     // first visit and Kids mode
  { name: 'standalone', file: 'test/standalone.mjs', limit: 180 },         // the single file, from disk (needs Pillow)
  { name: 'free', file: 'test/free.mjs', limit: 300 },                     // free rotation, frameless
  { name: 'cloud', file: 'test/cloud.mjs', limit: 300 },                   // saving through a host's storage API
  { name: 'mobile', file: 'test/mobile.mjs', limit: 300 },                 // phone layout and touch
  { name: 'music-live', file: 'test/music-live.mjs', limit: 300 },         // every music style is audible
  { name: 'matrix', file: 'test/matrix.mjs', limit: 900 },                 // every setting, by clicks and keys
  // Runs only when it is named, because it needs Firefox and WebKit too (or BROWSER to choose one).
  { name: 'browsers', file: 'test/browsers.mjs', limit: 400, extra: true }, // the playthrough for every browser
];

const args = process.argv.slice(2);
const only = args.filter(a => !a.startsWith('--'));
const unknown = only.filter(n => !SUITES.some(s => s.name === n));
if (unknown.length) { console.error('unknown suite(s):', unknown.join(', '), '\nknown:', SUITES.map(s => s.name).join(', ')); process.exit(2); }
const run = SUITES.filter(s => (only.length ? only.includes(s.name) : !s.extra));

/** Run a command, send its output to a log file, resolve with { code, ms } (code null = timed out). */
function exec(cmd, cmdArgs, logFile, limitSec) {
  return new Promise(resolve => {
    const t0 = Date.now(), log = fs.createWriteStream(logFile);
    const child = spawn(cmd, cmdArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false });
    const timer = setTimeout(() => { child.kill('SIGKILL'); }, limitSec * 1000);
    child.on('close', (code, signal) => { clearTimeout(timer); log.end(); resolve({ code: signal ? null : code, ms: Date.now() - t0 }); });
  });
}

/** Wait until url answers with HTTP 200, or give up after ms milliseconds. */
async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 200));
  }
  return false;
}

// 1. Playwright must be installed for the browser suites; say how to get it instead of a stack trace.
if (run.some(s => s.browser !== false)) {
  try { await import('playwright'); } catch {
    console.error('Playwright is not installed. Run:\n  npm install\n  npx playwright install chromium');
    process.exit(2);
  }
}

// 2. Build, so the suites always test the current sources.
if (!args.includes('--no-build')) {
  const b = await exec(process.execPath, ['build.mjs'], 'test/out/build.log', 120);
  if (b.code !== 0) { console.error('build failed, see test/out/build.log'); process.exit(1); }
  console.log('build ok');
}

// 3. Start the local server unless the suites were pointed at another copy.
let server = null;
if (!process.env.PIECEWORK_URL) {
  // PORT and BASE_PATH are pinned because the suites' default URL is http://127.0.0.1:8765/index.html;
  // a PORT left set in the environment (common in CI) would otherwise move the server elsewhere.
  server = spawn(process.execPath, ['test/serve.mjs'], { stdio: 'ignore', env: { ...process.env, PORT: '8765', BASE_PATH: '/' } });
  if (!(await waitFor('http://127.0.0.1:8765/index.html', 10000))) {
    server.kill(); console.error('the local server did not start (is port 8765 already in use?)'); process.exit(1);
  }
}

// 4. Run the suites one at a time (they share the server and the CPU; parallel runs get flaky).
const results = [];
for (const s of run) {
  const r = await exec(process.execPath, [s.file], `test/out/${s.name}.log`, s.limit);
  const text = fs.readFileSync(`test/out/${s.name}.log`, 'utf8');
  // The last "N/M passed" line, when the suite prints one, makes the summary more informative.
  const tally = (text.match(/\d+\/\d+ passed/g) || []).pop() || '';
  const status = r.code === 0 ? 'PASS' : r.code === null ? 'TIMEOUT' : 'FAIL';
  results.push({ ...s, status });
  console.log(`${status.padEnd(7)} ${s.name.padEnd(17)} ${(r.ms / 1000).toFixed(0).padStart(4)}s  ${tally}${status === 'PASS' ? '' : `  → test/out/${s.name}.log`}`);
  // On a build server nobody can open that file, so say here what went wrong.
  if (status !== 'PASS' && process.env.CI) {
    const lines = text.split('\n'), bad = lines.filter(l => /^\s*FAIL/.test(l));
    console.log([...bad, '--- end of the log:', ...lines.slice(-25)].map(l => '    ' + l.slice(0, 600)).join('\n'));
  }
}

// 5. Clean up and report.
if (server) server.kill();
const bad = results.filter(r => r.status !== 'PASS');
console.log(bad.length ? `\n${bad.length} of ${results.length} suites failed` : `\nall ${results.length} suites passed`);
process.exit(bad.length ? 1 : 0);
