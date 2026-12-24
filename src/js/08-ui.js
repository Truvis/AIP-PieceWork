// 08-ui.js — the interface around the table: icons, toasts, the progress panel, popover menus, the music
// menu, the box-top panel, the Saved puzzles, Settings and Help dialogs, and applying settings.
/* ───────────────────────── interface ───────────────────────── */

// Toolbar and menu icons as SVG path data (24 × 24 view box, drawn with strokes), made for this game.
const ICONS = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  hint: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.2 1.1 2V16h5v-.2c0-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/>',
  picture: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.6"/>',
  ghost: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  edges: '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><rect x="8.5" y="8.5" width="7" height="7" rx="1" stroke-dasharray="2 2"/>',
  sort: '<path d="M4 6h9M4 12h6M4 18h3"/><path d="M17 4v16m0 0-3-3m3 3 3-3"/>',
  finish: '<path d="M5 5l7 7-7 7M12 5l7 7-7 7"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  fit: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  zen: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
  full: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  ccw: '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/>',
  cw: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  stack: '<path d="M12 3 2 8l10 5 10-5-10-5z"/><path d="M2 13l10 5 10-5"/><path d="M2 18l10 5 10-5" opacity=".5"/>',
  restart: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M10 9.5l5 2.5-5 2.5z"/>',
  download: '<path d="M12 4v11m0 0-4-4m4 4 4-4M4 20h16"/>',
  upload: '<path d="M12 16V5m0 0-4 4m4-4 4 4M4 20h16"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  mystery: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9.8 9.6a2.3 2.3 0 0 1 4.5.7c0 1.6-2.2 1.9-2.2 3.2M12.1 16.4h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9.2a2.9 2.9 0 0 1 5.6 1c0 2-2.8 2.4-2.8 4M12 17.5h.01"/>',
  spread: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.3-1.8-.3-.8.2-1.7 1.1-1.7H17a4 4 0 0 0 4-4c0-5.5-4-10.5-9-10.5z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  piece: '<path d="M5 5h4.2a2.3 2.3 0 1 1 4.6 0H18v4.2a2.3 2.3 0 1 0 0 4.6V19h-4.2a2.3 2.3 0 1 1-4.6 0H5v-4.2a2.3 2.3 0 1 0 0-4.6z"/>',
  check: '<path d="M4 12.5 9.5 18 20 6"/>',
  dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/>',
  scissors: '<circle cx="6" cy="7" r="2.6"/><circle cx="6" cy="17" r="2.6"/><path d="M8.2 8.4 20 17M8.2 15.6 20 7"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.4-4.4"/>',
  sparkle: '<path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z"/><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  tray: '<path d="M3 9l2 9.5a1.5 1.5 0 0 0 1.5 1.2h11a1.5 1.5 0 0 0 1.5-1.2L21 9z"/><path d="M2 9h20M9 13.5h6"/><path d="M12 2v4m0 0-2-2m2 2 2-2"/>',
  dots: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  day: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.8" fill="currentColor"/>',
  next: '<path d="M4 12h15m0 0-6-6m6 6-6 6"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14.2a4.6 4.6 0 0 0 8 0M9 9.5h.01M15 9.5h.01"/>',
  pictures: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  star: '<path fill="currentColor" d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  soundOff: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  cup: '<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3v2.5M12 3v2.5"/>',
  shuffle: '<path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.3 4-2.9M13.5 9.9c1-1.6 2.2-2.9 4-2.9H21"/><path d="M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>',
  musicOff: '<path d="M9 18V9M9 6V6l11-2v8"/><circle cx="6.5" cy="18" r="2.5"/><path d="M3 3l18 18"/>',
};
// An icon as an SVG string. Only ever filled with the constant path data above, never with user text.
const icon = (name, size) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${size ? ` width="${size}" height="${size}"` : ''}>${ICONS[name] || ''}</svg>`;
// Insert the icon named by data-icon into each element that has one (once per element).
function paintIcons(root = document) { for (const n of $$('[data-icon]', root)) if (!n.dataset.painted) { n.insertAdjacentHTML('afterbegin', icon(n.dataset.icon)); n.dataset.painted = '1'; } }

// localStorage key set once the first-visit question has been answered.
const HELLO_KEY = 'piecework:hello';

// The interface controller. busy = the full-screen progress card is up; edgesOnly = the border filter is
// on; keyListen = waiting for a key to assign in Settings; lastGhost = frame-picture strength to restore.
const UI = {
  busy: false, edgesOnly: false, keyListen: null, lastGhost: 0.35, sessView: 'all',
  // Is any dialog open? (Keyboard shortcuts pause while one is.)
  anyDialog() { return !!$('dialog[open]'); },
  // A short message at the bottom of the screen, optionally with one action button (then it stays longer).
  // At most three are shown at once; the oldest goes first.
  // (In Kids mode nothing is said in words, unless there is something to press.)
  toast(msg, ms = 3200, action) {
    if (S.kids && !action) return;
    const box = $('#toasts');
    const t = el('div', { class: 'toast' }, el('span', { text: msg }));
    if (action) t.append(el('button', { text: action.label, onclick: () => { action.run(); t.remove(); } }));
    box.append(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => t.remove(), action ? Math.max(ms, 9000) : ms);
  },
  // The full-screen progress card shown while a puzzle is being cut (busyProgress takes 0–1).
  showBusy(title, note) { this.busy = true; $('#busy').hidden = false; $('#busyTitle').textContent = title; $('#busyNote').textContent = note || ''; this.busyProgress(0); },
  busyProgress(f) { $('#busyBar').style.width = Math.round(clamp(f, 0, 1) * 100) + '%'; $('#busyCard').setAttribute('aria-valuenow', String(Math.round(f * 100))); },
  hideBusy() { this.busy = false; $('#busy').hidden = true; },

  // Top-left panel: puzzle name, pieces placed, percentage, progress bar and timer.
  updateHud() {
    const pz = Game.pz;
    if (!pz) return;
    const pr = pz.progress();
    $('#hudName').textContent = Game.rec ? Game.rec.name : 'Puzzle';
    $('#hudStats').textContent = `${fmtInt(pr.placed)} / ${fmtInt(pz.N)} · ${Math.floor(pr.frac * 100)}%`;
    $('#hudBar').style.width = (pr.frac * 100).toFixed(1) + '%';
    $('#hudTimer').hidden = !S.showTimer;
    this.updateTimer();
  },
  // Refresh the timer text (once a second, from Game.tick).
  updateTimer() { if (S.showTimer) $('#hudTimer').textContent = fmtTime(Game.elapsed()); },
  // Undo is enabled only when there is something to undo.
  updateUndo() { const b = $('#tUndo'); if (b) b.disabled = !Tools.undoStack.length; },
  // The small number on the Hint button showing the current hint step.
  updateHintPip(level) {
    const b = $('#tHint');
    let pip = $('.pip', b);
    if (!level) { pip && pip.remove(); return; }
    if (!pip) { pip = el('span', { class: 'pip' }); b.append(pip); }
    pip.textContent = String(level);
  },
  // Disable the helper buttons while auto-finish runs.
  setFinishing(on) { for (const id of ['tHint', 'tSort', 'tFinish', 'tUndo']) $('#' + id).disabled = on; if (!on) this.updateUndo(); },
  // Turn buttons for touch screens: shown when touching, enabled in Settings, in a puzzle with rotation,
  // while something is held, focused or selected.
  updateRotPad() {
    const pz = Game.pz;
    const show = Input.touchMode && S.rotButtons && pz && pz.p.rotation !== 'none' && (Input.held || Input.focus != null || Input.sel.size);
    $('#rotPad').hidden = !show;
  },

  /* popovers */
  // Open a popover menu above its button (below it when there is no room), or close it if already open.
  openPop(id, anchor) {
    const pop = $('#' + id), was = !pop.hidden;
    this.closePops();
    if (was) return;
    pop.hidden = false;
    const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let x = r.left + r.width / 2 - pw / 2, y = r.top - ph - 8;
    if (y < 8) y = r.bottom + 8;
    x = clamp(x, 8, window.innerWidth - pw - 8);
    pop.style.left = x + 'px'; pop.style.top = Math.max(8, y) + 'px';
    const first = $('button', pop); first && first.focus({ preventScroll: true });
    this.popAnchor = anchor;
  },
  // Close every popover.
  closePops() { for (const p of $$('.pop')) p.hidden = true; },

  // Build the music menu from MUSIC_STYLES (with group headings) and wire up its controls.
  initMusic() {
    const list = $('#musicList');
    let group = '';
    for (const [id, name, note, g] of MUSIC_STYLES) {
      if (id === 'own') continue;
      if (g && g !== group) { group = g; list.append(el('div', { class: 'mgroup', role: 'presentation', text: g })); }
      const b = el('button', { class: 'mi', role: 'menuitemradio', 'aria-checked': 'false', 'data-music': id }, el('span', { class: 'ck' }), el('span', {}, name, el('small', { text: note })));
      b.querySelector('.ck').innerHTML = icon('check');
      b.addEventListener('click', () => Music.set(id));
      list.append(b);
    }
    const own = el('button', { class: 'mi', role: 'menuitemradio', 'aria-checked': 'false', 'data-music': 'own' }, el('span', { class: 'ck' }), el('span', {}, 'Your own music', el('small', { id: 'musicOwnName', text: '' })));
    own.querySelector('.ck').innerHTML = icon('check');
    own.addEventListener('click', () => { if (!S.musicOwnName && !Music.ownBlob) Music.pickFile(); else Music.set('own'); });
    list.append(own);
    $('#musicBtn').addEventListener('click', e => this.openPop('musicPop', e.currentTarget));
    $('#musicPick').addEventListener('click', () => Music.pickFile());
    $('#musicFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) Music.useFile(f); });
    const vol = $('#musicVol');
    vol.addEventListener('input', () => Music.setVolume(Number(vol.value)));
    Music.state = S.music === 'off' ? 'off' : 'waiting';
    this.updateMusic();
  },
  // Show the music state everywhere: the button, the menu's checked item and its little equaliser, the
  // name of the player's own file, and both volume sliders.
  updateMusic() {
    const on = S.music !== 'off', playing = Music.state === 'playing';
    const btn = $('#musicBtn');
    if (btn) {
      btn.setAttribute('aria-pressed', String(on));
      btn.title = on ? `Music: ${musicLabel(S.music)}${playing ? '' : ' (starts when you click or tap)'} · M` : 'Music · M';
    }
    for (const b of $$('[data-music]')) {
      const sel = b.dataset.music === S.music;
      if (b.getAttribute('role') === 'menuitemradio') {
        b.setAttribute('aria-checked', String(sel));
        const eq = $('.eq', b);
        if (sel && on && playing && !eq) b.append(el('span', { class: 'eq', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')));
        else if (!(sel && on && playing) && eq) eq.remove();
      } else b.setAttribute('aria-pressed', String(sel));
    }
    const nm = $('#musicOwnName');
    if (nm) nm.textContent = S.musicOwnName ? S.musicOwnName : 'Choose a file first';
    const vol = $('#musicVol');
    if (vol && document.activeElement !== vol) vol.value = String(S.musicVolume);
    const out = $('#musicVolOut');
    if (out) out.textContent = Math.round(S.musicVolume * 100) + '%';
    const sv = $('#set-musicVolume');
    if (sv && document.activeElement !== sv) { sv.value = String(S.musicVolume); const o = sv.closest('.it') && $('output', sv.closest('.it')); if (o) o.textContent = Math.round(S.musicVolume * 100) + '%'; }
    const sf = $('#setMusicFile');
    if (sf) sf.textContent = S.musicOwnName ? `Change file (${S.musicOwnName})` : 'Choose a music file…';
  },

  // Show or hide the box-top panel (the whole picture in a small floating window, P).
  toggleBox(force) {
    const box = $('#boxtop'), on = force ?? box.hidden;
    box.hidden = !on;
    $('#tBox').setAttribute('aria-pressed', String(on));
    if (on) this.drawBox();
  },
  // Draw the picture into the box-top panel at its current width.
  drawBox() {
    const box = $('#boxtop'), secret = isSecret(Game.rec);
    $('#boxCanvas').hidden = secret; $('#boxSecret').hidden = !secret;
    if (secret) {
      // (Nothing of the picture is drawn and then covered: the canvas is empty.)
      $('#boxCanvas').width = $('#boxCanvas').height = 1;
      const f = pictureFacts(Game.rec.source), n = Game.rec.clues || 0;
      $('#secretText').textContent = n === 0 ? 'The picture is a secret until the last piece is in.' : n === 1 ? `Clue: it comes from “${f.kind}”.` : `It comes from “${f.kind}” and is called “${f.name}”.`;
      $('#secretClue').hidden = n > 1;
      $('#secretClueText').textContent = n ? 'Tell me its title' : 'Give me a clue';
    }
    if (box.hidden || secret || !R.ghost) return;
    const c = $('#boxCanvas'), w = Math.round(box.clientWidth * (window.devicePixelRatio || 1));
    c.width = w; c.height = Math.round((w * R.ghost.height) / R.ghost.width);
    c.getContext('2d').drawImage(R.ghost, 0, 0, c.width, c.height);
  },
  // Picture in the frame on or off (G), restoring the last strength used.
  toggleGhost() {
    if (isSecret(Game.rec)) { this.toast('This is a mystery puzzle: its picture is a secret until the last piece is in. The picture button (P) has a clue.', 6000); return; }
    if (!Game.pz || !Game.pz.p.frame) { this.toast('This puzzle has no frame on the table. The box-top picture (P) still works.'); return; }
    if (S.ghost > 0) { this.lastGhost = S.ghost; setSetting('ghost', 0); } else setSetting('ghost', this.lastGhost || 0.35);
  },
  // Border pieces only (B): hides loose inner pieces and brings border pieces to the front.
  toggleEdges() {
    this.edgesOnly = !this.edgesOnly;
    $('#tEdges').setAttribute('aria-pressed', String(this.edgesOnly));
    if (this.edgesOnly && Game.pz) { for (const g of Game.pz.singles()) if (Game.pz.pieces[g.pieces[0]].border) Game.pz.bringToTop(g); }
    this.toast(this.edgesOnly ? 'Showing border pieces only.' : 'Showing all pieces.', 1800);
    R.cacheOK = false; requestDraw();
  },
  // Hide or show the controls (Z).
  toggleZen() {
    const on = !document.body.classList.contains('zen');
    document.body.classList.toggle('zen', on);
    $('#zenOut').hidden = !on;
    Trays.layout();
    this.closePops();
  },
  // Full screen, where the browser allows it.
  async toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch { this.toast('Full screen is not available here. Hide the controls with Z instead.'); }
  },

  // Wire up every control once, at start-up.
  init() {
    paintIcons();
    $('#menuBtn').addEventListener('click', e => this.openPop('menuPop', e.currentTarget));
    $('#tHint').addEventListener('click', () => Tools.hintStep());
    $('#tBox').addEventListener('click', () => this.toggleBox());
    $('#tGhost').addEventListener('click', () => this.toggleGhost());
    $('#tEdges').addEventListener('click', () => this.toggleEdges());
    $('#tSort').addEventListener('click', e => this.openPop('sortPop', e.currentTarget));
    $('#tFinish').addEventListener('click', e => this.openPop('finishPop', e.currentTarget));
    $('#tUndo').addEventListener('click', () => Tools.undo());
    $('#tFit').addEventListener('click', () => fitAll(true));
    $('#tZen').addEventListener('click', () => this.toggleZen());
    $('#zenOut').addEventListener('click', () => this.toggleZen());
    $('#tFull').addEventListener('click', () => this.toggleFull());
    this.initMusic();
    Trays.init(); Kids.init();
    for (const b of $$('#dlgHello [data-hello]')) b.addEventListener('click', () => this.helloPick(b.dataset.hello));
    $('#dlgHello').addEventListener('close', () => { if (!Game.pz && !UI.busy && !UI.anyDialog() && !S.kids && !this.helloChose) Game.createDefault(); });
    $('#awayBack').addEventListener('click', () => Game.back());
    $('#doneNext').addEventListener('click', () => { $('#done').hidden = true; if (Game.solved) Game.mystery(); else Game.next(); });
    $('#secretClue').addEventListener('click', () => { const r = Game.rec; if (!isSecret(r)) return; r.clues = Math.min(2, (r.clues || 0) + 1); this.drawBox(); Game.changed(0); });
    $('#secretShow').addEventListener('click', async () => {
      const id = Game.rec && Game.rec.id;
      if (isSecret(Game.rec) && await this.confirm('Show the picture?', 'Then it is no mystery any more: this puzzle goes on as an ordinary one, with its picture and its name.', 'Show it') && Game.rec && Game.rec.id === id) Game.unveil();
    });
    $('#sessBackup').addEventListener('click', () => Game.backup());
    $('#rCW').addEventListener('click', () => { turnKey(1); });
    $('#rCCW').addEventListener('click', () => { turnKey(-1); });
    $('#boxClose').addEventListener('click', () => this.toggleBox(false));
    $('#doneHide').addEventListener('click', () => { $('#done').hidden = true; });
    $('#doneNew').addEventListener('click', () => { $('#done').hidden = true; this.openNew(); });
    $('#doneAgain').addEventListener('click', () => { $('#done').hidden = true; Game.recut(); });
    // Main menu actions.
    for (const b of $$('#menuPop [data-act]')) b.addEventListener('click', () => {
      this.closePops();
      const a = b.dataset.act;
      if (a === 'new') this.openNew(); else if (a === 'surprise') Game.next(); else if (a === 'mystery') Game.mystery(); else if (a === 'zen') this.toggleZen(); else if (a === 'kids') Kids.enter().then(() => Kids.pick());
      else if (a === 'sessions') this.openSessions(); else if (a === 'settings') this.openSettings();
      else if (a === 'help') this.openHelp(); else if (a === 'export') Game.exportRec(Game.rec);
      else if (a === 'restart') this.confirm('Reshuffle this puzzle?', 'Every piece goes back on the table in a new spread. The timer and hint count start again.', 'Reshuffle').then(ok => ok && Game.reshuffle());
    });
    // Sort menu, then the Finish menu (solving everything asks first).
    for (const b of $$('#sortPop [data-sort]')) b.addEventListener('click', () => { this.closePops(); Tools.arrange(b.dataset.sort); });
    for (const b of $$('#finishPop [data-fin]')) b.addEventListener('click', () => {
      this.closePops();
      const k = b.dataset.fin;
      if (k === 'all') this.confirm('Solve the whole puzzle?', 'Every remaining piece will be placed for you. The finish will be marked as assisted.', 'Solve it').then(ok => ok && Tools.finish('all'));
      else Tools.finish(k);
    });
    // Popovers close on any outside press or Escape; dialogs close on a backdrop click or a [data-close] button.
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.pop') && !e.target.closest('[aria-haspopup]')) this.closePops(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') this.closePops(); });
    for (const d of $$('dialog')) {
      d.addEventListener('click', e => { if (e.target === d) d.close(); });
      for (const c of $$('[data-close]', d)) c.addEventListener('click', () => d.close());
      d.addEventListener('close', () => { if (d.id === 'dlgNew') NewDlg.onClose(); requestDraw(); });
    }
    this.initBoxPanel();
    $('#cfNo').addEventListener('click', () => $('#dlgConfirm').close('no'));
    $('#cfYes').addEventListener('click', () => $('#dlgConfirm').close('yes'));
    $('#sessNew').addEventListener('click', () => { $('#dlgSessions').close(); this.openNew(); });
    $('#importIn').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) Game.importFile(f); });
    // Restore defaults keeps the music file's name and the last style.
    $('#setReset').addEventListener('click', () => this.confirm('Restore default settings?', 'Controls, table and sound settings go back to their defaults. Your saved puzzles are not touched.', 'Restore').then(ok => {
      if (!ok) return;
      const prev = S;
      S = { ...DEFAULT_SETTINGS, musicOwnName: prev.musicOwnName, musicLast: prev.musicLast };
      saveSettings(S);
      applyAllSettings(prev);
      this.buildSettings();
    }));
    this.updateUndo();
    NewDlg.init();
    // Paste an image, or drop an image file anywhere, to start a puzzle from it.
    window.addEventListener('paste', e => {
      const f = Array.from(e.clipboardData?.files || []).find(x => x.type.startsWith('image/'));
      if (!f) return;
      e.preventDefault();
      if (!$('#dlgNew').open) this.openNew();
      NewDlg.loadFile(f);
    });
    window.addEventListener('dragover', e => { if (Array.from(e.dataTransfer?.items || []).some(i => i.kind === 'file')) e.preventDefault(); });
    window.addEventListener('drop', e => {
      const f = Array.from(e.dataTransfer?.files || []).find(x => x.type.startsWith('image/'));
      if (!f) return;
      e.preventDefault();
      if (!$('#dlgNew').open) this.openNew();
      NewDlg.loadFile(f);
    });
  },
  // The box-top panel moves by its header and resizes by its corner grip.
  initBoxPanel() {
    const box = $('#boxtop'), head = $('#boxHead'), grip = $('#boxGrip');
    let drag = null;
    ownDrag(head); ownDrag(grip);
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      const r = box.getBoundingClientRect();
      drag = { kind: 'move', dx: e.clientX - r.left, dy: e.clientY - r.top };
      head.setPointerCapture(e.pointerId);
    });
    grip.addEventListener('pointerdown', e => { drag = { kind: 'size', x: e.clientX, w: box.offsetWidth }; grip.setPointerCapture(e.pointerId); e.stopPropagation(); });
    const move = e => {
      if (!drag) return;
      if (drag.kind === 'move') {
        const x = clamp(e.clientX - drag.dx, 0, window.innerWidth - box.offsetWidth), y = clamp(e.clientY - drag.dy, 0, window.innerHeight - 40);
        Object.assign(box.style, { left: x + 'px', top: y + 'px', bottom: 'auto', right: 'auto' });
      } else { box.style.width = clamp(drag.w + e.clientX - drag.x, 140, window.innerWidth - 24) + 'px'; this.drawBox(); }
    };
    head.addEventListener('pointermove', move); grip.addEventListener('pointermove', move);
    const end = () => { drag = null; };
    head.addEventListener('pointerup', end); grip.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end); grip.addEventListener('pointercancel', end);
  },
  // A yes/no dialog; resolves true for yes.
  async confirm(title, text, yes = 'Confirm') { return (await this.choose(title, text, yes, 'Cancel')) === 'yes'; },
  // A dialog with two real choices; resolves to 'yes', 'no', or '' when it is dismissed (Escape, backdrop).
  choose(title, text, yes, no) {
    const d = $('#dlgConfirm');
    $('#cfTitle').textContent = title; $('#cfText').textContent = text; $('#cfYes').textContent = yes; $('#cfNo').textContent = no;
    d.returnValue = '';
    d.showModal();
    return new Promise(res => d.addEventListener('close', () => res(d.returnValue), { once: true }));
  },
  // The first visit: one question, how to play, instead of a table full of pieces and a toolbar.
  hello() { this.helloChose = false; $('#helloSaved').hidden = !Store.list().length; $('#dlgHello').showModal(); },
  async helloPick(how) {
    this.helloChose = true;
    lsSet(HELLO_KEY, '1');
    $('#dlgHello').close();
    if (how === 'kids') { await Kids.enter(); await Kids.pick(); return; }
    if (how === 'choose') { this.openNew(); return; }
    if (how === 'saved') { this.openSessions(); return; }
    // Both answers also become the starting point of the New puzzle dialog.
    const easy = how === 'relaxed', prefs = easy ? { N: 48, rotation: 'none' } : { N: 150, rotation: 'quarter' };
    NewDlg.prefer(prefs);
    if (!easy) { await Game.createDefault(); return; }
    setSetting('ghost', 0.2);
    const photos = await PhotoLib.available(), it = Mix.next(varietyPool(photos, prefs.N));
    if (!(await Game.create(pictureOpts(it, { ...prefs, cut: 'classic', frame: true }), true))) await Game.createDefault();
  },
  // The finish card: time, moves, hints and pieces placed for you (any help marks it 'with help').
  showDone() {
    const s = Game.stats, pz = Game.pz;
    const m = Game.solved; // (a mystery that has just been solved)
    $('#doneTitle').textContent = (m ? 'Mystery solved' : 'Finished') + (s.assists ? ', with help' : '');
    $('#doneNextText').textContent = m ? 'Next mystery' : 'Next puzzle';
    $('#doneCredit').hidden = !(m && m.credit); $('#doneCredit').textContent = (m && m.credit) || '';
    $('#doneSub').textContent = `${m ? `It was “${m.name}”` : Game.rec.name} · ${fmtInt(pz.N)} pieces · ${CUTS.find(c => c.id === pz.p.cut)?.label || ''} cut`;
    const dl = $('#doneStats');
    dl.replaceChildren();
    const row = (k, v) => dl.append(el('dt', { text: k }), el('dd', { text: v }));
    row('Time', fmtTime(Game.elapsed()));
    row('Moves', fmtInt(s.moves));
    row('Hints', fmtInt(s.hints));
    row('Placed for you', fmtInt(s.assists));
    $('#done').hidden = false;
    $('#doneNext').focus({ preventScroll: true });
  },

  // Open the New puzzle dialog (08b-new.js).
  openNew() { this.closePops(); NewDlg.open(); },
  // Open Saved puzzles: show what is known at once, then refresh (synced records may arrive).
  async openSessions() {
    this.closePops();
    const d = $('#dlgSessions');
    if (!d.open) d.showModal();
    this.renderSessions(Store.list());
    const list = await Store.refresh();
    if (d.open) this.renderSessions(list);
  },
  // One row per saved puzzle: thumbnail, name, cut details, progress, time played and last played, with
  // Continue, Rename, Export and Delete. Deleting the open puzzle opens the next one (or a new default).
  renderSessions(list) {
    const box = $('#sessList');
    box.replaceChildren();
    const st = Store.describe();
    $('#storeLine').replaceChildren(el('i', { class: st.on ? 'on' : '' }), el('span', { text: st.text }));
    $('#sessBackup').disabled = !list.length;
    // All, In progress or Finished: offered once there is something to tell apart.
    const isDone = r => !!(r.stats && r.stats.completedAt), nd = list.filter(isDone).length, seg = $('#sessView');
    if (!nd || nd === list.length) this.sessView = 'all';
    seg.hidden = !nd || nd === list.length;
    seg.replaceChildren(...[['all', 'All', list.length], ['open', 'In progress', list.length - nd], ['done', 'Finished', nd]].map(([v, label, n]) => {
      const b = el('button', { type: 'button', 'aria-pressed': String(this.sessView === v), 'data-view': v, text: `${label} ${n}` });
      b.addEventListener('click', () => { this.sessView = v; this.renderSessions(Store.list()); });
      return b;
    }));
    if (this.sessView !== 'all') list = list.filter(r => isDone(r) === (this.sessView === 'done'));
    if (!list.length) { box.append(el('p', { class: 'empty', text: 'No saved puzzles yet. Every puzzle you start is saved here automatically.' })); return; }
    for (const rec of list) {
      const cur = Game.rec && Game.rec.id === rec.id;
      const th = el('div', { class: 'th' });
      if (isSecret(rec)) th.append(el('span', { class: 'q', 'aria-hidden': 'true', text: '?' }));
      else if (rec.thumb) th.append(el('img', { src: rec.thumb, alt: '' }));
      else if (rec.source && rec.source.kind === 'sample') th.append(sampleThumb(rec.source.id, rec.params.W / rec.params.H));
      else if (rec.source && rec.source.kind === 'photo' && photoById(rec.source.id)) th.append(photoThumb(photoById(rec.source.id)));
      const pct = Math.round((rec.progress || 0) * 100);
      const put = rec.state && Array.isArray(rec.state.trays) ? rec.state.trays.reduce((a, t) => a + (Array.isArray(t.p) ? t.p.length : 0), 0) : 0;
      const meta = `${fmtInt(rec.params.N || 0)} pieces · ${CUTS.find(c => c.id === rec.params.cut)?.label || ''} · ${rec.params.rotation === 'none' ? 'no rotation' : rec.params.rotation === 'quarter' ? '90° turns' : 'any angle'}${put ? ` · ${put} in trays` : ''}${rec.kids ? ' · Kids mode' : ''}`;
      const when = `${rec.stats && rec.stats.completedAt ? 'Finished' : pct + '% done'} · ${fmtTime((rec.stats && rec.stats.elapsed) || 0)} played · ${fmtAgo(rec.updated || rec.created)}`;
      const title = el('h3', { text: rec.name + (cur ? ' (open now)' : '') });
      const acts = el('div', { class: 'acts' });
      const btn = (label, ic, fn, cls = '') => { const b = el('button', { class: 'btn ' + cls, type: 'button' }, el('span', { 'data-icon': ic }), label); b.addEventListener('click', fn); acts.append(b); return b; };
      if (!cur) btn(isDone(rec) ? 'Look at it' : 'Continue', 'play', () => { $('#dlgSessions').close(); Game.openHere(rec); }, 'primary');
      btn('Rename', 'pencil', () => {
        const inp = el('input', { class: 'rename', value: rec.name, 'aria-label': 'Puzzle name', maxlength: '80' });
        title.replaceWith(inp); inp.focus(); inp.select();
        const commit = async () => { const v = inp.value.trim(); if (v && v !== rec.name) { rec.name = v; rec.updated = Date.now(); await Store.put(rec); if (cur) { Game.rec.name = v; this.updateHud(); } } this.renderSessions(Store.list()); };
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { e.stopPropagation(); this.renderSessions(Store.list()); } });
        inp.addEventListener('blur', commit);
      });
      btn('Export', 'download', () => Game.exportRec(rec));
      btn('Delete', 'trash', async () => {
        const ok = await this.confirm(`Delete “${rec.name}”?`, 'Its progress is removed from ' + (Sync.base ? 'the server, and so from every device' : 'this browser' + (Cloud.state === 'on' ? ' and your account' : '')) + '. This cannot be undone. Export it first if you want a copy.', 'Delete');
        if (!$('#dlgSessions').open) $('#dlgSessions').showModal();
        if (!ok) return;
        await Store.remove(rec.id);
        if (cur) {
          Game.rec = null; lsSet(LAST_KEY, null);
          $('#dlgSessions').close();
          const next = Store.list().find(r => !r.kids);
          if (next) Game.open(next); else Game.createDefault();
          return;
        }
        this.renderSessions(Store.list());
      }, 'danger');
      const prog = el('div', { class: 'prog' }, el('i', { style: { width: pct + '%' } }));
      box.append(el('div', { class: 'sess-item' + (cur ? ' current' : '') }, th, el('div', {}, title, el('div', { class: 'meta', text: meta }), prog, el('div', { class: 'meta', text: when }), acts)));
    }
    paintIcons(box);
  },

  // Open Settings, rebuilt from SETTINGS_SCHEMA so it always shows the current values.
  openSettings() { this.closePops(); this.buildSettings(); $('#dlgSettings').showModal(); },
  // Fill the Settings dialog: one section per SETTINGS_SCHEMA entry, then a line about where progress is saved.
  buildSettings() {
    const body = $('#setBody');
    body.replaceChildren();
    for (const sec of SETTINGS_SCHEMA) {
      body.append(el('h3', { text: sec.section }));
      for (const it of sec.items) { const row = this.settingRow(it); row.dataset.key = it.key; body.append(row); }
    }
    const st = Store.describe();
    body.append(el('h3', { text: 'Saving' }), el('div', { class: 'it stack' }, el('div', { class: 'store-line' }, el('i', { class: st.on ? 'on' : '' }), el('span', { text: st.text }))));
    paintIcons(body);
  },
  // One settings row, by type: toggle, seg (segmented buttons), range (slider), mats, music or keys.
  settingRow(it) {
    const id = 'set-' + it.key;
    if (it.type === 'toggle') {
      const inp = el('input', { type: 'checkbox', class: 'switch', id, role: 'switch' });
      inp.checked = !!S[it.key];
      inp.addEventListener('change', () => setSetting(it.key, inp.checked));
      return el('div', { class: 'it' }, el('label', { for: id, text: it.label }), inp, it.note ? el('div', { class: 'n', text: it.note }) : null);
    }
    if (it.type === 'seg') {
      const seg = el('div', { class: 'seg', role: 'group', 'aria-label': it.label });
      for (const [v, label] of it.options) {
        const b = el('button', { type: 'button', 'data-v': String(v), 'aria-pressed': String(S[it.key] === v), text: label });
        b.addEventListener('click', () => { setSetting(it.key, v); for (const x of seg.children) x.setAttribute('aria-pressed', String(x === b)); });
        seg.append(b);
      }
      return el('div', { class: 'it stack' }, el('span', { class: 't', text: it.label }), seg, it.note ? el('div', { class: 'n', text: it.note }) : null);
    }
    if (it.type === 'range') {
      const out = el('output', { class: 'mono', for: id, text: it.fmt(S[it.key]) });
      const inp = el('input', { type: 'range', id, min: it.min, max: it.max, step: it.step });
      inp.value = S[it.key];
      inp.addEventListener('input', () => { setSetting(it.key, Number(inp.value)); out.textContent = it.fmt(Number(inp.value)); });
      return el('div', { class: 'it' }, el('label', { for: id, text: it.label }), out, el('div', { class: 'n' }, inp));
    }
    if (it.type === 'mats') {
      const row = el('div', { class: 'mats', role: 'group', 'aria-label': 'Table mat' });
      const mark = () => { for (const b of $$('.mat', row)) b.setAttribute('aria-pressed', String(b.dataset.mat === S.mat)); };
      for (const [k, m] of Object.entries(MATS)) {
        const b = el('button', { type: 'button', class: 'mat', 'data-mat': k, title: m.label, 'aria-label': m.label, style: { background: m.color } });
        b.addEventListener('click', () => { setSetting('mat', k); mark(); });
        row.append(b);
      }
      const custom = el('input', { type: 'color', 'aria-label': 'Custom mat colour', title: 'Custom colour', value: S.matCustom });
      custom.addEventListener('input', () => { S.matCustom = custom.value; setSetting('mat', 'custom'); mark(); });
      row.append(custom);
      mark();
      return el('div', { class: 'it stack' }, el('span', { class: 't', text: it.label }), row, el('div', { class: 'n', text: 'Pick a colour that contrasts with your picture so dark or pale pieces stay visible.' }));
    }
    if (it.type === 'music') {
      const row = el('div', { class: 'chips', role: 'group', 'aria-label': it.label });
      for (const [id, name] of MUSIC_STYLES) {
        const b = el('button', { type: 'button', class: 'chip', 'data-music': id, 'aria-pressed': String(S.music === id), text: name });
        b.addEventListener('click', () => { if (id === 'own' && !S.musicOwnName && !Music.ownBlob) Music.pickFile(); else setSetting('music', id); });
        row.append(b);
      }
      const pick = el('button', { type: 'button', class: 'btn sm', id: 'setMusicFile', text: S.musicOwnName ? `Change file (${S.musicOwnName})` : 'Choose a music file…' });
      pick.addEventListener('click', () => Music.pickFile());
      return el('div', { class: 'it stack' }, el('span', { class: 't', text: it.label }), row, el('div', { class: 'n' }, 'The styles are generated in your browser as they play. Your own file stays on this device. ', pick));
    }
    if (it.type === 'keys') {
      const cap = key => { const b = el('button', { type: 'button', class: 'keycap', text: keyName(S[key]) }); b.addEventListener('click', () => this.listenKey(b, key)); return b; };
      return el('div', { class: 'it' }, el('span', { class: 't', text: it.label }), el('div', { class: 'row' }, el('span', { class: 'note', text: 'Left' }), cap('keyCCW'), el('span', { class: 'note', text: 'Right' }), cap('keyCW')), el('div', { class: 'n', text: 'Click a key cap, then press the key you want.' }));
    }
    return el('div');
  },
  // Wait for the next key press and make it a turn key (Escape cancels; keys with another job are refused).
  listenKey(btn, key) {
    btn.textContent = 'Press a key…'; btn.classList.add('listen');
    const h = e => {
      e.preventDefault(); e.stopPropagation();
      window.removeEventListener('keydown', h, true);
      this.keyListen = null;
      btn.classList.remove('listen');
      if (e.code !== 'Escape') {
        if (RESERVED_KEYS[e.code]) this.toast(`${keyName(e.code)} already does “${RESERVED_KEYS[e.code]}”. Pick another key.`);
        else setSetting(key, e.code);
      }
      btn.textContent = keyName(S[key]);
    };
    this.keyListen = h;
    window.addEventListener('keydown', h, true);
  },

  // Help, written from the current settings so it describes the controls as they are set right now.
  openHelp() {
    this.closePops();
    const b = $('#helpBody'), touch = matchMedia('(pointer: coarse)').matches;
    const rot = [];
    if (S.rotRight) rot.push('right-click a piece (Shift + right-click turns it back)');
    if (S.rotWheel) rot.push('scroll the wheel while holding a piece');
    if (S.rotDouble) rot.push('double-click it');
    rot.push(`press ${keyName(S.keyCCW)} / ${keyName(S.keyCW)} while holding or pointing at it`);
    if (S.rotArrows) rot.push('use ← and → while holding or pointing at it');
    if (S.rotRightDrag) rot.push('in any-angle puzzles, right-drag to turn it freely');
    const trot = [];
    if (S.rotTap) trot.push('tap a piece');
    if (S.rotTwist) trot.push('hold a piece and twist with a second finger');
    if (S.rotButtons) trot.push('use the turn buttons at the right edge');
    const pick = S.pickup === 'drag' ? 'Drag a piece to move it and let go to drop it.' : 'Click a piece to pick it up; it follows the pointer until you click again.';
    const tpick = S.touchPickup === 'drag' ? 'Drag a piece with one finger.' : 'Tap a piece to pick it up, then tap where it should go.';
    b.innerHTML = '';
    b.append(
      el('h3', { text: 'Moving pieces' }),
      el('ul', {}, el('li', { text: pick }), el('li', { text: 'Pieces join only when you drop them close to a matching neighbour or to their place in the frame.' }), el('li', { text: 'Ctrl/⌘-click adds pieces to a selection; Shift-drag on the table draws a selection box. Dragging any selected piece moves them all.' }), el('li', { text: `Drag on the empty table to ${S.emptyDrag === 'pan' ? 'move the view' : 'draw a selection box'}; hold Space or use the middle button to pan.` })),
      el('h3', { text: 'Turning pieces' }),
      el('p', { text: rot.length ? 'With a mouse, ' + rot.join('; ') + '.' : 'All mouse turning methods are off in Settings.' }),
      el('p', { text: trot.length ? 'On touch screens, ' + trot.join('; ') + '.' : 'All touch turning methods are off in Settings.' }),
      el('p', { class: 'note', text: 'Change any of this under Menu → Settings.' + (touch ? ' Pinch to zoom; drag the table with one finger to pan.' : '') }),
      el('h3', { text: 'Getting help' }),
      el('ul', {},
        el('li', { text: 'Hint (H) works in four steps: first it circles a piece that fits now (or the pieces that join the one you just touched), then it shows where that piece goes, then turns it the right way, then places it.' }),
        el('li', { text: 'Finish for me can place one piece, ten pieces, the whole border or the whole puzzle. Placements are counted, so a finish shows whether you had help.' }),
        el('li', { text: 'Sort and spread lays loose pieces out without overlaps, or into labelled trays by border, colour or knob shape.' })),
      el('h3', { text: 'Your own trays' }),
      el('ul', {},
        el('li', { text: 'Trays (Y) are boxes beside the table for pieces you want to put aside. Drag pieces in and out, or point at a piece and press 1 to 6 for that tray. A click or tap on a piece in a tray puts it on the table.' }),
        el('li', { text: 'The menu in the tray panel fills a tray with the border or with every loose piece, sorts by colour with one tray for each, and empties a tray again. Click the name to rename it. Trays are saved with the puzzle, and work while the panel is closed.' })),
      el('h3', { text: 'Something new every time' }),
      el('p', { text: 'Next puzzle and Surprise me pick a picture you have not played, from another family and in another colour than the last ones, and change the cut as well (Settings can keep your cut). Today’s puzzle is the same for everybody on the same day. Pictures you have started or finished are marked in the gallery.' }),
      el('p', { text: 'Mystery puzzle (in the menu, or in New puzzle with your own choice of size and shape) does not tell what the picture is until the last piece is in. If you get stuck, the picture button (P) has two clues, and can show the picture after all.' }),
      el('h3', { text: 'Kids mode' }),
      el('p', { text: 'Menu → Kids mode: big pieces that never turn, picture buttons, and help that comes by itself. To leave it, hold the padlock for a moment. Add #kids to the address for a shortcut that opens it directly.' }),
      el('h3', { text: 'Keyboard' }),
      el('div', { class: 'tablewrap' }, this.kbdTable([
        [[keyName(S.keyCCW), keyName(S.keyCW)], 'Turn the held, hovered or selected piece'],
        [['H'], 'Next hint'], [['P'], 'Box-top picture'], [['G'], 'Picture in the frame'], [['B'], 'Border pieces only'], [['T'], 'Spread out loose pieces'], [['Y'], 'Trays'], [['1', '…', '6'], 'Put the held, hovered or selected piece in that tray'],
        [['F'], 'Fit everything in view'], [['Shift+F'], 'Fit the frame'], [['+', '−', '0'], 'Zoom in, zoom out, fit'], [['←', '↑', '→', '↓'], 'Pan the table'], [['Space'], 'Pan while held', '+ drag'],
        [['Ctrl+Z'], 'Undo the last move'], [['Z'], 'Hide or show the controls'], [['N'], 'New puzzle'], [['O'], 'Saved puzzles'], [['M'], 'Music on or off'], [['Esc'], 'Put back a held piece, clear the selection'], [['?'], 'This page'],
      ])),
      el('h3', { text: 'Music' }),
      el('p', { text: 'The note button next to the timer picks background music: seven lo-fi styles (keys, Rhodes, jazz-hop, rainy-day keys, bossa, felt piano and sunny chillhop), drifting pads, a music box, a harp, rain on the window, a forest morning or an ocean shore. Each one is generated in your browser as it plays, so it never repeats exactly. You can also loop an audio file of your own; it stays on this device. Music pauses while the tab is hidden, and browsers only start it after you click, tap or press a key.' }),
      el('h3', { text: 'Pictures' }),
      el('p', { text: `Pictures: ${PHOTO_SHOWN.length} real photographs and public-domain paintings in ${PHOTO_FAMILIES.length} families. They are free to use: almost all are CC0 or public domain, and the few shared under CC BY-SA 4.0 or LGPL-3.0 are credited by name below and on the picture when you choose it. A picture downloads when you pick it. The FaunaMap bird photos are 1,024 pixels wide, so they look softer when you zoom in close. Illustrations: ${DRAWN.length} pictures drawn in your browser, so they work even without the picture files. Your picture: any image of your own.` }),
      pictureCredits(),
      el('h3', { text: 'Saving' }),
      el('p', { text: Store.describe().text + ' Every move is saved a moment after you make it.' }),
    );
    $('#dlgHelp').showModal();
  },
  // A keyboard-shortcut table from [keys, description, extra] rows.
  kbdTable(rows) {
    const t = el('table', { class: 'kbd-table' });
    for (const [keys, desc, extra] of rows) {
      const td = el('td');
      keys.forEach((k, i) => { if (i) td.append(' '); td.append(el('kbd', { text: k })); });
      if (extra) td.append(' ' + extra);
      t.append(el('tr', {}, td, el('td', { text: desc })));
    }
    return t;
  },
};

// Keys that already have a job, so they cannot be chosen as turn keys.
const RESERVED_KEYS = { KeyH: 'Hint', KeyP: 'Box-top picture', KeyG: 'Picture in the frame', KeyB: 'Border pieces only', KeyT: 'Spread out', KeyY: 'Trays', ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => ['Digit' + n, 'Put in tray ' + n])), KeyF: 'Fit', KeyZ: 'Hide controls', KeyN: 'New puzzle', KeyO: 'Saved puzzles', KeyM: 'Music on or off', Space: 'Pan', Escape: 'Cancel', Digit0: 'Fit', Equal: 'Zoom in', Minus: 'Zoom out', ArrowUp: 'Pan', ArrowDown: 'Pan', Slash: 'Help' };
// A key code (e.g. 'KeyE') as a short readable name ('E').
function keyName(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Semicolon: ';', Quote: "'", Backslash: '\\', ArrowLeft: '←', ArrowRight: '→', Backquote: '`' };
  return map[code] || code;
}

