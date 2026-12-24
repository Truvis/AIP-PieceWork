// 06-input.js — mouse, pen, touch, wheel and keyboard: picking up, dragging, turning, selecting, panning
// and zooming, and snapping pieces together when they are let go.
/* ───────────────────────── input ─────────────────────────
   Mouse, pen and touch through Pointer Events. Every pick-up and rotate
   gesture is gated by a setting so players can choose how they handle pieces. */

// A 1 × 1 canvas used only for isPointInPath(), the exact hit test against a piece's outline.
const HIT = makeCanvas(1, 1).getContext('2d');
// Input state: active pointers, the selection (group ids), keyboard focus, the hovered group, what is held,
// the fit preview, the selection band, Space held, touch mode, gestures in progress (twist, pinch), the
// wheel accumulator, the last click (for double clicks), auto-pan, and the last pointer position.
const Input = {
  pointers: new Map(), sel: new Set(), focus: null, hover: null, held: null, preview: null, band: null,
  space: false, touchMode: false, twist: null, pinch: null, wheelAcc: 0, lastClick: null, autoPanActive: false, lastPos: null,
  // The ids of the held groups as a Set (or null), for the renderer.
  heldSet() { return this.held ? new Set(this.held.groups.map(g => g.id)) : null; },
};

// How far from its true spot a dropped piece may land and still click into place (a fraction of a piece).
// Never less than 12 screen pixels, so pieces stay easy to snap when zoomed far out.
function snapTol() { const f = S.kids ? 0.6 : { tight: 0.15, normal: 0.33, loose: 0.5 }[S.snap] || 0.33; return Math.max(f * Game.pz.cell, 12 / R.cam.z); }
// How far (in degrees) a piece may be off its true angle and still snap: exact for quarter turns,
// more forgiving for free rotation.
function rotTol() { return Game.pz.p.rotation !== 'free' ? 1 : { tight: 6, normal: 12, loose: 20 }[S.snap] || 12; }
// Animation length in ms for a turn, a snap, or anything else (0 when motion is reduced or off).
function animMs(kind) {
  if (!motionOK() || S.rotAnim === 'off') return 0;
  const smooth = S.rotAnim === 'smooth';
  return kind === 'turn' ? (smooth ? 230 : 120) : kind === 'snap' ? (smooth ? 170 : 95) : smooth ? 420 : 300;
}

// Which piece is at table point (wx, wy)? Groups are tested top first, by bounding box and then by exact
// outline. With slop > 0 (touch) a near miss within slop also counts. Returns { g, pid } or null.
function hitTest(wx, wy, slop = 0) {
  const pz = Game.pz;
  if (!pz || !R.sprites) return null;
  const groups = pz.sorted();
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g.tray || hiddenByFilter(g)) continue;
    const b = pz.worldBox(g);
    if (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3]) continue;
    const [lx, ly] = pz.l(g, wx, wy);
    for (let j = g.pieces.length - 1; j >= 0; j--) {
      const P = pz.pieces[g.pieces[j]], bb = P.bbox;
      if (lx < bb[0] || lx > bb[2] || ly < bb[1] || ly > bb[3]) continue;
      if (HIT.isPointInPath(P.path, lx, ly)) return { g, pid: P.id };
    }
  }
  // No exact hit: the nearest loose piece whose centre is within slop (allowing for its size).
  if (slop <= 0) return null;
  let best = null;
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g.locked || g.tray || hiddenByFilter(g)) continue;
    const b = pz.worldBox(g);
    if (wx < b[0] - slop || wx > b[2] + slop || wy < b[1] - slop || wy > b[3] + slop) continue;
    for (const pid of g.pieces) {
      const P = pz.pieces[pid], c = pz.w(g, P.cx, P.cy), d = Math.hypot(c[0] - wx, c[1] - wy) - P.rad * 0.7;
      if (d < slop && (!best || d < best.d)) best = { g, pid, d };
    }
  }
  return best;
}

