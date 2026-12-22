// All light in the room is worked out here. The soft light from the sky was
// measured beforehand and is stored in textures; sun, moon, lamplight and the
// light thrown up by the water are computed as the hour changes.

export const ROOM = { halfWidth: 6.5, halfDepth: 8.5, height: 7.6, openHalf: 3.6, openTop: 6.1, outer: 9.0 };

const common = /* glsl */`
precision highp float;
uniform vec3 uLow, uMid, uHigh, uKeyDir, uKeyColor, uDisc, uGlow;
uniform float uStars, uMoon, uTime, uLevel, uClip, uLamp;
uniform mat4 uHouseInverse;
uniform vec3 uPanePos[3];
uniform vec3 uPaneDir[3];
uniform sampler2D uRipple;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return v; }

vec3 sky(vec3 d) {
  float h = max(d.y, 0.);
  vec3 c = mix(uLow, uMid, smoothstep(0., .115, h));
  c = mix(c, uHigh, smoothstep(.06, .62, h));
  float s = max(dot(d, uKeyDir), 0.);
  return c + uGlow * (.16 * pow(s, 8.) + .42 * pow(s, 70.) + 1.1 * pow(s, 900.));
}
vec3 skyTint() { return uLow * .34 + uMid * .46 + uHigh * .20; }

vec2 ripple(vec2 xz) { return texture2D(uRipple, vec2((xz.x + 6.5) / 13., (xz.y + 14.) / 22.5)).xy; }

// How much of a parallel light coming from L reaches p through the opening.
float window(vec3 p, vec3 L) {
  if (L.z > -.02) return 0.;
  float lit = 1.;
  for (int i = 0; i < 2; i++) {
    float t = (p.z + (i == 0 ? 8.5 : 9.0)) / -L.z;
    if (t < 0.) continue;
    vec3 q = p + L * t;
    float soft = .012 + t * .011;
    lit *= smoothstep(-soft, soft, 3.6 - abs(q.x)) * smoothstep(-soft, soft, 6.1 - q.y);
  }
  return lit;
}

// The house as a solid: how much a ray towards the light has to cross.
float houseShade(vec3 p, vec3 L) {
  vec3 o = (uHouseInverse * vec4(p, 1.)).xyz, d = mat3(uHouseInverse) * L;
  float near = -1e4, far = 1e4;
  vec4 plane[7];
  plane[0] = vec4(1, 0, 0, .83); plane[1] = vec4(-1, 0, 0, .83); plane[2] = vec4(0, 0, 1, 1.08); plane[3] = vec4(0, 0, -1, 1.08);
  plane[4] = vec4(0, -1, 0, .2); plane[5] = vec4(1.075, 1, 0, 2.36); plane[6] = vec4(-1.075, 1, 0, 2.36);
  for (int i = 0; i < 7; i++) {
    float a = dot(plane[i].xyz, d), b = plane[i].w - dot(plane[i].xyz, o);
    if (abs(a) < 1e-4) { if (b < 0.) return 1.; continue; }
    if (a < 0.) near = max(near, b / a); else far = min(far, b / a);
  }
  if (far < 0.) return 1.;
  return 1. - smoothstep(0., .10 + .02 * max(near, 0.), far - max(near, 0.));
}

float web(vec2 p) {
  p = mod(p, 6.28318) - 250.; float t = uTime * .55, c = 1.; vec2 i = p;
  for (int n = 0; n < 4; n++) {
    float k = t * (1. - 3.5 / float(n + 1));
    i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + k) / .006), p.y / (cos(i.y + k) / .006)));
  }
  c = 1.17 - pow(c / 4., 1.4);
  return min(pow(abs(c), 8.), 3.);
}

// Light that has bounced off the water and up onto p.
float bounced(vec3 p, vec3 n) {
  if (uKeyDir.y < .015 || p.y < uLevel) return 0.;
  vec3 back = vec3(uKeyDir.x, -uKeyDir.y, uKeyDir.z);
  float facing = dot(n, back);
  if (facing <= 0.) return 0.;
  float t = (p.y - uLevel) / uKeyDir.y;
  vec3 w = p + back * t;
  float lit;
  if (w.z > -9.) { if (abs(w.x) > 6.5) return 0.; lit = window(w, uKeyDir) * houseShade(w + vec3(0, .01, 0), uKeyDir); }
  else lit = window(p, back);
  // Water under the wall itself sends nothing up.
  if (w.z > -9.1 && w.z < -8.4) lit = 0.;
  if (lit < .003) return 0.;
  float calm = smoothstep(.0, .5, uLevel);
  vec2 q = w.xz * 1.5; q.x += ripple(w.xz).x * 14.;
  float pattern = mix(.55, web(q) * 1.6 + .12, .35 + .65 * calm);
  pattern = mix(pattern, .5, smoothstep(6., 26., t));
  float graze = .03 + .97 * pow(1. - uKeyDir.y, 4.);
  return facing * lit * pattern * graze * exp(-t * .02);
}

vec3 lampOn(vec3 p, vec3 n) {
  float e = 0.;
  for (int i = 0; i < 3; i++) {
    vec3 v = p - uPanePos[i]; float d2 = dot(v, v) + .06; v /= sqrt(d2);
    e += max(dot(v, uPaneDir[i]), 0.) * max(-dot(v, n) * .85 + .15, 0.) / d2;
  }
  return vec3(1., .50, .17) * e * uLamp * .62;
}
`;

