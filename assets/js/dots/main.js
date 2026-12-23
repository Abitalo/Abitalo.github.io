// The same dots. A machine keeps sorting them by colour; where someone stays, they are a painting.
const version = new URL(import.meta.url).search; // from index.html, passed on to every file loaded here
const { paintings } = await import(`./paintings.js${version}`);

const root = document.documentElement, canvas = document.getElementById('dots'), picks = document.getElementById('picks');
const query = new URLSearchParams(location.search), still = matchMedia('(prefers-reduced-motion: reduce)').matches || query.has('still');
const base = new URL('../../paintings/', import.meta.url).href;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function random(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- drawing: every dot is one point, shaded as a touch of paint when it is in the painting
const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
if (!gl) throw new Error('WebGL 2 is not available');
const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
const program = gl.createProgram();
gl.attachShader(program, shader(gl.VERTEX_SHADER, `#version 300 es
in vec2 aPlace; in float aIn; in vec3 aColor; in vec4 aSeed; uniform vec2 uSize; uniform float uDot, uScale, uTime;
out vec3 vColor; out float vIn, vRadius; out vec2 vTurn;
void main() {
  // In the painting a dot is alive: it breathes a little. Sorted, it is exact.
  vec2 p = aPlace + aIn * uDot * .10 * vec2(sin(uTime * (.5 + aSeed.x) + aSeed.y * 6.28), cos(uTime * (.4 + aSeed.y) + aSeed.x * 6.28));
  gl_Position = vec4(p / uSize * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  // Dark dots are wider: bare paper between them would glitter.
  float dark = 1. - smoothstep(.12, .6, dot(aColor, vec3(.3, .59, .11))), d = uDot * mix(.93, 1.24 + .50 * aSeed.z + .34 * dark, aIn);
  vRadius = d * uScale * .5; gl_PointSize = d * uScale + 2.; vIn = aIn; vColor = aColor; float a = aSeed.w * 6.28; vTurn = vec2(cos(a), sin(a));
}`));
gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; in vec3 vColor; in float vIn, vRadius; in vec2 vTurn; out vec4 o;
void main() {
  vec2 q = (gl_PointCoord - .5) * (vRadius * 2. + 2.); float r = length(q); vec2 n = q / max(vRadius, .001);
  float a = clamp(vRadius - r + .5, 0., 1.);
  float ridge = dot(n, vec2(-.6, -.8)) * .10 + sin(dot(n, vTurn) * 5.5) * .035;
  vec3 c = vColor * (1. + ridge * vIn * smoothstep(1.2, 3., vRadius));
  o = vec4(c * a, a);
}`));
gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
gl.useProgram(program); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
const U = Object.fromEntries(['uSize', 'uDot', 'uScale', 'uTime'].map((n) => [n, gl.getUniformLocation(program, n)]));
const feed = (name, size, type = gl.FLOAT, normal = false) => { const buffer = gl.createBuffer(), at = gl.getAttribLocation(program, name); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, type, normal, 0, 0); return (data, use = gl.DYNAMIC_DRAW) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, use); }; };
const send = { place: feed('aPlace', 2), inside: feed('aIn', 1), color: feed('aColor', 3, gl.UNSIGNED_BYTE, true), seed: feed('aSeed', 4) };

// ---- the dots
let W, H, K, N = 0, dot, place, speed, inside, held, seeds, homeX, homeY, slotX, slotY, color, goal, toned = true;
let field = [0, 0, 0, 0], current = 0, picture, next = null;
const images = new Map();
const load = (i) => { if (!images.has(i)) images.set(i, (async () => { const image = new Image(); image.src = base + paintings[i].file + version; await image.decode(); return image; })()); return images.get(i); };

function frameFor(image, about) { // how the painting hangs: its own shape, cropped only as far as the screen asks
  const pad = Math.max(12, Math.min(W, H) * .022), foot = 58, w = W - pad * 2, h = H - pad - foot, own = image.width / image.height, room = w / h, most = W < H ? 1.9 : about.crop ?? 1.22;
  const shape = room > own ? Math.min(room, own * most) : Math.max(room, own / most), fw = Math.min(w, h * shape), fh = fw / shape; return [pad + (w - fw) / 2, pad + (h - fh) / 2, fw, fh];
}

// Reads a painting into the dots: where each belongs, its colour, and the slot a machine gives it.
function read(image, about, fresh) {
  field = frameFor(image, about); const [fx, fy, fw, fh] = field, cols = Math.round(Math.sqrt(N * fw / fh)), rows = Math.floor(N / cols), r = random(7), own = image.width / image.height, shape = fw / fh;
  let sw = image.width, sh = image.height; if (shape > own) sh = sw / shape; else sw = sh * shape;
  const sx = clamp((about.focus?.[0] ?? .5) * image.width - sw / 2, 0, image.width - sw), sy = clamp((about.focus?.[1] ?? .5) * image.height - sh / 2, 0, image.height - sh);
  const c = document.createElement('canvas'); c.width = cols * 2; c.height = rows * 2; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(image, sx, sy, sw, sh, 0, 0, c.width, c.height); const px = x.getImageData(0, 0, c.width, c.height).data;
  dot = fw / cols; const key = new Float32Array(N), aim = new Uint8Array(N * 3), hx = new Float32Array(N), hy = new Float32Array(N), gx = new Float32Array(N), gy = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = i % cols, v = Math.min(rows - 1, Math.floor(i / cols)), ju = r(), jv = r(); hx[i] = fx + (u + .5 + (ju - .5) * .9) * dot; hy[i] = fy + (v + .5 + (jv - .5) * .9) * fh / rows;
    const o = 4 * ((v * 2 + (jv > .5 ? 1 : 0)) * c.width + u * 2 + (ju > .5 ? 1 : 0)); let R = px[o], G = px[o + 1], B = px[o + 2]; const l = R * .3 + G * .59 + B * .11, k = r(), lift = about.lift ?? 1.12;
    // Neighbours that differ slightly mix in the eye, as the pointillists wanted.
    const s = k < .15 ? [30, 8, -30] : k < .30 ? [-24, 2, 34] : k < .38 ? [26, -18, 8] : [0, 0, 0], q = .25 + .75 * smooth(10, 90, l) * (1 - smooth(200, 250, l));
    R = clamp(l + (R - l) * lift + s[0] * q, 0, 255); G = clamp(l + (G - l) * lift + s[1] * q, 0, 255); B = clamp(l + (B - l) * lift + s[2] * q, 0, 255); aim[i * 3] = R; aim[i * 3 + 1] = G; aim[i * 3 + 2] = B;
    const M = Math.max(R, G, B), m = Math.min(R, G, B), d = M - m, hue = !d ? 0 : (M === R ? ((G - B) / d + 6) % 6 : M === G ? (B - R) / d + 2 : (R - G) / d + 4) / 6, light = (M + m) / 510;
    key[i] = (d < 20 ? 40 : Math.floor(((hue + .06) % 1) * 36)) * 10 + (1 - light) * 9;
  }
  const order = Uint32Array.from({ length: N }, (_, i) => i).sort((a, b) => key[a] - key[b]); for (let n = 0; n < N; n++) { const i = order[n]; gx[i] = fx + (Math.floor(n / rows) + .5) * fw / Math.ceil(N / rows); gy[i] = fy + (n % rows + .5) * fh / rows; }
  if (fresh) { homeX = hx; homeY = hy; slotX = gx; slotY = gy; color = aim.slice(); goal = aim; toned = true; send.color(color); return; }
  // A new painting: dots in the machine's order take over the slot nearest their own, so its bands only change tint.
  const was = Uint32Array.from({ length: N }, (_, i) => i).sort((a, b) => slotX[a] - slotX[b] || slotY[a] - slotY[b]); homeX = new Float32Array(N); homeY = new Float32Array(N); slotX = new Float32Array(N); slotY = new Float32Array(N); goal = new Uint8Array(N * 3);
  for (let n = 0; n < N; n++) { const a = was[n], b = order[n]; homeX[a] = hx[b]; homeY[a] = hy[b]; slotX[a] = gx[b]; slotY[a] = gy[b]; goal.set(aim.subarray(b * 3, b * 3 + 3), a * 3); } toned = false;
}

// ---- attention
let px = -1e4, py = -1e4, hold = 0, own = false, pressed = false, keyed = false, clock = 0, opening = 0, kept = 0, seen = false, quiet = 0, settled = false;
const mark = () => [...picks.children].forEach((b, i) => b.setAttribute('aria-pressed', i === current));

async function change(i) {
  if (i === current || next !== null) return; next = i; const image = await load(i); if (next !== i) return;
  picture = image; current = i; next = null; seen = false; hold = 0; mark(); canvas.setAttribute('aria-label', describe()); read(image, paintings[i], false); load((i + 1) % paintings.length);
  if (still) finish();
}
const describe = () => { const p = paintings[current]; return `Thousands of dots of colour. A machine keeps sorting them; where you stay, they return to a painting: ${p.by ? p.by + ', ' : ''}${p.title}, ${p.year}.`; };
function finish() { for (let i = 0; i < N; i++) { place[i * 2] = homeX[i]; place[i * 2 + 1] = homeY[i]; inside[i] = 1; } color = goal.slice(); send.color(color); send.place(place); send.inside(inside); draw(); }

function step(dt) {
  clock += dt; opening += dt; quiet += dt; const M = Math.min(field[2], field[3]), away = 1 - Math.exp(-dt * 7.5), cx = field[0] + field[2] / 2, cy = field[1] + field[3] / 2; let X = px, Y = py, R;
  // It opens as a painting. Then the machine starts, from the left.
  const sweep = field[0] - M * .1 + (field[2] + M * .2) * smooth(3.2, 9.5, opening);
  if (own) { hold = px > -1e3 ? Math.min(14, hold + dt) : 0; R = px > -1e3 ? M * (.13 + .045 * hold + .13 * Math.max(0, hold - 3.5)) : 0; }
  // Left alone, one small place always stays kept.
  else { X = cx + field[2] * .27 * Math.sin(clock * .11 + 5.2); Y = cy + field[3] * .20 * Math.sin(clock * .17 + .9); R = M * (.17 + .02 * Math.sin(clock * .7)); if (quiet > 26) R += M * 1.6 * smooth(26, 34, quiet) * (1 - smooth(42, 46, quiet)); if (quiet > 47) quiet = 0; }
  const R2 = R * R, edge = R * .22, top = 2300 * dt * Math.max(.6, M / 800), run = 1 - Math.exp(-dt * 5); let n = 0, moving = 0;
  for (let i = 0; i < N; i++) {
    const a = i * 2, hx = homeX[i], hy = homeY[i], dx = hx - X, dy = hy - Y, s = seeds[i * 4], near = dx * dx + dy * dy < (R + (s - .5) * edge) ** 2 && R2 > 0; let x = place[a], y = place[a + 1];
    if (near || hx > sweep) { // home, each in its own time, along a loose curve
      const k = away * (.35 + seeds[i * 4 + 1] * .9), ex = hx - x, ey = hy - y, far = Math.abs(ex) + Math.abs(ey); if (far > .3) moving++; const bend = far > 6 ? (s - .5) * 1.1 : 0; x += (ex - ey * bend) * k; y += (ey + ex * bend) * k; held[i] = .25 + s * 1.1; if (far < dot * 1.5) { inside[i] += (1 - inside[i]) * run; n++; } 
    } else if (held[i] > 0) { held[i] -= dt; if (inside[i] > .5) n++; } else { // to its slot, straight across and then straight down
      inside[i] += (0 - inside[i]) * run; const ex = slotX[i] - x, ey = slotY[i] - y, t = top * (.55 + s * .7); if (Math.abs(ex) > .4) { x += clamp(ex * .16, -t, t); moving++; } else if (Math.abs(ey) > .2) { x = slotX[i]; y += clamp(ey * .16, -t, t); moving++; } else { x = slotX[i]; y = slotY[i]; }
    }
    place[a] = x; place[a + 1] = y;
  }
  kept = n / N; settled = !moving; if (kept > .97 && opening > 10) seen = true;
  if (!toned) { let left = 0; const k = Math.min(1, dt * 2.6); for (let i = 0; i < N * 3; i++) { const d = goal[i] - color[i]; if (d) { left++; color[i] += Math.abs(d * k) < 1 ? Math.sign(d) : d * k; } } send.color(color); toned = !left; }
  // Once a painting has been seen whole and put in order again, the next one is waiting in the dots.
  if (seen && kept < .10 && opening > 10) change((current + 1) % paintings.length);
  send.place(place); send.inside(inside);
}
function draw() { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(U.uSize, W, H); gl.uniform1f(U.uDot, dot); gl.uniform1f(U.uScale, K); gl.uniform1f(U.uTime, still ? 0 : clock); gl.drawArrays(gl.POINTS, 0, N); }

let thin = 1;
function layout() {
  const box = canvas.getBoundingClientRect(); if (!box.width || !box.height) return; const w = Math.round(box.width), h = Math.round(box.height), k = Math.min(2, devicePixelRatio || 1); if (w === W && h === H && k === K) return;
  W = w; H = h; K = k; canvas.width = W * K; canvas.height = H * K; const [, , fw, fh] = frameFor(picture, paintings[current]), gap = clamp(Math.sqrt(fw * fh) / 235, 3.1, 7) * thin; N = Math.min(70000, Math.round(fw * fh / gap / gap));
  place = new Float32Array(N * 2); inside = new Float32Array(N).fill(1); held = new Float32Array(N); const r = random(3); seeds = Float32Array.from({ length: N * 4 }, r); send.seed(seeds, gl.STATIC_DRAW); read(picture, paintings[current], true);
  const start = opening < 9.5 || still; for (let i = 0; i < N; i++) { place[i * 2] = start ? homeX[i] : slotX[i]; place[i * 2 + 1] = start ? homeY[i] : slotY[i]; inside[i] = start ? 1 : 0; } send.place(place); send.inside(inside); if (still) { draw(); }
}

const at = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const attend = (x, y) => { const d = Math.hypot(x - px, y - py), M = Math.min(field[2], field[3]); hold = Math.max(0, hold - (d > M ? 99 : d / M * 7)); px = x; py = y; own = true; quiet = 0; };
const leave = () => { px = py = -1e4; hold = 0; };
canvas.addEventListener('pointerdown', (e) => { pressed = true; keyed = false; if (e.pointerType !== 'mouse') canvas.setPointerCapture(e.pointerId); opening = Math.max(opening, 9.5); attend(...at(e)); });
// Browsers also report a mouse that merely rests on the page as it loads. Only a real move counts.
let rest = null;
canvas.addEventListener('pointermove', (e) => {
  if (!pressed && e.pointerType !== 'mouse') return; rest ??= [e.clientX, e.clientY];
  if (!pressed && !own && Math.hypot(e.clientX - rest[0], e.clientY - rest[1]) < 4) return; attend(...at(e));
});
canvas.addEventListener('pointerup', (e) => { pressed = false; if (e.pointerType !== 'mouse') leave(); });
canvas.addEventListener('pointercancel', () => { pressed = false; leave(); });
canvas.addEventListener('pointerleave', () => { if (!pressed) leave(); });
canvas.addEventListener('contextmenu', (e) => { if (pressed) e.preventDefault(); });
canvas.addEventListener('keydown', (e) => { const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ' ': [0, 0], Enter: [0, 0] }[e.key]; if (!go) return; e.preventDefault(); if (!keyed) { keyed = true; opening = Math.max(opening, 9.5); attend(field[0] + field[2] / 2, field[1] + field[3] / 2); } attend(px + go[0] * 40, py + go[1] * 40); });
canvas.addEventListener('blur', () => { if (keyed) { keyed = false; leave(); } });
canvas.addEventListener('webglcontextlost', () => root.classList.replace('ready', 'failed'));

paintings.forEach((p, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--c', p.color); b.setAttribute('aria-label', `${p.by ? p.by + ', ' : ''}${p.title}`); b.addEventListener('click', () => { opening = Math.max(opening, 9.5); change(i); }); picks.append(b); });

// Each visit opens with a random painting, but never the one the last visit opened with.
function pick() {
  let last = null; try { last = localStorage.getItem('dots-opened'); } catch {}
  const rest = paintings.filter((p) => p.file !== last), p = rest[Math.floor(Math.random() * rest.length)];
  try { localStorage.setItem('dots-opened', p.file); } catch {} return paintings.indexOf(p);
}
const asked = query.has('painting') ? clamp(+query.get('painting') - 1 || 0, 0, paintings.length - 1) : pick();
current = asked; picture = await load(current); mark(); canvas.setAttribute('aria-label', describe()); layout(); new ResizeObserver(layout).observe(canvas); root.classList.add('ready');
let last = performance.now(), slow = 0, count = 0;
function loop(now) {
  const gap = now - last, dt = Math.min(.05, gap / 1000); last = now; step(dt); draw();
  // If the device cannot keep up, use fewer dots.
  if (++count > 30 && gap < 400) { slow = gap > 34 ? slow + 1 : Math.max(0, slow - .5); if (slow > 50 && thin < 1.9) { thin *= 1.2; slow = 0; count = 0; W = 0; layout(); } } requestAnimationFrame(loop);
}
if (!still) { requestAnimationFrame(loop); load((current + 1) % paintings.length); }
if (query.has('debug')) window.dots = { get kept() { return kept; }, get current() { return current; }, get count() { return N; }, get settled() { return settled; }, step, draw };
