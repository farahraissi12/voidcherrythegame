const $ = id => document.getElementById(id), canvas = $('canvas'), touch = $('touch');
let game = null, alt = false, syncing = false, again = false, py;
window.vcSync = () => {
  if (!py) return;
  if (syncing) { again = true; return; }
  syncing = true;
  py.FS.syncfs(false, err => { syncing = false; if (err) console.error(err); if (again) { again = false; vcSync(); } });
};
function fit() {
  const s = $('stage'), w = s.clientWidth, h = s.clientHeight, k = Math.min(w / 1280, h / 720);
  for (const el of [canvas, touch]) Object.assign(el.style, {width: 1280 * k + 'px', height: 720 * k + 'px', left: (w - 1280 * k) / 2 + 'px', top: (w < h ? 50 : (h - 720 * k) / 2) + 'px'});
}
addEventListener('resize', fit); fit();
document.addEventListener('touchmove', e => e.preventDefault(), {passive: false});

// Shared audio manager: one AudioContext, created inside the START tap and handed to SDL (pygame's mixer).
const coarse = matchMedia('(pointer: coarse)').matches;
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const sound = {
  ctx: null,
  session() {   // iOS: "playback" is not muted by the Ring/Silent setting; the default for Web Audio is
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { console.warn('[audio] session', e); }
  },
  unlock() {    // must run inside a tap or key press
    this.session();
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!this.ctx) { this.ctx = new AC(); this.ctx.onstatechange = () => console.log('[audio] state:', this.ctx.state); }
      this.resume();
      const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.ctx.destination); s.start();
    } catch (e) { console.warn('[audio] unavailable', e); }
  },
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(e => console.warn('[audio] resume refused; will retry on next tap', e)); }
};
for (const t of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, () => sound.resume(), true);
document.addEventListener('visibilitychange', () => {
  if (!sound.ctx) return;
  if (!document.hidden) { sound.session(); sound.resume(); } else if (coarse) sound.ctx.suspend().catch(() => {});
});
addEventListener('pageshow', () => sound.resume());
// No pinch or double-tap zoom on the game itself.
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) $('stage').addEventListener(t, e => e.preventDefault(), {passive: false});
new ResizeObserver(fit).observe($('stage'));   // rotation, browser bars, safe areas
if (/iPhone|iPod/.test(navigator.userAgent) && !standalone) $('tip').textContent = 'Full screen: Share, then Add to Home Screen.';

let start = null;
const at = e => { const r = touch.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 1280 / r.width), Math.round((e.clientY - r.top) * 720 / r.height)]; };
touch.addEventListener('pointerdown', e => { if (!game) return; touch.setPointerCapture(e.pointerId); const p = at(e); start = {p, t: Date.now(), b: alt ? 3 : 1}; game.pointer('move', ...p); game.pointer('down', ...p, start.b); });
touch.addEventListener('pointermove', e => { if (game && start) game.pointer('move', ...at(e)); });
for (const type of ['pointerup', 'pointercancel']) touch.addEventListener(type, e => {
  if (!game || !start) return;
  const p = at(e), dx = p[0] - start.p[0], dy = p[1] - start.p[1];
  game.pointer('up', ...p, start.b);
  if (Date.now() - start.t < 350 && Math.max(Math.abs(dx), Math.abs(dy)) > 120) {
    const k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    game.key(k, true); setTimeout(() => game.key(k, false), 80);
  }
  start = null;
});