// Everything in the Settings dialog, in order: the key in S, its label, the control type, options, notes.
const SETTINGS_SCHEMA = [
  { section: 'Picking up and moving', items: [
    { key: 'pickup', label: 'With a mouse', type: 'seg', options: [['drag', 'Drag and drop'], ['click', 'Click to pick up, click to drop']], note: 'Click to pick up is easier on the wrist for big puzzles.' },
    { key: 'touchPickup', label: 'On a touch screen', type: 'seg', options: [['drag', 'Drag'], ['tap', 'Tap to pick up, tap to place']] },
    { key: 'emptyDrag', label: 'Dragging on the empty table', type: 'seg', options: [['pan', 'Moves the view'], ['select', 'Draws a selection box']], note: 'Hold Shift to get the other one.' },
    { key: 'wheel', label: 'Mouse wheel or two-finger scroll', type: 'seg', options: [['zoom', 'Zooms'], ['pan', 'Pans (pinch or Ctrl to zoom)']] },
    { key: 'snap', label: 'How close pieces must be to join', type: 'seg', options: [['tight', 'Close'], ['normal', 'Normal'], ['loose', 'Generous']] },
    { key: 'snapPreview', label: 'Outline where a held piece would join', type: 'toggle' },
    { key: 'joinFlash', label: 'Flash an outline when pieces join', type: 'toggle' },
    { key: 'snapFrame', label: 'Pieces snap into their place in the frame', type: 'toggle' },
    { key: 'lockPlaced', label: 'Lock pieces once they are in the frame', type: 'toggle' },
  ] },
  { section: 'Trays and new puzzles', items: [
    { key: 'traysOpen', label: 'Show the tray panel', type: 'toggle', note: 'Trays also take pieces while the panel is closed: drop them on the toolbar button, or press 1 to 6.' },
    { key: 'mixCuts', label: 'Next puzzle also changes the cut style', type: 'toggle' },
  ] },
  { section: 'Turning pieces', items: [
    { key: 'rotRight', label: 'Right-click turns a piece (Shift turns it back)', type: 'toggle' },
    { key: 'rotWheel', label: 'Wheel turns the piece you are holding', type: 'toggle' },
    { key: 'rotDouble', label: 'Double-click turns a piece', type: 'toggle' },
    { key: 'rotRightDrag', label: 'Right-drag turns freely (any-angle puzzles)', type: 'toggle' },
    { key: 'keys', label: 'Turn keys', type: 'keys' },
    { key: 'rotArrows', label: '← and → turn the held or hovered piece', type: 'toggle' },
    { key: 'rotTap', label: 'Tap a piece to turn it (touch)', type: 'toggle' },
    { key: 'rotTwist', label: 'Twist with a second finger while holding (touch)', type: 'toggle' },
    { key: 'rotButtons', label: 'Show turn buttons (touch)', type: 'toggle' },
    { key: 'rotStep', label: 'Step size in any-angle puzzles', type: 'seg', options: [[5, '5°'], [15, '15°'], [30, '30°'], [45, '45°'], [90, '90°']], note: 'Puzzles cut with 90° turns always turn a quarter at a time.' },
    { key: 'rotPivot', label: 'Turn around', type: 'seg', options: [['pointer', 'The pointer'], ['center', 'The piece centre']] },
    { key: 'rotInvert', label: 'Reverse the turn direction', type: 'toggle' },
    { key: 'rotAnim', label: 'Turn and snap animation', type: 'seg', options: [['off', 'Off'], ['fast', 'Quick'], ['smooth', 'Smooth']] },
    { key: 'autoUpright', label: 'Straighten pieces when picked up (counts as help)', type: 'toggle' },
  ] },
  { section: 'Table and look', items: [
    { key: 'mat', label: 'Table mat', type: 'mats' },
    { key: 'theme', label: 'Controls', type: 'seg', options: [['system', 'Follow system'], ['light', 'Light'], ['dark', 'Dark']] },
    { key: 'edges', label: 'Piece edges', type: 'seg', options: [['flat', 'Flat'], ['subtle', 'Subtle'], ['pronounced', 'Pronounced']] },
    { key: 'shadows', label: 'Piece shadows', type: 'toggle', note: 'Turn off for very large puzzles on slower devices.' },
    { key: 'frameOutline', label: 'Frame outline', type: 'toggle' },
    { key: 'ghost', label: 'Picture inside the frame', type: 'range', min: 0, max: 0.7, step: 0.05, fmt: v => (v ? Math.round(v * 100) + '%' : 'Off') },
    { key: 'showTimer', label: 'Show the timer', type: 'toggle' },
    { key: 'reduceMotion', label: 'Reduce motion', type: 'seg', options: [['system', 'Follow system'], ['on', 'On'], ['off', 'Off']] },
    { key: 'hintPan', label: 'Move the view to show hints', type: 'toggle' },
  ] },
  { section: 'Sound', items: [
    { key: 'sound', label: 'Snap and finish sounds', type: 'toggle' },
    { key: 'volume', label: 'Sound volume', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
    { key: 'music', label: 'Background music', type: 'music' },
    { key: 'musicVolume', label: 'Music volume', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
  ] },
];

// Light or dark controls; 'system' follows the operating system (see the colour tokens in styles.css).
function applyTheme() {
  const root = document.documentElement;
  if (S.theme === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', S.theme);
  R.markColor = null;
}
// Change one setting, save it, and apply its effect immediately.
function setSetting(key, value) {
  S[key] = value;
  saveSettings(S);
  if (key === 'mat' || key === 'matCustom') buildMat();
  else if (key === 'theme') { applyTheme(); requestDraw(); }
  else if (key === 'edges') Game.rebake();
  else if (key === 'traysOpen') { Trays.layout(); requestDraw(); }
  else if (key === 'lockPlaced') { Game.pz && Game.pz.relock(S.lockPlaced); R.cacheOK = false; requestDraw(); Game.changed(0); }
  else if (key === 'showTimer') UI.updateHud();
  else if (key === 'ghost') { $('#tGhost').setAttribute('aria-pressed', String(S.ghost > 0)); requestDraw(); }
  else if (key.startsWith('rot') || key === 'touchPickup') UI.updateRotPad();
  else if (key === 'music') Music.set(value);
  else if (key === 'musicVolume') Music.setVolume(value);
  else requestDraw();
}
/** Help → picture credits: big CC0 / public-domain groups as counts, everything that names an author by title. */
function pictureCredits() {
  const groups = new Map();
  for (const p of PHOTO_SHOWN) { if (!groups.has(p.credit)) groups.set(p.credit, []); groups.get(p.credit).push(p.name); }
  const list = el('ul', { class: 'credits' });
  for (const [credit, names] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    list.append(el('li', { text: names.length > 3 && !/BY-SA|LGPL|·/.test(credit) ? `${credit}: ${names.length} pictures` : `${names.join(', ')}: ${credit}` }));
  }
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', text });
  return el('details', { class: 'fine' }, el('summary', { text: 'Picture credits and licences' }), list,
    el('p', { class: 'n' }, 'Licences: ', link('https://creativecommons.org/publicdomain/zero/1.0/', 'CC0 1.0'), ' · ', link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'), ' · ', link('https://www.gnu.org/licenses/lgpl-3.0.html', 'LGPL-3.0'), '. Paintings are faithful photographs of works whose artists died more than 70 years ago.'));
}
// Apply every setting at once (start-up, Restore defaults). prev = the settings before, so only real
// changes trigger expensive work such as re-cutting the piece sprites.
function applyAllSettings(prev) {
  applyTheme(); buildMat();
  $('#tGhost').setAttribute('aria-pressed', String(S.ghost > 0));
  UI.updateHud(); UI.updateRotPad(); Trays.layout();
  if (prev) {
    if (prev.edges !== S.edges) Game.rebake();
    if (prev.lockPlaced !== S.lockPlaced && Game.pz) { Game.pz.relock(S.lockPlaced); Game.changed(0); }
    if (prev.music !== S.music || prev.musicVolume !== S.musicVolume) Music.apply();
  }
  UI.updateMusic();
  R.cacheOK = false; requestDraw();
}

// Illustration thumbnails, cached per id, aspect ratio and width.
const thumbCache = new Map();
// A copy of a cached thumbnail canvas (every place that shows one needs its own canvas element).
function sampleThumb(id, aspect = 1.5, w = 240) {
  const key = id + '@' + aspect.toFixed(3) + '@' + w;
  let src = thumbCache.get(key);
  if (!src) { src = renderSample(sampleById(id), w, Math.round(w / aspect)); thumbCache.set(key, src); }
  const c = makeCanvas(src.width, src.height);
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