// Pointer position relative to the canvas, in CSS pixels.
function canvasPos(e) { const r = R.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
// Cursor style, through classes defined in styles.css (grab, grabbing, pan).
function setCursor(c) { R.cv.className = c || ''; }

// Dragging on n belongs to the game alone. Otherwise, with anything on the page selected (Ctrl+A, a double
// click), a browser takes the press for one on selected text, begins to drag that text, and takes the pointer
// away: pieces cannot be picked up any more. Handling mousedown stops that before it starts. It also stops
// the press from taking the focus away from where it was, so that is done here.
function ownDrag(n) {
  n.addEventListener('mousedown', e => {
    e.preventDefault();
    const a = document.activeElement;
    if (a && a !== document.body && !a.contains(n)) a.blur();
  });
}

// Listen for pointer, wheel and keyboard events.
function initInput() {
  const cv = R.cv;
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onCancel);
  cv.addEventListener('lostpointercapture', e => { if (Input.pointers.has(e.pointerId)) onCancel(e); });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  ownDrag(cv);
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('pointerleave', () => { if (!Input.held) { Input.hover = null; } });
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', e => { if (e.code === 'Space') { Input.space = false; if (!Input.held) setCursor(''); } });
  window.addEventListener('blur', () => { Input.space = false; });
}

// Pointer down: remember the pointer, switch between touch and mouse behaviour, close menus, then hand
// over to the mouse or touch logic. Each pointer gets a 'mode' that the move and up handlers act on.
function onDown(e) {
  if (!Game.pz || UI.busy) return;
  const [x, y] = canvasPos(e);
  const pt = { id: e.pointerId, x, y, sx: x, sy: y, t: performance.now(), type: e.pointerType, button: e.button, moved: false, mode: null };
  if (e.pointerType === 'touch') { Input.touchMode = true; UI.updateRotPad(); } else if (e.pointerType === 'mouse' && Input.touchMode) { Input.touchMode = false; UI.updateRotPad(); }
  try { R.cv.setPointerCapture(e.pointerId); } catch { /* ok */ }
  Input.pointers.set(e.pointerId, pt);
  UI.closePops();
  Game.userActed();
  if (e.pointerType === 'touch') touchDown(pt); else mouseDown(pt, e);
}

// Mouse down. Modes: 'press' (on a piece: becomes a drag once moved, else a click), 'rpress' (right
// button on a piece: turn, or right-drag to rotate freely), 'pan' (middle button, Space + drag, or the
// right button on empty table), 'band' or 'panPress' (left button on empty table: selection rectangle or
// pan, per the setting; Shift swaps them). A piece held 'sticky' (click to pick up) drops on the next click.
function mouseDown(pt, e) {
  const [wx, wy] = s2w(pt.x, pt.y);
  if (Input.held && Input.held.sticky) {
    if (e.button === 0) { pt.mode = 'consumed'; dropHeld(); }
    else if (e.button === 2 && S.rotRight) { pt.mode = 'consumed'; turnHeld(e.shiftKey ? -1 : 1); }
    return;
  }
  if (e.button === 1 || (e.button === 0 && Input.space)) { pt.mode = 'pan'; setCursor('pan'); return; }
  const hit = hitTest(wx, wy);
  const usable = hit && !hit.g.locked;
  if (e.button === 2) {
    if (usable) { pt.mode = 'rpress'; pt.hit = hit; } else { pt.mode = 'pan'; setCursor('pan'); }
    return;
  }
  if (e.button !== 0) return;
  if (usable) {
    if (e.ctrlKey || e.metaKey) { toggleSel(hit.g.id); pt.mode = 'consumed'; requestOverlay(); return; }
    pt.mode = 'press'; pt.hit = hit;
    return;
  }
  const select = (S.emptyDrag === 'select') !== e.shiftKey;
  pt.mode = select ? 'band' : 'panPress';
  if (!select) setCursor('pan');
}

