// 浮上の場面。海、空、潜水艦を WebGL で立体的に描く（外部の部品や画像は使わない）。
// 特定の国や実在の艦をもとにしていない、架空の船体。
import { CFG } from './config.js';

// ---------- 形づくり ----------
// 輪切りの断面を順につないで、なめらかな立体にする
function builder() {
  const pos = [], mat = [], idx = [];
  function loft(rings, m) {
    const base = pos.length / 3, n = rings[0].length;
    for (const r of rings) for (const p of r) { pos.push(...p); mat.push(m); }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = base + i * n + j, b = base + i * n + ((j + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2));
  return { pos, mat, idx, loft, ring };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const LEN = 62, RAD = 4.1; // 全長と太さ（メートル）
function hullRadius(u) { // u：0＝艦首、1＝艦尾
  if (u < 0.15) return RAD * Math.pow(1 - Math.pow(1 - u / 0.15, 2.1), 0.52);
  if (u > 0.62) return RAD * (0.05 + 0.95 * Math.pow(Math.cos(((u - 0.62) / 0.38) * Math.PI / 2), 0.85));
  return RAD;
}
function foil(n, chord, thick) { // 上から見た、しずく形の断面
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, x = (1 - Math.cos(a)) / 2;
    const y = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    return [chord * (0.5 - x), (a < Math.PI ? 1 : -1) * y * chord];
  });
}
function submarine() {
  const b = builder(), { loft, ring } = b;
  // 船体。上面は平らな甲板に近づける
  const rings = [];
  for (let i = 0; i <= 72; i++) {
    const u = Math.pow(i / 72, i < 20 ? 1.25 : 1) , r = Math.max(0.001, hullRadius(u)), x = LEN * (0.5 - u);
    rings.push(ring(48, (a) => {
      let y = Math.sin(a) * r; const z = Math.cos(a) * r, lim = r * 0.8;
      if (y > lim) y = lim + (y - lim) * 0.35;
      return [x, y, z];
    }));
  }
  loft(rings, 0);
  // 甲板の低い張り出し
  const deck = [];
  for (let i = 0; i <= 30; i++) {
    const u = i / 30, x = 22 - 42 * u, w = 1.7 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0.001, u))), 0.25), h = 3.45 + 0.42 * Math.pow(Math.sin(Math.PI * u), 0.2);
    deck.push([[x, 2.6, w * 1.35], [x, h - 0.12, w], [x, h, w * 0.86], [x, h, -w * 0.86], [x, h - 0.12, -w], [x, 2.6, -w * 1.35]]);
  }
  loft(deck, 0);
  // 司令塔。根元は広がり、上は丸める
  const sail = [], SX = 7.5;
  for (let i = 0; i <= 22; i++) {
    const h = i / 22, top = smooth(0.86, 1, h);
    const k = (1 + 0.28 * Math.exp(-h * 9)) * (1 - 0.1 * h) * Math.sqrt(Math.max(0, 1 - top * top * 0.75));
    sail.push(foil(40, 11.2, 0.23).map(([x, z]) => [SX + x * (1 + (k - 1) * 0.55) - h * 0.5, 3 + 6.7 * h - top * 0.12, z * k]));
  }
  sail.push(sail.at(-1).map(([, y]) => [SX - 0.5, y, 0]));
  loft(sail, 0);
  // 司令塔の両側の翼
  for (const s of [1, -1]) {
    const w = [];
    for (let i = 0; i <= 10; i++) {
      const v = i / 10, k = i === 10 ? 0.05 : (1 - 0.35 * v) * Math.sqrt(1 - Math.max(0, v - 0.85) * 4);
      w.push(foil(20, 2.7, 0.13).map(([x, y]) => [SX + 2.1 + x * k - v * 0.5, 6.6 + y * k, s * (0.7 + 4.1 * v)]));
    }
    loft(w, 0);
  }
  // 艦尾のかじ（上下と左右）
  for (const [dy, dz, size] of [[1, 0, 5.4], [-1, 0, 4.8], [0, 1, 5], [0, -1, 5]]) {
    const w = [];
    for (let i = 0; i <= 10; i++) {
      const v = i / 10, k = i === 10 ? 0.05 : 1 - 0.38 * v, d = 0.6 + size * v;
      w.push(foil(20, 4, 0.12).map(([x, t]) => [-24.5 + x * k - v * 0.8, dy ? dy * d : t * k, dz ? dz * d : t * k]));
    }
    loft(w, 0);
  }
  // 棒と円筒
  const pole = (x, z, y0, y1, r0, r1, m = 1) => {
    const n = 12, at = (y, r) => ring(n, (a) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r]);
    loft([at(y0, r0), at(y1, r1), at(y1 + r1 * 0.3, r1 * 0.7), at(y1 + r1 * 0.35, 0.001)], m);
  };
  pole(9.0, 0.25, 9.3, 13.0, 0.16, 0.13); pole(9.0, 0.25, 12.8, 13.6, 0.22, 0.2, 3); // 潜望鏡
  pole(7.6, -0.3, 9.3, 12.2, 0.26, 0.24); pole(7.6, -0.3, 12.0, 12.7, 0.42, 0.36);   // 給気筒
  pole(6.4, 0.15, 9.3, 14.4, 0.09, 0.05);                                           // 空中線
  pole(4.6, 0, 9.2, 14.8, 0.07, 0.05);                                              // 旗ざお
  for (const x of [17, 13.6, -2, -9, -15]) pole(x, 0, 3.7, 3.98, 0.52, 0.48);        // ハッチ
  for (const x of [20, 15.3, -5, -12, -18]) for (const z of [1.25, -1.25]) pole(x, z, 3.5, 4.06, 0.1, 0.13); // 係留用の柱
  for (const z of [1, -1]) for (let i = 0; i < 4; i++) { // 司令塔の小窓
    const x = 11.7 - i * 0.55, y = 8.15, zz = z * (0.62 + i * 0.2), q = [[0, 0], [0.32, 0], [0.32, 0.3], [0, 0.3]];
    loft([q.map(([p, h]) => [x - p, y + h, zz + z * 0.08]), q.map(([p, h]) => [x - p, y + h, zz - z * 0.3])], 3);
    const c = b.pos.length / 3 - 8; b.idx.push(c, c + 1, c + 2, c, c + 2, c + 3);
  }
  const solid = b.idx.length;
  // 白旗（最後に置き、出さないときは描く数を減らす）
  const c0 = b.pos.length / 3, NX = 18, NY = 8;
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) { b.pos.push(4.55 - (i / NX) * 4.2, 12 + (j / NY) * 2.6, 0); b.mat.push(2); }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const a = c0 + i * (NY + 1) + j; b.idx.push(a, a + 1, a + NY + 1, a + 1, a + NY + 2, a + NY + 1);
  }
  // 法線：面の向きをならす
  const P = b.pos, N = new Float32Array(P.length);
  for (let i = 0; i < b.idx.length; i += 3) {
    const [a, e, f] = [b.idx[i] * 3, b.idx[i + 1] * 3, b.idx[i + 2] * 3];
    const [ux, uy, uz, vx, vy, vz] = [P[e] - P[a], P[e + 1] - P[a + 1], P[e + 2] - P[a + 2], P[f] - P[a], P[f + 1] - P[a + 1], P[f + 2] - P[a + 2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const q of [a, e, f]) for (let k = 0; k < 3; k++) N[q + k] += n[k];
  }
  const data = new Float32Array((P.length / 3) * 7);
  for (let i = 0; i < P.length / 3; i++) {
    const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
    data.set([P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3] / l, N[i * 3 + 1] / l, N[i * 3 + 2] / l, b.mat[i]], i * 7);
  }
  return { data, idx: new Uint16Array(b.idx), solid };
}
// 海面の網目：カメラの近くは細かく、遠くは粗く
function seaMesh() {
  const NR = 110, NA = 90, pos = [], idx = [];
  for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) pos.push(3 * Math.pow(1500, i / NR), (j / NA - 0.5) * 2.2);
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j; idx.push(a, a + 1, a + NA + 1, a + 1, a + NA + 2, a + NA + 1); }
  return { data: new Float32Array(pos), idx: new Uint16Array(idx) };
}
// 継ぎ目のない雑音の画像：傾き2つ、高さ、雲
function noiseImage(S) {
  let seed = 7; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const field = (oct0, octs, fall) => {
    const out = new Float32Array(S * S); let amp = 1, sum = 0;
    for (let o = 0; o < octs; o++) {
      const n = oct0 << o, lat = Float32Array.from({ length: n * n }, rnd);
      sum += amp;
      for (let y = 0; y < S; y++) {
        const fy = (y / S) * n, iy = fy | 0, ty = fy - iy, wy = ty * ty * (3 - 2 * ty), r0 = iy * n, r1 = ((iy + 1) % n) * n;
        for (let x = 0; x < S; x++) {
          const fx = (x / S) * n, ix = fx | 0, tx = fx - ix, wx = tx * tx * (3 - 2 * tx), jx = (ix + 1) % n;
          const p = lat[r0 + ix] + (lat[r0 + jx] - lat[r0 + ix]) * wx, q = lat[r1 + ix] + (lat[r1 + jx] - lat[r1 + ix]) * wx;
          out[y * S + x] += amp * (p + (q - p) * wy);
        }
      }
      amp *= fall;
    }
    return out.map((v) => v / sum);
  };
  const h = field(8, 5, 0.55), c = field(4, 6, 0.55), px = new Uint8Array(S * S * 4);
  const to = (v) => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)], dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    px.set([to(0.5 + dx * 4), to(0.5 + dy * 4), to(h[i]), to(c[i])], i * 4);
  }
  return px;
}

