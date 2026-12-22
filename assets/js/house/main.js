// The house floats. A lit house in an empty room, and water that comes in.
import * as T from '../../vendor/three.min.js';
import { ROOM, objectVertex, roomFragment, thingFragment, paneFragment, smokeVertex, smokeFragment, skyVertex, skyFragment, waterVertex, waterFragment, screenVertex, rippleFragment, blurFragment, finishFragment } from './shaders.js';
import { lightAt, makeClock } from './clock.js';

const assets = new URL('../../house/', import.meta.url).href;
const canvas = document.getElementById('room');
const query = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches || query.has('still');
// Brightest value held in each light texture; written by the baking script.
const SCALE = { room: .4679, house: .2187, lamp: 3.8122, chair: .1622 };

const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: query.has('still') });
renderer.autoClear = true;
renderer.toneMapping = T.NoToneMapping;
renderer.outputColorSpace = T.LinearSRGBColorSpace;
if (!renderer.extensions.get('EXT_color_buffer_float')) renderer.extensions.get('EXT_color_buffer_half_float');

const scene = new T.Scene();
const camera = new T.PerspectiveCamera(44, 1, .1, 9000);
const mirrorCamera = new T.PerspectiveCamera();
mirrorCamera.matrixAutoUpdate = false;
mirrorCamera.matrixWorldAutoUpdate = false;

const vec = (n) => Array.from({ length: n }, () => new T.Vector3());
const shared = {
  uLow: { value: new T.Vector3() }, uMid: { value: new T.Vector3() }, uHigh: { value: new T.Vector3() },
  uKeyDir: { value: new T.Vector3(0, 1, 0) }, uKeyColor: { value: new T.Vector3() }, uDisc: { value: new T.Vector3() }, uGlow: { value: new T.Vector3() },
  uStars: { value: 0 }, uMoon: { value: 0 }, uTime: { value: 0 }, uLevel: { value: .06 }, uClip: { value: 0 }, uLamp: { value: 1 },
  uHouseInverse: { value: new T.Matrix4() }, uPanePos: { value: vec(3) }, uPaneDir: { value: vec(3) }, uRipple: { value: null },
  uEye: { value: new T.Vector3() }
};
const material = (vertexShader, fragmentShader, uniforms = {}, more = {}) =>
  new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms }, side: T.DoubleSide, toneMapped: false, ...more });

function target(w, h, more = {}) {
  return new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...more });
}

// ---- full-screen passes
const flatCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const flatScene = new T.Scene();
const flat = new T.Mesh(new T.PlaneGeometry(2, 2));
flat.frustumCulled = false;
flatScene.add(flat);
const pass = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
function run(mat, to) {
  flat.material = mat;
  renderer.setRenderTarget(to);
  renderer.render(flatScene, flatCamera);
}

// ---- ripples
const GRID = [130, 225];
let ripples = [target(...GRID), target(...GRID)];
const drops = Array.from({ length: 6 }, () => new T.Vector4(0, 0, 1, 0));
const ripplePass = pass(rippleFragment, { uLast: { value: null }, uTexel: { value: new T.Vector2(1 / GRID[0], 1 / GRID[1]) }, uDrops: { value: drops } });
const waiting = [];
function drop(x, z, radius, strength) { if (waiting.length < 24) waiting.push([x, z, radius, strength]); }
function stepRipples() {
  drops.forEach((d) => { const n = waiting.shift(); if (n) d.set(...n); else d.w = 0; });
  ripplePass.uniforms.uLast.value = ripples[0].texture;
  run(ripplePass, ripples[1]);
  ripples.reverse();
  shared.uRipple.value = ripples[0].texture;
}

// ---- things in the room
const loader = new T.TextureLoader();
const texture = (name, flip = false) => loader.loadAsync(assets + name).then((t) => {
  t.flipY = flip; t.colorSpace = T.NoColorSpace; t.anisotropy = 4; return t;
});

const house = new T.Group();
let chair;
const lookAt = { x: 0, y: 0, tx: 0, ty: 0 };
const PANES = [
  { at: [.36, .80, .958], turn: 0, flip: 0 },
  { at: [.808, .80, -.12], turn: Math.PI / 2, flip: 1 },
  { at: [-.808, .80, -.12], turn: -Math.PI / 2, flip: 0 }
];