// Touch down. One finger: 'tpress' on a piece (with 16 px of slop) or 'panPress'. A second finger: a
// twist to turn the held piece, or a pinch to zoom. Further fingers are ignored.
function touchDown(pt) {
  const n = Input.pointers.size;
  // Kids mode: there is no pinching or twisting, and a resting palm must not stop the other hand, so any
  // finger may pick up a piece while none is held.
  if (S.kids && n > 1 && Input.held && !Input.held.sticky) { pt.mode = 'ignore'; return; }
  if (n === 1 || S.kids) {
    if (Input.held && Input.held.sticky) {
      // Kids mode: tapping another piece means 'that one instead', not 'put this one there'.
      if (S.kids) {
        const [wx, wy] = s2w(pt.x, pt.y), hit = hitTest(wx, wy);
        if (hit && !hit.g.locked && !Input.held.groups.includes(hit.g)) { dropHeld(); pt.mode = 'tpress'; pt.hit = hit; return; }
      }
      pt.mode = 'placeTap'; return;
    }
    const [wx, wy] = s2w(pt.x, pt.y);
    const hit = hitTest(wx, wy, (S.kids ? 34 : 16) / R.cam.z);
    if (hit && !hit.g.locked) { pt.mode = 'tpress'; pt.hit = hit; }
    else pt.mode = 'panPress';
    return;
  }
  if (n === 2) {
    const [a, b] = Array.from(Input.pointers.values());
    if (Input.held && !Input.held.sticky && a.mode === 'drag' && S.rotTwist && Game.pz.p.rotation !== 'none') {
      b.mode = 'twist';
      Input.twist = { ang: Math.atan2(b.y - a.y, b.x - a.x), applied: 0, a: a.id, b: b.id };
      return;
    }
    if (a.mode === 'drag') { b.mode = 'ignore'; return; }
    a.mode = 'pinch'; b.mode = 'pinch';
    Input.pinch = { d: Math.hypot(b.x - a.x, b.y - a.y), z: R.cam.z, mid: [(a.x + b.x) / 2, (a.y + b.y) / 2], world: s2w((a.x + b.x) / 2, (a.y + b.y) / 2) };
    return;
  }
  pt.mode = 'ignore';
}

// Pointer move: hover tracking for a mouse with no button down; otherwise act on the pointer's mode.
// A press only becomes a drag after moving 4 px (9 px for touch), so a shaky click stays a click.
function onMove(e) {
  const [x, y] = canvasPos(e);
  Input.lastPos = [x, y];
  const pt = Input.pointers.get(e.pointerId);
  if (!pt) {
    if (Input.held && Input.held.sticky && e.pointerType !== 'touch') { moveHeldTo(x, y); return; }
    if (e.pointerType === 'mouse' && Game.pz && !UI.busy) hoverAt(x, y);
    return;
  }
  const dx = x - pt.x, dy = y - pt.y;
  pt.x = x; pt.y = y;
  if (!pt.moved && Math.hypot(x - pt.sx, y - pt.sy) > (pt.type === 'touch' ? 9 : 4)) pt.moved = true;
  switch (pt.mode) {
    case 'press':
      if (pt.moved) startDrag(pt, false);
      break;
    case 'tpress':
      if (pt.moved) { if (S.touchPickup === 'drag' || S.kids) startDrag(pt, false); else { pt.mode = 'pan'; panBy(x - pt.sx, y - pt.sy); } }
      break;
    case 'drag': moveHeldTo(x, y); break;
    case 'panPress': if (pt.moved) { pt.mode = 'pan'; panBy(x - pt.sx, y - pt.sy); } break;
    case 'pan': panBy(dx, dy); break;
    case 'band':
      if (pt.moved) { Input.band = { x0: pt.sx, y0: pt.sy, x1: x, y1: y }; requestOverlay(); }
      break;
    case 'rpress':
      if (pt.moved && Game.pz.p.rotation === 'free' && S.rotRightDrag) {
        const g = pt.hit.g;
        pt.mode = 'rotdrag';
        pt.pivot = Game.pz.center(g);
        const c = w2s(pt.pivot[0], pt.pivot[1]);
        pt.ang0 = Math.atan2(y - c[1], x - c[0]);
        pt.r0 = g.r; pt.g = g;
        Tools.pushUndo([g]);
      } else if (pt.moved) { pt.mode = 'pan'; setCursor('pan'); panBy(x - pt.sx, y - pt.sy); }
      break;
    case 'rotdrag': {
      const g = Game.pz.groups.get(pt.g.id);
      if (!g) break;
      const c = w2s(pt.pivot[0], pt.pivot[1]), ang = Math.atan2(y - c[1], x - c[0]);
      const want = pt.r0 + (ang - pt.ang0) / DEG;
      Game.pz.rotateAbout(g, angDiff(want, g.r), pt.pivot[0], pt.pivot[1]);
      requestDraw();
      break;
    }
    case 'pinch': {
      const ps = Array.from(Input.pointers.values()).filter(p => p.mode === 'pinch');
      if (ps.length < 2 || !Input.pinch) break;
      const [a, b] = ps, d = Math.hypot(b.x - a.x, b.y - a.y), mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      R.cam.z = clamp(Input.pinch.z * (d / Input.pinch.d), 0.01, 14);
      R.cam.ox = mid[0] - Input.pinch.world[0] * R.cam.z; R.cam.oy = mid[1] - Input.pinch.world[1] * R.cam.z;
      camMoved(); requestDraw();
      break;
    }
    case 'twist': {
      const T = Input.twist, A = Input.pointers.get(T.a), B = Input.pointers.get(T.b);
      if (!A || !B || !Input.held) break;
      const ang = Math.atan2(B.y - A.y, B.x - A.x);
      const total = angDiff(ang / DEG, T.ang / DEG), delta = total - T.applied;
      T.applied = total;
      const P = s2w(A.x, A.y);
      for (const g of Input.held.groups) Game.pz.rotateAbout(g, delta, P[0], P[1]);
      requestOverlay();
      break;
    }
  }
}