function keyButton(parent, label, name) {
  const b = document.createElement('button'); b.textContent = label; parent.appendChild(b);
  const set = on => { if (!game || b.classList.contains('on') === on) return; b.classList.toggle('on', on); game.key(name, on); };
  b.addEventListener('pointerdown', () => set(true));
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => set(false));
  return b;
}
const gap = () => $('dpad').appendChild(document.createElement('i'));
gap(); keyButton($('dpad'), '▲', 'up'); gap(); keyButton($('dpad'), '◀', 'left'); keyButton($('dpad'), '▼', 'down'); keyButton($('dpad'), '▶', 'right');
for (const [l, n] of [['BACK', 'escape'], ['ENTER', 'return'], ['SPACE', 'space'], ['E', 'e'], ['Z', 'z'], ['X', 'x']]) { const b = keyButton($('acts'), l, n); if (n !== 'escape') b.className = 'k'; }
function plain(label, fn) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => fn(b); $('acts').appendChild(b); }
plain('ALT', b => { alt = !alt; b.classList.toggle('on', alt); });   // tap = right click: flag, inspect, mark
plain('KEYS', () => { $('keys').style.display = $('keys').style.display === 'block' ? 'none' : 'block'; });
for (const row of ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm']) { const d = $('keys').appendChild(document.createElement('div')); for (const ch of row) keyButton(d, ch.toUpperCase(), ch); }
const last = $('keys').appendChild(document.createElement('div'));
keyButton(last, 'SHIFT', 'left shift'); keyButton(last, 'TAB', 'tab'); keyButton(last, '⌫', 'backspace');
const close = document.createElement('button'); close.textContent = 'CLOSE'; close.onclick = () => $('keys').style.display = 'none'; last.appendChild(close);
$('hide').onclick = () => { for (const id of ['dpad', 'acts']) $(id).style.display = $(id).style.display === 'none' ? 'grid' : 'none'; };

// Names the files the web server does not have. Offline or unreachable counts as "not missing".
async function missingFiles() {
  const found = await Promise.all(FILES.map(f => fetch(f, {method: 'HEAD', cache: 'no-store'}).then(r => r.status === 404 ? f : null, () => null)));
  return found.filter(Boolean);
}

async function offline() {
  if (!('serviceWorker' in navigator) || !window.caches) return 'No offline support here: open the HTTPS address in Safari.';
  const reg = await navigator.serviceWorker.register('service-worker.js');
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  let idle = 0;
  for (;;) {
    const have = (await (await caches.open(VERSION)).keys()).length;
    $('bar').value = have / FILES.length;
    $('status').textContent = `Downloading ${have}/${FILES.length}`;
    if (have >= FILES.length) return '✔ OFFLINE READY';
    const w = reg.installing || reg.waiting || reg.active;
    if (!w || w.state === 'redundant') return 'Download failed. Check the connection and reopen.';
    idle = reg.installing || reg.waiting ? 0 : idle + 1;   // nothing is downloading any more: stop waiting after 6 s
    if (idle > 20) return 'Offline copy is incomplete. Reopen while online.';
    await new Promise(r => setTimeout(r, 300));
  }
}
offline().catch(e => 'Offline setup failed: ' + e.message).then(async msg => {
  const missing = msg.startsWith('✔') ? [] : await missingFiles();
  if (missing.length) msg = 'Missing on the server: ' + missing.join(', ') + '. Upload these files, then reload.';
  else if (typeof loadPyodide !== 'function') msg = 'pyodide.js did not load. Check the connection and reload.';
  $('status').textContent = msg;
  $('start').disabled = missing.length > 0 || typeof loadPyodide !== 'function';
});

$('start').onclick = async () => {
  $('start').disabled = true; $('status').textContent = 'Booting...';
  sound.unlock();   // before any await, while this is still a user gesture
  const root = document.documentElement;
  if (coarse && !standalone && root.requestFullscreen) root.requestFullscreen().then(() => screen.orientation.lock('landscape')).catch(e => console.log('[screen]', e.message));
  try {
    py = await loadPyodide({indexURL: new URL('./', location.href).href});
    py._api._skip_unwind_fatal_error = true;
    await py.loadPackage(new URL(PYGAME, location.href).href);
    py.canvas.setCanvas2D(canvas);
    if (sound.ctx) (py._module.SDL2 ||= {}).audioContext = sound.ctx;
    py.unpackArchive(await (await fetch('app.zip')).arrayBuffer(), 'zip', {extractDir: '/app'});
    py.FS.mkdirTree('/app/data'); py.FS.mount(py.FS.filesystems.IDBFS, {}, '/app/data');
    await new Promise((ok, no) => py.FS.syncfs(true, e => e ? no(e) : ok()));
    py.runPython("import sys; sys.path.insert(0, '/app')");
    game = py.pyimport('web_main');
    console.log('[audio] mixer:', py.runPython('import pygame; str(pygame.mixer.get_init())'), 'context:', sound.ctx && sound.ctx.state);
    $('boot').style.display = 'none'; fit();
    let before = performance.now();
    const loop = now => {
      requestAnimationFrame(loop);
      if (document.hidden || now - before < 15) return;
      const dt = (now - before) / 1000; before = now;
      try { game.frame(dt); document.body.classList.toggle('nokeys', !game.needs_keys()); } catch (e) { console.error(e); $('boot').style.display = 'flex'; $('status').textContent = 'The game hit an error. Close and reopen the app.'; game = null; }
    };
    requestAnimationFrame(loop);
    setInterval(vcSync, 5000); addEventListener('pagehide', vcSync);
    document.addEventListener('visibilitychange', () => { if (document.hidden) vcSync(); });
  } catch (e) { console.error(e); $('status').textContent = 'Could not start: ' + e.message; $('start').disabled = false; }
};