async function build() {
  const [gltf, houseAlbedo, houseSky, houseLamp, chairAlbedo, chairSky, roomSky, inside] = await Promise.all([
    new T.GLTFLoader().loadAsync(assets + 'scene.glb'),
    texture('house-albedo.jpg'), texture('house-sky.jpg'), texture('house-lamp.jpg'),
    texture('chair-albedo.jpg'), texture('chair-sky.jpg'), texture('room-sky.jpg'), texture('inside.jpg', true)
  ]);
  const part = (name) => { let m; gltf.scene.traverse((o) => { if (!m && (o.name === name || (o.isMesh && o.parent && o.parent.name === name)) && o.isMesh) m = o; }); return m; };
  const fit = (mesh, mat) => { mesh.material = mat; mesh.frustumCulled = false; mesh.removeFromParent(); return mesh; };

  // The room may arrive as one mesh per surface, so take them all.
  const roomMaterial = material(objectVertex, roomFragment, { uSkyMap: { value: roomSky }, uSkyScale: { value: SCALE.room } });
  const roomParts = [];
  gltf.scene.traverse((o) => { if (o.isMesh && (o.name.startsWith('room') || o.parent.name.startsWith('room'))) roomParts.push(o); });
  roomParts.forEach((o) => scene.add(fit(o, roomMaterial)));

  const houseMaterial = material(objectVertex, thingFragment, { uAlbedo: { value: houseAlbedo }, uSkyMap: { value: houseSky }, uLampMap: { value: houseLamp }, uSkyScale: { value: SCALE.house }, uLampScale: { value: SCALE.lamp } }, { defines: { HOUSE: 1 } });
  const houseParts = [];
  gltf.scene.traverse((o) => { if (o.isMesh && (o.name.startsWith('house') || o.parent.name.startsWith('house'))) houseParts.push(o); });
  houseParts.forEach((o) => house.add(fit(o, houseMaterial)));
  for (const p of PANES) {
    const pane = new T.Mesh(new T.PlaneGeometry(.49, .55), material(objectVertex, paneFragment, { uInside: { value: inside }, uFlip: { value: p.flip } }));
    pane.position.set(...p.at); pane.rotation.y = p.turn; pane.frustumCulled = false; p.mesh = pane; house.add(pane);
  }
  scene.add(house);

  const chairMaterial = material(objectVertex, thingFragment, { uAlbedo: { value: chairAlbedo }, uSkyMap: { value: chairSky }, uSkyScale: { value: SCALE.chair }, uLampMap: { value: null }, uLampScale: { value: 0 } });
  chair = new T.Group();
  const chairParts = [];
  gltf.scene.traverse((o) => { if (o.isMesh && (o.name.startsWith('chair') || o.parent.name.startsWith('chair'))) chairParts.push(o); });
  chairParts.forEach((o) => chair.add(fit(o, chairMaterial)));
  scene.add(chair);
}

const skyDome = new T.Mesh(new T.SphereGeometry(1, 48, 32), material(skyVertex, skyFragment, {}, { depthWrite: false }));
skyDome.frustumCulled = false; skyDome.renderOrder = -1; scene.add(skyDome);

const smoke = new T.Mesh(new T.PlaneGeometry(1, 1), material(smokeVertex, smokeFragment, { uBase: { value: new T.Vector3() }, uRight: { value: new T.Vector3(1, 0, 0) } }, { transparent: true, depthWrite: false }));
smoke.frustumCulled = false; smoke.renderOrder = 5; scene.add(smoke);

const water = new T.Mesh(new T.PlaneGeometry(1, 1), material(waterVertex, waterFragment, { uMirror: { value: null }, uBelow: { value: null }, uSize: { value: new T.Vector2() } }));
water.rotation.x = -Math.PI / 2; water.scale.set(9000, 6000, 1); water.position.z = -3000 + ROOM.halfDepth; water.frustumCulled = false; scene.add(water);

// ---- sizes
let main, mirror, below, bloomA, bloomB, wideA, wideB;
const blurPass = pass(blurFragment, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uCut: { value: 0 } });
const finish = pass(finishFragment, { uScene: { value: null }, uBloom: { value: null }, uBloomWide: { value: null }, uExposure: { value: 1 }, uFade: { value: 0 }, uGrain: { value: 0 }, uSize: { value: new T.Vector2() }, toneMappingExposure: { value: 1 } });
let quality = 1;
function resize() {
  const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
  const most = w * h > 900000 ? 1.5 : 2;
  const ratio = Math.min(window.devicePixelRatio || 1, most) * quality;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  const W = Math.floor(w * ratio), H = Math.floor(h * ratio);
  [main, mirror, below, bloomA, bloomB, wideA, wideB].forEach((t) => t && t.dispose());
  main = target(W, H, { depthBuffer: true, samples: 4 });
  mirror = target(Math.ceil(W * .6), Math.ceil(H * .6), { depthBuffer: true });
  below = target(Math.ceil(W * .5), Math.ceil(H * .5), { depthBuffer: true });
  const q = (n) => [Math.max(2, W / n | 0), Math.max(2, H / n | 0)];
  bloomA = target(...q(4)); bloomB = target(...q(4)); wideA = target(...q(12)); wideB = target(...q(12));
  water.material.uniforms.uSize.value.set(W, H);
  camera.aspect = w / h;
  const side = 17.5 * Math.PI / 180;
  camera.fov = Math.min(60, Math.max(44, 2 * Math.atan(Math.tan(side) / camera.aspect) * 180 / Math.PI));
  camera.near = .1; camera.far = 9000;
}