// ---------- 光と色 ----------
const COMMON = `precision highp float;
uniform sampler2D uNoise; uniform vec3 uEye; uniform float uTime;
const vec3 SUN = vec3(0.560, 0.300, -0.772);
const vec3 SUNC = vec3(1.0, 0.74, 0.46);
vec3 sky(vec3 d){
  float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0);
  vec3 c = mix(vec3(0.56,0.53,0.50), vec3(0.055,0.17,0.36), 1.0 - exp(-h * 4.6));
  c += SUNC * (pow(s, 5.0) * 0.28 + pow(s, 48.0) * 0.5) ;
  return c;
}
vec3 clouds(vec3 d, vec3 c){
  if (d.y < 0.015) return c;
  vec2 p = d.xz / (d.y + 0.16);
  float a = texture2D(uNoise, p * vec2(0.05, 0.085) + uTime * 0.0006).a;
  float b = texture2D(uNoise, p * 0.21 - uTime * 0.0009).a;
  float m = smoothstep(0.47, 0.66, a * 0.68 + b * 0.32) * smoothstep(0.015, 0.14, d.y);
  float s = max(dot(d, SUN), 0.0);
  vec3 lit = mix(vec3(0.50,0.53,0.60), vec3(1.0,0.86,0.72), 0.35 + 0.65 * pow(s, 3.0)) * (1.12 - 0.45 * smoothstep(0.55, 0.85, a));
  return mix(c, lit, m * 0.72);
}
vec3 film(vec3 c){ c *= 0.92; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
`;
const SKY_V = `attribute vec2 aP; varying vec2 vP; void main(){ vP = aP; gl_Position = vec4(aP, 0.9999, 1.0); }`;
const SKY_F = `${COMMON} varying vec2 vP; uniform vec3 uRight, uUp, uFwd; uniform vec2 uTan;
void main(){
  vec3 d = normalize(uFwd + uRight * vP.x * uTan.x + uUp * vP.y * uTan.y);
  vec3 c = clouds(d, sky(d));
  c += SUNC * 6.0 * smoothstep(0.99955, 0.9998, dot(d, SUN));
  gl_FragColor = vec4(film(c), 1.0);
}`;
const SUB_V = `attribute vec3 aP, aN; attribute float aM;
uniform mat4 uVP, uModel; uniform float uMirror, uTime;
varying vec3 vW, vN, vO; varying float vM;
void main(){
  vec3 p = aP, n = aN;
  if (aM > 1.5 && aM < 2.5) { // 旗のはためき
    float k = (4.55 - p.x) / 4.2, a = k * 8.0 - uTime * 6.5 + p.y * 0.7;
    p.z += sin(a) * 0.34 * k + sin(a * 0.53 + 1.0) * 0.3 * k;
    p.y -= k * k * 0.55 + sin(a * 0.7) * 0.06 * k;
    n = normalize(vec3(cos(a) * 0.65 * min(1.0, k * 2.0), 0.12, 1.0));
  }
  vec4 w = uModel * vec4(p, 1.0);
  vN = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * n;
  vW = w.xyz; vO = p; vM = aM;
  w.y *= uMirror;
  gl_Position = uVP * w;
}`;
const SUB_F = `${COMMON} varying vec3 vW, vN, vO; varying float vM; uniform float uMirror, uDrain;
void main(){
  if (uMirror < 0.0 && vW.y < -0.15) discard;
  vec3 V = normalize(uEye - vW), n = normalize(vN);
  if (dot(n, V) < 0.0 && (vM > 1.5 || uMirror > 0.0)) n = -n;
  float sunUp, gloss = 60.0, shine = 0.55, f0 = 0.04; vec3 base;
  float around = atan(vO.y, vO.z) * 4.1;
  if (vM < 0.5) {
    vec2 uv = vO.y > 4.4 ? vO.xy : vec2(vO.x, around);
    float big = texture2D(uNoise, uv * 0.021).b, fine = texture2D(uNoise, uv * 0.19).b;
    float run = texture2D(uNoise, vec2(vO.x * 0.17, vO.y * 0.012)).b;     // 縦に流れた跡
    base = vec3(0.017, 0.020, 0.024) * (0.55 + big * 1.0) * (0.75 + fine * 0.5);
    vec2 g = abs(fract(uv / vec2(1.5, 1.05)) - 0.5);                       // 船体を覆う板の目地
    float seam = max(smoothstep(0.478, 0.496, g.x), smoothstep(0.47, 0.494, g.y));
    float fade = clamp(1.4 - distance(uEye, vW) / 85.0, 0.0, 1.0);
    base *= 1.0 - 0.5 * seam * fade;
    n = normalize(n + (vec3(fine, texture2D(uNoise, uv * 0.23 + 0.4).b, big) - 0.5) * 0.10);
    base += vec3(0.040, 0.043, 0.042) * smoothstep(0.52, 0.74, run) * 0.45;  // 塩の跡
    float line = vO.y - 1.55 + (big - 0.5) * 0.7;                            // 喫水線
    base = mix(vec3(0.075, 0.022, 0.016) * (0.6 + fine), base, smoothstep(-0.12, 0.12, line));
    base += vec3(0.05, 0.07, 0.045) * smoothstep(0.55, 0.0, abs(line - 0.18)) * fine;
    float wet = smoothstep(3.4, 0.6, vO.y);
    wet = max(wet, uDrain);
    gloss = mix(30.0, 170.0, wet); shine = mix(0.10, 0.75, wet); base *= 1.0 - 0.3 * wet;
    // 浮上した直後、水が筋になって流れ落ちる
    float fall = texture2D(uNoise, vec2(vO.x * 0.23, vO.y * 0.05 + uTime * 0.55)).b * texture2D(uNoise, vec2(vO.x * 0.61, vO.y * 0.09 + uTime * 0.9)).b;
    base = mix(base, vec3(0.62, 0.70, 0.72), smoothstep(0.27, 0.42, fall) * uDrain * 0.8 * (1.0 - 0.6 * max(n.y, 0.0)));
    if (vO.y > 4.0) base *= 0.6 + 0.4 * smoothstep(4.0, 5.4, vO.y);           // 司令塔の根元の陰
  } else if (vM < 1.5) { base = vec3(0.10, 0.11, 0.115); gloss = 70.0; shine = 0.8; }
  else if (vM < 2.5) { base = vec3(0.86, 0.86, 0.83); gloss = 8.0; shine = 0.03; }
  else { base = vec3(0.008, 0.012, 0.016); gloss = 260.0; shine = 2.2; f0 = 0.08; }
  float nl = max(dot(n, SUN), 0.0);
  if (vM > 1.5 && vM < 2.5) nl = 0.35 * nl + 0.45 * abs(dot(n, SUN)) + 0.12;
  vec3 amb = mix(vec3(0.05, 0.12, 0.13), vec3(0.50, 0.60, 0.72), 0.5 + 0.5 * n.y);
  vec3 c = base * (amb * 1.25 + SUNC * 2.8 * nl);
  vec3 R = reflect(-V, n), H = normalize(V + SUN);
  float F = f0 + (1.0 - f0) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 env = R.y > 0.0 ? sky(R) : mix(vec3(0.02, 0.09, 0.11), sky(vec3(R.x, 0.02, R.z)), 0.25);
  c += env * F * min(shine, 1.0) * 0.8 + SUNC * pow(max(dot(n, H), 0.0), gloss) * shine * 1.6 * step(0.001, nl);
  c = mix(c, sky(normalize(vec3(-V.x, 0.02, -V.z))), 1.0 - exp(-distance(uEye, vW) * 0.0011));
  gl_FragColor = vec4(uMirror < 0.0 ? c : film(c), 1.0);
}`;
// 爆発：粒ごとの動きを GPU で計算する。kind 0＝水しぶき、1＝炎、2＝煙
const PUFF_V = `precision highp float; attribute vec3 aP, aN; attribute float aM;
uniform mat4 uVP; uniform vec3 uEye; uniform float uT, uPx, uPower;
varying float vK, vA, vAge, vR;
void main(){
  float born = aN.x, life = aN.y, size = aN.z, t = uT - born, r = fract(aM); vK = floor(aM); vR = r;
  vAge = clamp(t / life, 0.0, 1.0);
  float drag = vK < 0.5 ? 0.35 : 1.7;
  vec3 p = aP * uPower * (1.0 - exp(-drag * t)) / drag;
  p.y += vK < 0.5 ? -4.9 * t * t : (vK < 1.5 ? 2.0 : 2.6) * t;
  p.x += vK > 1.5 ? 1.6 * t : 0.5 * t;
  float grow = vK < 0.5 ? 0.5 + 1.15 * sqrt(max(t, 0.0)) : 0.35 + 1.5 * (1.0 - exp(-2.4 * max(t, 0.0)));
  vA = step(0.0, t) * step(t, life) * smoothstep(0.0, 0.07, vAge) * (1.0 - smoothstep(0.45, 1.0, vAge)) * smoothstep(-2.5, 0.5, p.y);
  gl_Position = uVP * vec4(p, 1.0);
  gl_PointSize = vA > 0.0 ? min(size * grow * uPower * uPx / gl_Position.w, 420.0) : 0.0;
  if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const PUFF_F = `${COMMON} varying float vK, vA, vAge, vR; uniform float uGlow;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q); if (d > 1.0) discard;
  float c0 = cos(vR * 40.0), s0 = sin(vR * 40.0); vec2 w = mat2(c0, s0, -s0, c0) * q;
  float n = texture2D(uNoise, w * 0.13 + vR * 7.0).b * 0.6 + texture2D(uNoise, w * 0.34 + vR * 3.0).b * 0.4;
  float a = smoothstep(1.0, 0.45, d + (0.52 - n) * 2.6) * smoothstep(1.0, 0.8, d) * vA;
  float lit = clamp(0.48 + 0.42 * dot(q, vec2(0.62, -0.62)) + (n - 0.5) * 2.8, 0.0, 1.3);
  vec3 c;
  if (vK < 0.5) { c = mix(vec3(0.17, 0.24, 0.29), vec3(0.80, 0.80, 0.78), lit); c += vec3(1.0, 0.42, 0.12) * uGlow * 0.35; a *= 0.72 * (1.0 - 0.5 * vAge); }
  else if (vK < 1.5) {
    float heat = clamp((1.0 - vAge) * 0.95 + (n - 0.5) * 3.2 - d * 0.45, 0.0, 1.0);
    c = mix(vec3(0.10, 0.035, 0.02), vec3(1.0, 0.17, 0.02), smoothstep(0.05, 0.42, heat));
    c = mix(c, vec3(1.9, 0.95, 0.28), smoothstep(0.5, 1.05, heat)); a *= 0.9;
  } else { c = mix(vec3(0.035, 0.035, 0.04), vec3(0.26, 0.24, 0.23), lit); c += vec3(1.0, 0.33, 0.08) * uGlow * 0.3 * (1.0 - vAge); a *= 0.5; }
  gl_FragColor = vec4(film(c), a);
}`;
function puffs() {
  let seed = 99; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const list = [], put = (a, out, up, born, life, size, kind) => list.push([Math.cos(a) * out, up, Math.sin(a) * out, born, life, size, kind + rnd() * 0.98]);
  const many = (n, f) => { for (let i = 0; i < n; i++) f(rnd() * 6.283, rnd(), rnd()); };
  many(50, (a, p, q) => put(a, 2 + 9 * q, 8 + 32 * p, 0.3 + 0.6 * q, 2.4 + 2 * p, 3 + 3.5 * q, 2));
  many(80, (a, p, q) => put(a, 6 + 13 * p, 2 + 6 * q, 0.1 + 0.25 * p, 1.5 + 0.9 * q, 1.7 + 2 * q, 0)); // 低く広がる水煙
  many(110, (a, p, q) => put(a, 1.5 + 13 * q, 4 + 34 * p * (1 - 0.45 * q), 0.03 + 0.3 * p, 0.6 + 0.85 * q, 2.2 + 3 * q, 1)); // 炎
  // 水柱：何本もの鋭い筋に分かれて上がる
  many(20, (a, p, q) => {
    const top = 17 + 19 * p, lean = (1 - p) * 9 + 1.5 * q, late = 0.08 + 0.2 * q;
    for (let k = 0; k < 14; k++) { const h = (k + 0.6 * rnd()) / 14; put(a + (rnd() - 0.5) * 0.25, lean * (0.35 + 0.65 * h) + rnd() * 0.7, top * (0.3 + 0.7 * h), late + (1 - h) * 0.3, 1.9 + 1.5 * h, 1.9 - 1.2 * h + rnd() * 0.5, 0); }
  });
  many(26, (a, p, q) => put(a, 5 + 12 * q, 6 + 26 * p, 0.1 + 0.3 * p, 0.6 + 0.6 * q, 1.6 + 2 * q, 1)); // 水柱の手前の炎
  return { data: new Float32Array(list.flat()), count: list.length };
}
const WAVES = `
uniform float uSwell;
void wave(vec2 dir, float len, float amp, float speed, vec2 p, float t, inout vec3 o, inout vec2 s){
  float k = 6.2832 / len, a = k * dot(dir, p) - speed * sqrt(9.8 * k) * t, S = sin(a), C = cos(a);
  o += vec3(-dir.x * amp * 0.8 * S, amp * C, -dir.y * amp * 0.8 * S);
  s += -dir * amp * k * S;
}`;
const SEA_V = `precision highp float; attribute vec2 aP; uniform mat4 uVP; uniform vec3 uEye; uniform float uTime, uLook; ${WAVES}
varying vec3 vW; varying vec2 vS; varying float vH;
void main(){
  float a = aP.y + uLook; vec2 p = uEye.xz + vec2(sin(a), -cos(a)) * aP.x;
  vec3 o = vec3(0.0); vec2 s = vec2(0.0); float d = aP.x, near = 1.0 - smoothstep(60.0, 420.0, d);
  wave(vec2(0.78, 0.62), 37.0, 0.42, 1.0, p, uTime, o, s);
  wave(vec2(-0.45, 0.89), 23.0, 0.25, 1.0, p, uTime, o, s);
  wave(vec2(0.97, -0.24), 13.0, 0.15 * near, 1.0, p, uTime, o, s);
  wave(vec2(0.25, 0.97), 7.1, 0.085 * near, 1.0, p, uTime, o, s);
  wave(vec2(-0.83, 0.55), 4.3, 0.045 * near, 1.0, p, uTime, o, s);
  o *= uSwell; s *= uSwell;
  vW = vec3(p.x + o.x, o.y, p.y + o.z); vS = s; vH = o.y;
  gl_Position = uVP * vec4(vW, 1.0);
}`;
const SEA_F = `${COMMON} varying vec3 vW; varying vec2 vS; varying float vH;
uniform sampler2D uMirrorTex; uniform vec2 uSize; uniform vec2 uBow; uniform float uChurn, uRise, uBlast, uGlow;
vec2 slope(vec2 p, float d){
  float t = uTime;
  vec2 a = texture2D(uNoise, p * 0.021 + vec2(t * 0.010, t * 0.006)).rg - 0.5;
  vec2 b = texture2D(uNoise, p.yx * 0.057 + vec2(-t * 0.017, t * 0.013)).rg - 0.5;
  vec2 c = texture2D(uNoise, p * 0.173 + vec2(t * 0.031, -t * 0.026)).rg - 0.5;
  return a * 0.85 + b.yx * 0.75 * exp(-d * 0.004) + c * 0.7 * exp(-d * 0.013);
}
void main(){
  vec3 toEye = uEye - vW; float d = length(toEye); vec3 V = toEye / d;
  vec2 s = vS + slope(vW.xz, d) * 1.05;
  s *= mix(1.0, 0.35, smoothstep(80.0, 900.0, d));
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
  float nv = max(dot(n, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0) * 0.86;
  vec3 R = reflect(-V, n); R.y = abs(R.y) + 0.02; R = normalize(R);
  vec3 refl = clouds(R, sky(R));
  vec2 uv = gl_FragCoord.xy / uSize + vec2(s.x, -abs(s.y)) * vec2(0.055, 0.075);
  vec4 m = texture2D(uMirrorTex, clamp(uv, 0.002, 0.998));
  refl = mix(refl, m.rgb / max(m.a, 0.01), clamp(m.a, 0.0, 1.0));
  float thru = pow(max(dot(-V, SUN), 0.0), 3.0);
  vec3 body = vec3(0.006, 0.040, 0.056) + vec3(0.006, 0.066, 0.070) * clamp(0.45 + vH * 0.7, 0.0, 1.5) * (0.7 + thru);
  vec3 H = normalize(V + SUN);
  vec3 c = mix(body, refl, F) + SUNC * pow(max(dot(n, H), 0.0), mix(380.0, 120.0, smoothstep(20.0, 400.0, d))) * 4.5 * (1.0 - m.a);

  // 船体のまわりの泡。浮上のときに広がり、だんだん静まる
  vec2 q = vec2(dot(vW.xz, uBow), dot(vW.xz, vec2(-uBow.y, uBow.x)));
  float e = length(vec2(max(abs(q.x + 1.0) - 18.0, 0.0) * 0.42, q.y)) - 3.7;
  float f1 = texture2D(uNoise, vW.xz * 0.085 + vec2(uTime * 0.012, 0.0)).b, f2 = texture2D(uNoise, vW.zx * 0.31 - vec2(0.0, uTime * 0.03)).b;
  float f3 = texture2D(uNoise, vW.xz * 0.9 + vec2(uTime * 0.05)).b;
  float lace = f1 * 0.5 + f2 * 0.42 + f3 * 0.2;
  e += (f1 - 0.5) * 9.0 * uChurn;
  float reach = 0.8 + uChurn * 9.0;
  float foam = (1.0 - smoothstep(-0.5, reach, e)) * uRise;
  foam = smoothstep(0.0, 0.22, foam * (0.62 + uChurn * 0.35) - (1.0 - lace) * 0.62 + 0.10) * step(0.001, foam);
  // 爆発で広がる泡の輪
  float bd = length(vW.xz) + (f1 - 0.5) * 9.0, br = 24.0 * (1.0 - exp(-uBlast * 1.3));
  float ring = step(0.001, uBlast) * (1.0 - smoothstep(br - 5.0, br + 1.0, bd)) * exp(-uBlast * 0.22);
  foam = max(foam, smoothstep(0.0, 0.25, ring * 0.95 - (1.0 - lace) * 0.75));
  foam += smoothstep(0.42, 0.75, vH) * smoothstep(0.56, 0.70, lace) * 0.5 * exp(-d * 0.006);
  foam = clamp(foam, 0.0, 1.0);
  vec3 milk = vec3(0.05, 0.22, 0.22) * uChurn * uRise * (1.0 - smoothstep(0.0, 12.0, e));   // 泡で明るくなった水
  c += milk * (1.0 - F);
  c += vec3(1.0, 0.36, 0.08) * uGlow * exp(-dot(vW.xz, vW.xz) * 0.0045) * (0.5 + lace);
  c = mix(c, vec3(0.74, 0.80, 0.82) * (0.62 + 0.5 * max(dot(n, SUN), 0.0) + 0.25 * f2), foam * (0.45 + 0.5 * smoothstep(0.42, 0.62, lace)));
  vec3 far = sky(normalize(vec3(-V.x, 0.012, -V.z)));
  c = mix(c, far, 1.0 - exp(-max(d - 60.0, 0.0) * 0.00125));
  gl_FragColor = vec4(film(c), 1.0);
}`;

// ---------- 計算 ----------
const sub3 = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function mul(a, b) { // 列優先の4×4
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

export function createScene(canvas) {
  const C = CFG.scene;
  let gl, prog, mesh, tex, fbo, raf = 0, W = 0, H = 0, playing = null, quality = 1;
  const model = submarine(), seaGrid = seaMesh(), noise = noiseImage(256), dust = puffs();

  function compile(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    }
    ['aP', 'aN', 'aM'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  function buffers({ data, idx }) {
    const v = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const i = idx && gl.createBuffer();
    if (i) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); }
    return { v, i, n: idx?.length };
  }
  function init() {
    gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('no webgl');
    prog = { sky: compile(SKY_V, SKY_F), sub: compile(SUB_V, SUB_F), sea: compile(SEA_V, SEA_F), puff: compile(PUFF_V, PUFF_F) };
    mesh = { sky: buffers({ data: new Float32Array([-1, -1, 3, -1, -1, 3]) }), sub: buffers(model), sea: buffers(seaGrid), puff: buffers(dust) };
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // 水面に映る船体を、先に小さな画像へ描いておく
    const S = C.mirrorSize, t = gl.createTexture(), depth = gl.createRenderbuffer(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, S, S);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    fbo = { f, t, S };
  }
  function use(name, floats, stride) {
    const { p, u } = prog[name], m = mesh[name];
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
    let off = 0;
    for (let i = 0; i < 3; i++) {
      if (!floats[i]) { gl.disableVertexAttribArray(i); continue; }
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, floats[i], gl.FLOAT, false, stride, off); off += floats[i] * 4;
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(u.uNoise, 0);
    return u;
  }
  // kind：'hit' は爆発のあとに浮上、'lost' は浮上だけ、'empty' は白旗なし
  function draw(now, kind) {
    const flag = kind !== 'empty', blast = kind === 'hit' ? now : 0;
    const sec = Math.max(0, kind === 'hit' ? now - C.riseAfterBlast : now); // 浮上が始まってからの時間
    const glow = blast ? smooth(0, 0.18, blast) * Math.exp(-Math.max(0, blast - 0.25) * 2.2) * C.blast : 0;
    const jolt = blast ? 0.35 * Math.exp(-blast * 2.6) * smooth(0, 0.1, blast) * C.blast : 0;
    const aspect = W / H, tan = Math.tan(((aspect < 1 ? C.fovTall : C.fovWide) * Math.PI) / 360);
    // カメラは、ゆっくり回り込みながら近づく
    const drift = Math.min(1, now / 14), ang = 0.05 - 0.13 * drift, far = C.distance - 7 * drift;
    const eye = [Math.sin(ang) * far + jolt * Math.sin(now * 41), C.eyeHeight + Math.sin(now * 0.7) * 0.25 + jolt * Math.sin(now * 53), Math.cos(ang) * far];
    const look = [C.lookX, aspect < 1 ? C.lookTall : C.lookWide, 0], fwd = unit(sub3(look, eye)), right = unit(cross(fwd, [0, 1, 0])), up = cross(right, fwd);
    const view = new Float32Array([right[0], up[0], -fwd[0], 0, right[1], up[1], -fwd[1], 0, right[2], up[2], -fwd[2], 0, -dot(right, eye), -dot(up, eye), dot(fwd, eye), 1]);
    const zn = 1, zf = 5000, proj = new Float32Array([1 / (tan * aspect), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, -(zf + zn) / (zf - zn), -1, 0, 0, (-2 * zf * zn) / (zf - zn), 0]);
    const vp = mul(proj, view);
    // 潜水艦：艦首を上げて浮き上がり、落ち着いたら波に揺れる
    const r = smooth(0.2, C.riseSec, sec), calm = smooth(C.riseSec - 1, C.riseSec + 1.5, sec);
    const y = -15 + (15 + C.float) * (r + 0.07 * Math.sin(r * Math.PI) * r) + Math.sin(sec * 0.9) * 0.22 * calm;
    const pitch = (1 - r) * 0.17 + 0.05 * Math.sin(r * Math.PI) + Math.sin(sec * 0.75 + 1) * 0.008 * calm, roll = Math.sin(sec * 0.6) * 0.022;
    const yaw = (C.yawDeg * Math.PI) / 180, bow = [-Math.sin(yaw), Math.cos(yaw)];
    const fx = unit([bow[0], Math.tan(pitch), bow[1]]), side0 = unit(cross(fx, [0, 1, 0])), up0 = cross(side0, fx);
    const fy = unit(up0.map((v, i) => v * Math.cos(roll) + side0[i] * Math.sin(roll))), fz = cross(fx, fy);
    const M = new Float32Array([...fx, 0, ...fy, 0, ...fz, 0, 0, y, 0, 1]);
    const churn = smooth(0.4, 1.6, sec) * (1 - 0.86 * smooth(C.riseSec * 0.8, C.riseSec + 5, sec));
    const drain = 1 - smooth(C.riseSec * 0.75, C.riseSec + 3.5, sec);

    const hull = (mirror) => {
      const u = use('sub', [3, 3, 1], 28);
      gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniformMatrix4fv(u.uModel, false, M);
      gl.uniform1f(u.uMirror, mirror); gl.uniform1f(u.uTime, sec); gl.uniform1f(u.uDrain, drain); gl.uniform3fv(u.uEye, eye);
      gl.drawElements(gl.TRIANGLES, flag ? mesh.sub.n : model.solid, gl.UNSIGNED_SHORT, 0);
    };
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.f); gl.viewport(0, 0, fbo.S, fbo.S);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    hull(-1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    hull(1);
    let u = use('sea', [2], 8);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fbo.t); gl.uniform1i(u.uMirrorTex, 1);
    gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3fv(u.uEye, eye); gl.uniform1f(u.uTime, now + 20); gl.uniform1f(u.uBlast, blast); gl.uniform1f(u.uGlow, glow);
    gl.uniform1f(u.uLook, Math.atan2(fwd[0], -fwd[2])); gl.uniform1f(u.uSwell, C.swell); gl.uniform2f(u.uSize, W, H);
    gl.uniform2fv(u.uBow, bow); gl.uniform1f(u.uChurn, churn); gl.uniform1f(u.uRise, smooth(0.3, 1.6, sec));
    gl.drawElements(gl.TRIANGLES, mesh.sea.n, gl.UNSIGNED_SHORT, 0);
    gl.depthFunc(gl.LEQUAL);
    u = use('sky', [2], 8);
    gl.uniform3fv(u.uRight, right); gl.uniform3fv(u.uUp, up); gl.uniform3fv(u.uFwd, fwd); gl.uniform2f(u.uTan, tan * aspect, tan); gl.uniform1f(u.uTime, now);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (blast && blast < 6) {
      u = use('puff', [3, 3, 1], 28);
      gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1f(u.uT, blast); gl.uniform1f(u.uPower, C.blast); gl.uniform1f(u.uGlow, glow);
      gl.uniform1f(u.uPx, H / tan);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, dust.count);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
  }
  function fit() {
    const dpr = Math.min(devicePixelRatio || 1, C.maxDpr) * quality;
    W = canvas.width = Math.max(2, Math.round(canvas.clientWidth * dpr));
    H = canvas.height = Math.max(2, Math.round(canvas.clientHeight * dpr));
  }
  let ok = true;
  try { init(); draw0(); } catch (e) { ok = false; console.warn('3D is unavailable:', e.message); }
  // 1度描いておくと、本番の最初の1枚で引っかからない
  function draw0() { W = canvas.width = 8; H = canvas.height = 8; draw(3, 'hit'); gl.finish(); }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ok = false; });
  canvas.addEventListener('webglcontextrestored', () => { try { init(); ok = true; } catch {} });

  return {
    get ok() { return ok; },
    /** 場面を始める。still なら動かさず、浮上したあとの1枚だけを出す。 */
    play(kind, still = false) {
      this.stop();
      if (!ok) return;
      fit();
      const born = performance.now();
      let last = 0, frames = 0, spent = 0;
      playing = () => { fit(); if (still) draw(12, kind); };
      addEventListener('resize', playing);
      if (still) return draw(12, kind);
      const step = (now) => {
        raf = requestAnimationFrame(step);
        if (!ok || now - last < 1000 / C.fps - 4) return;
        // 遅い端末では、少しずつ粗くして動きを保つ
        if (last && now - last < 1000) { frames++; spent += now - last; }
        if (frames >= 8) {
          if (spent / frames > C.slowMs && quality > 0.45) { quality *= 0.75; fit(); }
          frames = spent = 0;
        }
        last = now;
        draw(Math.max(0, now - born) / 1000, kind);
      };
      raf = requestAnimationFrame(step);
    },
    stop() { cancelAnimationFrame(raf); if (playing) removeEventListener('resize', playing); playing = null; },
    /** 確認用：ある時刻の1枚を描く。 */
    shot(sec, kind = 'hit') { this.stop(); fit(); draw(sec, kind); },
  };
}
