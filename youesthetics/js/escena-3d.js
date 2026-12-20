/* =================================================================
   3D version of the story (used while there is no real video).
   Scroll is the playhead: everything here is a function of p (0..1).
   ================================================================= */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clamp, range, ease, easeOut, lerp, reduce, small, playhead, onResize } from './historia.js';

const params = new URLSearchParams(location.search);

/* Quality tiers: start from a guess about the device, then let the
   measured frame rate step it down (see governor() below).
   Force one with ?quality=high|medium|low */
const TIERS = {
  high:   { pr: 2,    shadows: true,  shadowMap: 1024, glass: true,  dust: 1,  frost: 1,   steam: 1 },
  medium: { pr: 1.25, shadows: true,  shadowMap: 512,  glass: false, dust: .5, frost: .6,  steam: .6 },
  low:    { pr: 1,    shadows: false, shadowMap: 256,  glass: false, dust: 0,  frost: .35, steam: .4 },
};
const ORDER = ['high', 'medium', 'low'];
function guessTier() {
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
  if (small && (mem <= 3 || cores <= 4)) return 'low';
  if (small || mem <= 4 || cores <= 4) return 'medium';
  return 'high';
}
let tierName = TIERS[params.get('quality')] ? params.get('quality') : guessTier();
let quality = TIERS[tierName];

const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pr));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0d0f);
scene.fog = new THREE.Fog(0x0c0d0f, 12, 30);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.03;

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 100);

const M = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; };
const std = (color, roughness = .8, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

/* ---------- procedural textures ---------- */
function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = 4;
  return t;
}
const concrete = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#7a7975'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 40 + Math.random() * 140;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const v = Math.random() < .5 ? '0,0,0' : '255,255,255';
    grd.addColorStop(0, `rgba(${v},${.05 + Math.random() * .07})`); grd.addColorStop(1, `rgba(${v},0)`);
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }
  for (let i = 0; i < 26000; i++) {
    const s = Math.random() * 255 | 0;
    g.fillStyle = `rgba(${s},${s},${s},${Math.random() * .08})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }
}, [3, 1.5]);
const wood = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#4a3a31'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 64) {
    g.fillStyle = `hsl(22,${18 + Math.random() * 10}%,${22 + Math.random() * 8}%)`; g.fillRect(x, 0, 64, h);
    for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(0,0,0,${Math.random() * .12})`; g.beginPath(); const gx = x + Math.random() * 64; g.moveTo(gx, 0); g.bezierCurveTo(gx + 6, h * .3, gx - 6, h * .6, gx + 3, h); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, 0, 2, h);
  }
}, [4, 4]);
const softDot = canvasTex(64, 64, (g) => {
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
});

/* ---------- the room ---------- */
const floor = M(new THREE.PlaneGeometry(14, 12), std(0xffffff, .62, 0, { map: wood }), false);
floor.rotation.x = -Math.PI / 2; floor.position.z = 1; scene.add(floor);
const wallMat = std(0xffffff, .95, 0, { map: concrete });
const back = M(new THREE.PlaneGeometry(14, 7), wallMat, false); back.position.set(0, 3.5, -4); scene.add(back);
const left = M(new THREE.PlaneGeometry(12, 7), wallMat, false); left.rotation.y = Math.PI / 2; left.position.set(-6, 3.5, 1); scene.add(left);
const right = M(new THREE.PlaneGeometry(12, 7), wallMat, false); right.rotation.y = -Math.PI / 2; right.position.set(6, 3.5, 1); scene.add(right);
const rug = M(new THREE.CircleGeometry(2.3, 64), std(0xd9cec3, 1), false); rug.rotation.x = -Math.PI / 2; rug.position.set(1.3, .006, -1.0); scene.add(rug);

/* ---------- the neon sign: drawn on a canvas, re-drawn as you scroll ---------- */
const NW = 1400, NH = 640;
const neonCanvas = document.createElement('canvas'); neonCanvas.width = NW; neonCanvas.height = NH;
const nc = neonCanvas.getContext('2d');
const neonTex = new THREE.CanvasTexture(neonCanvas); neonTex.colorSpace = THREE.SRGBColorSpace;
const neon = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4 * NH / NW),
  new THREE.MeshBasicMaterial({ map: neonTex, transparent: true, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }));