// Pointer up: finish what the pointer was doing (a click or tap, a drop, a turn, a band selection).
function onUp(e) {
  const pt = Input.pointers.get(e.pointerId);
  if (!pt) return;
  Input.pointers.delete(e.pointerId);
  setCursorForHover();
  switch (pt.mode) {
    case 'press': {
      const g = pt.hit.g;
      if (S.pickup === 'click') { startDrag(pt, true); break; }
      clickPiece(g, pt);
      break;
    }
    case 'tpress': {
      const g = pt.hit.g;
      Input.focus = g.id;
      if (S.touchPickup === 'tap') { startDrag(pt, true); break; }
      if (S.rotTap && Game.pz.p.rotation !== 'none') turnGroups([g], 1, null);
      UI.updateRotPad(); requestOverlay();
      break;
    }
    case 'placeTap': {
      if (!Input.held) break;
      const [wx, wy] = s2w(pt.x, pt.y);
      const g = Input.held.groups[0], c = Game.pz.center(g);
      for (const h of Input.held.groups) Game.pz.move(h, wx - c[0], wy - c[1]);
      dropHeld();
      break;
    }
    case 'drag': if (Input.twist) endTwist(); if (!Input.held || !Input.held.sticky) dropHeld(); break;
    case 'twist': endTwist(); break;
    case 'rpress': if (!pt.moved && S.rotRight) { const groups = Input.sel.has(pt.hit.g.id) ? selGroups() : [pt.hit.g]; turnGroups(groups, e.shiftKey ? -1 : 1, S.rotPivot === 'pointer' && groups.length === 1 ? s2w(pt.x, pt.y) : null); } break;
    case 'rotdrag': {
      const g = Game.pz.groups.get(pt.g.id);
      if (g) { settleAfterTurn([g]); }
      break;
    }
    case 'band': finishBand(e); break;
    case 'panPress': if (!pt.moved) { Input.sel.clear(); Input.focus = null; UI.updateRotPad(); requestOverlay(); } break;
    case 'pinch': Input.pinch = null; for (const p of Input.pointers.values()) if (p.mode === 'pinch') p.mode = 'ignore'; break;
  }
}
// Pointer cancelled (for example the browser took over the gesture): drop what was held, end gestures.
function onCancel(e) {
  const pt = Input.pointers.get(e.pointerId);
  if (!pt) return;
  Input.pointers.delete(e.pointerId);
  if (pt.mode === 'twist' || (pt.mode === 'drag' && Input.twist)) endTwist();
  if (pt.mode === 'drag' && Input.held && !Input.held.sticky) dropHeld();
  if (pt.mode === 'band') { Input.band = null; requestOverlay(); }
  Input.pinch = null;
}

