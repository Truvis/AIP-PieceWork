// test/container.mjs: builds the Docker image, runs it as compose.yaml does, and checks it: starts and gets
// healthy, unprivileged and read-only, headers, what is served and what is not, and that the game plays
// under the strict Content-Security-Policy. Then the saved puzzles: who may reach them, what cannot be stored,
// that they outlive the container, and the whole of test/sync.mjs against the real server.
//
// How to run it (needs Docker):  npm run test:docker     Not part of npm test, because not everybody has Docker.
import { execFileSync, spawnSync } from 'child_process';
import http from 'http';
import { networkInterfaces } from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { makeSuite, ready, recId, start } from './helpers.mjs';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const PORT = process.env.PIECEWORK_PORT || '18080', base = `http://127.0.0.1:${PORT}`, env = { ...process.env, PIECEWORK_PORT: PORT, COMPOSE_PROJECT_NAME: 'piecework-test' };
const dk = (...a) => execFileSync('docker', a, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
// (PIECEWORK_SKIP_BUILD=1 tests the image called "piecework" that is already there.) The test has a volume of
// its own, piecework-test_puzzles, and removes only that one.
const up = extra => execFileSync('docker', ['compose', 'up', '-d', ...(process.env.PIECEWORK_SKIP_BUILD ? ['--no-build'] : ['--build'])], { env: { ...env, ...extra }, stdio: 'ignore' });
up();
let id = dk('compose', 'ps', '-q', 'piecework');
const { check, open, end } = await makeSuite();
try {
  const awake = async () => { for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/healthz')).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 200)); } };
  await awake();
  const health = dk('exec', id, 'sh', '-c', 'wget -q -O - http://127.0.0.1:8080/healthz');
  check('it starts and answers its health check', health === 'ok');

  // The container itself.
  check('it runs as an ordinary user', dk('exec', id, 'id', '-u') === '101');
  const wr = d => { try { dk('exec', id, 'sh', '-c', `touch ${d}/x`); return true; } catch { return false; } };
  check('nothing but /data and /tmp can be written', !wr('/usr/share/nginx/html') && !wr('/etc/nginx') && !wr('/var') && wr('/tmp') && wr('/data'));
  dk('exec', id, 'rm', '/data/x');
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

  // Saved puzzles over HTTP, asked the way other programs and other websites would. (Node's fetch does not let
  // a test choose the Host header; http.request does.)
  const raw = (method, p, { host = '127.0.0.1', headers = { 'X-Piecework': '1' }, body } = {}) => new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers: { Host: host, ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) } }, r => { const b = []; r.on('data', c => b.push(c)); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: Buffer.concat(b).toString() })); }); q.on('error', rej); q.end(body); });
  const file = '/sync/puzzles/s_probe1.1.xaaaaaaaa.0.json', st = async (...a) => (await raw(...a)).status;
  check('a puzzle can be stored, listed, read and removed', await st('PUT', file, { body: '{"a":1}' }) === 201 && /s_probe1\.1/.test((await raw('GET', '/sync/puzzles/')).body) && (await raw('GET', file)).body === '{"a":1}' && await st('DELETE', file) === 204 && await st('GET', file) === 404);
  check('not without the game’s own header (so no other website can)', await st('GET', '/sync/puzzles/', { headers: {} }) === 403 && await st('PUT', file, { headers: {}, body: 'x' }) === 403 && await st('DELETE', file, { headers: { 'X-Piecework': '2' } }) === 403);
  const pre = await raw('OPTIONS', file, { headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'x-piecework' } });
  check('and a browser asking on behalf of one is not allowed in', pre.status === 405 && !Object.keys(pre.headers).some(h => /^access-control/.test(h)));
  const hosts = {}; for (const h of ['localhost', '192.168.1.20', 'nas', 'nas.local:8080', 'pc.lan', '[fd00::1]:8080', 'evil.example', 'nas.local.evil.example', '1.2.3.4.evil.example', 'x.local.']) hosts[h] = await st('GET', '/sync/puzzles/', { host: h });
  check('only under home addresses, not under a name pointed at it (DNS rebinding)', ['localhost', '192.168.1.20', 'nas', 'nas.local:8080', 'pc.lan', '[fd00::1]:8080'].every(h => hosts[h] === 200) && ['evil.example', 'nas.local.evil.example', '1.2.3.4.evil.example'].every(h => hosts[h] === 403), JSON.stringify(hosts));
  check('the game itself still opens under any name', await st('GET', '/', { host: 'puzzles.example.com', headers: {} }) === 200);
  const odd = ['/sync/puzzles/evil.html', '/sync/puzzles/s_a.1.x.0.json', '/sync/puzzles/../../usr/share/nginx/html/index.html', '/sync/puzzles/%2e%2e%2fx.json', '/sync/pictures/img_x/../../puzzles/a', '/sync/pictures/a.svg', '/sync/tmp/x', '/index.html', '/photos/toucan.jpg', '/sync/puzzles/'];
  const got = await Promise.all(odd.map(p => st('PUT', p, { body: 'x' })));
  check('nothing can be stored under any other name', got.every(s => s === 404 || s === 405 || s === 400) && (await raw('GET', '/', { headers: {} })).body.length > 5e5, got.join(' '));
  check('other methods are refused', (await Promise.all(['MKCOL', 'MOVE', 'COPY', 'POST', 'PATCH', 'PROPFIND'].map(m => st(m, file, { headers: { 'X-Piecework': '1', Destination: '/index.html' } })))).every(s => s === 405));
  check('oversized files are refused', await st('PUT', file, { body: 'x'.repeat(4.2e6) }).catch(() => 413) === 413);
  const pn = '/sync/pictures/img_s_probe'; await raw('PUT', pn, { body: '<script>alert(1)</script>' }); const back = await raw('GET', pn); await raw('DELETE', pn);
  check('an uploaded file is never handed out as a page', back.headers['content-type'] === 'application/octet-stream' && back.headers['x-content-type-options'] === 'nosniff' && back.headers['content-disposition'] === 'attachment' && /sandbox/.test(back.headers['content-security-policy']) && back.headers['cache-control'] === 'no-store', back.headers['content-type']);

  // The puzzles outlive the container, and an allowed domain works.
  await raw('PUT', file, { body: '{"keep":1}' });
  dk('compose', 'down'); up({ PIECEWORK_HOSTS: 'puzzles.example.com, Games.Example.org ba;d {x}' }); await awake(); id = dk('compose', 'ps', '-q', 'piecework');
  check('stored puzzles survive a new container', (await raw('GET', file)).body === '{"keep":1}');
  check('PIECEWORK_HOSTS lets a real domain in, and only plain names', await st('GET', '/sync/puzzles/', { host: 'puzzles.example.com' }) === 200 && await st('GET', '/sync/puzzles/', { host: 'games.example.org' }) === 200 && await st('GET', '/sync/puzzles/', { host: 'evil.example' }) === 403 && /ignoring 'ba;d'/.test(spawnSync('docker', ['logs', id], { encoding: 'utf8' }).stderr));
  await raw('DELETE', file);

  // The whole sync suite against the real thing.
  const run = spawnSync(process.execPath, ['test/sync.mjs'], { env: { ...process.env, PIECEWORK_SYNC_URL: base + '/' }, encoding: 'utf8', timeout: 150000 });
  const lines = run.stdout.split('\n').filter(l => /^(PASS|FAIL)/.test(l)); for (const l of lines) if (/^FAIL/.test(l)) console.log('  ' + l);
  check('test/sync.mjs passes against the container', run.status === 0 && lines.length > 25, `${lines.filter(l => /^PASS/.test(l)).length} of ${lines.length}` + (run.status ? ' ' + run.stderr.slice(0, 200) : ''));
} finally { dk('compose', 'down', '--volumes'); }
await end();