neon.position.set(0, 3.75, -3.97); scene.add(neon);
let fontsReady = false;
document.fonts.load('330px "Sacramento"').then(() => document.fonts.load('400 80px "Jost"')).then(() => { fontsReady = true; lastNeonKey = ''; });

function glow(text, x, y, strength) {
  nc.globalAlpha = strength;
  nc.shadowColor = 'rgba(70,236,255,1)';
  nc.fillStyle = '#7ef4ff'; nc.strokeStyle = '#7ef4ff'; nc.lineWidth = 3;
  nc.shadowBlur = 70; nc.fillText(text, x, y); nc.strokeText(text, x, y);
  nc.shadowBlur = 26; nc.fillText(text, x, y);
  nc.shadowBlur = 6; nc.fillStyle = '#f0ffff'; nc.fillText(text, x, y);
  nc.shadowBlur = 0; nc.globalAlpha = 1;
}
let lastNeonKey = '';
function drawNeon(youP, estP, hum) {
  const flickerKey = estP > 0 && estP < 1 ? Math.random().toFixed(1) : '';
  const key = `${youP.toFixed(3)}|${estP.toFixed(3)}|${hum.toFixed(2)}|${flickerKey}|${fontsReady}`;
  if (key === lastNeonKey) return; lastNeonKey = key;
  nc.clearRect(0, 0, NW, NH);
  // "You" — written left to right, like a hand drawing the tube
  nc.font = '340px "Sacramento"'; nc.textAlign = 'center'; nc.textBaseline = 'alphabetic';
  const yx = NW / 2 - 70, yy = 360;
  nc.fillStyle = 'rgba(170,220,230,.09)'; nc.fillText('You', yx, yy);
  if (youP > 0) {
    const w = nc.measureText('You').width + 140;
    nc.save(); nc.beginPath(); nc.rect(yx - w / 2, 0, w * youP, NH); nc.clip();
    glow('You', yx, yy, hum); nc.restore();
  }
  // "ESTHETICS" — each letter stutters on, like real neon
  nc.font = '400 84px "Jost"'; nc.textAlign = 'left';
  const word = 'ESTHETICS', gap = 30;
  const widths = [...word].map(ch => nc.measureText(ch).width);
  let x = NW / 2 - (widths.reduce((a, b) => a + b, 0) + gap * (word.length - 1)) / 2 + 250;
  [...word].forEach((ch, i) => {
    nc.fillStyle = 'rgba(170,220,230,.09)'; nc.fillText(ch, x, 545);
    const lit = clamp(estP * word.length - i);
    const on = lit >= 1 || (lit > 0 && Math.random() < lit);
    if (on) glow(ch, x, 545, hum);
    x += widths[i] + gap;
  });
  neonTex.needsUpdate = true;
}
const neonLight = new THREE.PointLight(0x4ff0ff, 0, 11, 1.4); neonLight.position.set(0, 3.6, -3.3); scene.add(neonLight);