// A click on a piece: focus it, keep the selection only if the piece is part of it, and turn it on a
// double click when that setting is on.
function clickPiece(g, pt) {
  const now = performance.now(), lc = Input.lastClick;
  Input.focus = g.id;
  if (!Input.sel.has(g.id)) { Input.sel.clear(); }
  if (lc && lc.id === g.id && now - lc.t < 340 && Math.hypot(pt.x - lc.x, pt.y - lc.y) < 8 && S.rotDouble) {
    turnGroups([g], 1, S.rotPivot === 'pointer' ? s2w(pt.x, pt.y) : null);
    Input.lastClick = null;
  } else Input.lastClick = { id: g.id, t: now, x: pt.x, y: pt.y };
  UI.updateRotPad();
  requestOverlay();
}
// Add a group to the selection or take it out (Ctrl / ⌘ + click).
function toggleSel(id) { if (Input.sel.has(id)) Input.sel.delete(id); else Input.sel.add(id); Input.focus = id; UI.updateRotPad(); }
// The selected groups that still exist (following merges) and are not locked.
function selGroups() { const pz = Game.pz, out = []; for (const id of Input.sel) { const g = pz.groups.get(pz.resolveId(id)); if (g && !g.locked && !g.tray && !out.includes(g)) out.push(g); } return out; }
// Select every loose group whose centre lies inside the band (Shift adds to the selection).
function finishBand(e) {
  const b = Input.band;
  Input.band = null;
  if (!b) { if (!e.shiftKey) Input.sel.clear(); requestOverlay(); return; }
  const [ax, ay] = s2w(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1)), [bx, by] = s2w(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1));
  if (!e.shiftKey && S.emptyDrag === 'select') Input.sel.clear();
  for (const g of Game.pz.groups.values()) {
    if (g.locked || g.tray || hiddenByFilter(g)) continue;
    const [cx, cy] = Game.pz.center(g);
    if (cx >= ax && cx <= bx && cy >= ay && cy <= by) Input.sel.add(g.id);
  }
  UI.updateRotPad();
  requestOverlay();
}
// Track which group is under a mouse pointer (for the cursor and for turning by keyboard).
function hoverAt(x, y) {
  if (Input.space) return;
  const [wx, wy] = s2w(x, y), hit = hitTest(wx, wy);
  const id = hit && !hit.g.locked ? hit.g.id : null;
  if (id !== Input.hover) { Input.hover = id; setCursorForHover(); }
}
// Cursor for the current state: grabbing while holding, pan with Space, grab over a piece.
function setCursorForHover() {
  if (Input.held) setCursor('grabbing');
  else if (Input.space) setCursor('pan');
  else setCursor(Input.hover ? 'grab' : '');
}

