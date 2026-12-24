// test/cloud.mjs — saving through a host's storage API. The claude.ai artifact viewer gives pages a
// window.claude.use() with a per-user database, an asset store and downloads. This test fakes that API
// (following the shapes of its 0.2.96 contract) and checks that progress syncs, exports and uploads go
// through the host, and that a second 'device' with empty browser storage carries on where the first
// left off. On GitHub Pages there is no such API, so none of this code runs there.
//
// How to run it: start the local server (node test/serve.mjs) and run  node test/cloud.mjs  in another
// terminal, or run every suite with  node test/run-all.mjs. Screenshots and logs go to test/out/.
// CHROME_PATH picks the browser binary; PIECEWORK_URL points the test at another copy of the game.
// Sync path with a fake claude.use() that follows the 0.2.96 call contract shapes.
import { chromium } from 'playwright';
import fs from 'fs';
const url = (process.env.PIECEWORK_URL || 'http://127.0.0.1:8765/index.html');
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
// The fake host API, injected before the page loads. seed = documents already 'in the account'.
const fake = seed => `
(() => {
  const docs = new Map(Object.entries(${JSON.stringify(seed || {})}));
  window.__fake = { docs, uploads: [], saved: null, calls: [] };
  const snap = (id, data) => ({ id, exists: data !== undefined, data: () => data, metadata: { fromCache: false, hasPendingWrites: false } });
  const col = path => ({
    path,
    async get() { window.__fake.calls.push('get ' + path); const out = []; for (const [k, v] of docs) if (k.startsWith(path + '/') && k.split('/').length === path.split('/').length + 1) out.push(snap(k.split('/').pop(), v)); return { docs: out, size: out.length, empty: !out.length, docChanges: () => [], metadata: {} }; },
    doc(id) { const p = path + '/' + id; return { id, path: p, async get() { return snap(id, docs.get(p)); }, async set(d) { if (JSON.stringify(d).length > 262144) throw { code: 'invalid_argument', message: 'too big' }; window.__fake.calls.push('set ' + p); docs.set(p, JSON.parse(JSON.stringify(d))); }, async delete() { window.__fake.calls.push('delete ' + p); docs.delete(p); } };
    },
  });
  const ns = {
    db: Object.freeze({ collection: col, doc: p => col(p.split('/').slice(0, -1).join('/')).doc(p.split('/').pop()) }),
    user: Object.freeze({ id: async () => 'u_test', isOwner: async () => true, canEdit: async () => true, can: async () => true }),
    assets: Object.freeze({ upload: async (b, o) => { const id = 'f'.repeat(31) + window.__fake.uploads.length; window.__fake.uploads.push({ id, size: b.size, type: (o && o.type) || b.type }); return { id, url: '/_blob/' + id, sizeBytes: b.size, contentType: b.type }; }, delete: async () => ({ deleted: true }), list: async () => ({ assets: [], usage: {} }) }),
    downloads: Object.freeze({ save: async ({ filename, data }) => { window.__fake.saved = { filename, size: (data.length || data.size) }; return { status: 'saved' }; } }),
  };
  window.claude = Object.freeze({ use: name => new Promise(r => setTimeout(() => r(ns[name] || null), 30)) });
})();`;
// Device A: an empty browser with the fake account.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
await ctx.addInitScript(fake({}));
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push(String(e)));
await page.goto(url);
await page.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites, null, { timeout: 60000 });
const state = await page.evaluate(() => window.__piecework.Cloud.state);
check('cloud connects through claude.use("db") and user.id()', state === 'on', state);
await page.evaluate(() => window.__piecework.Tools.finish('10'));
await page.waitForTimeout(6500);
const synced = await page.evaluate(() => { const id = window.__piecework.Game.rec.id, d = window.__fake.docs.get('data/users/u_test/' + id); return d ? { joins: d.state.g.length, N: d.params.N, progress: d.progress } : null; });
check('progress is written to the private data/users/<id>/ path', !!synced && synced.progress > 0, JSON.stringify(synced));
await page.evaluate(() => window.__piecework.Game.exportRec(window.__piecework.Game.rec));
await page.waitForTimeout(300);
const saved = await page.evaluate(() => window.__fake.saved);
check('export goes through the downloads capability', !!saved && /\.json$/.test(saved.filename), JSON.stringify(saved));
// upload → asset
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]');
await page.click('#srcTabUpload');
await page.setInputFiles('#fileIn', 'test/fixtures/upload.png');
await page.waitForFunction(() => document.getElementById('dropTitle').textContent === 'upload');
await page.click('#pcChips [data-n="24"]');
const prev = await page.evaluate(() => window.__piecework.Game.rec.id);
await page.click('#startBtn');
await page.waitForFunction(id => window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden, prev, { timeout: 60000 });
await page.waitForTimeout(6500);
const up = await page.evaluate(() => { const r = window.__piecework.Game.rec, d = window.__fake.docs.get('data/users/u_test/' + r.id); return { uploads: window.__fake.uploads.length, asset: r.source.asset, synced: d && d.source.asset }; });
check('uploaded picture goes to the asset store and its id is synced', up.uploads === 1 && up.asset && up.synced === up.asset, JSON.stringify(up));
const blobB64 = await page.evaluate(async () => { const r = window.__piecework.Game.rec, b = await window.__piecework.Store.getImage(r); const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]); return { b64: btoa(s), type: b.type, id: r.source.asset }; });
const docs = await page.evaluate(() => Object.fromEntries(window.__fake.docs));
check('no page errors on device A', errs.length === 0, errs.join(' | '));
await ctx.close();