/* ---------- treatment bed ---------- */
const bed = new THREE.Group(); bed.position.set(1.3, 0, -1.3); scene.add(bed);
const bedProc = new THREE.Group(); bed.add(bedProc);           // hidden if models/camilla.glb is supplied
const chrome = std(0xdddddd, .22, 1);
const leather = new THREE.MeshPhysicalMaterial({ color: 0xf1eee9, roughness: .42, sheen: .5, sheenRoughness: .6, sheenColor: new THREE.Color(0xffffff) });
const piping = std(0xc9c1b7, .55);
// upholstered top with a piped seam, and a tilted headrest
const pad = M(new RoundedBoxGeometry(3.4, .2, 1.0, 6, .09), leather); pad.position.y = .74; bedProc.add(pad);
const seam = M(new RoundedBoxGeometry(3.43, .028, 1.03, 3, .014), piping); seam.position.y = .655; bedProc.add(seam);
const head = new THREE.Group(); head.position.set(-1.62, .86, 0); head.rotation.z = -.28; bedProc.add(head);
head.add(M(new RoundedBoxGeometry(.95, .18, 1.0, 6, .08), leather));
const hSeam = M(new RoundedBoxGeometry(.98, .026, 1.03, 3, .013), piping); hSeam.position.y = -.08; head.add(hSeam);
for (const z of [-.32, .32]) { const arm = M(new THREE.CylinderGeometry(.018, .018, .34, 10), chrome); arm.rotation.z = Math.PI / 2 - .5; arm.position.set(-1.25, .7, z); bedProc.add(arm); }
// frame: board, splayed chrome legs, stretchers and a shelf with rolled towels
const board = M(new RoundedBoxGeometry(3.2, .07, .86, 3, .02), std(0x2a2624, .45)); board.position.y = .61; bedProc.add(board);
for (const x of [-1.38, 1.38]) for (const z of [-.33, .33]) {
  const leg = M(new THREE.CylinderGeometry(.03, .022, .6, 16), chrome);
  leg.position.set(x * 1.02, .3, z * 1.04); leg.rotation.set(z * .12, 0, -x * .025); bedProc.add(leg);
  const tip = M(new THREE.CylinderGeometry(.03, .03, .025, 16), std(0x1a1a1a, .7)); tip.position.set(x * 1.04, .012, z * 1.08); bedProc.add(tip);
}
for (const z of [-.34, .34]) { const bar = M(new THREE.CylinderGeometry(.014, .014, 2.8, 10), chrome); bar.rotation.z = Math.PI / 2; bar.position.set(0, .2, z); bedProc.add(bar); }
const bShelf = M(new RoundedBoxGeometry(2.7, .03, .62, 3, .012), std(0xf4f2ef, .4)); bShelf.position.y = .215; bedProc.add(bShelf);
[0xefe4da, 0x8b5e4a, 0xefe4da, 0xefe4da].forEach((c, i) => {
  const t = M(new THREE.CylinderGeometry(.075, .075, .5, 24), std(c, 1)); t.rotation.x = Math.PI / 2; t.position.set(-.9 + i * .17, .305, 0); bedProc.add(t);
});
// paper sheet that rolls out across the bed
const roll = M(new THREE.CylinderGeometry(.09, .09, .92, 32), std(0xffffff, .9)); roll.rotation.x = Math.PI / 2; roll.position.set(1.78, .76, 0); bed.add(roll);
const sheetPivot = new THREE.Group(); sheetPivot.position.set(1.72, .83, 0); bed.add(sheetPivot);
const sheet = M(new THREE.BoxGeometry(2.55, .012, .88), std(0xffffff, .95), false); sheet.position.x = -1.275; sheetPivot.add(sheet);
const towels = new THREE.Group(); towels.position.set(1.2, .84, 0); bed.add(towels);
[[0x8b5e4a, 0], [0xefe4da, .09]].forEach(([c, y]) => { const t = M(new RoundedBoxGeometry(.55, .09, .4, 3, .04), std(c, 1)); t.position.y = y + .05; towels.add(t); });

/* ---------- wax station ---------- */
const cart = new THREE.Group(); cart.position.set(-2.6, 0, -1.6); scene.add(cart);
const white = std(0xf4f2ef, .35);
const top = M(new RoundedBoxGeometry(1.2, .05, .62, 3, .02), white); top.position.y = .95; cart.add(top);
const shelf = M(new RoundedBoxGeometry(1.2, .04, .62, 3, .02), white); shelf.position.y = .42; cart.add(shelf);
for (const [x, z] of [[-.56, -.27], [.56, -.27], [-.56, .27], [.56, .27]]) {
  const leg = M(new THREE.CylinderGeometry(.018, .018, .92, 12), chrome); leg.position.set(x, .48, z); cart.add(leg);
  const wheel = M(new THREE.SphereGeometry(.035, 12, 8), std(0x222222, .6)); wheel.position.set(x, .035, z); cart.add(wheel);
}
[0xefe4da, 0x8b5e4a, 0xefe4da].forEach((c, i) => { const t = M(new RoundedBoxGeometry(.5, .08, .36, 3, .035), std(c, 1)); t.position.set(-.25, .49 + i * .085, 0); cart.add(t); });

const warmer = new THREE.Group(); warmer.position.set(-.25, .975, 0); cart.add(warmer);
const warmerProc = new THREE.Group(); warmer.add(warmerProc);   // hidden if models/calentador.glb is supplied
const v2 = pts => pts.map(([x, y]) => new THREE.Vector2(x, y));
// turned (lathe) profiles: a soft-shouldered base and a pot with a rolled lip
const wBase = M(new THREE.LatheGeometry(v2([[0, 0], [.31, 0], [.332, .015], [.338, .07], [.325, .11], [.29, .125], [0, .125]]), 64), std(0x2a2a2d, .32, .35));
warmerProc.add(wBase);
const potWall = M(new THREE.LatheGeometry(v2([[0, .005], [.232, .005], [.248, .025], [.258, .2], [.264, .32], [.278, .338], [.29, .346], [.286, .356], [.27, .352], [.258, .335]]), 72),
  std(0xd9d9d9, .2, .95, { side: THREE.DoubleSide }));
