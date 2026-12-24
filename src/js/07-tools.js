// 07-tools.js — the helpers on the toolbar: undo, hints, auto-finish, and arranging loose pieces
// (spread out, turn upright, sort into trays by edge, colour or shape).
/* ───────────────────────── hints, finishing, sorting, undo ───────────────────────── */

// hint = the piece being hinted (pid), how far the hint has gone (level 1–4), where it belongs (T) and
// when it started; neighborHi = pieces circled as its neighbours; undoStack = earlier positions of moved
// groups; finishing = an auto-finish is running.
const Tools = {
  hint: { pid: null, level: 0, T: null, at: 0 },
  neighborHi: [],
  undoStack: [],
  finishing: false,

  // Remember where groups are before they move (up to 80 steps).
  pushUndo(groups) {
    this.undoStack.push(groups.map(g => ({ id: g.id, x: g.x, y: g.y, r: g.r, n: g.pieces.length, tray: g.tray, trayAt: g.trayAt })));
    if (this.undoStack.length > 80) this.undoStack.shift();
    UI.updateUndo();
  },
  // Put the last moved groups back. A group that has since joined others cannot go back (it no longer has
  // the same pieces), and the player is told so. silent = no messages and no animation (Escape while dragging).
  undo(silent) {
    const pz = Game.pz, e = this.undoStack.pop();
    UI.updateUndo();
    if (!pz || !e) { if (!silent) UI.toast('Nothing to undo.'); return; }
    let any = false, blocked = false;
    for (const s of e) {
      const g = pz.groups.get(s.id);
      if (!g || g.pieces.length !== s.n) { blocked = true; continue; }
      const from = { x: g.x, y: g.y, r: g.r }, stays = g.tray === s.tray;
      if (!stays && pz.setTray(g, s.tray) && s.tray) g.trayAt = s.trayAt;
      pz.setT(g, s.x, s.y, s.r);
      if (stays && !g.tray) flyTo(g, g.pieces.slice(), from, silent ? 0 : animMs('snap') * 1.6);
      any = true;
    }
    if (blocked && !silent) UI.toast('Pieces that joined stay joined.');
    if (any) { R.cacheOK = false; Game.changed(0); requestDraw(); }
  },

  // Stop showing the hint (optionally keep the neighbour circles).
  clearHint(keepNeighbors) {
    if (this.hint.pid == null && !this.neighborHi.length) return;
    this.hint = { pid: null, level: 0, T: null, at: 0 };
    if (Trays.hint != null) { Trays.hint = null; Trays.sync(); }
    if (!keepNeighbors) this.neighborHi = [];
    UI.updateHintPip(0);
    requestOverlay();
  },
  // Where piece pid should go: onto its biggest neighbouring group (one in the frame wins), else into the
  // frame; with no frame, onto any neighbour. Returns a transform { x, y, r, home } or null.
  targetFor(pid) {
    const pz = Game.pz, g = pz.groupOf(pid), P = pz.pieces[pid];
    let best = null;
    for (const q of P.neighbors) {
      const h = pz.groupOf(q);
      if (!h || h === g || h.tray) continue;
      const score = h.pieces.length * 10 + (pz.atHome(h) ? 1000 : 0);
      if (!best || score > best.score) best = { h, score };
    }
    if (best && (best.h.pieces.length > 1 || pz.atHome(best.h) || !pz.p.frame)) return { x: best.h.x, y: best.h.y, r: best.h.r, home: pz.atHome(best.h) };
    if (pz.p.frame) return { x: 0, y: 0, r: 0, home: true };
    return best ? { x: best.h.x, y: best.h.y, r: best.h.r, home: false } : null;
  },
  // Pick a good piece to hint: one that can attach to something now, preferring border pieces while the
  // border is unfinished, corners, pieces next to big groups, and pieces already on screen; a little
  // randomness avoids always hinting the same piece. First tries loose pieces and small groups only.
  // A piece in a tray may be chosen too (hintStep then points at it there), but only to join something
  // that is on the table.
  choosePiece() {
    const pz = Game.pz, cands = [];
    let looseBorder = 0;
    for (const g of pz.groups.values()) if (g.pieces.length === 1 && pz.pieces[g.pieces[0]].border && !pz.atHome(g)) looseBorder++;
    let largest = null;
    for (const g of pz.groups.values()) if (!g.tray && (!largest || g.pieces.length > largest.pieces.length)) largest = g;
    const pass = strict => {
      for (const g of pz.groups.values()) {
        if (g.locked || g === largest && largest.pieces.length > 1) continue;
        if (strict && g.pieces.length > 6) continue;
        for (const pid of g.pieces) {
          const P = pz.pieces[pid];
          let attach = 0;
          for (const q of P.neighbors) { const h = pz.groupOf(q); if (h !== g && !h.tray) attach = Math.max(attach, h.pieces.length > 1 || pz.atHome(h) ? 6 + Math.min(40, h.pieces.length) : 1); }
          // (every neighbour is away in trays: its own place in the frame is still a fair hint)
          if (!attach && pz.p.frame && P.neighbors.some(q => pz.of[q] !== g.id)) attach = 1;
          if (!attach) continue;
          let score = attach + Math.random() * 3;
          if (P.border && looseBorder) score += 30;
          if (P.corner) score += 8;
          const c = pz.w(g, P.cx, P.cy), s = w2s(c[0], c[1]);
          if (!g.tray && s[0] > 0 && s[0] < R.w && s[1] > 60 && s[1] < R.h - 70) score += 12;
          cands.push({ pid, score });
        }
      }
    };
    pass(true);
    if (!cands.length) pass(false);
    cands.sort((a, b) => b.score - a.score);
    return cands.length ? cands[0].pid : null;
  },
  // A piece of group g that has a neighbour outside the group (so the hint can show where g goes next).
  pieceForGroup(g) {
    const pz = Game.pz;
    for (const pid of g.pieces) for (const q of pz.pieces[pid].neighbors) if (pz.of[q] !== g.id) return pid;
    return g.pieces[0];
  },
  // Each press of Hint goes one step further:
  //   1 circle a piece that fits now (or, if the player just touched a group, the pieces that join it);
  //   2 also outline where it goes, with an arrow;
  //   3 turn it to the right angle (skipped when it already is);
  //   4 move it into place.
  // Steps 3 and 4 count as help in the statistics. The view pans to show the hint when that setting is on.
  hintStep() {
    const pz = Game.pz;
    if (!pz || pz.complete || this.finishing) return;
    const H = this.hint;
    let fresh = false;
    if (H.pid == null || !pz.groupOf(H.pid) || pz.groupOf(H.pid).locked || pz.groupOf(H.pid).pieces.length === pz.N) {
      let pid = null, own = false;
      const fid = Input.focus != null ? pz.resolveId(Input.focus) : null;
      if (fid != null && Date.now() - Game.lastTouch < 30000) {
        const g = pz.groups.get(fid);
        if (g && !g.locked && g.pieces.length < pz.N) { pid = this.pieceForGroup(g); own = true; }
      }
      if (pid == null) pid = this.choosePiece();
      if (pid == null) { UI.toast('No hint available right now.'); return; }
      this.hint = { pid, level: 1, T: null, own, at: Date.now() };
      fresh = true;
    } else H.level++;
    const h = this.hint;
    let g = pz.groupOf(h.pid);
    // In a tray: first show it there, then (next press) put it on the table and go on from there.
    if (g.tray) {
      if (h.level === 1) {
        Game.stats.hints++;
        Trays.active = g.tray; Trays.hint = g.id;
        if (!S.traysOpen) Trays.toggle(true);
        Trays.sync();
        const n = $('#trayList .hinted'); if (n) n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        UI.updateHintPip(1);
        UI.toast(`A piece in ${Trays.tray(g.tray).name} fits now. Ask for another hint to see where it goes.`, 4500);
        return;
      }
      Trays.hint = null;
      const keep = { ...h };
      Trays.putOut(g);
      this.hint = keep; this.hint.level = 2;
      return this.showHint(false);
    }
    return this.showHint(fresh);
  },
  // The part of a hint that acts on the table: work out the target, then circle, point, turn or place.
  showHint(fresh) {
    const pz = Game.pz, h = this.hint, g = pz.groupOf(h.pid);
    h.T = this.targetFor(h.pid);
    Game.stats.hints++;
    if (!h.T) { this.clearHint(); return; }
    this.neighborHi = h.level === 1 && h.own ? pz.pieces[h.pid].neighbors.filter(q => pz.of[q] !== g.id) : [];
    if (h.level === 3 && Math.abs(angDiff(g.r, h.T.r)) < 0.5) h.level = 4;
    if (h.level === 3) {
      const P = pz.center(g), d = angDiff(h.T.r, g.r);
      pz.rotateAbout(g, d, P[0], P[1]);
      flyTurn(g, P, d, animMs('turn') * 1.5);
      Game.stats.assists++;
      R.cacheOK = false;
    }
    if (h.level >= 4) {
      const from = { x: g.x, y: g.y, r: g.r }, pids = g.pieces.slice();
      const res = pz.snapTo(g, h.T.home && h.T.x === 0 && h.T.y === 0 && h.T.r === 0 ? null : h.T, S.lockPlaced);
      flyTo(res.g, pids, from, motionOK() ? 520 : 0);
      Game.stats.assists += pids.length;
      Sound.snap();
      this.clearHint();
      R.cacheOK = false;
      Game.changed(1);
      return;
    }
    if (fresh && h.own) UI.toast('Circled: the pieces that join the one you touched. Ask for another hint to see where it goes.', 5000);
    else if (fresh) UI.toast('This piece fits now. Ask for another hint to see where it goes.', 4000);
    if (S.hintPan) {
      const P = pz.pieces[h.pid], c = pz.w(g, P.cx, P.cy), a = h.T.r * DEG;
      const d = [Math.cos(a) * P.cx - Math.sin(a) * P.cy + h.T.x, Math.sin(a) * P.cx + Math.cos(a) * P.cy + h.T.y];
      const pts = [c, ...(h.level >= 2 ? [d] : []), ...this.neighborHi.map(q => { const gg = pz.groupOf(q), Q = pz.pieces[q]; return pz.w(gg, Q.cx, Q.cy); })];
      const r = P.rad * 1.6;
      ensureVisible([Math.min(...pts.map(p => p[0])) - r, Math.min(...pts.map(p => p[1])) - r, Math.max(...pts.map(p => p[0])) + r, Math.max(...pts.map(p => p[1])) + r], true);
    }
    UI.updateHintPip(h.level);
    requestDraw();
  },

  // What auto-finish builds on: the biggest group in the frame (unless a much larger group sits elsewhere
  // on the table), else the biggest group anywhere; without a frame and with no groups, a corner piece.
  // T = the transform that pieces must take to join the anchor (null = the frame itself).
  anchorAndTarget() {
    const pz = Game.pz;
    let home = null, big = null;
    for (const g of pz.groups.values()) {
      if (g.tray) continue;
      if (pz.p.frame && pz.atHome(g) && (!home || g.pieces.length > home.pieces.length)) home = g;
      if (g.pieces.length > 1 && (!big || g.pieces.length > big.pieces.length)) big = g;
    }
    if (pz.p.frame) {
      if (home && !(big && big.pieces.length > home.pieces.length * 3 && big.pieces.length >= Math.max(6, pz.N * 0.05))) return { anchor: home, T: null };
      if (big && big.pieces.length >= Math.max(6, pz.N * 0.05)) return { anchor: big, T: { x: big.x, y: big.y, r: big.r } };
      return { anchor: null, T: null };
    }
    if (big) return { anchor: big, T: { x: big.x, y: big.y, r: big.r } };
    const corner = pz.pieces.find(p => p.corner) || pz.pieces[0], g = pz.groupOf(corner.id), c = pz.center(g);
    return { anchor: null, T: { x: c[0] - g.lc[0], y: c[1] - g.lc[1], r: 0 }, seed: corner.id };
  },
  // The order in which auto-finish places groups: outwards from the anchor through neighbouring pieces
  // (breadth-first), so every placed group touches something already placed. 'border' follows border pieces only.
  order(anchor, kind, seedPid) {
    const pz = Game.pz, seen = new Uint8Array(pz.N), out = [], outSet = new Set(), q = [];
    let start;
    if (anchor) start = anchor.pieces;
    else if (kind === 'border' || !pz.p.frame || seedPid != null) start = [seedPid ?? (pz.pieces.find(p => p.corner) || pz.pieces[0]).id];
    else start = [(pz.pieces.find(p => p.corner) || pz.pieces[0]).id];
    if (!anchor) for (const pid of start) { const gid = pz.of[pid]; if (!outSet.has(gid)) { outSet.add(gid); out.push(gid); } }
    if (kind === 'border' && anchor && !anchor.pieces.some(pid => pz.pieces[pid].border)) {
      const c = (pz.pieces.find(p => p.corner) || pz.pieces[0]).id;
      start = [...start, c];
      const gid = pz.of[c]; if (!outSet.has(gid) && (!anchor || gid !== anchor.id)) { outSet.add(gid); out.push(gid); }
    }
    for (const pid of start) { seen[pid] = 1; q.push(pid); }
    for (let i = 0; i < q.length; i++) {
      for (const nb of pz.pieces[q[i]].neighbors) {
        if (seen[nb]) continue;
        if (kind === 'border' && !pz.pieces[nb].border) continue;
        seen[nb] = 1; q.push(nb);
        const gid = pz.of[nb];
        if ((!anchor || gid !== anchor.id) && !outSet.has(gid)) { outSet.add(gid); out.push(gid); }
      }
    }
    return out;
  },
  // Auto-finish: place 'kind' = 'all', 'border', or a number of pieces, one group at a time with a short
  // animation (the delay shrinks for long runs). Placed pieces count as help.
  async finish(kind) {
    const pz = Game.pz;
    if (!pz || pz.complete || this.finishing) return;
    if (Input.held) dropHeld();
    this.clearHint();
    const { anchor, T, seed } = this.anchorAndTarget();
    const order = this.order(anchor, kind, seed);
    const limit = kind === 'all' || kind === 'border' ? Infinity : Number(kind) || 1;
    const animate = motionOK();
    const stagger = clamp(3500 / Math.max(1, Math.min(order.length, limit)), 10, 90);
    this.finishing = true;
    UI.setFinishing(true);
    let placed = 0;
    try {
      for (const gid of order) {
        if (placed >= limit) break;
        const id = pz.resolveId(gid);
        if (id == null) continue;
        const g = pz.groups.get(id);
        const tgt = T ? T : { x: 0, y: 0, r: 0 };
        if (!g.tray && pz.same(g, tgt)) continue;
        if (kind === 'border' && !g.pieces.some(pid => pz.pieces[pid].border)) continue;
        const from = { x: g.x, y: g.y, r: g.r }, pids = g.pieces.slice();
        const res = pz.snapTo(g, T, S.lockPlaced);
        flyTo(res.g, pids, from, animate ? 460 : 0);
        placed += pids.length;
        Game.stats.assists += pids.length;
        R.cacheOK = false;
        if (animate && placed < limit) { requestDraw(); await sleep(stagger); }
      }
    } finally {
      this.finishing = false;
      UI.setFinishing(false);
    }
    if (placed) Sound.snap();
    else UI.toast(kind === 'border' ? 'The border is already finished.' : 'Nothing left to place.');
    R.cacheOK = false;
    Game.changed(placed);
    requestDraw();
  },

  // Arrange the loose pieces: 'upright' turns them all upright; 'spread' lays them out round the picture;
  // 'edges', 'color' and 'shape' sort them into labelled trays below the picture. Undoable.
  arrange(kind) {
    const pz = Game.pz;
    if (!pz || this.finishing) return;
    if (Input.held) dropHeld();
    const loose = pz.singles();
    if (!loose.length) { UI.toast('No loose pieces to arrange.'); return; }
    this.pushUndo(loose);
    // Spread positions differ on each use.
    const rng = makeRng((Date.now() & 0xffffff) + 7);
    const pieceOf = g => pz.pieces[g.pieces[0]];
    if (kind === 'upright') {
      if (pz.p.rotation === 'none') { UI.toast('Pieces in this puzzle are already upright.'); return; }
      let n = 0;
      for (const g of loose) {
        const d = -angDiff(g.r, 0);
        if (Math.abs(d) < 0.01) continue;
        const P = pz.center(g);
        pz.rotateAbout(g, d, P[0], P[1]);
        flyTurn(g, P, d, animMs('turn'));
        n++;
      }
      Game.stats.assists += n;
      UI.toast(n ? `Turned ${n} piece${n === 1 ? '' : 's'} upright.` : 'Every loose piece is already upright.');
    } else if (kind === 'spread') {
      const n = pz.spread(rng, null);
      UI.toast(`Spread out ${n} loose piece${n === 1 ? '' : 's'}.`);
    } else {
      let clusters = [];
      if (kind === 'edges') {
        const corners = loose.filter(g => pieceOf(g).corner), edges = loose.filter(g => pieceOf(g).border && !pieceOf(g).corner), inside = loose.filter(g => !pieceOf(g).border);
        clusters = [{ label: 'Corners', groups: corners }, { label: 'Edges', groups: edges }, { label: 'Inside', groups: inside }];
      } else if (kind === 'color') {
        const by = new Map();
        for (const g of loose) { const b = pieceOf(g).bucket; if (!by.has(b)) by.set(b, []); by.get(b).push(g); }
        clusters = BUCKET_ORDER.filter(b => by.has(b)).map(b => ({ label: b, groups: by.get(b).sort((x, y) => pieceOf(x).hsl[2] - pieceOf(y).hsl[2]) }));
      } else if (kind === 'shape') {
        const by = new Map();
        for (const g of loose) { const p = pieceOf(g), key = (p.corner ? 0 : p.border ? 1 : 2) * 100 + p.tabs * 10 + p.blanks; if (!by.has(key)) by.set(key, { label: shapeLabel(p), groups: [] }); by.get(key).groups.push(g); }
        clusters = Array.from(by.entries()).sort((a, b) => a[0] - b[0]).map(e => e[1]);
      }
      pz.trays(clusters, R.w / Math.max(1, R.h - 140));
      UI.toast(`Sorted ${loose.length} loose pieces into ${clusters.filter(c => c.groups.length).length} trays.`);
    }
    R.cacheOK = false;
    fitAll(true);
    Game.changed(0);
    requestDraw();
  },
};
