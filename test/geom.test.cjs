// test/geom.test.cjs — checks the puzzle-cutting geometry directly, with no browser: for every cut style,
// piece count, picture shape and several random seeds it builds the cut and verifies the invariants
// below. Takes about half a minute. Exits with 1 if any configuration fails.
//
// How to run it:  node test/geom.test.cjs   (no server and no Playwright needed; test/run-all.mjs runs it
// as the "geom" suite). It is CommonJS (.cjs) because it loads the game's source with the vm module.
// Geometry invariants for every cut style: shared edges, closed loops,
// simple (non-self-intersecting) outlines, area conservation.
// The two source files that hold the geometry are plain scripts that declare functions at top level.
// Running them with vm.runInThisContext defines those functions in this process; the appended line
// collects the ones the test needs into globalThis.G.
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = ['00-util.js', '01-geometry.js'].map(f => fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8')).join('\n');
vm.runInThisContext(src + '\n;globalThis.G={buildCut,fitGrid,loopPolyline,polyArea,countFor,cutKind};');
const { buildCut, fitGrid, loopPolyline, polyArea, countFor, cutKind } = G;

// segInter(): do segments ab and cd cross? Strict orientation tests, so touching at an end point or
// lying on the same line does not count.
function segInter(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
// selfIntersects(): returns the first pair of crossing edges of a closed outline, or null. Adjacent
// edges (which always share a point) are skipped, and a bounding-box test rejects most pairs cheaply.
function selfIntersects(pts) {
  const n = pts.length;
  const segs = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    segs.push([a, b, Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]);
  }
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const s = segs[i], t = segs[j];
    if (s[3] < t[2] || t[3] < s[2] || s[5] < t[4] || t[5] < s[4]) continue;
    if (segInter(s[0], s[1], t[0], t[1])) return [i, j];
  }
  return null;
}

// The grid of configurations: 6 cut styles x 6 piece counts x 4 picture shapes (3:2, square, 2:3 and a
// wide 7:3) x 3 seeds, plus two irregularity levels for the organic cut and two tab sizes where tabs
// exist. That is 864 cuts.
const cuts = ['classic', 'organic', 'wavy', 'square', 'hex', 'triangle'];
const Ns = [6, 12, 48, 150, 500, 1000];
const aspects = [[3000, 2000], [2000, 2000], [1500, 2250], [3200, 1371]];
let fails = 0, checks = 0;
const t0 = Date.now();
for (const cut of cuts) for (const N of Ns) for (const [W, H] of aspects) for (const seed of [1, 77, 4242]) {
  for (const irregular of cut === 'organic' ? [0, 1] : [0.5]) for (const tab of cut === 'square' || cut === 'wavy' ? [0.1] : [0.08, 0.13]) {
    // fitGrid() picks the columns and rows that best match the requested piece count for this shape.
    const fit = fitGrid(cut, N, W, H);
    const spec = { cut, W, H, cols: fit.cols, rows: fit.rows, seed, tab, irregular };
    const g = buildCut(spec);
    checks++;
    // Every failure message carries this tag so the failing configuration can be rebuilt by hand.
    const tag = `${cut} N=${N} ${W}x${H} seed=${seed} irr=${irregular} tab=${tab}`;
    // count matches formula
    if (g.pieces.length !== countFor(cutKind(cut), fit.cols, fit.rows)) { console.log('COUNT', tag, g.pieces.length, fit); fails++; }
    // edges shared by 1 (border) or 2 faces; borders on rect
    for (const e of g.edges) {
      if (e.faces.length < 1 || e.faces.length > 2) { console.log('EDGE faces', tag, e.faces.length); fails++; break; }
      if (e.faces.length === 1) {
        const on = (p) => p[0] === 0 || p[0] === W || p[1] === 0 || p[1] === H;
        if (!on(e.va) || !on(e.vb)) { console.log('BORDER off-rect', tag, e.va, e.vb); fails++; break; }
      }
    }
    // Per piece: the outline is one closed chain, it does not cross itself, and neighbours agree.
    let area = 0, bad = 0;
    for (const p of g.pieces) {
      // loop contiguity
      for (let i = 0; i < p.loop.length; i++) {
        const a = p.loop[i], b = p.loop[(i + 1) % p.loop.length];
        const ea = g.edges[a.e], eb = g.edges[b.e];
        const endA = a.rev ? ea.va : ea.vb, startB = b.rev ? eb.vb : eb.va;
        if (Math.hypot(endA[0] - startB[0], endA[1] - startB[1]) > 1e-6) { bad++; break; }
      }
      // Turn the piece's outline (a loop of edge references) into a polygon, 12 points per curved edge.
      const pts = loopPolyline(p.loop, g.edges, 12);
      area += Math.abs(polyArea(pts));
      const si = selfIntersects(pts);
      if (si) { if (bad < 3) console.log('SELF-INTERSECT', tag, 'piece', p.id, si); bad++; }
      // neighbour symmetry
      for (const q of p.neighbors) if (!g.pieces[q].neighbors.includes(p.id)) { console.log('NEIGHBOR asym', tag); bad++; }
    }
    if (bad) fails++;
    // Area: the pieces must tile the picture, so their areas add up to W x H (within 0.2% for the
    // straight-line approximation of the curves).
    const rel = Math.abs(area - W * H) / (W * H);
    if (rel > 0.002) { console.log('AREA', tag, rel.toFixed(4)); fails++; }
  }
}
// Summary line, then the exit code (0 = every configuration passed).
console.log(`${checks} cut configurations checked, ${fails} failing, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(fails ? 1 : 0);