potWall.position.y = .12; warmerProc.add(potWall);
const dial = M(new THREE.CylinderGeometry(.034, .038, .03, 24), chrome); dial.rotation.x = Math.PI / 2; dial.position.set(-.06, .065, .325); warmerProc.add(dial);
const dialMark = M(new THREE.BoxGeometry(.006, .03, .006), std(0x111111)); dialMark.position.set(-.06, .08, .342); warmerProc.add(dialMark);
const ledMat = new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff6a1a, emissiveIntensity: 0 });
const led = M(new THREE.SphereGeometry(.011, 12, 8), ledMat, false); led.position.set(.07, .07, .328); warmerProc.add(led);
const WAX_SOLID = new THREE.Color(0xf2c6bf), WAX_MELT = new THREE.Color(0xd99a4e);
const waxMat = new THREE.MeshPhysicalMaterial({ color: WAX_SOLID.clone(), roughness: .6, clearcoat: 0, clearcoatRoughness: .1 });
const wax = M(new THREE.CylinderGeometry(.245, .245, 1, 48), waxMat, false); warmer.add(wax);
// hard-wax beads that melt away
const BEADS = 70, beadMat = std(0xf2c6bf, .45);
const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(.034, 10, 8), beadMat, BEADS);
const beadPos = []; const dummy = new THREE.Object3D();
for (let i = 0; i < BEADS; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * .2; beadPos.push([Math.cos(a) * r, .16 + Math.random() * .2, Math.sin(a) * r]); }
beads.castShadow = true; warmer.add(beads);
// spatula + the drip it pulls up
const spatula = new THREE.Group(); warmer.add(spatula);
const stick = M(new THREE.BoxGeometry(.07, .78, .012), std(0xd8b78a, .8)); stick.position.y = .39; spatula.add(stick);
const dripMat = new THREE.MeshPhysicalMaterial({ color: WAX_MELT, roughness: .15, clearcoat: 1 });
const drip = M(new THREE.CapsuleGeometry(.022, 1, 6, 12), dripMat, false); spatula.add(drip);
const blob = M(new THREE.SphereGeometry(.045, 16, 12), dripMat, false); blob.scale.set(1.3, .8, .5); spatula.add(blob);
// steam
const steam = [];
for (let i = 0; i < 14; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  s.userData.o = Math.random(); s.userData.x = (Math.random() - .5) * .25; warmer.add(s); steam.push(s);
}

