// 音はファイルを使わず、起動時に計算して用意する。
import { CFG } from './config.js';

const SR = 32000;
const TAU = Math.PI * 2;
const db = (v) => Math.pow(10, v / 20);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

// ---------- 波形づくり ----------
let seed = 20261225;
const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
  return seed / 2147483648;
};
function noise(n) {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = rnd();
  return a;
}
function lowpass(a, hz) {
  const k = 1 - Math.exp((-TAU * hz) / SR);
  let y = 0;
  for (let i = 0; i < a.length; i++) a[i] = y += k * (a[i] - y);
  return a;
}
function highpass(a, hz) {
  const k = 1 - Math.exp((-TAU * hz) / SR);
  let y = 0;
  for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] -= y; }
  return a;
}
function normalize(a, peak = 1) {
  let m = 0;
  for (const v of a) m = Math.max(m, Math.abs(v));
  if (m) for (let i = 0; i < a.length; i++) a[i] *= peak / m;
  return a;
}
// 終わりと始まりを重ねて、継ぎ目のない繰り返しにする
function loopNoise(sec, shape) {
  const n = Math.round(sec * SR), f = Math.round(0.5 * SR);
  const src = shape(noise(n + f));
  const out = src.slice(0, n);
  for (let i = 0; i < f; i++) {
    const p = (i / f) * (Math.PI / 2);
    out[i] = src[i] * Math.sin(p) + src[n + i] * Math.cos(p);
  }
  return normalize(out);
}
function tone(sec, fn) {
  const a = new Float32Array(Math.round(sec * SR));
  const edge = 0.02 * SR; // 出だしと終わりをなめらかに
  for (let i = 0; i < a.length; i++) {
    a[i] = fn(i / SR) * Math.min(1, i / edge, (a.length - i) / edge);
  }
  return a;
}