// Pick up a group, and the rest of the selection if it is selected. sticky = click-to-pick-up mode, where
// the pieces follow the pointer until the next click. Auto-upright straightens turned pieces as they are
// picked up, and that counts as help.
function startDrag(pt, sticky) {
  const pz = Game.pz, g0 = pt.hit.g;
  if (!pz.groups.has(g0.id) || g0.locked) return;
  let groups = Input.sel.has(g0.id) ? selGroups() : [g0];
  if (!groups.includes(g0)) groups.push(g0);
  if (!Input.sel.has(g0.id)) Input.sel.clear();
  Tools.pushUndo(groups);
  for (const g of groups) pz.bringToTop(g);
  const [wx, wy] = s2w(sticky ? pt.x : pt.sx, sticky ? pt.y : pt.sy);
  Input.held = { groups, last: [wx, wy], sticky, pointerId: pt.id };
  Input.focus = g0.id;
  if (S.autoUpright && pz.p.rotation !== 'none') {
    for (const g of groups) if (Math.abs(angDiff(g.r, 0)) > 0.01) { const d = -angDiff(g.r, 0), P = [wx, wy]; pz.rotateAbout(g, d, P[0], P[1]); flyTurn(g, P, d, animMs('turn')); Game.stats.assists++; }
  }
  if (!sticky) pt.mode = 'drag';
  setCursor('grabbing');
  Tools.clearHint(true);
  R.cacheOK = false;
  if (!sticky) moveHeldTo(pt.x, pt.y);
  UI.updateRotPad();
  requestDraw();
}
// Move the held groups so they follow the pointer, then refresh the fit preview.
function moveHeldTo(x, y) {
  const H = Input.held;
  if (!H) return;
  const [wx, wy] = s2w(x, y);
  const dx = wx - H.last[0], dy = wy - H.last[1];
  H.last = [wx, wy];
  H.screen = [x, y];
  for (const g of H.groups) Game.pz.move(g, dx, dy);
  Trays.hover(Trays.at(x, y));
  updatePreview();
  requestOverlay();
}
// The optional dashed outline showing where a single held group would snap if dropped now.
function updatePreview() {
  const H = Input.held;
  Input.preview = null;
  if (!H || !S.snapPreview || H.groups.length !== 1) return;
  const g = H.groups[0], best = Game.pz.findSnap(g, snapTol(), rotTol(), Game.pz.p.frame && S.snapFrame);
  if (best) Input.preview = { g, T: best.h ? { x: best.h.x, y: best.h.y, r: best.h.r } : { x: 0, y: 0, r: 0 } };
}
// Let go: snap what was held if it fits, count the move and save. Over a tray (or with a tray's number
// given) the pieces go into it instead.
function dropHeld(tray) {
  const H = Input.held;
  if (!H) return;
  Input.held = null; Input.preview = null; Input.autoPanActive = false;
  R.cacheOK = false;
  tray = tray || (H.screen ? Trays.at(H.screen[0], H.screen[1]) : 0);
  Trays.hover(0);
  if (tray) { Game.stats.moves++; Trays.put(H.groups, tray, false); setCursorForHover(); return; }
  if (S.kids) Kids.keepInView(H.groups);
  const joined = settle(H.groups);
  Game.stats.moves++;
  setCursorForHover();
  UI.updateRotPad();
  Game.changed(joined);
  requestDraw();
}
/** try to snap each group; returns number of joins */
function settle(groups) {
  const pz = Game.pz;
  let joins = 0;
  const done = new Set();
  for (const g0 of groups) {
    const id = pz.resolveId(g0.id);
    if (id == null || done.has(id)) continue;
    const g = pz.groups.get(id);
    const best = pz.findSnap(g, snapTol(), rotTol(), pz.p.frame && S.snapFrame);
    if (!best) continue;
    const from = { x: g.x, y: g.y, r: g.r }, moved = g.pieces.slice();
    const res = pz.snapTo(g, best.h ? { x: best.h.x, y: best.h.y, r: best.h.r } : null, S.lockPlaced);
    flyTo(res.g, moved, from, animMs('snap'));
    if (S.joinFlash) R.flash.push({ gid: res.g.id, t0: performance.now() });
    joins += Math.max(1, res.joined);
    done.add(res.g.id);
    if (Input.sel.has(g0.id)) { Input.sel.delete(g0.id); }
  }
  if (joins) Sound.snap();
  return joins;
}
// After a turn: snap, count the move and save.
function settleAfterTurn(groups) {
  const joined = settle(groups);
  Game.stats.moves++;
  Game.changed(joined);
  requestDraw();
}
// One turn step in degrees: the Rotation step setting for free rotation, otherwise 90.
function turnStep() { return Game.pz.p.rotation === 'free' ? Number(S.rotStep) || 15 : 90; }
// Turn groups one step in direction dir (+1 clockwise) around pivot, or around each group's centre.
// Free rotation lands on whole multiples of the step; quarter turns stay exact multiples of 90°.
function turnGroups(groups, dir, pivot) {
  const pz = Game.pz;
  if (!pz || !groups.length) return;
  if (pz.p.rotation === 'none') { UI.toast('This puzzle was cut without rotation. Choose “90° turns” or “Any angle” for a new one.'); return; }
  const delta = dir * turnStep() * (S.rotInvert ? -1 : 1);
  if (!Input.held) Tools.pushUndo(groups);
  for (const g of groups) {
    if (g.locked) continue;
    const P = pivot || pz.center(g);
    let d = delta;
    if (pz.p.rotation === 'free') { const step = Math.abs(delta), want = Math.round((g.r + delta) / step) * step; d = angDiff(want, g.r); if (Math.abs(d) < 0.01) d = delta; }
    pz.rotateAbout(g, d, P[0], P[1]);
    if (pz.p.rotation === 'quarter') pz.setRot(g, Math.round(g.r / 90) * 90);
    flyTurn(g, P, d, animMs('turn'));
  }
  Tools.clearHint(true);
  if (Input.held) { updatePreview(); requestDraw(); return; }
  settleAfterTurn(groups);
}
// Turn what is held, around the pointer or its centre (the Rotation pivot setting).
function turnHeld(dir) {
  const H = Input.held;
  if (!H) return;
  const pivot = S.rotPivot === 'pointer' ? H.last : null;
  turnGroups(H.groups, dir, pivot);
}
// End a two-finger twist: round each held group to the nearest step (or quarter turn).
function endTwist() {
  const T = Input.twist;
  Input.twist = null;
  if (!T || !Input.held) return;
  const pz = Game.pz;
  for (const g of Input.held.groups) {
    let target = g.r;
    if (pz.p.rotation === 'quarter') target = Math.round(g.r / 90) * 90;
    else if (Number(S.rotStep) >= 15) target = Math.round(g.r / S.rotStep) * S.rotStep;
    const d = angDiff(target, g.r), P = pz.center(g);
    pz.rotateAbout(g, d, P[0], P[1]);
    flyTurn(g, P, d, animMs('turn'));
  }
  for (const p of Input.pointers.values()) if (p.mode === 'twist') p.mode = 'ignore';
  updatePreview();
  requestDraw();
}
// What a key press means when nothing is held: the hovered group (or the selection it is part of), else
// the selection, else the focused group.
function targetGroups() {
  const pz = Game.pz;
  let groups = [];
  if (Input.hover != null && pz.groups.has(Input.hover) && !Input.touchMode) groups = Input.sel.has(Input.hover) ? selGroups() : [pz.groups.get(Input.hover)];
  else if (Input.sel.size) groups = selGroups();
  else if (Input.focus != null) { const id = pz.resolveId(Input.focus); if (id != null) groups = [pz.groups.get(id)]; }
  return groups.filter(g => g && !g.locked && !g.tray);
}
// Turn by keyboard: what is held, else the groups the key press means.
function turnKey(dir) {
  const pz = Game.pz;
  if (!pz) return;
  if (Input.held) { turnHeld(dir); return; }
  const groups = targetGroups();
  if (!groups.length) { UI.toast('Point at a piece, or click one, then turn it.'); return; }
  const pivot = S.rotPivot === 'pointer' && Input.lastPos && groups.length === 1 && Input.hover === groups[0].id ? s2w(Input.lastPos[0], Input.lastPos[1]) : null;
  turnGroups(groups, dir, pivot);
}