/* ---------- ice globes ---------- */
const tray = M(new RoundedBoxGeometry(.48, .03, .34, 3, .012), std(0x8b5e4a, .5)); tray.position.set(.32, .99, 0); cart.add(tray);
const iceMat = new THREE.MeshPhysicalMaterial({ color: 0xdff6ff, transmission: 1, thickness: .35, roughness: .04, ior: 1.45, attenuationColor: new THREE.Color(0x9fdcff), attenuationDistance: .8 });
// cheaper stand-in for the glass on slower devices
const iceLite = new THREE.MeshStandardMaterial({ color: 0xcfeeff, roughness: .05, metalness: .1, transparent: true, opacity: .6, envMapIntensity: 1.6 });
const globes = [], globeMeshes = [];
for (const [x, z, ry] of [[.22, -.05, .35], [.42, .06, -.25]]) {
  const g = new THREE.Group(); g.position.set(x, 1.1, z); g.rotation.y = ry; cart.add(g);
  const ball = M(new THREE.SphereGeometry(.085, 32, 24), iceMat); g.add(ball);
  const wand = M(new THREE.CylinderGeometry(.018, .024, .26, 20), iceMat); wand.rotation.x = Math.PI / 2 - .2; wand.position.set(0, .02, .16); g.add(wand);
  globes.push(g); globeMeshes.push(ball, wand);
}
const iceLight = new THREE.PointLight(0xa8e4ff, 0, 3, 1.5); iceLight.position.set(-2.2, 1.6, -1.0); scene.add(iceLight);
const FROST = 220, frostGeo = new THREE.BufferGeometry(), frostArr = new Float32Array(FROST * 3);
for (let i = 0; i < FROST; i++) { frostArr[i * 3] = -2.28 + (Math.random() - .5) * .9; frostArr[i * 3 + 1] = 1.0 + Math.random() * .8; frostArr[i * 3 + 2] = -1.6 + (Math.random() - .5) * .7; }
frostGeo.setAttribute('position', new THREE.BufferAttribute(frostArr, 3));
const frost = new THREE.Points(frostGeo, new THREE.PointsMaterial({ map: softDot, color: 0xe6f8ff, size: .025, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(frost);

/* ---------- details that make it a room ---------- */
const shelfMat = std(0xf2efea, .5);
[1.55, 2.25].forEach((y, k) => {
  const s = M(new THREE.BoxGeometry(.3, .04, 2.0), shelfMat); s.position.set(-5.84, y, -1.7); scene.add(s);
  for (let i = 0; i < 6; i++) {
    const h = .14 + Math.random() * .16, r = .035 + Math.random() * .03;
    const c = [0xefe4da, 0x8b5e4a, 0xffffff, 0xc7935c, 0x1b2552][(i + k * 2) % 5];
    const b = M(new THREE.CylinderGeometry(r, r, h, 20), std(c, .35, 0)); b.position.set(-5.84, y + .02 + h / 2, -2.5 + i * .3); scene.add(b);
    const cap = M(new THREE.CylinderGeometry(r * .5, r * .5, .04, 12), chrome); cap.position.set(-5.84, y + .04 + h, -2.5 + i * .3); scene.add(cap);
  }
});
const plant = new THREE.Group(); plant.position.set(-4.9, 0, -3.1); scene.add(plant);
const plantProc = new THREE.Group(); plant.add(plantProc);     // hidden if models/planta is supplied
const pot = M(new THREE.CylinderGeometry(.32, .25, .62, 32), std(0xa8755c, .85)); pot.position.y = .31; plantProc.add(pot);
for (let i = 0; i < 11; i++) {
  const leaf = M(new THREE.SphereGeometry(.5, 16, 10), std(0x3d6648, .7)); const a = i / 11 * Math.PI * 2;
  leaf.scale.set(.12, .75 + Math.random() * .35, .03); leaf.position.set(Math.cos(a) * .14, 1.05, Math.sin(a) * .14);
  leaf.rotation.set(Math.sin(a) * .45, -a, Math.cos(a) * .45); plantProc.add(leaf);
}
// empty spot beside the bed, for an optional side table (+ vase on top)
const sideSpot = new THREE.Group(); sideSpot.position.set(3.75, 0, -2.0); scene.add(sideSpot);
const vaseSpot = new THREE.Group(); sideSpot.add(vaseSpot);
const lamp = new THREE.Group(); lamp.position.set(4.5, 0, -3); scene.add(lamp);
const pole = M(new THREE.CylinderGeometry(.025, .025, 1.85, 12), std(0x1c1c1e, .4, .8)); pole.position.y = .92; lamp.add(pole);
const foot = M(new THREE.CylinderGeometry(.25, .25, .03, 32), std(0x1c1c1e, .4, .8)); foot.position.y = .015; lamp.add(foot);
const shadeMat = std(0xefe4da, .9, 0, { side: THREE.DoubleSide, emissive: 0xffb877, emissiveIntensity: 0 });
const shade = M(new THREE.CylinderGeometry(.3, .42, .42, 40, 1, true), shadeMat, false); shade.position.y = 1.85; lamp.add(shade);
const lampLight = new THREE.PointLight(0xffc38a, 0, 9, 1.6); lampLight.position.set(4.5, 1.8, -3); scene.add(lampLight);
const spot = new THREE.SpotLight(0xfff1e2, 0, 14, .5, .65, 1.3); spot.position.set(1.0, 5.8, 1.4); spot.target = bed; spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0004; scene.add(spot);

// dust caught in the light
const DUST = small ? 160 : 320, dustGeo = new THREE.BufferGeometry(), dustArr = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) { dustArr[i * 3] = (Math.random() - .5) * 10; dustArr[i * 3 + 1] = Math.random() * 5.5; dustArr[i * 3 + 2] = -3.8 + Math.random() * 7; }
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustArr, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: softDot, color: 0xbff8ff, size: .03, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(dust);

/* =================================================================
   Real models (optional). models/manifest.json lists .glb/.gltf files
   per slot; each one is scaled to fit its slot and replaces the
   procedural version. With an empty manifest the scene stays as is.
   ================================================================= */
const SLOTS = {
  camilla:    { parent: bed,      hide: bedProc,    size: [3.5, .95, 1.05] },
  calentador: { parent: warmer,   hide: warmerProc, size: [.68, .48, .68] },
  planta:     { parent: plant,    hide: plantProc,  size: [1.3, 2.0, 1.3] },
  mesita:     { parent: sideSpot, hide: null,       size: [.7, .66, .7] },
  jarron:     { parent: vaseSpot, hide: null,       size: [.28, .42, .28] },
};
function fitInto(obj, size) {
  const box = new THREE.Box3().setFromObject(obj), s = box.getSize(new THREE.Vector3());
  obj.scale.multiplyScalar(Math.min(size.x / s.x, size.y / s.y, size.z / s.z));
  box.setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= box.min.y;
  return box.setFromObject(obj).getSize(s);
}
const gltfLoader = new GLTFLoader();
fetch('models/manifest.json').then(r => (r.ok ? r.json() : {})).catch(() => ({})).then(list => {
  for (const [name, entry] of Object.entries(list)) {
    const slot = SLOTS[name];
    if (!slot || !entry || !entry.url) continue;
    gltfLoader.load(entry.url, ({ scene: model }) => {
      model.rotation.y = entry.rotateY || 0;
      model.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
      const fitted = fitInto(model, new THREE.Vector3(...(entry.size || slot.size)));
      if (name === 'mesita') vaseSpot.position.y = fitted.y;     // the vase sits on the table
      if (slot.hide) slot.hide.visible = false;
      slot.parent.add(model);
      applyQuality();
    }, undefined, err => console.warn(`[models] ${name}: could not load ${entry.url}`, err));
  }
});

/* =================================================================
   Adaptive quality
   ================================================================= */
let lastShadowState = renderer.shadowMap.enabled;
function applyQuality() {
  quality = TIERS[tierName];
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pr));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = quality.shadows;
  spot.castShadow = quality.shadows;
  if (spot.shadow.mapSize.x !== quality.shadowMap) {
    spot.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
    if (spot.shadow.map) { spot.shadow.map.dispose(); spot.shadow.map = null; }
  }
  if (lastShadowState !== quality.shadows) {   // shaders must be rebuilt when shadows toggle
    scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => (m.needsUpdate = true)); });
    lastShadowState = quality.shadows;
  }
  globeMeshes.forEach(m => (m.material = quality.glass ? iceMat : iceLite));
  dustGeo.setDrawRange(0, Math.floor(DUST * quality.dust));
  frostGeo.setDrawRange(0, Math.floor(FROST * quality.frost));
  steam.forEach((s, i) => (s.visible = i < steam.length * quality.steam));
  document.documentElement.dataset.quality = tierName;
}
// Watch the real frame rate for a few seconds; step down while it is too low.
let fpsStart = 0, fpsFrames = 0, settled = params.has('quality');
function governor(now) {
  if (settled || document.hidden) { fpsStart = 0; return; }
  if (!fpsStart) { fpsStart = now; fpsFrames = 0; return; }
  fpsFrames++;
  const elapsed = now - fpsStart;
  if (elapsed < 2500) return;
  const fps = fpsFrames * 1000 / elapsed, i = ORDER.indexOf(tierName);
  if (fps < 42 && i < ORDER.length - 1) { tierName = ORDER[i + 1]; applyQuality(); fpsStart = 0; }
  else settled = true;
  console.info(`[quality] ${fps.toFixed(0)} fps → ${tierName}`);
}