const smoothUp = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const LOOP = 8; // 秒。敵の音の周期はこの長さで割り切れるようにする
const RECIPES = {
  sea: () => [0, 1].map(() => loopNoise(10, (a) => lowpass(lowpass(highpass(a, 40), 260), 500))),
  engine: () => {
    const bladeHz = CFG.enemy.screwRevPerSec * CFG.enemy.blades;
    // スマホのスピーカーは低い音が出ないので、高めの倍音も混ぜる
    const parts = [[55, 0.5], [110, 0.9], [165, 0.55], [220, 0.65], [330, 0.4], [440, 0.26], [587.5, 0.14]];
    const a = loopNoise(LOOP, (x) => lowpass(lowpass(x, 500), 500));
    for (let i = 0; i < a.length; i++) {
      const t = i / SR;
      let v = a[i] * 0.5;
      for (const [hz, g] of parts) v += g * Math.sin(TAU * hz * t);
      a[i] = v * (0.8 + 0.2 * Math.cos(TAU * bladeHz * t));
    }
    return [normalize(a)];
  },
  screw: () => {
    const { screwRevPerSec, blades } = CFG.enemy;
    const a = loopNoise(LOOP, (x) => lowpass(lowpass(highpass(x, 450), 5000), 5000));
    for (let i = 0; i < a.length; i++) {
      const beat = (i / SR) * screwRevPerSec * blades;
      const n = Math.floor(beat) % blades, p = beat - Math.floor(beat);
      const accent = n === 0 ? 1 : n % 2 ? 0.55 : 0.72;
      a[i] *= 0.05 + accent * Math.min(1, p / 0.1) * Math.exp(-p * 4.5) * Math.min(1, (1 - p) / 0.08);
    }
    return [normalize(a)];
  },
  launch: () => {
    const n = lowpass(lowpass(highpass(noise(2.2 * SR), 200), 1400), 1400);
    return [normalize(tone(2.2, (t) => n[Math.floor(t * SR)] * Math.min(1, t / 0.15) * Math.exp(-t * 1.7)))];
  },
  hit: () => {
    // 爆発の低いとどろき、降りそそぐ水、浮上とともに明るい和音。立ち上がりはゆるめて、急に鳴らさない
    const n = lowpass(lowpass(noise(7 * SR), 420), 420), w = lowpass(highpass(noise(7 * SR), 900), 3200);
    const chord = [261.6, 329.6, 392, 523.3];
    return [normalize(tone(7, (t) => {
      const i = Math.floor(t * SR), on = smoothUp(t / 0.12);
      let v = on * (5 * n[i] * Math.exp(-t * 1.15) + 0.7 * Math.exp(-t * 2) * Math.sin(TAU * (62 - 6 * Math.min(t, 2)) * t) + 0.3 * Math.exp(-t * 2.6) * Math.sin(TAU * 185 * t));
      v += 0.55 * w[i] * smoothUp((t - 0.4) / 1) * Math.exp(-Math.max(0, t - 1.4) * 1.1);
      const c = t - 3;
      if (c > 0) for (const [k, hz] of chord.entries()) {
        const u = c - k * 0.16;
        if (u > 0) v += 0.24 * smoothUp(u / 0.1) * Math.exp(-u * 1.3) * Math.sin(TAU * hz * u);
      }
      return v;
    }))];
  },
  miss: () => [normalize(tone(1.3, (t) => {
    const a = Math.exp(-t * 5) * Math.sin(TAU * 294 * t);
    const u = t - 0.32;
    return Math.min(1, t / 0.04) * a + (u > 0 ? Math.min(1, u / 0.04) * Math.exp(-u * 4) * Math.sin(TAU * 220 * u) : 0);
  }))],
  ready: () => [normalize(tone(0.35, (t) => Math.min(1, t / 0.02) * Math.exp(-t * 14) * (Math.sin(TAU * 440 * t) + 0.4 * Math.sin(TAU * 880 * t))))],
  // 自分が進む音：水の流れと、低いうなり
  self: () => {
    const a = loopNoise(LOOP, (x) => lowpass(lowpass(highpass(x, 180), 1500), 2600));
    for (let i = 0; i < a.length; i++) {
      const t = i / SR;
      a[i] = a[i] * (0.85 + 0.15 * Math.sin(TAU * 0.5 * t)) + 0.12 * Math.sin(TAU * 90 * t) + 0.07 * Math.sin(TAU * 180 * t);
    }
    return [normalize(a)];
  },
  ping: () => [normalize(tone(1.8, (t) => Math.min(1, t / 0.03) * Math.exp(-t * 2.8) * (Math.sin(TAU * 1180 * t) + 0.25 * Math.sin(TAU * 590 * t))))],
  echo: () => [normalize(tone(1, (t) => Math.min(1, t / 0.08) * Math.exp(-t * 4) * Math.sin(TAU * 1120 * t)))],
  foePing: () => [normalize(tone(2, (t) => Math.min(1, t / 0.03) * (Math.exp(-t * 2.2) * Math.sin(TAU * 640 * t) + 0.35 * Math.exp(-t * 4) * Math.sin(TAU * 1730 * t))))],
  creak: () => {
    const n = lowpass(highpass(noise(1.4 * SR), 200), 900);
    return [normalize(tone(1.4, (t) => Math.sin(Math.PI * t / 1.4) * Math.pow(Math.abs(Math.sin(TAU * (9 * t + 5 * t * t))), 12) * (n[Math.floor(t * SR)] * 2 + Math.sin(TAU * (240 + 60 * t) * t))))];
  },
  drip: () => [normalize(tone(0.3, (t) => Math.min(1, t / 0.005) * Math.exp(-t * 22) * Math.sin(TAU * (900 + 1400 * t) * t)))],
  breath: () => {
    const n = lowpass(highpass(noise(2.6 * SR), 500), 1800);
    return [normalize(tone(2.6, (t) => n[Math.floor(t * SR)] * (t < 1.1 ? Math.sin(Math.PI * t / 1.1) ** 2 * 0.6 : t > 1.3 ? Math.sin(Math.PI * (t - 1.3) / 1.3) ** 2 : 0)))];
  },
  test: () => [normalize(tone(1, (t) => Math.min(1, t / 0.05) * Math.exp(-t * 3.5) * (Math.sin(TAU * 440 * t) + 0.5 * Math.sin(TAU * 880 * t) + 0.25 * Math.sin(TAU * 1320 * t))))],
};

