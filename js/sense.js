// 音の向きと強さを、波形と振動でも表す（設定で選んだときだけ）。
// 聞こえる音と同じ計算を使うので、正面に来るほど大きくなり、自分が音を立てると小さくなる。
import { CFG } from './config.js';
import * as sound from './audio.js';

/** 1つの音の強さ（0〜1）。rel は正面からのずれ、far は carry() の結果。 */
export const level = (rel, far) => Math.min(1, (sound.hearing(rel).screw * far.screw) ** CFG.sense.curve * CFG.sense.gain);

// 音の種類ごとに、形も変える。敵＝細かい、クジラ＝ゆったり、貨物船＝角ばった大きな拍
const SHAPES = {
  enemy: (p, t) => Math.sin(p * 75 - t * 11),
  whale: (p, t) => Math.sin(p * 9 - t * 1.6),
  cargo: (p, t) => Math.tanh(4 * Math.sin(p * 24 - t * 4)) * 0.8,
};
/** list は [種類, 強さ] の並び。p は波形の端から端（0〜1）、t は秒。 */
export const wave = (list, p, t) => list.reduce((v, [kind, a]) => v + a * SHAPES[kind](p, t), 0);

// 振動も種類ごとに変える（ミリ秒。1つめと3つめが震える長さ）
const PULSES = { enemy: [45, 70, 45], whale: [420], cargo: [150] };
let nextAt = 0;
/** 一番強い音を振動で伝える。強いほど、間が短くなる。 */
export function buzz(list, now) {
  if (now < nextAt || !navigator.vibrate) return;
  const [kind, a] = list.reduce((m, x) => (x[1] > m[1] ? x : m), ['', 0]);
  if (a < CFG.sense.buzzFrom) return;
  navigator.vibrate(PULSES[kind]);
  const [slow, fast] = CFG.sense.buzzEvery;
  nextAt = now + (slow + (fast - slow) * a) * 1000;
}
export function stop() { nextAt = 0; navigator.vibrate?.(0); }