/* =================================================================
   Neon hum: synthesized with Web Audio, off until the visitor turns it on.
   Louder when the camera is near the sign; crackles while letters flicker.
   ================================================================= */
const soundBtn = document.getElementById('sound');
let audio = null;
function startAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(master);
  for (const [type, f, g] of [['sine', 60, .5], ['sawtooth', 120, .16], ['sine', 180, .12], ['square', 240, .025]]) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const gain = ctx.createGain(); gain.gain.value = g; o.connect(gain).connect(lp); o.start();
  }
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = .8;
  const crackle = ctx.createGain(); crackle.gain.value = 0;
  noise.connect(bp).connect(crackle).connect(ctx.destination); noise.start();
  return { ctx, master, crackle };
}
soundBtn.addEventListener('click', () => {
  const on = soundBtn.getAttribute('aria-pressed') !== 'true';
  soundBtn.setAttribute('aria-pressed', String(on));
  if (on && !audio) audio = startAudio();
  if (audio) (on ? audio.ctx.resume() : audio.ctx.suspend());
});
function updateAudio(neonOn, flickering, dist) {
  if (!audio || audio.ctx.state !== 'running') return;
  const t = audio.ctx.currentTime, near = clamp(1 - (dist - 1.5) / 11);
  audio.master.gain.setTargetAtTime(playhead.visible ? neonOn * (.25 + .75 * near) * .09 : 0, t, .08);
  audio.crackle.gain.setTargetAtTime(playhead.visible && flickering && Math.random() < .35 ? .05 * near : 0, t, .01);
}

