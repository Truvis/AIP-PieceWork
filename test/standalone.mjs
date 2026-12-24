// test/standalone.mjs: the single-file edition (tools/standalone.py), opened straight from disk with the
// network switched off: the photos inside it play, thumbnails show, colours sort, puzzles are saved, and it
// never asks for any other file.
//
// How to run it:  node test/standalone.mjs   Needs Python 3 with Pillow to make the file; without them it is
// skipped (and says so). It needs no server.
import { execFileSync } from 'child_process';
import path from 'path';
import { pathToFileURL } from 'url';
import { makeSuite, ready, recId, start } from './helpers.mjs';

const FILE = path.resolve(process.env.PIECEWORK_FILE || 'test/out/piecework-standalone.html');
if (!process.env.PIECEWORK_FILE) try { execFileSync('python3', ['-c', 'import PIL'], { stdio: 'ignore' }); } catch { console.log('SKIP: Python 3 with Pillow is not available, so the single file cannot be made here'); process.exit(process.env.CI ? 1 : 0); } // (a build server must not skip it unnoticed)
if (process.env.PIECEWORK_FILE) console.log('(testing the file that is there)');
else console.log(execFileSync('python3', ['tools/standalone.py', '--count', '50', '--side', '1000', '--out', FILE], { encoding: 'utf8' }).trim());
const { check, open, end } = await makeSuite();
const { page } = await open({ url: pathToFileURL(FILE).href, offline: process.env.BROWSER !== 'webkit', hello: true, wait: false });
const asked = [];
page.on('request', r => { if (!/^(blob|data):/.test(r.url()) && r.url().split('#')[0] !== pathToFileURL(FILE).href) asked.push(r.url()); });
await page.waitForSelector('#dlgHello[open]'); await page.click('[data-hello=classic]'); await ready(page);
const g = await page.evaluate(() => { const w = window.__piecework; return { src: w.Game.rec.source, w: w.Game.img.width, buckets: new Set(w.Game.pz.pieces.map(p => p.bucket)).size }; });
check('the first puzzle is a photo from inside the file', g.src.kind === 'photo' && g.src.id === 'tiger-at-rest', JSON.stringify(g));
check('its pixels are readable from disk, so sorting by colour works', g.buckets >= 3, g.buckets + ' colour groups');
await page.keyboard.press('n'); await page.waitForSelector('#dlgNew[open]'); await page.waitForFunction(() => document.querySelectorAll('#gallery .ph').length > 5, null, { timeout: 15000 }).catch(() => {});
const gal = await page.evaluate(() => { const w = window.__piecework, t = document.querySelector('#gallery .ph'); return { boxes: document.querySelectorAll('#gallery .box').length, bad: document.querySelectorAll('.lid.noimg').length, bg: t && t.style.backgroundImage.slice(0, 9), note: document.getElementById('galNote').hidden, shown: w.photos().length }; });
check('the gallery offers exactly the pictures it carries, with thumbnails', gal.boxes === 50 && gal.shown === 50 && !gal.bad && gal.bg === 'url("blob' && gal.note, JSON.stringify(gal));
await page.keyboard.press('Escape');
for (const id of ['toucan', 'strawberries', 'sea-turtle']) await start(page, { kind: 'photo', id });
const colours = await page.evaluate(() => { const c = window.__piecework.Game.pz.pieces.map(p => p.bucket); return c.filter(b => b === 'Teals' || b === 'Blues' || b === 'Greens').length / c.length; });
check('other pictures open, and are the right ones (the sea turtle is blue-green)', colours > 0.7, colours.toFixed(2));
await page.evaluate(() => window.__piecework.Tools.finish(6)); await page.evaluate(() => window.__piecework.Game.save());
const id = await recId(page); await page.reload(); await ready(page);
check('puzzles are saved, also from disk', await recId(page) === id && await page.evaluate(() => window.__piecework.Game.pz.progress().placed) >= 6);
const prev = await recId(page); await page.evaluate(() => window.__piecework.Game.next()); await ready(page, prev);
check('Next puzzle stays within what the file has', await page.evaluate(() => { const w = window.__piecework, s = w.Game.rec.source; return s.kind === 'sample' || w.photos().some(p => p.id === s.id); }));
await page.evaluate(() => window.__piecework.Kids.enter().then(() => window.__piecework.Kids.pick())); await page.waitForSelector('#dlgKids[open] .kcard');
check('Kids mode has all its pictures', (await page.$$('.kcard')).length === 59, (await page.$$('.kcard')).length);
check('it never asked for another file', !asked.length, asked.slice(0, 3).join(' '));
await end();