// While dragging within 28 px of a screen edge, pan towards that edge (faster the closer the pointer is)
// and keep the held pieces under the pointer. Called every frame by the renderer.
Input.autoPanTick = () => {
  const H = Input.held;
  Input.autoPanActive = false;
  if (!H || !H.screen) return;
  const [x, y] = H.screen, e = 28, max = 16;
  if (S.kids || Trays.at(x, y)) return;
  let dx = 0, dy = 0;
  if (x < e) dx = (e - x) / e * max; else if (x > R.w - e) dx = -(x - (R.w - e)) / e * max;
  if (y < e) dy = (e - y) / e * max; else if (y > R.h - e) dy = -(y - (R.h - e)) / e * max;
  if (!dx && !dy) return;
  R.cam.ox += dx; R.cam.oy += dy; R.cacheOK = false;
  Input.autoPanActive = true;
  const [wx, wy] = s2w(x, y);
  const ddx = wx - H.last[0], ddy = wy - H.last[1];
  H.last = [wx, wy];
  for (const g of H.groups) Game.pz.move(g, ddx, ddy);
};

// Wheel: turns a held piece when that is enabled (every 80 units = one step); otherwise zooms or pans,
// per the setting. Ctrl + wheel (also a trackpad pinch) always zooms. Line and page units become pixels.
function onWheel(e) {
  e.preventDefault();
  if (!Game.pz || UI.busy) return;
  const [x, y] = canvasPos(e);
  let dy = e.deltaY, dx = e.deltaX;
  if (e.deltaMode === 1) { dy *= 16; dx *= 16; } else if (e.deltaMode === 2) { dy *= R.h; dx *= R.w; }
  if (Input.held && S.rotWheel && Game.pz.p.rotation !== 'none' && !e.ctrlKey) {
    Input.wheelAcc += dy;
    while (Math.abs(Input.wheelAcc) >= 80) { const s = Math.sign(Input.wheelAcc); Input.wheelAcc -= s * 80; turnHeld(s); }
    return;
  }
  if (e.ctrlKey || S.wheel === 'zoom') zoomAt(x, y, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0016)));
  else panBy(-dx, -dy);
}

