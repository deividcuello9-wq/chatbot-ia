/* =================================================================
   Shared by both modes (real video and 3D scene):
   scroll → playhead, header, chapter rail and the neon thread.
   ================================================================= */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const range = (p, a, b) => clamp((p - a) / (b - a));
export const ease = t => t * t * (3 - 2 * t);
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const lerp = (a, b, t) => a + (b - a) * t;
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const small = matchMedia('(max-width: 760px)').matches;

const story = document.getElementById('story');
const header = document.getElementById('top');
const rail = document.getElementById('rail');
const after = document.querySelector('.after');
const drop = document.getElementById('neonDrop');
const seamLine = document.getElementById('neonSeam');
const finaleActions = document.querySelector('.finale .actions');
const heroPanel = document.querySelector('.hero .panel');
export const beats = [...document.querySelectorAll('.beat')];

/* The playhead: target follows the scrollbar, current eases toward it
   (a little cinematic inertia). Both are 0..1 over the story. */
export const playhead = {
  target: 0,
  current: 0,
  visible: true,
  tick(amount = .075) {
    this.current = reduce ? this.target : this.current + (this.target - this.current) * amount;
    if (Math.abs(this.target - this.current) < 1e-4) this.current = this.target;
    return this.current;
  },
  /* where each chapter (.beat) starts and ends on the 0..1 playhead */
  chapters() {
    const start = story.offsetTop, len = story.offsetHeight - innerHeight;
    return beats.map(b => [clamp((b.offsetTop - start) / len), clamp((b.offsetTop + b.offsetHeight - start) / len)]);
  },
};

function readScroll() {
  const start = story.offsetTop, len = story.offsetHeight - innerHeight;
  playhead.target = clamp((scrollY - start) / len);
  playhead.visible = scrollY < start + story.offsetHeight;
  header.classList.toggle('solid', !playhead.visible || scrollY > start + len * .985);
  rail.classList.toggle('gone', scrollY > start + len);
  neonSeam();
  // the hero text fades out as it rises, so it never sits on top of the sign
  const fade = clamp((heroPanel.getBoundingClientRect().bottom - innerHeight * .74) / (innerHeight * .18));
  heroPanel.style.opacity = fade;
  heroPanel.style.visibility = fade > 0 ? 'visible' : 'hidden';
}

/* Neon thread: as the menu rises, a line drops from below the final
   "Book" buttons to meet it, then spreads sideways into its top edge. */
function neonSeam() {
  const top = after.getBoundingClientRect().top, H = innerHeight;
  const startY = clamp(finaleActions.getBoundingClientRect().bottom + 28, H * .08, H);
  const grow = clamp((H * 1.05 - top) / (H * .55));
  drop.style.top = startY + 'px';
  drop.style.height = Math.max(0, top - startY) * grow + 'px';
  drop.style.opacity = top > startY + 4 ? grow : 0;
  seamLine.style.width = clamp((H * .62 - top) / (H * .4)) * 100 + '%';
}

const resizers = [];
export function onResize(fn) { resizers.push(fn); fn(); }
addEventListener('scroll', readScroll, { passive: true });
addEventListener('resize', () => { resizers.forEach(fn => fn()); readScroll(); });
readScroll();
playhead.current = playhead.target;

/* chapter rail */
let activeBeat = 0;
function markRail() { rail.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-current', i === activeBeat)); }
function buildRail() {
  const L = document.documentElement.lang;
  rail.innerHTML = beats.map((b, i) => `<li><button type="button" data-i="${i}"><span>${b.dataset['title' + (L === 'es' ? 'Es' : 'En')]}</span></button></li>`).join('');
  rail.querySelectorAll('button').forEach(btn => btn.onclick = () => {
    const b = beats[+btn.dataset.i];
    scrollTo({ top: b.offsetTop + b.offsetHeight / 2 - innerHeight / 2, behavior: reduce ? 'auto' : 'smooth' });
  });
  markRail();
}
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { activeBeat = beats.indexOf(e.target); markRail(); } }),
  { rootMargin: '-48% 0px -48% 0px' });
beats.forEach(b => io.observe(b));
buildRail();
document.addEventListener('langchange', buildRail);
