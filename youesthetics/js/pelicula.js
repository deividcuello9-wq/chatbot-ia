/* =================================================================
   Real-video version of the story: the scrollbar scrubs through
   frames of Katy's own footage, extracted by herramientas/preparar-video.sh.

   Manifest (video/manifest.json):
   {
     "frames": 360,                       total frames
     "sets": { "large": { "path", "width", "height", "ext" },
               "small": { ... } },        two sizes, picked by screen
     "segments": [[0, 59], [60, 119], …], one clip per chapter (optional)
     "focusX": 0.5                        where to crop on tall screens
   }
   With one segment per chapter, clip 1 plays across chapter 1, clip 2
   across chapter 2, and so on, so the footage always matches the text.
   ================================================================= */
import { clamp, small, playhead, onResize } from './historia.js';

export function start(film) {
  document.documentElement.classList.add('film');
  const sound = document.getElementById('sound');
  if (sound) sound.hidden = true;          // the hum belongs to the 3D sign

  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const total = film.frames;
  const set = (small || innerWidth * devicePixelRatio < 1100) && film.sets.small ? film.sets.small : film.sets.large;
  const name = i => `${set.path}${String(i + 1).padStart(4, '0')}.${set.ext}`;
  const focusX = film.focusX ?? .5;

  /* ---------- progressive loading: coarse frames first, then fill in ---------- */
  const imgs = new Array(total).fill(null);
  const order = [];
  const seen = new Set();
  for (const step of [32, 16, 8, 4, 2, 1]) {
    for (let i = 0; i < total; i += step) if (!seen.has(i)) { seen.add(i); order.push(i); }
  }
  let loaded = 0, next = 0, inFlight = 0;
  const status = document.createElement('div');
  status.className = 'film-loading';
  status.setAttribute('role', 'status');
  document.body.appendChild(status);
  function showStatus() {
    const pct = Math.round(loaded / total * 100);
    const L = document.documentElement.lang;
    status.textContent = L === 'es' ? `Cargando el vídeo · ${pct}%` : `Loading the film · ${pct}%`;
    if (loaded === total) status.classList.add('done');
  }
  function pump() {
    while (inFlight < 6 && next < order.length) {
      const i = order[next++], img = new Image();
      inFlight++;
      img.decoding = 'async';
      img.src = name(i);
      img.decode().then(() => { imgs[i] = img; }).catch(() => {}).finally(() => {
        inFlight--; loaded++; showStatus(); drawn = -1; pump();
      });
    }
  }
  showStatus(); pump();
  document.addEventListener('langchange', showStatus);

  /* ---------- playhead → frame ---------- */
  let chapters = [];
  const segments = Array.isArray(film.segments) ? film.segments : null;
  function frameAt(p) {
    if (segments && segments.length === chapters.length) {
      let i = chapters.findIndex(([a, b]) => p <= b);
      if (i < 0) i = chapters.length - 1;
      const [a, b] = chapters[i], [f0, f1] = segments[i];
      return Math.round(f0 + clamp((p - a) / ((b - a) || 1)) * (f1 - f0));
    }
    return Math.round(p * (total - 1));
  }
  // nearest frame that has already arrived
  function nearest(f) {
    for (let d = 0; d < total; d++) {
      if (imgs[f - d]) return f - d;
      if (imgs[f + d]) return f + d;
    }
    return -1;
  }

  /* ---------- drawing: cover the screen, crop around focusX ---------- */
  let drawn = -1;
  function draw(f) {
    const img = imgs[f];
    if (!img || f === drawn) return;
    const W = canvas.width, H = canvas.height;
    const k = Math.max(W / set.width, H / set.height);
    const w = set.width * k, h = set.height * k;
    ctx.drawImage(img, (W - w) * focusX, (H - h) / 2, w, h);
    drawn = f;
    window.pageReady?.();
  }
  onResize(() => {
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    ctx.imageSmoothingQuality = 'high';
    chapters = playhead.chapters();
    drawn = -1;
  });

  (function loop() {
    requestAnimationFrame(loop);
    canvas.style.visibility = playhead.visible ? 'visible' : 'hidden';
    if (!playhead.visible) return;
    const f = nearest(frameAt(playhead.tick(.12)));
    if (f >= 0) draw(f);
  })();
}