// Keyboard shortcuts, ignored while a dialog is open or a text field has focus. Ctrl / ⌘ + Z undoes;
// other modified keys are left to the browser. The two turn keys can be changed in Settings.
function onKey(e) {
  if (UI.anyDialog() || UI.busy) return;
  if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
  const pz = Game.pz;
  const k = e.code;
  if (UI.keyListen) return;
  if (Game.away) return;
  if (Game.pz) Game.userActed();
  // Kids mode has no shortcuts except help and putting a piece back.
  if (S.kids && !['KeyH', 'Escape'].includes(k)) return;
  if (S.kids && k === 'KeyH') { Kids.help(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'KeyZ') { e.preventDefault(); Tools.undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === 'Space') { if (!Input.space) { Input.space = true; setCursor('pan'); } e.preventDefault(); return; }
  if (k === S.keyCW) { turnKey(1); return; }
  if (k === S.keyCCW) { turnKey(-1); return; }
  if ((k === 'ArrowLeft' || k === 'ArrowRight') && S.rotArrows && pz && (Input.held || Input.hover != null)) { e.preventDefault(); turnKey(k === 'ArrowRight' ? 1 : -1); return; }
  if (k.startsWith('Arrow')) { e.preventDefault(); const d = 60; panBy(k === 'ArrowLeft' ? d : k === 'ArrowRight' ? -d : 0, k === 'ArrowUp' ? d : k === 'ArrowDown' ? -d : 0); return; }
  switch (k) {
    case 'KeyH': Tools.hintStep(); break;
    case 'KeyP': UI.toggleBox(); break;
    case 'KeyG': UI.toggleGhost(); break;
    case 'KeyB': UI.toggleEdges(); break;
    case 'KeyT': Tools.arrange('spread'); break;
    case 'KeyY': Trays.toggle(); break;
    case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5': case 'Digit6': Trays.key(Number(k.slice(5))); break;
    case 'KeyF': e.shiftKey ? fitFrame(true) : fitAll(true); break;
    case 'KeyZ': UI.toggleZen(); break;
    case 'KeyN': UI.openNew(); break;
    case 'KeyO': UI.openSessions(); break;
    case 'KeyM': Music.toggle(); break;
    case 'Equal': case 'NumpadAdd': zoomAt(R.w / 2, R.h / 2, 1.25); break;
    case 'Minus': case 'NumpadSubtract': zoomAt(R.w / 2, R.h / 2, 0.8); break;
    case 'Digit0': fitAll(true); break;
    case 'Escape':
      if (Input.held) { const H = Input.held; Tools.undo(true); Input.held = null; Input.preview = null; R.cacheOK = false; void H; }
      Input.sel.clear(); Tools.clearHint(); UI.closePops(); setCursorForHover(); UI.updateRotPad(); requestDraw();
      break;
    case 'Slash': if (e.shiftKey) UI.openHelp(); break;
    default: return;
  }
}