/* =================================================================
   Camera: keyframes on the scroll timeline, eased in and out so
   the camera settles while you read each chapter.
   ================================================================= */
const shots = [
  [0.00, [0, 3.75, 1.3],    [0, 3.25, -4]],   // sign sits in the upper half, above the hero text
  [0.10, [0, 3.65, 2.5],    [0, 3.1, -4]],
  [0.24, [0.6, 2.7, 8.0],   [0, 1.8, -2]],
  [0.33, [-1.4, 2.3, 0.7],  [-2.8, 1.1, -1.6]],
  [0.43, [-2.4, 2.15, -0.75],[-2.85, 1.15, -1.6]],   // looking down into the pot
  [0.52, [-1.0, 2.8, 4.2],  [1.2, 0.8, -1.2]],
  [0.61, [3.9, 1.95, 1.5],  [0.9, 0.85, -1.3]],
  [0.68, [-0.9, 1.7, 0.0],  [-2.25, 1.1, -1.55]],
  [0.77, [-1.78, 1.36, -0.85], [-2.25, 1.1, -1.6]],
  [0.88, [0, 3.5, 10.5],    [0, 1.05, -2]],   // room high in the frame, floor under the closing text
  [1.00, [0, 3.6, 5.5],     [0, 3.4, -4]],
].map(([p, pos, look]) => ({ p, pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...look) }));
const lookAt = new THREE.Vector3(), pointer = new THREE.Vector2(), sway = new THREE.Vector2();
addEventListener('pointermove', e => pointer.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5), { passive: true });
function placeCamera(p) {
  let i = 0; while (i < shots.length - 2 && p > shots[i + 1].p) i++;
  const a = shots[i], b = shots[i + 1], t = ease(range(p, a.p, b.p));
  camera.position.lerpVectors(a.pos, b.pos, t);
  lookAt.lerpVectors(a.look, b.look, t);
  if (!reduce) { sway.lerp(pointer, .04); camera.position.x += sway.x * .25; camera.position.y -= sway.y * .15; }
  // portrait screens: step back so the shot still fits
  if (camera.aspect < 1) {
    dir.subVectors(camera.position, lookAt).normalize();
    camera.position.addScaledVector(dir, (1 / camera.aspect - 1) * 2.2);
    lookAt.y -= 1.2 * (1 - range(p, .12, .26));   // lift the sign above the hero text on phones
  }
  camera.lookAt(lookAt);
}
const dir = new THREE.Vector3();

/* =================================================================
   One frame of the film at time p
   ================================================================= */