// device B: empty browser storage, same account data
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx2.addInitScript(() => { try { localStorage.setItem('piecework:hello', '1'); } catch { /* no storage */ } }); // past the first-visit question
await ctx2.addInitScript(fake(docs));
// Device B loads uploaded pictures from the host's asset store (/_blob/<id>): serve the bytes saved on A.
await ctx2.route('**/_blob/**', route => route.fulfill({ status: 200, contentType: blobB64.type, body: Buffer.from(blobB64.b64, 'base64') }));
const p2 = await ctx2.newPage();
const errs2 = []; p2.on('pageerror', e => errs2.push(String(e)));
await p2.goto(url);
await p2.waitForFunction(() => window.__piecework?.Game.pz && document.getElementById('busy').hidden && window.__piecework.R.sprites, null, { timeout: 60000 });
await p2.waitForTimeout(1500);
const boot = await p2.evaluate(() => ({ name: window.__piecework.Game.rec.name, kind: window.__piecework.Game.rec.source.kind, N: window.__piecework.Game.pz.N, sessions: window.__piecework.Store.list().length }));
check('a new device opens the most recent account puzzle instead of cutting a new one', boot.name === 'upload' && boot.sessions === 2, JSON.stringify(boot));
check('the uploaded picture is fetched from the asset store on the new device', boot.kind === 'upload' && boot.N === 24);
await p2.keyboard.press('o'); await p2.waitForSelector('#dlgSessions[open]'); await p2.waitForTimeout(800);
const names = await p2.$$eval('.sess-item h3', n => n.map(x => x.textContent));
check('the new device lists every synced session', names.length === 2, names.join(', '));
const prev2 = await p2.evaluate(() => window.__piecework.Game.rec.id);
await p2.click('.sess-item:has(h3:text-is("Tiger at Rest")) .btn.primary');
await p2.waitForFunction(id => window.__piecework.Game.rec.id !== id && document.getElementById('busy').hidden, prev2, { timeout: 60000 });
const opened = await p2.evaluate(() => ({ name: window.__piecework.Game.rec.name, kind: window.__piecework.Game.rec.source.kind, progress: window.__piecework.Game.rec.progress, joined: window.__piecework.Game.pz.groups.size < window.__piecework.Game.pz.N }));
check('the photo puzzle continues on the new device with the progress made on the first', opened.name === 'Tiger at Rest' && opened.kind === 'photo' && opened.progress > 0 && opened.joined, JSON.stringify(opened));
check('no page errors on device B', errs2.length === 0, errs2.join(' | '));
await p2.screenshot({ path: 'test/out/c-1-device-b.png' });
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