export const objectVertex = /* glsl */`
varying vec3 vPos, vNormal; varying vec2 vUv; varying vec3 vLocal;
void main() {
  vUv = uv; vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.);
  vPos = w.xyz; vNormal = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const objectHead = common + /* glsl */`
varying vec3 vPos, vNormal; varying vec2 vUv; varying vec3 vLocal;
// In the mirror pass the walls run on a little below the water, so ripples at the edge still find wall.
void clipWater(float spare) { if (uClip > .5 && vPos.y < uLevel - spare) discard; }
`;

export const roomFragment = objectHead + /* glsl */`
uniform sampler2D uSkyMap; uniform float uSkyScale;
void main() {
  vec3 n = normalize(vNormal);
  clipWater(n.y > .5 ? -99. : 1.);
  bool ground = n.y > .5;
  vec2 s = ground || n.y < -.5 ? vPos.xz : abs(n.x) > .5 ? vPos.zy : vPos.xy;
  float grain = fbm(s * 1.3) * .6 + fbm(s * 9.) * .4;
  vec3 albedo = ground ? vec3(.40, .385, .37) * (.75 + .5 * grain) : vec3(.80, .77, .73) * (.965 + .07 * grain);
  // A tide line: the walls remember how high the water comes.
  float mark = ground ? 0. : smoothstep(2.62, 2.30, vPos.y + .12 * noise(vec2(s.x * 1.7, 3.))) * .10 + smoothstep(.05, .0, abs(vPos.y - 2.44 - .10 * noise(vec2(s.x * 1.7, 3.)))) * .05;
  albedo *= 1. - mark * vec3(.8, 1., 1.15);
  vec3 m = texture2D(uSkyMap, vUv).rgb;
  vec3 light = m * m * uSkyScale * skyTint() * 1.95;
  float key = max(dot(n, uKeyDir), 0.);
  if (key > 0.) key *= window(vPos + n * .002, uKeyDir);
  if (key > .001) key *= houseShade(vPos, uKeyDir);
  light += uKeyColor * (key * .42 + bounced(vPos, n) * .50);
  // Sun on one wall lifts the whole room a little.
  light += uKeyColor * .012 * smoothstep(0., .25, uKeyDir.y) * max(-uKeyDir.z, 0.) * (.6 + .4 * n.y);
  light += lampOn(vPos, n);
  gl_FragColor = vec4(albedo * light, 1.);
}`;

export const thingFragment = objectHead + /* glsl */`
uniform sampler2D uAlbedo, uSkyMap, uLampMap; uniform float uSkyScale, uLampScale;
void main() {
  clipWater(.10);
  vec3 n = normalize(vNormal);
  vec3 a = texture2D(uAlbedo, vUv).rgb; a *= a; a *= 1.12;
  vec3 m = texture2D(uSkyMap, vUv).rgb; m *= m * uSkyScale;
  vec3 light = m * skyTint() * 2.7;
  light += uKeyColor * (max(dot(n, uKeyDir), 0.) * window(vPos, uKeyDir) * .42 + bounced(vPos, n) * .42);
  light += uKeyColor * .012 * smoothstep(0., .25, uKeyDir.y) * max(-uKeyDir.z, 0.);
#ifdef HOUSE
  vec3 w = texture2D(uLampMap, vUv).rgb; w *= w * uLampScale;
  light += w * vec3(1., .55, .22) * uLamp * .55;
  // Wet wood near the waterline.
  a *= mix(.55, 1., smoothstep(.0, .10, vPos.y - uLevel));
  // Light spilling from the panes onto the frame around them.
  light += lampOn(vPos, n) * .25;
#else
  light += lampOn(vPos, n);
#endif
  gl_FragColor = vec4(a * light, 1.);
}`;

export const paneFragment = objectHead + /* glsl */`
uniform sampler2D uInside; uniform vec3 uEye; uniform float uFlip;
void main() {
  clipWater(.10);
  vec3 n = normalize(vNormal), v = normalize(vPos - uEye);
  vec3 side = normalize(cross(vec3(0, 1, 0), n));
  float into = max(-dot(v, n), .25);
  vec2 slide = vec2(dot(v, side), v.y) / into * .10;
  vec2 q = .5 + (vUv - .5) * .86 + clamp(slide, -.07, .07);
  if (uFlip > .5) q.x = 1. - q.x;
  vec3 c = texture2D(uInside, q).rgb; c = pow(c, vec3(2.2));
  float breathe = 1. + .025 * sin(uTime * 1.3) + .02 * sin(uTime * 3.7);
  c *= vec3(1.25, 1., .82) * uLamp * 1.5 * breathe;
  float f = .03 + .5 * pow(1. - max(-dot(v, n), 0.), 5.);
  gl_FragColor = vec4(c + skyTint() * f * .5, 1.);
}`;

export const smokeVertex = /* glsl */`
varying vec2 vUv; varying vec3 vPos; uniform vec3 uBase; uniform vec3 uRight;
void main() {
  vUv = uv;
  vec3 w = uBase + uRight * position.x * 1.5 + vec3(0, (position.y + .5) * 2.1, 0);
  vPos = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;
export const smokeFragment = common + /* glsl */`
varying vec2 vUv; varying vec3 vPos;
void main() {
  if (uClip > .5 && vPos.y < uLevel) discard;
  float y = vUv.y, x = (vUv.x - .5) * 1.5;
  float bend = (fbm(vec2(y * 1.6 - uTime * .16, 4.)) - .45) * y * 1.0 + y * y * .18;
  float width = .055 + y * .26;
  float d = (x - bend) / width;
  float a = exp(-d * d * 1.6) * smoothstep(0., .04, y) * pow(1. - y, 1.5);
  a *= .25 + .95 * smoothstep(.25, .75, fbm(vec2(x * 5. - bend * 5., y * 3.2 - uTime * .33)));
  gl_FragColor = vec4(skyTint() * .75 + uKeyColor * .05, a * .13);
}`;

export const skyVertex = /* glsl */`
varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
export const skyFragment = common + /* glsl */`
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  // Below the horizon there is only deep water, seen when looking down through the surface.
  if (d.y < 0.) { gl_FragColor = vec4(uLow * .05, 1.); return; }
  vec3 c = sky(d);
  float az = atan(d.x, -d.z);
  // Thin cloud, lying flat, lit from below near sunrise.
  float bank = fbm(vec2(az * 3.2 + uTime * .0025, d.y * 17.)) * .65 + fbm(vec2(az * 8. + uTime * .004, d.y * 44.)) * .35;
  float veil = smoothstep(.46, .78, bank) * smoothstep(.0, .05, d.y) * smoothstep(.62, .16, d.y);
  float s = max(dot(d, uKeyDir), 0.);
  c = mix(c, uLow * 1.02 + uGlow * pow(s, 14.) * .9, veil * .72);
  if (uStars > .01) {
    vec2 g = vec2(az, d.y) * 72.; vec2 id = floor(g), f = fract(g) - .5;
    float r = hash(id); vec2 o = (vec2(hash(id + 7.), hash(id + 13.)) - .5) * .7;
    float star = smoothstep(.10, .0, length(f - o)) * step(.90, r) * (.35 + .65 * hash(id + 3.));
    star *= .8 + .2 * sin(uTime * (1. + 2. * r) + r * 90.);
    c += vec3(.8, .88, 1.) * star * .26 * uStars * smoothstep(.02, .22, d.y) * (1. - veil);
  }
  float a = acos(clamp(dot(d, uKeyDir), -1., 1.));
  float size = mix(.020, .026, uMoon);
  float disc = smoothstep(size, size - .0022, a);
  if (uMoon > .5 && disc > 0.) {
    vec3 r = normalize(cross(vec3(0, 1, 0), uKeyDir)); vec2 q = vec2(dot(d, r), d.y - uKeyDir.y) / size;
    disc *= .72 + .42 * smoothstep(.3, .62, fbm(q * 1.7 + 5.)) ;
  }
  c = mix(c, uDisc, disc * (1. - veil * .55) * step(.0001, uDisc.x));
  gl_FragColor = vec4(c, 1.);
}`;

export const waterVertex = /* glsl */`
varying vec3 vPos;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const waterFragment = common + /* glsl */`
varying vec3 vPos; uniform sampler2D uMirror, uBelow; uniform vec2 uSize; uniform vec3 uEye;
float swell(vec2 p) {
  float t = uTime;
  return noise(p * .55 + vec2(t * .16, t * .22)) * .60 + noise(p * 1.25 + vec2(-t * .25, t * .30)) * .26 + noise(p * 3.1 + vec2(t * .42, -t * .31)) * .085;
}
void main() {
  vec3 toEye = uEye - vPos; float dist = length(toEye); vec3 v = toEye / dist;
  vec2 p = vPos.xz;
  bool inside = p.y > -9.;
  float open = smoothstep(-6., -16., p.y);
  float amount = mix(mix(.010, .060, smoothstep(.1, 1.8, uLevel)), .15, open);
  float e = .05 + dist * .006;
  float h = swell(p), hx = swell(p + vec2(e, 0)), hz = swell(p + vec2(0, e));
  vec2 slope = vec2(hx - h, hz - h) / e * amount;
  slope *= 1. / (1. + dist * dist * .0006);
  if (abs(p.x) < 6.5 && p.y > -14.) {
    vec2 px = vec2(.12, 0.);
    float fade = smoothstep(-14., -12.5, p.y);
    slope += fade * vec2(ripple(p + px.xy).x - ripple(p - px.xy).x, ripple(p + px.yx).x - ripple(p - px.yx).x) / .24 * 1.0;
  }
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  float nv = max(dot(n, v), .0);
  // More mirror than real water, so that the room is held in it.
  float fresnel = .10 + .90 * pow(1. - nv, 3.4);
  vec2 at = gl_FragCoord.xy / uSize;
  float reach = 1. / (1. + dist * .09);
  vec2 bend = vec2(slope.x, slope.y * 1.5) * vec2(.55, 1.) * (.35 + .65 * reach);
  // The sea outside must not pick up the wall beside the opening.
  if (!inside) bend.x *= .1;
  vec3 mirror = texture2D(uMirror, clamp(at + bend, .002, .998)).rgb;
  vec3 r = refract(-v, n, 1. / 1.33);
  float depth = inside ? uLevel : uLevel + 6.;
  float path = min(depth / max(-r.y, .15), 40.);
  vec3 through = exp(-path * vec3(.62, .45, .40));
  vec3 below = texture2D(uBelow, clamp(at - bend * .35 * min(depth, 1.), .002, .998)).rgb;
  vec3 deep = skyTint() * vec3(.022, .042, .050) * (inside ? .55 : 1.3);
  // Sunlight entering the water inside the room.
  if (inside && uKeyDir.y > .02) deep += uKeyColor * vec3(.0022, .0042, .0038) * window(vPos, uKeyDir) * houseShade(vPos, uKeyDir);
  vec3 c = mix(below * through + deep * (1. - through), mirror, fresnel);
  // Glitter towards the sun or moon.
  vec3 half_ = reflect(-v, normalize(vec3(-slope.x * 1.4, 1., -slope.y * 1.4)));
  float hit = max(dot(half_, uKeyDir), 0.);
  c += uGlow * (pow(hit, 900.) * 3.0 + pow(hit, 160.) * .25) * window(vPos, uKeyDir);
  float haze = 1. - exp(-max(dist - 30., 0.) * .0022);
  c = mix(c, sky(normalize(vec3(-v.x, .012, -v.z))), haze);
  gl_FragColor = vec4(c, 1.);
}`;

