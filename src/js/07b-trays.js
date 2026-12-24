// 07b-trays.js: trays beside the table, for pieces the player wants to put aside.
//
// People who do cardboard jigsaws sort into boxes and bowls: the border first, then sky, roof, that one
// odd green. Sort (07-tools.js) lays pieces out once, by rules; a tray is the player's own pile. It keeps
// what is put into it, off the table, until it is wanted. The panel can stay closed: keys 1 to 6 and the
// toolbar button take pieces either way. What lies in which tray belongs to the puzzle and is saved with
// it (04-engine.js: Puzzle.setTray, serialize).
/* ───────────────────────── trays ───────────────────────── */

// active = the tray whose pieces are showing; press = a pointer that went down on a piece in the panel and
// may become a drag; lifted = that happened, so the click that follows is not a tap; hint = the piece the
// hint is pointing at while it lies in a tray; thumbs = drawn pieces by group id; sig = what is showing.
const Trays = {
  active: 1, press: null, lifted: false, hint: null, thumbs: new Map(), sig: '', io: null,
  // Showing right now? (Never in Kids mode, with the controls hidden, or once the puzzle is solved.)
  get shown() { return !!S.traysOpen && !S.kids && !!Game.pz && !Game.pz.complete && !document.body.classList.contains('zen'); },
  // A strip along the bottom on narrow screens, a column at the right on wide ones.
  get strip() { return matchMedia('(max-width: 640px)').matches; },
  list() { return Game.pz ? Game.pz.trayList : []; },
  tray(id) { return this.list().find(t => t.id === id); },
  // Screen space the panel takes from the table, for fitting the view.
  insets() {
    const p = $('#trays');
    if (!this.shown || !p) return { right: 0, bottom: 0 };
    return this.strip ? { right: 0, bottom: p.offsetHeight + 8 } : { right: p.offsetWidth + 4, bottom: 0 };
  },

  init() {
    const list = $('#trayList');
    $('#tTrays').addEventListener('click', () => this.toggle());
    $('#trayClose').addEventListener('click', () => this.toggle(false));
    $('#trayAdd').addEventListener('click', () => { const t = this.add(); if (t) { this.active = t.id; this.sync(true); Game.changed(0); } });
    $('#trayMenu').addEventListener('click', e => UI.openPop('trayPop', e.currentTarget));
    $('#trayName').addEventListener('click', () => this.rename());
    for (const b of $$('#trayPop [data-tray-act]')) b.addEventListener('click', () => { UI.closePops(); this.act(b.dataset.trayAct); });
    // A press on the panel while a piece is held by click-to-pick-up puts the piece into that tray.
    $('#trays').addEventListener('pointerdown', e => {
      if (!Input.held || !Input.held.sticky || e.target.closest('#trayClose, #trayMenu')) return;
      e.preventDefault(); e.stopPropagation();
      const tab = e.target.closest('[data-tray]');
      this.lifted = true;
      dropHeld(tab ? Number(tab.dataset.tray) : this.active);
    }, true);
    ownDrag(list);
    // Drag a piece out. Across the panel lifts it; along the panel scrolls (touch-action in styles.css).
    list.addEventListener('pointerdown', e => {
      const n = e.target.closest('.tp');
      if (!n || e.button || Input.held) return;
      this.lifted = false;
      this.press = { id: e.pointerId, gid: Number(n.dataset.gid), x: e.clientX, y: e.clientY, node: n, slop: e.pointerType === 'touch' ? 8 : 5 };
    });
    // (On the window, not the list: a quick flick is outside the panel by the very next event.)
    window.addEventListener('pointermove', e => {
      const p = this.press;
      if (!p || p.id !== e.pointerId) return;
      const dx = Math.abs(e.clientX - p.x), dy = Math.abs(e.clientY - p.y);
      if (Math.hypot(dx, dy) <= p.slop) return;
      // A finger moving along the panel is scrolling it, and the browser takes over from here.
      if (e.pointerType === 'touch' && (this.strip ? dx > dy : dy > dx)) { this.press = null; return; }
      this.lift(e);
    }, true);
    // (The click that may follow a drag comes at once; after that, clicks count again.)
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => { this.press = null; if (this.lifted) setTimeout(() => { this.lifted = false; }, 60); }, true);
    // A tap, a click or Enter puts the piece on the table without any dragging.
    list.addEventListener('click', e => {
      const n = e.target.closest('.tp');
      if (!n || this.lifted) { this.lifted = false; return; }
      const g = Game.pz && Game.pz.groups.get(Number(n.dataset.gid));
      if (g) this.putOut(g);
    });
    this.io = new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting) this.paint(en.target); }, { root: list, rootMargin: '200px' });
    window.addEventListener('resize', () => this.layout());
  },
  // Open or close the panel (the choice is remembered as a setting).
  toggle(force) {
    const on = force ?? !S.traysOpen;
    if (on === !!S.traysOpen) return;
    setSetting('traysOpen', on);
    if (Game.pz) fitAll(true);
  },
  // Show or hide the panel to match the setting and the puzzle.
  layout() {
    const on = this.shown;
    $('#trays').hidden = !on;
    document.body.classList.toggle('trays-open', on);
    $('#tTrays').setAttribute('aria-pressed', String(!!S.traysOpen));
    if (on) this.sync();
  },
  // Forget everything about the previous puzzle.
  reset() { this.active = 1; this.press = null; this.hint = null; this.thumbs.clear(); this.sig = ''; },

  // Bring the panel and the toolbar badge up to date. Cheap when nothing changed.
  sync(force) {
    const pz = Game.pz;
    if (!pz) return;
    const by = new Map(this.list().map(t => [t.id, []]));
    let total = 0;
    for (const g of pz.groups.values()) if (g.tray && by.has(g.tray)) { by.get(g.tray).push(g); total += g.pieces.length; }
    const b = $('#tTrays');
    let pip = $('.pip', b);
    if (!total) pip && pip.remove(); else { if (!pip) { pip = el('span', { class: 'pip' }); b.append(pip); } pip.textContent = String(total); }
    b.setAttribute('aria-label', total ? `Trays (Y), ${total} piece${total === 1 ? '' : 's'} put aside` : 'Trays (Y)');
    if (!this.shown) return;
    if (!this.tray(this.active)) this.active = this.list()[0].id;
    const now = by.get(this.active).sort((x, y) => x.trayAt - y.trayAt);
    const sig = this.active + '|' + this.list().map(t => t.id + t.name + by.get(t.id).length).join() + '|' + now.map(g => g.id + '.' + g.ver).join() + '|' + this.hint;
    if (sig === this.sig && !force) return;
    this.sig = sig;
    const tabs = $('#trayTabs');
    tabs.replaceChildren(...this.list().map(t => {
      const n = by.get(t.id).reduce((a, g) => a + g.pieces.length, 0);
      const tab = el('button', { type: 'button', class: 'tt', role: 'tab', 'data-tray': t.id, 'aria-selected': String(t.id === this.active), 'aria-controls': 'trayList', 'aria-label': `${t.name}, ${n} piece${n === 1 ? '' : 's'}`, title: `${t.name} · key ${t.id}`, style: { '--tray': '' } }, el('i'), el('span', { class: 'mono', text: String(n) }));
      tab.style.setProperty('--tray', TRAY_COLORS[t.id - 1]);
      tab.addEventListener('click', () => { if (this.lifted) { this.lifted = false; return; } this.active = t.id; this.sync(); });
      return tab;
    }));
    $('#trays').style.setProperty('--tray', TRAY_COLORS[this.active - 1]);
    $('#trayAdd').hidden = this.list().length >= TRAY_COLORS.length;
    $('#trayName').textContent = this.tray(this.active).name;
    // The pieces: one button each, painted once it is near the visible part of the list.
    const list = $('#trayList'), top = list.scrollTop, left = list.scrollLeft;
    this.io.disconnect();
    list.replaceChildren(...now.map(g => {
      const old = this.thumbs.get(g.id), n = g.pieces.length;
      const node = el('button', { type: 'button', class: 'tp' + (this.hint === g.id ? ' hinted' : ''), 'data-gid': g.id, 'aria-label': (n === 1 ? 'Piece' : `${n} joined pieces`) + ': put on the table' });
      if (old && old.ver === g.ver) { node.append(old.cv); node.dataset.done = '1'; }
      return node;
    }));
    for (const node of list.children) if (!node.dataset.done) this.io.observe(node);
    if (!now.length) list.append(el('p', { class: 'tray-empty', text: Input.touchMode || matchMedia('(pointer: coarse)').matches ? 'Drag pieces here to put them aside.' : `Drag pieces here, or point at a piece and press ${this.active}.` }));
    list.scrollTop = top; list.scrollLeft = left;
  },
  // Draw a group into its button: as it lies (its rotation), all single pieces at the same scale.
  paint(node) {
    const pz = Game.pz, g = pz && pz.groups.get(Number(node.dataset.gid));
    if (!g || node.dataset.done || !R.sprites) return;
    node.dataset.done = '1';
    this.io.unobserve(node);
    const px = 128, cv = makeCanvas(px, px), c = cv.getContext('2d'), b = pz.worldBox(g);
    const k = (px * 0.96) / Math.max(b[2] - b[0], b[3] - b[1], pz.slot * 0.9), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    c.imageSmoothingQuality = 'high';
    c.setTransform(k * g.c, k * g.s, -k * g.s, k * g.c, k * (g.x - cx) + px / 2, k * (g.y - cy) + px / 2);
    for (const pid of g.pieces) { const sp = R.sprites[pid]; c.drawImage(sp.c, sp.x, sp.y); }
    node.replaceChildren(cv);
    this.thumbs.set(g.id, { ver: g.ver, cv });
  },

  // Which tray lies under a screen point? A tab, else the open panel (the tray showing), else the toolbar
  // button (so a closed panel still takes pieces). 0 = none.
  at(x, y) {
    if (S.kids || !Game.pz || document.body.classList.contains('zen')) return 0;
    const inside = (n, pad = 0) => { if (!n || n.hidden) return false; const r = n.getBoundingClientRect(); return r.width > 0 && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad; };
    if (this.shown) {
      for (const t of $$('#trayTabs [data-tray]')) if (inside(t, 2)) return Number(t.dataset.tray);
      if (inside($('#trays'))) return this.active;
    }
    return inside($('#tTrays')) ? (this.tray(this.active) ? this.active : this.list()[0].id) : 0;
  },
  // Light up the tray a held piece would drop into.
  hover(id) {
    if (id === this.over) return;
    this.over = id;
    for (const t of $$('#trayTabs [data-tray]')) t.classList.toggle('over', Number(t.dataset.tray) === id);
    $('#trays').classList.toggle('over', id === this.active && this.shown);
    $('#tTrays').classList.toggle('over', !!id && !this.shown);
  },
  // Put groups into tray id as one undoable step.
  put(groups, id, undo = true) {
    const pz = Game.pz;
    groups = groups.filter(g => g && !g.locked && g.tray !== id);
    if (!groups.length || !this.tray(id)) return 0;
    if (undo) Tools.pushUndo(groups);
    for (const g of groups) { pz.setTray(g, id); Input.sel.delete(g.id); if (Input.hover === g.id) Input.hover = null; if (Input.focus === g.id) Input.focus = null; }
    Tools.clearHint();
    R.cacheOK = false;
    UI.updateRotPad(); setCursorForHover();
    Game.changed(0);
    requestDraw();
    return groups.length;
  },
  // Keys 1 to 6: put away what is held, pointed at or selected (the tray is added if it does not exist).
  key(id) {
    const pz = Game.pz;
    if (!pz || pz.complete) return;
    if (!this.tray(id)) this.add(id);
    if (Input.held) { dropHeld(id); this.told(id); return; }
    const groups = targetGroups();
    if (!groups.length) { UI.toast(`Point at a piece and press ${id} to put it in ${this.tray(id).name}.`); return; }
    this.put(groups, id); this.told(id);
  },
  // With the panel closed, say once where the piece went.
  told(id) { if (!this.shown && !this.saidSo) { this.saidSo = true; UI.toast(`Put in ${this.tray(id).name}. Press Y, or the tray button, to see your trays.`, 5000); } },
  // Add a tray (the lowest free number unless one is asked for). At most six.
  add(id) {
    const list = this.list(), free = [1, 2, 3, 4, 5, 6].find(n => !this.tray(n));
    id = id || free;
    if (!id || this.tray(id) || list.length >= TRAY_COLORS.length) return null;
    const t = { id, name: 'Tray ' + id };
    list.push(t); list.sort((a, b) => a.id - b.id);
    return t;
  },
  // Rename the tray that is showing, in place.
  rename() {
    const t = this.tray(this.active), btn = $('#trayName');
    if (!t) return;
    const inp = el('input', { class: 'rename', value: t.name, maxlength: '24', 'aria-label': 'Tray name' });
    btn.hidden = true; btn.after(inp); inp.focus(); inp.select();
    let over = false;
    const end = keep => { if (over) return; over = true; const v = inp.value.trim(); inp.remove(); btn.hidden = false; if (keep && v && v !== t.name) { t.name = v; Game.changed(0); } this.sync(true); };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); });
    inp.addEventListener('blur', () => end(true));
  },

  // Start dragging a piece out of the panel: it goes on the table under the pointer and is held, and from
  // there on the table's own input code (06-input.js) moves and drops it.
  lift(e) {
    const p = this.press, pz = Game.pz, g = pz && pz.groups.get(p.gid);
    this.press = null;
    if (!g || !g.tray) return;
    this.lifted = true;
    const [x, y] = canvasPos(e), [wx, wy] = s2w(x, y);
    Tools.pushUndo([g]);
    Tools.clearHint();
    pz.setTray(g, 0);
    pz.placeAt(g, wx, wy);
    try { R.cv.setPointerCapture(e.pointerId); } catch { /* ok */ }
    Input.pointers.set(e.pointerId, { id: e.pointerId, x, y, sx: x, sy: y, t: performance.now(), type: e.pointerType, button: 0, moved: true, mode: 'drag' });
    if (e.pointerType === 'touch') Input.touchMode = true;
    Input.sel.clear();
    Input.held = { groups: [g], last: [wx, wy], sticky: false, pointerId: e.pointerId };
    Input.focus = g.id;
    Game.userActed();
    p.node.classList.add('gone');
    setCursor('grabbing');
    R.cacheOK = false;
    moveHeldTo(x, y);
    UI.updateRotPad();
    requestDraw();
  },
  // Put one group on the table without dragging: in the free place nearest the middle of the view.
  putOut(g, quiet) {
    const pz = Game.pz;
    if (!g || !g.tray) return;
    if (!quiet) Tools.pushUndo([g]);
    pz.setTray(g, 0);
    const at = this.freeSpot(g);
    pz.placeAt(g, at[0], at[1]);
    Input.focus = g.id;
    R.flash.push({ gid: g.id, t0: performance.now() });
    R.cacheOK = false;
    const b = pz.worldBox(g);
    ensureVisible(b, true);
    Game.userActed();
    UI.updateRotPad();
    Game.changed(0);
    requestDraw();
  },
  freeSpot(g) {
    const pz = Game.pz, S0 = pz.slot * 0.5, ins = viewInsets(), taken = pz.obstacles(new Set([g.id]));
    const [x0, y0] = s2w(ins.left, ins.top), [x1, y1] = s2w(R.w - ins.right, R.h - ins.bottom), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const b = pz.worldBox(g), hw = (b[2] - b[0]) / 2, hh = (b[3] - b[1]) / 2;
    let best = null;
    const nx = Math.min(60, Math.floor((x1 - x0) / S0)), ny = Math.min(60, Math.floor((y1 - y0) / S0));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const x = x0 + (i / Math.max(1, nx)) * (x1 - x0), y = y0 + (j / Math.max(1, ny)) * (y1 - y0);
      if (x - hw < x0 || x + hw > x1 || y - hh < y0 || y + hh > y1) continue;
      const d = Math.hypot(x - mx, y - my);
      if (best && d >= best.d) continue;
      if (taken.some(t => x + hw > t[0] && x - hw < t[2] && y + hh > t[1] && y - hh < t[3])) continue;
      best = { d, at: [x, y] };
    }
    return best ? best.at : pz.freeSlots(1)[0] || [mx, my];
  },

  // The panel's menu: fill the tray, sort everything by colour, empty it, remove it.
  act(what) {
    const pz = Game.pz, id = this.active, piece = g => pz.pieces[g.pieces[0]];
    if (!pz || Tools.finishing) return;
    if (what === 'border' || what === 'all') {
      const n = this.put(pz.singles().filter(g => what === 'all' || piece(g).border), id);
      UI.toast(n ? `Put ${n} piece${n === 1 ? '' : 's'} in ${this.tray(id).name}.` : what === 'all' ? 'There are no loose pieces on the table.' : 'There are no loose border pieces on the table.');
    } else if (what === 'color') this.byColour();
    else if (what === 'empty') {
      const groups = pz.inTray(id);
      if (!groups.length) { UI.toast('This tray is already empty.'); return; }
      Tools.pushUndo(groups);
      const slots = pz.freeSlots(groups.length);
      groups.forEach((g, i) => { pz.setTray(g, 0); if (slots[i]) pz.placeAt(g, slots[i][0], slots[i][1]); });
      R.cacheOK = false;
      fitAll(true);
      Game.changed(0);
      UI.toast(`Put ${groups.length} piece${groups.length === 1 ? '' : 's'} back on the table.`);
    } else if (what === 'remove') {
      if (this.list().length < 2) { UI.toast('Keep at least one tray.'); return; }
      if (pz.inTray(id).length) this.act('empty');
      pz.trayList = pz.trayList.filter(t => t.id !== id);
      this.active = pz.trayList[0].id;
      this.sync(true); Game.changed(0);
    }
  },
  // Loose pieces into trays by main colour: the biggest colours get a tray each, the rest share the last
  // one. Trays that already hold something are left alone.
  byColour() {
    const pz = Game.pz, by = new Map(), loose = pz.singles();
    if (!loose.length) { UI.toast('There are no loose pieces on the table.'); return; }
    for (const g of loose) { const b = pz.pieces[g.pieces[0]].bucket; if (!by.has(b)) by.set(b, []); by.get(b).push(g); }
    const free = [1, 2, 3, 4, 5, 6].filter(n => !this.tray(n) || !pz.inTray(n).length);
    if (!free.length) { UI.toast('Every tray is in use. Empty one first.'); return; }
    let piles = [...by.entries()].map(([name, groups]) => ({ name, groups })).sort((a, b) => b.groups.length - a.groups.length);
    if (piles.length > free.length) { const rest = piles.slice(free.length - 1); piles = [...piles.slice(0, free.length - 1), { name: rest.length > 2 ? 'Other colours' : rest.map(p => p.name).join(' and '), groups: rest.flatMap(p => p.groups) }]; }
    Tools.pushUndo(loose);
    piles.forEach((p, i) => {
      if (!this.tray(free[i])) this.add(free[i]);
      this.tray(free[i]).name = p.name;
      p.groups.sort((x, y) => pz.pieces[x.pieces[0]].hsl[2] - pz.pieces[y.pieces[0]].hsl[2]);
      this.put(p.groups, free[i], false);
    });
    this.active = free[0];
    this.sync(true);
    UI.toast(`Sorted ${loose.length} pieces into ${piles.length} tray${piles.length === 1 ? '' : 's'}.`);
  },
};
