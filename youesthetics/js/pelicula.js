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

   Mixed mode: a segment can be null ("this chapter has no footage yet").
   Then the 3D scene runs underneath and the film is drawn on its own
   canvas on top, fading in only over the chapters that have a clip.
   ================================================================= */
import { clamp, small, playhead, onResize } from './historia.js';

export function start(film) {
  const segments = Array.isArray(film.segments) ? film.segments : null;
  const mixed = !!segments && segments.some(s => !s);

  let canvas;
  if (mixed) {
    canvas = document.createElement('canvas');
    canvas.className = 'film-layer';
    canvas.setAttribute('aria-hidden', 'true');
    document.getElementById('stage').after(canvas);
  } else {
    document.documentElement.classList.add('film');
    const sound = document.getElementById('sound');
    if (sound) sound.hidden = true;        // the hum belongs to the 3D sign
    canvas = document.getElementById('stage');
  }
  const ctx = canvas.getContext('2d');
  const total = film.frames;
  // phones held upright get the tall slice; small landscape screens the small set
  const upright = innerHeight > innerWidth * 1.15;
  const set = upright && film.sets.tall ? film.sets.tall
    : (small || innerWidth * devicePixelRatio < 1100) && film.sets.small ? film.sets.small : film.sets.large;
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
  const chapterOf = p => { const i = chapters.findIndex(([, b]) => p <= b); return i < 0 ? chapters.length - 1 : i; };
  const perChapter = () => segments && segments.length === chapters.length;
  function frameIn(i, p) {
    if (!segments[i]) return -1;
    const [a, b] = chapters[i], [f0, f1] = segments[i];
    return Math.round(f0 + clamp((p - a) / ((b - a) || 1)) * (f1 - f0));
  }
  function frameAt(p) {
    return perChapter() ? frameIn(chapterOf(p), p) : Math.round(p * (total - 1));
  }
  /* Where two clips meet, dissolve one into the other instead of cutting:
     the outgoing clip plays on to its last frame while the incoming one
     fades in over it from its first frame. Returns [outgoing, incoming, mix]. */
  const BLEND = .02;                       // half the dissolve, in playhead units
  const smooth = t => t * t * (3 - 2 * t);
  function blendAt(p) {
    if (!perChapter()) return [frameAt(p), -1, 0];
    const i = chapterOf(p), [a, b] = chapters[i], last = chapters.length - 1;
    if (i < last && segments[i] && segments[i + 1] && p > b - BLEND)
      return [frameIn(i, p), segments[i + 1][0], smooth(clamp((p - b + BLEND) / (2 * BLEND)))];
    if (i > 0 && segments[i] && segments[i - 1] && p < a + BLEND)
      return [segments[i - 1][1], frameIn(i, p), smooth(clamp((p - a + BLEND) / (2 * BLEND)))];
    return [frameIn(i, p), -1, 0];
  }
  // mixed mode: how much of the film shows at p (crossfades at chapter edges)
  const FADE = .03;
  function coverAt(p) {
    if (!mixed || segments.length !== chapters.length) return 1;
    const i = chapterOf(p), has = k => (segments[k] ? 1 : 0);
    const [a, b] = chapters[i];
    if (i > 0 && p - a < FADE) return has(i - 1) + (has(i) - has(i - 1)) * (.5 + (p - a) / FADE / 2);
    if (i < chapters.length - 1 && b - p < FADE) return has(i) + (has(i + 1) - has(i)) * (.5 - (b - p) / FADE / 2);
    return has(i);
  }
  // nearest frame that has already arrived
  function nearest(f) {
    if (f < 0) return -1;
    for (let d = 0; d < total; d++) {
      if (imgs[f - d]) return f - d;
      if (imgs[f + d]) return f + d;
    }
    return -1;
  }

  /* ---------- drawing: cover the screen, crop around focusX ---------- */
  let drawn = -1;
  function paint(img, alpha) {
    const W = canvas.width, H = canvas.height;
    const k = Math.max(W / set.width, H / set.height);
    const w = set.width * k, h = set.height * k;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (W - w) * focusX, (H - h) / 2, w, h);
    ctx.globalAlpha = 1;
  }
  // draw frame f, with frame g dissolved over it at strength t (g = -1: none)
  function draw(f, g = -1, t = 0) {
    f = nearest(f); g = t > .004 ? nearest(g) : -1;
    if (g >= 0 && t > .996) { f = g; g = -1; }
    if (f < 0 && g >= 0) { f = g; g = -1; }
    const key = g < 0 ? f : `${f}|${g}|${t.toFixed(2)}`;
    if (f < 0 || key === drawn) return;
    paint(imgs[f], 1);
    if (g >= 0) paint(imgs[g], t);
    drawn = key;
    if (!mixed) window.pageReady?.();
  }
  onResize(() => {
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    ctx.imageSmoothingQuality = 'high';
    // a chapter "starts" when its text reaches mid-screen, not when its
    // section touches the top of the window: shift every edge up by that much
    const story = document.getElementById('story');
    const lead = innerHeight * .6 / (story.offsetHeight - innerHeight);
    chapters = playhead.chapters().map(([a, b], i, all) => [
      i === 0 ? 0 : clamp(a - lead), i === all.length - 1 ? 1 : clamp(b - lead)]);
    drawn = -1;
  });

  (function loop() {
    requestAnimationFrame(loop);
    canvas.style.visibility = playhead.visible ? 'visible' : 'hidden';
    if (!playhead.visible) return;
    const p = mixed ? playhead.current : playhead.tick(.12);   // the 3D loop already moves the playhead
    if (mixed) {
      const c = coverAt(p);
      canvas.style.opacity = c;
      if (c <= 0) return;
      // keep the closest clip's frame while fading out into a 3D chapter
      const i = chapterOf(p);
      if (segments[i]) { draw(...blendAt(p)); return; }
      const k = segments[i - 1] && p - chapters[i][0] < FADE ? i - 1 : i + 1;
      draw(frameIn(k, k < i ? chapters[k][1] : chapters[k][0]));
      return;
    }
    draw(...blendAt(p));
  })();
}