export const screenVertex = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// The ripples: height and speed on a grid that covers the room and the sea just outside.
export const rippleFragment = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uLast; uniform vec2 uTexel; uniform vec4 uDrops[6];
bool wall(vec2 q) { vec2 p = vec2(q.x * 13. - 6.5, q.y * 22.5 - 14.); return p.y > -9. && p.y < -8.5 && abs(p.x) > 3.6; }
float at(vec2 q, float mine) { return wall(q) ? mine : texture2D(uLast, q).x; }
void main() {
  vec2 s = texture2D(uLast, vUv).xy;
  float around = at(vUv + vec2(uTexel.x, 0), s.x) + at(vUv - vec2(uTexel.x, 0), s.x) + at(vUv + vec2(0, uTexel.y), s.x) + at(vUv - vec2(0, uTexel.y), s.x);
  s.y += (around * .25 - s.x) * 1.35; s.y *= .9925; s.x = (s.x + s.y) * .9990;
  vec2 p = vec2(vUv.x * 13. - 6.5, vUv.y * 22.5 - 14.);
  for (int i = 0; i < 6; i++) { float d = length(p - uDrops[i].xy) / uDrops[i].z; s.x += uDrops[i].w * exp(-d * d) * (1. - d * d); }
  s.x *= smoothstep(0., .06, vUv.y);
  gl_FragColor = vec4(wall(vUv) ? vec2(0.) : s, 0., 1.);
}`;

export const blurFragment = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uCut;
void main() {
  vec3 c = vec3(0.); float k = 0.;
  for (int i = -6; i <= 6; i++) { float w = exp(-float(i * i) / 14.); vec3 s = texture2D(uFrom, vUv + uStep * float(i)).rgb; if (uCut > 0.) s = min(max(s - uCut, 0.), vec3(12. * uCut)); c += s * w; k += w; }
  gl_FragColor = vec4(c / k, 1.);
}`;

export const finishFragment = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uScene, uBloom, uBloomWide; uniform float uExposure, uFade, uGrain; uniform vec2 uSize;
#include <tonemapping_pars_fragment>
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 c = texture2D(uScene, vUv).rgb + texture2D(uBloom, vUv).rgb * .16 + texture2D(uBloomWide, vUv).rgb * .13;
  vec2 q = vUv - .5; c *= 1. - dot(q, q) * .55;
  c = AgXToneMapping(c * uExposure * uFade);
  // A little more contrast and colour than AgX gives by itself.
  float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, 1.16), 0.);
  c = pow(c / .18, vec3(1.10)) * .18;
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (hash(gl_FragCoord.xy + uGrain) - .5) * .014;
  gl_FragColor = vec4(c, 1.);
}`;