// ---- movement
const rock = { roll: 0, rollSpeed: 0, pitch: 0, pitchSpeed: 0 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function place(t, dt, level) {
  const afloat = smooth(.17, .55, level);
  rock.rollSpeed += (-rock.roll * 2.6 - rock.rollSpeed * .7) * dt; rock.roll += rock.rollSpeed * dt;
  rock.pitchSpeed += (-rock.pitch * 2.6 - rock.pitchSpeed * .7) * dt; rock.pitch += rock.pitchSpeed * dt;
  house.position.set(
    1.1 + afloat * (.16 * Math.sin(t * .061) - .10),
    Math.max(.25, level + .085 + afloat * (.020 * Math.sin(t * .83) + .011 * Math.sin(t * 1.47 + 1))),
    -2.4 + afloat * (.22 * Math.sin(t * .047 + 1) - .45));
  house.rotation.set(
    afloat * (.016 * Math.sin(t * .71 + .4) + rock.pitch), -.42 + afloat * .13 * Math.sin(t * .053 + .5), afloat * (.024 * Math.sin(t * .59) + .012 + rock.roll), 'YXZ');
  house.updateMatrixWorld(true);
  shared.uHouseInverse.value.copy(house.matrixWorld).invert();
  PANES.forEach((p, i) => {
    if (!p.mesh) return;
    p.mesh.getWorldPosition(shared.uPanePos.value[i]);
    shared.uPaneDir.value[i].set(0, 0, 1).transformDirection(p.mesh.matrixWorld);
  });
  smoke.material.uniforms.uBase.value.set(.42, 2.62, -.38).applyMatrix4(house.matrixWorld);

  const up = smooth(.40, .85, level);
  chair.position.set(
    lerp(-2.0, -3.0 + .35 * Math.sin(t * .043), up),
    Math.max(0, lerp(0, level - .36 + .018 * Math.sin(t * 1.05 + 2), up)),
    lerp(-.6, -1.2 + .5 * Math.sin(t * .031 + 2), up));
  chair.rotation.set(up * (-.36 + .03 * Math.sin(t * .77)), 2.5 + up * (.35 + .25 * Math.sin(t * .037)), up * (.24 + .03 * Math.sin(t * .93 + 1)), 'YXZ');
}

function aim(level) {
  lookAt.x += (lookAt.tx - lookAt.x) * .03; lookAt.y += (lookAt.ty - lookAt.y) * .03;
  const tall = smooth(1.2, .55, camera.aspect);
  camera.position.set(lerp(-.35, .75, tall) + lookAt.x * .28, level + 1.42 + lookAt.y * .10, 7.7);
  camera.rotation.set(0, -lookAt.x * .022, 0);
  camera.updateProjectionMatrix();
  // Shift the lens instead of tilting it, so the walls stay upright.
  camera.projectionMatrix.elements[9] = lerp(lerp(.20, -.02, smooth(0, 2.3, level)), lerp(.10, .0, smooth(0, 2.3, level)), tall);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld(true);
  shared.uEye.value.copy(camera.position);
}

const flipY = new T.Matrix4();
function aimMirror(level) {
  flipY.set(1, 0, 0, 0, 0, -1, 0, 2 * level, 0, 0, 1, 0, 0, 0, 0, 1);
  mirrorCamera.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, flipY);
  mirrorCamera.matrixWorld.copy(mirrorCamera.matrixWorldInverse).invert();
  mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
  mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
}