let raw = null;
/** 始まる前に、すべての音を用意する。画面を固めないよう1つずつ作る。 */
export async function prepare(onProgress = () => {}) {
  const names = Object.keys(RECIPES), made = {};
  for (const [i, name] of names.entries()) {
    made[name] = RECIPES[name]();
    onProgress((i + 1) / names.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  raw = made;
}
function toBuffer(ctx, channels) {
  const b = ctx.createBuffer(channels.length, channels[0].length, SR);
  channels.forEach((c, i) => b.getChannelData(i).set(c));
  return b;
}

// ---------- 方向の聞こえ方 ----------
/** 正面からのずれ（右が正）から、音量・こもり・左右差を決める。 */
export function hearing(rel) {
  const s = CFG.space, a = Math.abs(wrap(rel));
  const off = 1 - Math.exp(-((a / s.focusDeg) ** 2));
  const back = (1 - Math.cos((a * Math.PI) / 180)) / 2;
  const cut = a < 90
    ? s.cutFront * Math.pow(s.cutSide / s.cutFront, a / 90)
    : s.cutSide * Math.pow(s.cutBack / s.cutSide, (a - 90) / 90);
  const sin = Math.sin((wrap(rel) * Math.PI) / 180);
  const side = Math.pow(Math.abs(sin), s.earShape);
  const far = { gain: db(-s.earDb * side), cut: 14000 * Math.pow(s.earShadowHz / 14000, side), delay: s.earDelay * Math.abs(sin) };
  const near = { gain: 1, cut: 14000, delay: 0 };
  return {
    engine: db(-s.engineOffDb * off - s.engineBackDb * back),
    screw: db(-s.screwOffDb * off - s.screwBackDb * back),
    cut,
    left: sin > 0 ? far : near,
    right: sin > 0 ? near : far,
  };
}

/** 敵までの距離と、自分の立てる音（0〜1）による弱まり。 */
export function carry(dist, selfNoise = 0) {
  const r = CFG.range;
  // 近くほど急に変わるよう、距離は対数で見る
  const p = clamp(Math.log(dist / r.near) / Math.log(r.far / r.near), 0, 1.25);
  const mask = 1 - r.selfMask * clamp(selfNoise, 0, 1);
  return { engine: db(-r.engineDb * p) * mask, screw: db(-r.screwDb * p) * mask, cut: Math.pow(r.cut, p) };
}
const HERE = { engine: 1, screw: 1, cut: 1 };

/** 敵1隻ぶんの音のつなぎ。確認用のオフライン計算でも同じものを使う。 */
export function createEnemy(ctx, out) {
  const e = CFG.enemy;
  const node = (type, props = {}) => {
    const n = ctx[`create${type}`]();
    for (const [k, v] of Object.entries(props)) n[k].value = v;
    return n;
  };
  const engine = node('Gain', { gain: 0 }), screw = node('Gain', { gain: 0 });
  const muffle = node('BiquadFilter', { frequency: 1000, Q: 0.5 });
  const level = node('Gain', { gain: 0 });
  const merge = ctx.createChannelMerger(2);
  engine.connect(muffle); screw.connect(muffle); muffle.connect(level);
  const ears = [0, 1].map((ch) => {
    const delay = ctx.createDelay(0.01);
    const cut = node('BiquadFilter', { frequency: 14000, Q: 0.5 }), gain = node('Gain');
    level.connect(delay); delay.connect(cut); cut.connect(gain); gain.connect(merge, 0, ch);
    return { delay, cut, gain };
  });
  merge.connect(out);
  for (const [name, to] of [['engine', engine], ['screw', screw]]) {
    const src = ctx.createBufferSource();
    src.buffer = toBuffer(ctx, raw[name]);
    src.loop = true;
    src.connect(to);
    src.start();
  }
  const set = (param, v, now) => {
    if (now) param.setValueAtTime(v, ctx.currentTime);
    else param.setTargetAtTime(v, ctx.currentTime, CFG.space.glide);
  };
  return {
    point(rel, now = false, far = HERE) {
      const h = hearing(rel);
      set(engine.gain, e.engine * h.engine * far.engine, now);
      set(screw.gain, e.screw * h.screw * far.screw, now);
      set(muffle.frequency, Math.max(300, h.cut * far.cut), now);
      [h.left, h.right].forEach((ear, i) => {
        set(ears[i].delay.delayTime, ear.delay, now);
        set(ears[i].cut.frequency, ear.cut, now);
        set(ears[i].gain.gain, ear.gain, now);
      });
    },
    fade(on, sec) {
      level.gain.cancelScheduledValues(ctx.currentTime);
      level.gain.setTargetAtTime(on ? e.volume : 0, ctx.currentTime, sec / 3);
    },
  };
}

// ---------- 再生 ----------
let ctx = null, master, sea, self, enemy, buffers;

/** 最初のタップの中で呼ぶ（iPhone はここでしか音を始められない）。 */
export function start() {
  if (ctx) return resume();
  // 新しめの iPhone では、消音スイッチが入っていても音が出るようになる
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = CFG.master;
  master.connect(ctx.destination);
  buffers = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, toBuffer(ctx, v)]));
  [sea, self] = ['sea', 'self'].map((name) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buffers[name]; s.loop = true;
    g.gain.value = 0;
    s.connect(g); g.connect(master); s.start();
    return g;
  });
  enemy = createEnemy(ctx, master);
  resume();
}
export function resume() {
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
}
export function suspend() {
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
}
export function setSea(on) { sea?.gain.setTargetAtTime(on ? CFG.ambience : 0, ctx.currentTime, 0.6); }
export function setSelf(noise) { self?.gain.setTargetAtTime(CFG.selfNoise * noise, ctx.currentTime, 0.08); }
export const enemyPoint = (rel, now, far) => enemy?.point(rel, now, far);
export const enemyOn = () => enemy?.fade(true, CFG.enemy.fadeIn);
export const enemyOff = (sec = 0.6) => enemy?.fade(false, sec);

