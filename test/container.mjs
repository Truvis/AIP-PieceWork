// test/container.mjs: builds the Docker image, runs it as compose.yaml does, and checks it: starts and gets
// healthy, unprivileged and read-only, headers, what is served and what is not, and that the game plays
// under the strict Content-Security-Policy.
//
// How to run it (needs Docker):  npm run test:docker     Not part of npm test, because not everybody has Docker.
import { execFileSync } from 'child_process';
import { networkInterfaces } from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { makeSuite, ready, recId, start } from './helpers.mjs';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const PORT = process.env.PIECEWORK_PORT || '18080', base = `http://127.0.0.1:${PORT}`, env = { ...process.env, PIECEWORK_PORT: PORT, COMPOSE_PROJECT_NAME: 'piecework-test' };
const dk = (...a) => execFileSync('docker', a, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
dk('compose', 'up', '-d', '--build');
const id = dk('compose', 'ps', '-q', 'piecework');
const { check, open, end } = await makeSuite();
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/healthz')).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 200)); }
  const health = dk('exec', id, 'sh', '-c', 'wget -q -O - http://127.0.0.1:8080/healthz');
  check('it starts and answers its health check', health === 'ok');

  // The container itself.
  check('it runs as an ordinary user', dk('exec', id, 'id', '-u') === '101');
  const wr = d => { try { dk('exec', id, 'sh', '-c', `touch ${d}/x`); return true; } catch { return false; } };
  check('nothing but /tmp can be written', !wr('/usr/share/nginx/html') && !wr('/etc/nginx') && !wr('/var') && wr('/tmp'));
  const h = JSON.parse(dk('inspect', id))[0].HostConfig;
  check('no capabilities, no new privileges, read-only', h.CapDrop.includes('ALL') && h.SecurityOpt.some(o => /no-new-privileges/.test(o)) && h.ReadonlyRootfs);

  // What it serves.
  const get = (p, o) => fetch(base + p, { redirect: 'manual', ...o });
  const page = await get('/'), html = await page.text(), H = n => page.headers.get(n) || '';
  check('the page, checked on each visit, with a strict policy', page.status === 200 && H('cache-control') === 'no-cache' && /script-src 'sha256-/.test(H('content-security-policy')) && !/script-src[^;]*unsafe/.test(H('content-security-policy')) && H('x-content-type-options') === 'nosniff');
  check('the server does not tell its version', !/\d/.test(H('server')), H('server'));
  check('no secrets, sources or build files', (await Promise.all(['/.git/config', '/.dockerignore', '/build.mjs', '/src/js/00-util.js', '/Dockerfile', '/package.json', '/photos/', '/../../etc/passwd', '/%2e%2e/%2e%2e/etc/passwd'].map(p => get(p)))).every(r => r.status === 404 || r.status === 403 || r.status === 400));
  check('only reading is allowed', (await Promise.all(['POST', 'PUT', 'DELETE'].map(method => get('/', { method })))).every(r => r.status === 405));
  const pic = await get('/photos/toucan.jpg'), cr = await get('/CREDITS.md');
  check('pictures are cached for a month and come with their credits', pic.status === 200 && /max-age=2592000/.test(pic.headers.get('cache-control')) && pic.headers.get('content-type') === 'image/jpeg' && cr.status === 200 && /text\/plain/.test(cr.headers.get('content-type')) && (await get('/LICENSES/CC-BY-SA-4.0.txt')).status === 200);
  const gz = dk('exec', id, 'sh', '-c', "wget -q -S -O /dev/null --header 'Accept-Encoding: gzip' http://127.0.0.1:8080/ 2>&1 | grep -i content-encoding || true");
  check('the page is sent compressed', /gzip/i.test(gz) && html.length > 5e5);

  // The game under the policy: any violation is a console error, which fails the last check.
  const { page: g } = await open({ url: base + '/', acceptDownloads: true });
  check('a photo puzzle opens, its pixels readable', await g.evaluate(() => { const w = window.__piecework; return w.Game.rec.source.kind === 'photo' && new Set(w.Game.pz.pieces.map(p => p.bucket)).size > 2; }));
  await start(g, { kind: 'photo', id: 'strawberries' });
  await g.keyboard.press('y'); await g.evaluate(() => window.__piecework.Trays.act('color'));
  await g.keyboard.press('n'); await g.waitForSelector('#dlgNew[open]'); await g.waitForTimeout(600);
  await g.click('#srcTabUpload'); await g.setInputFiles('#fileIn', 'test/fixtures/upload.png'); await g.waitForFunction(() => !document.getElementById('startBtn').disabled);
  const prev = await recId(g); await g.click('#startBtn'); await ready(g, prev); const mine = await recId(g);
  await g.evaluate(() => window.__piecework.setSetting('music', 'pads')); await g.mouse.click(5, 400); await g.waitForTimeout(300);
  await g.keyboard.press('o'); const [dl] = await Promise.all([g.waitForEvent('download'), g.click('#sessBackup')]);
  check('your own picture, music and backup work too', /backup/.test(dl.suggestedFilename()));
  await g.reload(); await ready(g); check('and the session is there after a reload', await recId(g) === mine && await g.evaluate(() => window.__piecework.Game.rec.source.kind) === 'upload');
  // From another device on the network the address is plain http, which browsers do not count as a secure
  // context: some web APIs are missing there. Saving and the one-tab-per-puzzle rule must work regardless.
  const lan = Object.values(networkInterfaces()).flat().find(n => n.family === 'IPv4' && !n.internal);
  if (lan) {
    const { ctx, page: a } = await open({ url: `http://${lan.address}:${PORT}/` });
    await start(a, { id: 'koi-1' }); await a.evaluate(() => window.__piecework.Tools.finish(5)); await a.evaluate(() => window.__piecework.Game.save());
    const b = await ctx.newPage(); await b.goto(a.url()); await b.waitForFunction(() => window.__piecework && (window.__piecework.Game.pz || document.querySelector('dialog[open]')) && document.getElementById('busy').hidden);
    const other = await recId(b), kid = await recId(a); await a.reload(); await ready(a);
    check('over plain http on the network: saves, and two tabs keep two puzzles', await a.evaluate(() => !isSecureContext && window.__piecework.Store.mode === 'local' && window.__piecework.Game.pz.progress().placed) === 5 && await recId(a) === kid && other !== kid, a.url());
  }
  const { page: k } = await open({ url: base + '/', hash: '#kids', wait: false, viewport: { width: 1024, height: 768 }, hasTouch: true });
  await k.waitForSelector('#dlgKids[open] .kcard'); await k.click('.kcard'); await ready(k);
  check('…/#kids opens Kids mode', await k.isVisible('#kidsBar'));
} finally { dk('compose', 'down'); }
await end();
