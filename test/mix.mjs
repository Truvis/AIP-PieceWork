// test/mix.mjs: variety. No picture repeats before all have been played, neighbours in time differ in
// family, colour and cut, the puzzle of the day, and the gallery's 'played' marks.
//
// How to run it: start the local server (node test/serve.mjs), then  node test/mix.mjs  in another terminal.
import { makeSuite, ready, recId, start } from './helpers.mjs';
const { check, open, end } = await makeSuite();
const { page } = await open();

// Play through the whole mixed catalogue by calling the picker, as Next puzzle does.
const run = await page.evaluate(() => {
  const w = window.__piecework, pool = w.varietyPool(true, 150), seq = [], cuts = [];
  w.Played.load(); w.Played.seen = {}; w.Played.recent = []; w.Mix.offered.clear(); w.Mix.trail = [];
  for (let i = 0; i < pool.length + 60; i++) {
    const it = w.Mix.next(pool), cut = w.Mix.nextCut();
    seq.push({ id: it.id, fam: it.family.id, tone: it.tone || null }); cuts.push(cut);
    w.Played.started({ kind: w.photos().includes(it) ? 'photo' : 'sample', id: it.id }, cut); w.Mix.began();
  }
  return { size: pool.length, seq, cuts, all: w.cuts() };
});
const first = run.seq.slice(0, run.size), ids = first.map(s => s.id);
check('every picture comes once before any comes twice', new Set(ids).size === run.size && run.size === 326, `${new Set(ids).size} different in ${run.size} draws`);
const pos = new Map(); let gap = Infinity;
run.seq.forEach((s, i) => { if (pos.has(s.id)) gap = Math.min(gap, i - pos.get(s.id)); pos.set(s.id, i); });
check('a picture that does come back was played long ago', gap > run.size / 2, `closest repeat: ${gap} puzzles later`);
const famPairs = first.slice(0, 100).filter((s, i, a) => i && s.fam === a[i - 1].fam).length;
check('two puzzles in a row are never from the same family (first 100)', famPairs === 0, `${famPairs} pairs`);
const early = {}; for (const s of first.slice(0, 34)) early[s.fam] = (early[s.fam] || 0) + 1;
// (12 picture families and 5 illustration families; 'towns' is in both, so 16 subjects)
check('the first 34 draws cover all 16 subjects evenly', Object.keys(early).length === 16 && Math.max(...Object.values(early)) <= 3, JSON.stringify(early));
const tones = first.slice(0, 100).filter((s, i, a) => i && s.tone && s.tone === a[i - 1].tone).length;
check('neighbours rarely share a main colour (first 100)', tones <= 12, `${tones} of 99 pairs; a random order gives about 17`);
let cutOK = true;
for (let i = 0; i + 7 <= run.cuts.length; i += 7) if (new Set(run.cuts.slice(i, i + 7)).size !== 7) cutOK = false;
check('each block of seven puzzles uses all seven cuts', cutOK && run.all.length === 7, run.cuts.slice(0, 7).join(' '));

// Pressing Surprise me over and over, starting nothing.
const offers = await page.evaluate(() => { const w = window.__piecework; w.Played.seen = {}; w.Played.recent = []; w.Mix.offered.clear(); w.Mix.trail = []; const p = w.photos(); return Array.from({ length: p.length }, () => w.Mix.next(p).id); });
check('Surprise me walks through all pictures without repeating', new Set(offers).size === 282, new Set(offers).size);
const tiny = await page.evaluate(() => { const w = window.__piecework, p = w.photos().slice(0, 2); w.Mix.offered.clear(); const a = Array.from({ length: 7 }, () => w.Mix.next(p).id); return [a, w.Mix.next(p.slice(0, 1)).id, w.Mix.next([])]; });
check('tiny and empty lists work', tiny[0].length === 7 && tiny[0].every((x, i, a) => !i || x !== a[i - 1]) && !!tiny[1] && tiny[2] === null, JSON.stringify(tiny[0]));