let playing = new Set();
export function play(name, pan = 0, delay = 0) {
  if (!ctx) return;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buffers[name];
  g.gain.value = clamp(CFG.fx[name], 0, CFG.fxCeiling);
  src.connect(g);
  if (pan) {
    // 左右どちらかだけを鳴らす
    const m = ctx.createChannelMerger(2);
    g.connect(m, 0, pan < 0 ? 0 : 1);
    m.connect(master);
  } else g.connect(master);
  src.start(ctx.currentTime + delay);
  playing.add(src);
  src.onended = () => playing.delete(src);
}
/** ある方向から鳴らす。level は 0〜1。 */
export function playFrom(name, rel, level = 1, delay = 0) {
  if (!ctx) return;
  const h = hearing(rel), src = ctx.createBufferSource(), m = ctx.createChannelMerger(2), cut = ctx.createBiquadFilter();
  src.buffer = buffers[name];
  cut.frequency.value = Math.max(900, h.cut);
  src.connect(cut);
  [h.left, h.right].forEach((ear, i) => {
    const g = ctx.createGain();
    g.gain.value = clamp(CFG.fx[name] * level, 0, CFG.fxCeiling) * ear.gain;
    cut.connect(g); g.connect(m, 0, i);
  });
  m.connect(master);
  src.start(ctx.currentTime + delay);
  playing.add(src);
  src.onended = () => playing.delete(src);
}
export function stopFx() {
  for (const s of playing) try { s.stop(); } catch {}
  playing.clear();
}
