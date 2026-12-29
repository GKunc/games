// Mały silnik 3D na WebGL2, bez bibliotek. Wszystko na scenie składa się z jednego kształtu: zaokrąglonego
// klocka, który przy odpowiednich wymiarach jest kulą, wałkiem, stożkiem albo pudełkiem. Dzięki temu cała
// scena to kilka wywołań rysowania i działa płynnie także na telefonie.
//
// Kreskówkowe cieniowanie w trzech stopniach, atramentowy kontur i cień rzucony na płaską podłogę.

export const INK = [0.07, 0.06, 0.24];

// ---------- Macierze i wektory ----------

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => scale(a, 1 / (length(a) || 1));
export const lerp = (a, b, k) => a + (b - a) * k;
export const mixVec = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export function color(hex) {
  const n = parseInt(hex.slice(1), 16);
  // Kolory liczymy w przestrzeni ekranu, bez gammy: cieniowanie i tak jest schodkowe.
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

// camera: { eye, target, fov (pionowo, w radianach), shift: [x, y] (przesunięcie środka obrazu, -1..1),
//           hide: ozdoby areny bliżej kamery niż tyle metrów są niewidoczne }
export function viewMatrix({ eye, target, fov, shift = [0, 0] }, aspect) {
  const back = unit(sub(eye, target));
  const right = unit(cross([0, 1, 0], back));
  const up = cross(back, right);
  const view = [
    right[0], up[0], back[0], 0,
    right[1], up[1], back[1], 0,
    right[2], up[2], back[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(back, eye), 1,
  ];
  const f = 1 / Math.tan(fov / 2);
  const near = 0.1;
  const far = 120;
  const projection = [
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    -shift[0], -shift[1], (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ];
  return { matrix: multiply(projection, view), right, up, back };
}

// ---------- Lista klocków ----------

const FLOATS = 24;
export const KIND = { plain: 0, metal: 1, glow: 2, skin: 3, soft: 4 };

export class Parts {
  constructor(capacity = 256) {
    this.data = new Float32Array(capacity * FLOATS);
    this.count = 0;
  }

  clear() {
    this.count = 0;
  }

  // frame: { x, y, z } trzy osie; half: połowy wymiarów bez zaokrąglenia; radius: zaokrąglenie;
  // taper: ile razy szersza jest góra od dołu.
  add(frame, at, half, radius, taper, rgb, kind = 0, light = 1) {
    if ((this.count + 1) * FLOATS > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const d = this.data;
    let i = this.count++ * FLOATS;
    for (const axis of [frame.x, frame.y, frame.z, at, half]) {
      d[i++] = axis[0];
      d[i++] = axis[1];
      d[i++] = axis[2];
    }
    d[i++] = radius;
    d[i++] = taper;
    d[i++] = kind;
    d[i++] = rgb[0];
    d[i++] = rgb[1];
    d[i++] = rgb[2];
    d[i++] = light;
  }

  // Wałek od a do b, grubszy albo cieńszy na końcu.
  limb(a, b, from, to, rgb, kind = 0, light = 1) {
    const along = sub(b, a);
    const l = length(along) || 0.0001;
    const y = scale(along, 1 / l);
    const x = unit(cross(Math.abs(y[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], y));
    this.add({ x, y, z: cross(x, y) }, mixVec(a, b, 0.5), [0, l / 2, 0], from, to / from, rgb, kind, light);
  }

  ball(at, r, rgb, kind = 0, light = 1) {
    this.add(AXES, at, [0, 0, 0], r, 1, rgb, kind, light);
  }

  // Pudełko o podanych pełnych wymiarach.
  box(at, size, rgb, { frame = AXES, round = 0.02, taper = 1, kind = 0, light = 1 } = {}) {
    this.add(frame, at, [Math.max(0, size[0] / 2 - round), Math.max(0, size[1] / 2 - round), Math.max(0, size[2] / 2 - round)], round, taper, rgb, kind, light);
  }
}

export const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

// ---------- Kształt ----------

// Kula rozcięta wzdłuż trzech płaszczyzn: każda ósemka zna swój róg, więc można je rozsunąć w pudełko.
function buildShape(round, tall) {
  const points = [];
  const faces = [];
  const columns = [];
  for (let q = 0; q < 4; q++) for (let i = 0; i <= round; i++) columns.push([q, (q + i / round) * (Math.PI / 2)]);
  const rows = [];
  for (let h = 0; h < 2; h++) for (let j = 0; j <= tall; j++) rows.push([h, (h + j / tall) * (Math.PI / 2)]);
  for (const [h, down] of rows) {
    for (const [q, turn] of columns) {
      points.push(
        Math.sin(down) * Math.cos(turn), Math.cos(down), Math.sin(down) * Math.sin(turn),
        q === 0 || q === 3 ? 1 : -1, h === 0 ? 1 : -1, q < 2 ? 1 : -1,
      );
    }
  }
  const w = columns.length;
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let c = 0; c < w; c++) {
      const a = r * w + c;
      const b = r * w + ((c + 1) % w);
      faces.push(a, b, a + w, b, b + w, a + w);
    }
  }
  // Płaskie denka.
  const step = round + 1;
  const last = (rows.length - 1) * w;
  faces.push(0, step * 3, step * 2, 0, step * 2, step);
  faces.push(last, last + step, last + step * 2, last, last + step * 2, last + step * 3);
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
}

// ---------- Programy ----------

const COMMON = `#version 300 es
precision highp float;
`;

const FOG = `
uniform vec3 uEye;
uniform vec4 uFog; // kolor i gęstość
vec3 fogged(vec3 c, vec3 p) {
  float d = max(0.0, distance(p, uEye) - 9.0);
  return mix(c, uFog.rgb, 1.0 - exp(-d * uFog.a));
}`;

const PART_VS = `${COMMON}
layout(location=0) in vec3 aN;
layout(location=1) in vec3 aC;
layout(location=2) in vec3 iX;
layout(location=3) in vec3 iY;
layout(location=4) in vec3 iZ;
layout(location=5) in vec3 iP;
layout(location=6) in vec4 iHalf;
layout(location=7) in vec2 iForm;
layout(location=8) in vec4 iColor;
uniform mat4 uVP;
uniform vec3 uEye;
uniform vec3 uSun;
uniform float uOutline;
uniform float uFlat;
uniform float uHide;
out vec3 vN;
out vec3 vP;
out vec4 vC;
flat out float vKind;
void main() {
  float k = aC.y > 0.0 ? iForm.x : 1.0;
  float r = iHalf.w;
  vec3 local = aC * iHalf.xyz * vec3(k, 1.0, k) + aN * r * k;
  float slope = iHalf.y > 0.0 ? (1.0 - iForm.x) * (r + iHalf.x) / (2.0 * iHalf.y) : 0.0;
  vec3 n = vec3(aN.x, aN.y + slope * (1.0 - abs(aN.y)), aN.z);
  vec3 p = iX * local.x + iY * local.y + iZ * local.z + iP;
  vec3 N = normalize(iX * (n.x / dot(iX, iX)) + iY * (n.y / dot(iY, iY)) + iZ * (n.z / dot(iZ, iZ)));
  if (uOutline > 0.0) p += N * uOutline * clamp(distance(p, uEye), 1.0, 14.0);
  if (uFlat > 0.0) {
    p.y = max(p.y, 0.0);
    p = vec3(p.x - uSun.x / uSun.y * p.y, 0.012, p.z - uSun.z / uSun.y * p.y);
  }
  vN = N;
  vP = p;
  vC = iColor;
  vKind = iForm.y;
  gl_Position = uVP * vec4(p, 1.0);
  // Ozdoby areny tuż przed kamerą znikają, żeby nie zasłaniały walki.
  if (distance(iP.xz, uEye.xz) < uHide) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const PART_FS = `${COMMON}${FOG}
in vec3 vN;
in vec3 vP;
in vec4 vC;
flat in float vKind;
uniform vec3 uSun;
uniform vec3 uShade;  // odcień cienia
uniform vec3 uGlow;   // światło z tyłu
uniform vec4 uTint;   // błysk po trafieniu
uniform vec3 uInk;
uniform float uOutline;
uniform float uFlat;
out vec4 color;
void main() {
  if (uFlat > 0.0) { color = vec4(uInk, 0.42); return; }
  if (uOutline > 0.0) { color = vec4(fogged(uInk, vP), 1.0); return; }
  vec3 N = normalize(vN);
  vec3 V = normalize(uEye - vP);
  float d = dot(N, uSun);
  float soft = vKind > 3.5 ? 0.3 : 0.05;
  float band = 0.62 * smoothstep(-0.12 - soft, -0.12 + soft, d) + 0.38 * smoothstep(0.5 - soft, 0.5 + soft, d);
  vec3 base = vC.rgb;
  vec3 dark = base * uShade;
  vec3 c = mix(dark, base, band);
  c += base * 0.1 * max(N.y, 0.0);
  float edge = 1.0 - max(dot(N, V), 0.0);
  c += uGlow * smoothstep(0.62, 0.8, edge) * (0.35 + 0.65 * max(-d, 0.0));
  if (vKind > 0.5 && vKind < 1.5) {
    vec3 H = normalize(uSun + V);
    c += vec3(0.5) * smoothstep(0.93, 0.955, dot(N, H));
    c *= 0.86 + 0.26 * smoothstep(-0.1, 0.1, sin(reflect(-V, N).y * 5.0));
  } else if (vKind > 2.5 && vKind < 3.5) {
    c = mix(c, base * vec3(1.06, 0.92, 0.9), 0.25 * (1.0 - band));
  }
  if (vKind > 1.5 && vKind < 2.5) c = base;
  else c *= vC.a;
  c = mix(c, uTint.rgb, uTint.a);
  color = vec4(fogged(c, vP), 1.0);
}`;

const SKY_VS = `${COMMON}
const vec2 P[3] = vec2[3](vec2(-1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() { vUv = P[gl_VertexID]; gl_Position = vec4(vUv, 1.0, 1.0); }`;

// Niebo i dalekie sylwetki: góry, dachy, kominy albo las, zależnie od areny.
const SKY_FS = `${COMMON}
in vec2 vUv;
uniform vec3 uRight, uUp, uBack;
uniform vec4 uLens; // skala x, skala y, przesunięcie x, przesunięcie y
uniform vec3 uTop, uLow, uFar, uNear, uLamp, uDisc;
uniform vec4 uDiscAt; // kierunek i promień
uniform float uSkyline, uStars, uTime;
out vec4 color;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
float ridge(float a, float seed) {
  float h = 0.0, amp = 0.5;
  for (int i = 0; i < 4; i++) { float x = a * (1.5 + seed) + seed * 17.0; h += amp * (1.0 - abs(2.0 * noise(x) - 1.0)); a *= 2.1; amp *= 0.5; }
  return h;
}
void main() {
  vec2 q = (vUv + uLens.zw) * uLens.xy;
  vec3 d = normalize(uRight * q.x + uUp * q.y - uBack);
  float a = atan(d.z, d.x) * 4.0 + 13.0;
  float e = d.y / length(d.xz);
  vec3 c = mix(uLow, uTop, smoothstep(-0.02, 0.62, e));
  float disc = distance(d, normalize(uDiscAt.xyz));
  c = mix(c, uDisc, 0.28 * smoothstep(uDiscAt.w * 4.5, uDiscAt.w, disc));
  c = mix(c, uDisc, smoothstep(uDiscAt.w + 0.004, uDiscAt.w, disc));
  if (uStars > 0.0 && e > 0.05) {
    vec2 g = vec2(a * 9.0, e * 34.0);
    vec2 cell = floor(g);
    float s = hash2(cell);
    float r = length(fract(g) - 0.3 - 0.4 * vec2(hash2(cell + 3.0), hash2(cell + 7.0)));
    c += uStars * step(0.86, s) * smoothstep(0.1, 0.02, r) * (0.7 + 0.3 * sin(uTime * 2.0 + s * 60.0));
  }
  float far, near;
  vec3 farC = uFar, nearC = uNear;
  if (uSkyline < 0.5) {            // góry
    far = 0.1 + 0.34 * ridge(a * 0.55, 0.3);
    near = 0.02 + 0.17 * ridge(a * 0.9, 1.1);
    farC = mix(farC, vec3(0.95, 0.97, 1.0), 0.75 * smoothstep(0.03, 0.035, e - 0.21 - 0.05 * noise(a * 9.0)));
  } else if (uSkyline < 1.5) {     // miasto z oknami
    float w = a * 5.0, i = floor(w);
    far = 0.1 + 0.26 * hash(i) * step(0.12, hash(i + 40.0));
    float w2 = a * 3.1 + 0.4, j = floor(w2);
    near = 0.03 + 0.17 * hash(j + 9.0);
    vec2 win = vec2(fract(w) * 5.0, e * 46.0);
    float on = step(0.58, hash2(floor(win) + i * 7.0)) * step(0.22, fract(win.x)) * step(0.35, fract(win.y));
    farC = mix(farC, uLamp, 0.75 * on);
    vec2 win2 = vec2(fract(w2) * 7.0, e * 40.0);
    float on2 = step(0.72, hash2(floor(win2) + j * 3.0)) * step(0.25, fract(win2.x)) * step(0.4, fract(win2.y));
    nearC = mix(nearC, uLamp, 0.9 * on2);
  } else if (uSkyline < 2.5) {     // huta: hale i kominy
    float w = a * 2.2, i = floor(w), f = fract(w);
    far = 0.1 + 0.07 * hash(i) + 0.05 * abs(fract(w * 3.0) - 0.5);
    far = max(far, step(abs(f - 0.5), 0.045) * (0.28 + 0.16 * hash(i + 3.0)));
    float w2 = a * 3.0, j = floor(w2);
    near = 0.05 + 0.07 * hash(j + 5.0);
    float glow = noise(a * 3.0 + uTime * 0.15) * smoothstep(0.32, 0.0, e);
    c = mix(c, uLamp, 0.42 * glow);
    vec2 win = vec2(fract(w2) * 6.0, e * 34.0);
    nearC = mix(nearC, uLamp, 0.9 * step(0.6, hash2(floor(win) + j)) * step(0.2, fract(win.x)) * step(0.45, fract(win.y)) * step(0.03, e));
  } else {                         // las i trzciny
    far = 0.09 + 0.1 * noise(a * 5.0) + 0.05 * noise(a * 23.0);
    near = 0.015 + 0.05 * noise(a * 9.0) + 0.05 * pow(noise(a * 70.0), 3.0);
  }
  c = mix(c, farC, smoothstep(far + 0.002, far - 0.002, e));
  c = mix(c, nearC, smoothstep(near + 0.002, near - 0.002, e));
  color = vec4(c, 1.0);
}`;

const FLOOR_VS = `${COMMON}
const vec2 P[6] = vec2[6](vec2(-1.0,-1.0), vec2(1.0,1.0), vec2(1.0,-1.0), vec2(-1.0,-1.0), vec2(-1.0,1.0), vec2(1.0,1.0));
uniform mat4 uVP;
out vec3 vP;
void main() { vec2 p = P[gl_VertexID] * 46.0; vP = vec3(p.x, 0.0, p.y); gl_Position = uVP * vec4(vP, 1.0); }`;

const FLOOR_FS = `${COMMON}${FOG}
in vec3 vP;
uniform vec3 uA, uB, uLine;
uniform float uPattern, uRing, uTime;
out vec4 color;
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
// Szczelina o stałej szerokości, która w oddali łagodnie znika zamiast migotać.
float gapLine(vec2 f, vec2 size, float w) {
  vec2 d = min(f, 1.0 - f) * size;
  float m = min(d.x, d.y);
  float blur = fwidth(vP.x) + fwidth(vP.z) + 0.002;
  return (1.0 - smoothstep(w, w + blur, m)) * clamp(0.09 / blur, 0.0, 1.0);
}
void main() {
  vec2 p = vP.xz;
  float r = length(p);
  vec3 c = uA;
  if (uPattern < 0.5) {        // łąka
    float n = noise(p * 1.3) * 0.6 + noise(p * 6.0) * 0.4;
    c = mix(uA, uB, smoothstep(0.42, 0.5, n));
    float tuft = noise(p * vec2(26.0, 9.0));
    c = mix(c, uB * 0.86, 0.45 * smoothstep(0.72, 0.8, tuft) * smoothstep(16.0, 4.0, distance(vP, uEye)));
    float worn = smoothstep(uRing + 0.9, uRing - 2.4, r + 1.6 * noise(p * 0.9));
    c = mix(c, uLine, 0.55 * worn);
  } else if (uPattern < 1.5) { // bruk
    vec2 g = p * vec2(2.3, 3.4);
    g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 cell = floor(g);
    c = mix(uA, uB, hash2(cell));
    c = mix(c, uLine, 0.8 * gapLine(fract(g), vec2(1.0 / 2.3, 1.0 / 3.4), 0.018));
    float ring = abs(r - uRing * 0.55);
    c = mix(c, uLine, 0.5 * smoothstep(0.09, 0.06, ring));
  } else if (uPattern < 2.5) { // dach: papa i lądowisko
    c = mix(uA, uB, 0.5 * noise(p * 3.0) + 0.5 * noise(p * 17.0));
    vec2 g = p / 2.4;
    c = mix(c, uB * 0.7, 0.6 * gapLine(fract(g), vec2(2.4), 0.02));
    float ring = abs(r - 3.1);
    c = mix(c, uLine, 0.85 * smoothstep(0.13, 0.1, ring));
    float letter = max(step(abs(abs(p.x) - 0.75), 0.16) * step(abs(p.y), 1.25), step(abs(p.x), 0.75) * step(abs(p.y), 0.16));
    c = mix(c, uLine, 0.6 * letter);
  } else if (uPattern < 3.5) { // blacha
    vec2 g = p / 1.7;
    vec2 cell = floor(g);
    c = mix(uA, uB, hash2(cell));
    vec2 f = fract(g);
    vec2 t = fract(p * 5.0 + vec2(0.5 * mod(floor(p.y * 5.0), 2.0), 0.0)) - 0.5;
    c = mix(c, uB * 1.16, 0.55 * smoothstep(0.3, 0.2, abs(t.x) + abs(t.y) * 2.2) * smoothstep(9.0, 3.0, distance(vP, uEye)));
    c = mix(c, uLine * 0.25, 0.85 * gapLine(f, vec2(1.7), 0.02));
    float hot = smoothstep(uRing + 0.5, uRing + 0.62, r) * smoothstep(uRing + 1.6, uRing + 1.48, r);
    c = mix(c, mix(uLine, vec3(1.0, 0.86, 0.4), noise(p * 2.0 + uTime * 0.5)), hot);
  } else {                     // pomost na jeziorze
    float deck = step(max(abs(p.x), abs(p.y)), uRing + 1.0);
    vec2 g = vec2(p.x / 0.42, p.y / 4.2 + 0.37 * floor(p.x / 0.42));
    vec2 cell = floor(g);
    vec3 wood = mix(uA, uB, hash2(cell));
    wood *= 0.93 + 0.12 * noise(vec2(p.x * 24.0, p.y * 1.6));
    wood = mix(wood, uB * 0.35, 0.9 * gapLine(fract(g), vec2(0.42, 4.2), 0.012));
    float wave = noise(p * vec2(0.7, 2.6) + vec2(uTime * 0.25, uTime * 0.12));
    vec3 water = mix(uLine, uLine * 1.7 + 0.04, smoothstep(0.62, 0.66, wave));
    c = mix(water, wood, deck);
  }
  float edge = uPattern > 0.5 && uPattern < 3.5 ? smoothstep(0.07, 0.045, abs(r - uRing - 0.32)) : 0.0;
  c = mix(c, uLine, 0.75 * edge);
  c *= 0.82 + 0.18 * smoothstep(13.0, 3.0, r);
  color = vec4(fogged(c, vP), 1.0);
}`;

// Płaskie znaczki zwrócone do kamery: wybuch trafienia, pierścień, dym, iskra.
const SPRITE_VS = `${COMMON}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 iAt;    // środek i rozmiar
layout(location=2) in vec4 iColor;
layout(location=3) in vec4 iForm;  // rodzaj, obrót, faza 0..1, rozciągnięcie
uniform mat4 uVP;
uniform vec3 uRight, uUp;
out vec2 vQ;
out vec4 vC;
flat out vec2 vForm;
void main() {
  vec2 q = aQ * iAt.w * vec2(iForm.w, 1.0);
  float c = cos(iForm.y), s = sin(iForm.y);
  q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 p = iForm.x > 3.5 ? iAt.xyz + vec3(aQ.x, 0.0, aQ.y) * iAt.w : iAt.xyz + uRight * q.x + uUp * q.y;
  vQ = aQ;
  vC = iColor;
  vForm = iForm.xz;
  gl_Position = uVP * vec4(p, 1.0);
}`;

const SPRITE_FS = `${COMMON}
in vec2 vQ;
in vec4 vC;
flat in vec2 vForm;
out vec4 color;
void main() {
  float r = length(vQ);
  float a = atan(vQ.y, vQ.x);
  vec3 c = vC.rgb;
  float alpha = 0.0;
  if (vForm.x < 0.5) {        // gwiazda trafienia: obrys, kolor, biały środek
    float ray = abs(fract(a * 1.2732) - 0.5) * 2.0;
    float ray2 = abs(fract(a * 1.9099 + 0.3) - 0.5) * 2.0;
    float edge = mix(0.34, 0.98, max(pow(ray, 2.2), 0.8 * pow(ray2, 3.0)));
    alpha = smoothstep(edge, edge - 0.04, r);
    c = mix(vec3(0.07, 0.06, 0.24), c, smoothstep(edge * 0.9, edge * 0.86, r));
    c = mix(c, vec3(1.0, 0.99, 0.9), smoothstep(edge * 0.6, edge * 0.56, r));
  } else if (vForm.x < 1.5) { // pierścień bloku
    alpha = smoothstep(0.98, 0.94, r) * smoothstep(0.98 - 0.4 * (1.0 - vForm.y), 1.0 - 0.38 * (1.0 - vForm.y), r + 0.02);
  } else if (vForm.x < 2.5) { // obłok
    alpha = smoothstep(1.0, 0.86, r + 0.09 * sin(a * 5.0 + vForm.y * 3.0));
    c = mix(c * 0.82, c, smoothstep(-0.3, 0.2, vQ.y - 0.2 * vQ.x));
  } else if (vForm.x < 3.5) { // poświata
    alpha = pow(max(0.0, 1.0 - r), 1.6);
  } else {                    // fala po podłodze
    alpha = smoothstep(1.0, 0.95, r) * smoothstep(0.8, 0.9, r);
  }
  color = vec4(c, alpha * vC.a);
  if (color.a < 0.01) discard;
}`;

const TRAIL_VS = `${COMMON}
layout(location=0) in vec3 aP;
layout(location=1) in vec4 aC;
uniform mat4 uVP;
out vec4 vC;
void main() { vC = aC; gl_Position = uVP * vec4(aP, 1.0); }`;
const TRAIL_FS = `${COMMON}
in vec4 vC;
out vec4 color;
void main() { color = vC; }`;

// ---------- Rysowanie ----------

const SPRITE_FLOATS = 12;

export function createGraphics(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, stencil: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    const uniforms = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) ?? 0;
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(p, i);
      uniforms[name] = gl.getUniformLocation(p, name);
    }
    return { p, u: uniforms };
  }

  let programs;
  let shape;
  let still;       // klocki areny, wgrywane raz
  let moving;
  let sprites;
  let trail;
  let empty;
  let stillOf = null;

  function instanced(parts) {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.points);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.faces);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const layout = [[2, 3, 0], [3, 3, 3], [4, 3, 6], [5, 3, 9], [6, 4, 12], [7, 2, 16], [8, 4, 18]];
    for (const [slot, size, offset] of layout) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
      gl.vertexAttribDivisor(slot, 1);
    }
    gl.bindVertexArray(null);
    return { vao, buffer, count: parts?.count ?? 0 };
  }

  function setup() {
    programs = {
      part: program(PART_VS, PART_FS),
      sky: program(SKY_VS, SKY_FS),
      floor: program(FLOOR_VS, FLOOR_FS),
      sprite: program(SPRITE_VS, SPRITE_FS),
      trail: program(TRAIL_VS, TRAIL_FS),
    };
    const { points, faces } = buildShape(4, 4);
    shape = { points: gl.createBuffer(), faces: gl.createBuffer(), count: faces.length };
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.points);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.faces);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
    still = instanced();
    moving = instanced();
    stillOf = null;
    empty = gl.createVertexArray();

    const quad = gl.createBuffer();
    sprites = { vao: gl.createVertexArray(), buffer: gl.createBuffer() };
    gl.bindVertexArray(sprites.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buffer);
    for (let slot = 1; slot <= 3; slot++) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, SPRITE_FLOATS * 4, (slot - 1) * 16);
      gl.vertexAttribDivisor(slot, 1);
    }

    trail = { vao: gl.createVertexArray(), buffer: gl.createBuffer() };
    gl.bindVertexArray(trail.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, trail.buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
  }

  setup();
  // Telefon może zabrać kartę graficzną (np. po długim uśpieniu) i potem ją oddać.
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", setup);

  const set3 = (u, v) => gl.uniform3f(u, v[0], v[1], v[2]);

  function drawParts(group) {
    if (!group.count) return;
    gl.bindVertexArray(group.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0, group.count);
  }

  // scene: { camera, arena (z areny.js), fighters: [{ parts, tint }], sprites: [...], trails: [...], time }
  function render(scene) {
    if (gl.isContextLost()) return;
    const { camera, arena, time } = scene;
    const width = canvas.width;
    const height = canvas.height;
    const aspect = width / height;
    const view = viewMatrix(camera, aspect);
    const { sky } = arena;
    const sun = unit(sky.sun);

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clearStencil(0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    // Niebo.
    let { p, u } = programs.sky;
    const lens = Math.tan(camera.fov / 2);
    gl.useProgram(p);
    set3(u.uRight, view.right);
    set3(u.uUp, view.up);
    set3(u.uBack, view.back);
    gl.uniform4f(u.uLens, lens * aspect, lens, -(camera.shift?.[0] ?? 0), -(camera.shift?.[1] ?? 0));
    set3(u.uTop, sky.top);
    set3(u.uLow, sky.low);
    set3(u.uFar, sky.far);
    set3(u.uNear, sky.near);
    set3(u.uLamp, sky.lamp);
    set3(u.uDisc, sky.disc);
    gl.uniform4f(u.uDiscAt, ...sky.discAt);
    gl.uniform1f(u.uSkyline, sky.skyline);
    gl.uniform1f(u.uStars, sky.stars);
    gl.uniform1f(u.uTime, time);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Podłoga.
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    ({ p, u } = programs.floor);
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uVP, false, view.matrix);
    set3(u.uEye, camera.eye);
    gl.uniform4f(u.uFog, ...sky.fog);
    set3(u.uA, arena.floor.a);
    set3(u.uB, arena.floor.b);
    set3(u.uLine, arena.floor.line);
    gl.uniform1f(u.uPattern, arena.floor.pattern);
    gl.uniform1f(u.uRing, arena.ring);
    gl.uniform1f(u.uTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Klocki: arena wgrywa się raz, zawodnicy co klatkę.
    if (stillOf !== arena) {
      stillOf = arena;
      still.count = arena.parts.count;
      gl.bindBuffer(gl.ARRAY_BUFFER, still.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, arena.parts.data.subarray(0, still.count * FLOATS), gl.STATIC_DRAW);
    }
    ({ p, u } = programs.part);
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uVP, false, view.matrix);
    set3(u.uEye, camera.eye);
    gl.uniform4f(u.uFog, ...sky.fog);
    set3(u.uSun, sun);
    set3(u.uShade, sky.shade);
    set3(u.uGlow, sky.glow);
    set3(u.uInk, INK);
    gl.enable(gl.CULL_FACE);
    gl.frontFace(gl.CCW);

    const solid = (group, tint, outline) => {
      gl.uniform1f(u.uFlat, 0);
      gl.uniform1f(u.uOutline, 0);
      gl.uniform4f(u.uTint, tint[0], tint[1], tint[2], tint[3]);
      gl.cullFace(gl.BACK);
      drawParts(group);
      gl.uniform1f(u.uOutline, outline);
      gl.cullFace(gl.FRONT);
      drawParts(group);
    };
    gl.uniform1f(u.uHide, camera.hide ?? 4.9);
    solid(still, [0, 0, 0, 0], 0.0026);
    gl.uniform1f(u.uHide, 0);

    // Kontur ma stałą grubość na ekranie, więc zależy od jego wysokości.
    const outline = Math.max(0.0022, (2.1 * 2 * lens) / (height / Math.min(2, scene.ratio ?? 1)));
    for (const { parts, tint } of scene.fighters) {
      moving.count = parts.count;
      gl.bindBuffer(gl.ARRAY_BUFFER, moving.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, parts.data.subarray(0, parts.count * FLOATS), gl.DYNAMIC_DRAW);
      // Cień: te same klocki spłaszczone na podłogę. Szablon pilnuje, żeby nie ciemniał, gdzie się nakładają.
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.STENCIL_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.stencilFunc(gl.EQUAL, 0, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.depthMask(false);
      gl.uniform1f(u.uOutline, 0);
      gl.uniform1f(u.uFlat, 1);
      drawParts(moving);
      gl.depthMask(true);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      solid(moving, tint ?? [0, 0, 0, 0], outline);
    }

    // Smugi za ciosami i znaczki trafień, przezroczyste, na końcu.
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (scene.trails?.length) {
      gl.useProgram(programs.trail.p);
      gl.uniformMatrix4fv(programs.trail.u.uVP, false, view.matrix);
      gl.bindVertexArray(trail.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, trail.buffer);
      for (const strip of scene.trails) {
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, strip.length / 7);
      }
    }
    if (scene.sprites?.length) {
      const data = new Float32Array(scene.sprites.length * SPRITE_FLOATS);
      scene.sprites.forEach((s, i) => {
        data.set([s.x, s.y, s.z, s.size, ...s.rgb, s.alpha ?? 1, s.kind, s.turn ?? 0, s.phase ?? 0, s.stretch ?? 1], i * SPRITE_FLOATS);
      });
      ({ p, u } = programs.sprite);
      gl.useProgram(p);
      gl.uniformMatrix4fv(u.uVP, false, view.matrix);
      set3(u.uRight, view.right);
      set3(u.uUp, view.up);
      gl.bindVertexArray(sprites.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scene.sprites.length);
    }
    gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  return { render, canvas };
}

// Znaczki z SPRITE_FS.
export const SPRITE = { star: 0, ring: 1, puff: 2, glow: 3, wave: 4 };