// The puzzle of the day.
const days = await page.evaluate(() => { const M = window.__piecework.Mix, out = []; for (let i = 0; i < 282; i++) { const d = M.daily(new Date(2026, 11, 24 + i)); out.push([d.item.id, d.item.family.id, d.cut]); } const a = M.daily(new Date(2026, 11, 24, 0, 5)), b = M.daily(new Date(2026, 11, 24, 23, 55)); return { out, same: a.item.id === b.item.id && a.seed === b.seed }; });
check('282 days, 282 different pictures', new Set(days.out.map(d => d[0])).size === 282);
check('two days in a row differ in family and cut', days.out.every((d, i, a) => !i || (d[1] !== a[i - 1][1] && d[2] !== a[i - 1][2])));
check('the puzzle of the day stays the same all day', days.same);

// Through the interface: Next puzzle gives another picture and another cut with the same settings.
await page.evaluate(() => { const w = window.__piecework; w.Played.seen = {}; w.Played.recent = []; w.Mix.offered.clear(); w.Mix.trail = []; });
await start(page, { id: 'koi-1', rotation: 'none', grid: [6, 4] });
let prev = await recId(page);
await page.evaluate(() => window.__piecework.Tools.finish('all'));
await page.waitForSelector('#done:not([hidden])', { timeout: 15000 });
await page.click('#doneNext'); await ready(page, prev);
const nx = await page.evaluate(() => { const r = window.__piecework.Game.rec; return { id: r.source.id, cut: r.params.cut, rot: r.params.rotation, N: r.params.N }; });
check('Next puzzle: a new picture and cut, same rotation, about as many pieces', nx.id !== 'koi-1' && nx.cut !== 'classic' && nx.rot === 'none' && Math.abs(nx.N - 24) <= 8, JSON.stringify(nx));
prev = await recId(page);
await page.click('#menuBtn'); await page.click('[data-act=surprise]'); await ready(page, prev);
const nx2 = await page.evaluate(() => { const r = window.__piecework.Game.rec; return { id: r.source.id, cut: r.params.cut }; });
check('Menu, Surprise me: another picture and cut again', nx2.id !== nx.id && nx2.cut !== nx.cut, JSON.stringify(nx2));

// The gallery marks what was played, can hide it, and does not open on it.
await page.evaluate(() => window.__piecework.UI.openNew()); await page.waitForTimeout(400);
check('the dialog suggests a picture that was not played', await page.evaluate(() => { const w = window.__piecework, o = w.NewDlg.o; return !w.Played.has(w.photos().find(p => p.id === o.photoId)); }));
const fams12 = await page.evaluate(() => [...document.querySelectorAll('#gallery .box small')].slice(0, 12).map(x => x.textContent));
check('the first pictures in the gallery are from many families', new Set(fams12).size >= 8, [...new Set(fams12)].join(', '));
await page.click('#srcTabSamples'); await page.waitForTimeout(200);
check('a finished picture has a tick', await page.$('#gallery .box[data-id="koi-1"] .pbadge.done') !== null);
await page.click('#galFresh'); await page.waitForTimeout(150);
check('Not played yet hides it', await page.$('#gallery .box[data-id="koi-1"]') === null && /not played yet/.test(await page.textContent('#galCount')), await page.textContent('#galCount'));
prev = await recId(page);
await page.click('#today'); await ready(page, prev);
const day = await page.evaluate(() => { const w = window.__piecework, d = w.Mix.daily(); return { ok: w.Game.rec.source.id === d.item.id && w.Game.rec.params.cut === d.cut && w.Game.rec.day === d.day, id: w.Game.rec.id }; });
check('Today’s puzzle starts the picture and cut of the day', day.ok);
await page.evaluate(() => window.__piecework.Game.next()); await ready(page, day.id);
prev = await recId(page);
await page.evaluate(() => window.__piecework.Game.daily()); await ready(page, prev);
check('asking for it again goes on with the one already begun', await recId(page) === day.id);
await end();