// ---- touching the water
const ray = new T.Vector3();
let lastTouch = null;
function onWater(event) {
  const r = canvas.getBoundingClientRect();
  ray.set(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2, .5).unproject(camera).sub(camera.position).normalize();
  if (ray.y > -.01) return null;
  const t = (shared.uLevel.value - camera.position.y) / ray.y;
  const x = camera.position.x + ray.x * t, z = camera.position.z + ray.z * t;
  if (Math.abs(x) > 6.4 || z < -13 || z > 8.4) return null;
  return [x, z];
}
function push(x, z, strength) {
  const dx = house.position.x - x, dz = house.position.z - z, d = Math.hypot(dx, dz);
  if (d > 5) return;
  const k = strength / (1 + d * d * .5);
  setTimeout(() => { rock.rollSpeed -= k * dx / (d + .3); rock.pitchSpeed += k * dz / (d + .3); }, d * 260);
}
addEventListener('pointermove', (e) => {
  lookAt.tx = (e.clientX / innerWidth) * 2 - 1; lookAt.ty = 1 - (e.clientY / innerHeight) * 2;
  const p = onWater(e);
  if (p && (!lastTouch || Math.hypot(p[0] - lastTouch[0], p[1] - lastTouch[1]) > .16)) {
    drop(p[0], p[1], .20, .012); push(p[0], p[1], .008); lastTouch = p;
  }
});
canvas.addEventListener('pointerdown', (e) => {
  const p = onWater(e);
  if (p) { drop(p[0], p[1], .30, -.085); push(p[0], p[1], .12); }
});

// ---- one frame
const parseHour = () => {
  const asked = Number(query.get('hour'));
  if (query.has('hour') && asked >= 0 && asked < 24) return asked;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
};
const clock = makeClock(parseHour(), still);
let seconds = 0, before = 0, rippleDebt = 0, nextDrip = 3, slow = 0, frames = 0;

function draw(t, dt) {
  const now = lightAt(clock(t));
  shared.uTime.value = t; shared.uLevel.value = now.level; shared.uLamp.value = now.lamp; shared.uStars.value = now.stars; shared.uMoon.value = now.moon;
  shared.uLow.value.set(...now.low); shared.uMid.value.set(...now.mid); shared.uHigh.value.set(...now.high);
  shared.uKeyDir.value.set(...now.direction).normalize(); shared.uKeyColor.value.set(...now.color); shared.uDisc.value.set(...now.disc); shared.uGlow.value.set(...now.glow);
  water.position.y = now.level;
  place(t, dt, now.level);
  aim(now.level);
  aimMirror(now.level);

  if (t > nextDrip) {
    drop((Math.random() * 2 - 1) * 5.5, Math.random() * 9 - 6, .16, -.035);
    nextDrip = t + 5 + Math.random() * 8;
  }
  if (now.level > .3 && Math.sin(t * .83) > .97) drop(house.position.x + Math.sin(t * 7) * 1.1, house.position.z + Math.cos(t * 7) * 1.1, .3, .0025);
  rippleDebt = Math.min(rippleDebt + dt * 60, 3);
  while (rippleDebt >= 1) { stepRipples(); rippleDebt--; }

  water.visible = false;
  renderer.setRenderTarget(below); shared.uClip.value = 0; renderer.render(scene, camera);
  renderer.setRenderTarget(mirror); shared.uClip.value = 1; renderer.render(scene, mirrorCamera);
  water.visible = true; shared.uClip.value = 0;
  water.material.uniforms.uMirror.value = mirror.texture; water.material.uniforms.uBelow.value = below.texture;
  renderer.setRenderTarget(main); renderer.render(scene, camera);

  const u = blurPass.uniforms;
  const blur = (from, to, x, y, cut) => { u.uFrom.value = from.texture; u.uStep.value.set(x, y); u.uCut.value = cut; run(blurPass, to); };
  blur(main, bloomA, 1 / bloomA.width, 0, .75 / now.exposure); blur(bloomA, bloomB, 0, 1 / bloomB.height, 0);
  blur(bloomB, wideA, 1 / wideA.width, 0, 0); blur(wideA, wideB, 0, 1 / wideB.height, 0);
  finish.uniforms.uScene.value = main.texture; finish.uniforms.uBloom.value = bloomB.texture; finish.uniforms.uBloomWide.value = wideB.texture;
  finish.uniforms.uExposure.value = now.exposure; finish.uniforms.uFade.value = still ? 1 : smooth(0, 3.5, t); finish.uniforms.uGrain.value = still ? 0 : (t * 60 | 0) % 64;
  run(finish, null);
}

function frame(time) {
  const dt = Math.min(.05, (time - before) / 1000 || .016);
  // If the device cannot keep up, draw fewer pixels.
  if (frames++ > 20 && time - before > 30) { if (++slow > 45 && quality > .5) { quality *= .8; slow = 0; resize(); } } else slow = Math.max(0, slow - .5);
  before = time; seconds += dt;
  draw(seconds, dt);
  requestAnimationFrame(frame);
}

build().then(() => {
  resize();
  new ResizeObserver(() => { resize(); if (still) draw(20, 0); }).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => document.documentElement.classList.replace('ready', 'failed'));
  if (still) { for (let i = 0; i < 2; i++) stepRipples(); draw(20, 0); } else requestAnimationFrame(frame);
  document.documentElement.classList.add('ready');
});