function frame(p, time) {
  const youP = ease(range(p, .015, .075));
  const estP = range(p, .07, .12);
  const neonOn = .75 * youP + .25 * clamp(estP * 1.3);
  const hum = reduce ? 1 : .94 + .06 * Math.sin(time * 9) * Math.sin(time * 2.3);
  const room = ease(range(p, .12, .24));
  const melt = range(p, .30, .44);
  const lift = ease(range(p, .39, .49));
  const towel = easeOut(range(p, .50, .60));
  const ice = ease(range(p, .64, .76));
  const fin = ease(range(p, .80, .92));

  drawNeon(youP, estP, hum);
  neonLight.intensity = neonOn * (9 + 4 * fin) * hum;

  // the lights come up when you step in
  scene.environmentIntensity = .02 + .3 * room;
  lampLight.intensity = 6 * room;
  shadeMat.emissiveIntensity = 1.6 * room;
  spot.intensity = 55 * room;

  // wax: beads melt into a glossy pool, then the spatula pulls a ribbon of honey
  const level = lerp(.05, .23, easeOut(melt));
  wax.scale.y = level; wax.position.y = .125 + level / 2;
  waxMat.color.lerpColors(WAX_SOLID, WAX_MELT, ease(melt));
  waxMat.roughness = lerp(.6, .12, melt); waxMat.clearcoat = melt;
  const beadScale = 1 - easeOut(clamp(melt * 1.25));
  beadMat.color.lerpColors(WAX_SOLID, WAX_MELT, melt * .6);
  for (let i = 0; i < BEADS; i++) {
    const [x, y, z] = beadPos[i];
    dummy.position.set(x, Math.max(y - melt * .25, .13 + level), z);
    dummy.scale.setScalar(Math.max(beadScale, .0001)); dummy.updateMatrix(); beads.setMatrixAt(i, dummy.matrix);
  }
  beads.instanceMatrix.needsUpdate = true;
  spatula.position.set(lerp(.05, .14, lift), lerp(-.05, .55, lift), 0);
  spatula.rotation.z = lerp(.3, .62, lift);
  ledMat.emissiveIntensity = range(p, .26, .30) * (reduce ? 3 : 2.4 + .6 * Math.sin(time * 3));
  const ribbon = lift * .24;
  drip.visible = blob.visible = lift > .02 && p < .6;          // the ribbon belongs to the wax chapter only
  drip.scale.set(1, Math.max(ribbon, .001), 1); drip.position.y = -ribbon / 2 + .02;
  blob.position.y = -ribbon;
  steam.forEach(s => {
    const t = (time * .18 + s.userData.o) % 1;
    s.position.set(s.userData.x + Math.sin(t * 6 + s.userData.o * 9) * .04, .42 + t * .7, 0);
    s.scale.setScalar(.12 + t * .35);
    s.material.opacity = melt * (1 - t) * .22 * (1 - fin);
  });

  // the bed is made: paper rolls out, towels land
  sheet.visible = towel > .001;
  sheetPivot.scale.x = Math.max(towel, .001);
  roll.scale.set(lerp(1, .7, towel), 1, lerp(1, .7, towel));
  roll.rotation.y = -towel * 20;
  towels.position.y = .84 + (1 - easeOut(range(p, .55, .62))) * 1.2;
  towels.visible = p > .55;

  // ice globes frost over and the room cools
  iceMat.roughness = iceLite.roughness = lerp(.04, .26, ice);
  iceLite.opacity = lerp(.6, .8, ice);
  iceLight.intensity = ice * 3.5 * (1 - fin * .7);
  frost.material.opacity = ice * .9 * (1 - fin);
  const fa = frostGeo.attributes.position.array;
  for (let i = 0; i < FROST; i++) { fa[i * 3 + 1] -= .0016; if (fa[i * 3 + 1] < .98) fa[i * 3 + 1] = 1.8; }
  frostGeo.attributes.position.needsUpdate = true;
  globes.forEach((g, i) => { g.position.y = 1.1 + Math.sin(time * 1.2 + i) * .004 * ice; });

  dust.rotation.y = time * .01;
  placeCamera(p);
  updateAudio(neonOn, estP > 0 && estP < 1, camera.position.distanceTo(neon.position));
  renderer.render(scene, camera);
}


/* =================================================================
   Run
   ================================================================= */
onResize(() => {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 56 : 40;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
applyQuality();
const clock = new THREE.Clock();
let shown = false;
renderer.setAnimationLoop(now => {
  if (!playhead.visible) {
    canvas.style.visibility = 'hidden';
    if (audio) audio.master.gain.setTargetAtTime(0, audio.ctx.currentTime, .1);
    return;
  }
  canvas.style.visibility = 'visible';
  if (clock.getElapsedTime() > 1.5) governor(now);
  frame(playhead.tick(), clock.getElapsedTime());
  if (!shown && (fontsReady || clock.getElapsedTime() > 3)) { shown = true; window.pageReady?.(); }
});
