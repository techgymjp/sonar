// スマホの向き。立てても寝かせても寝転んでも使えるよう、
// 角度そのものではなく「前回から水平に何度回ったか」だけを取り出す。
const R = Math.PI / 180;
let last = null, listening = false, onTurn = () => {};
export const state = { seen: false };

function matrix(alpha, beta, gamma) {
  const [a, b, g] = [alpha * R, beta * R, gamma * R];
  const [ca, sa, cb, sb, cg, sg] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
  return [
    [ca * cg - sa * sb * sg, -sa * cb, ca * sg + sa * sb * cg],
    [sa * cg + ca * sb * sg, ca * cb, sa * sg - ca * sb * cg],
    [-cb * sg, sb, cb * cg],
  ];
}
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

function handle(e) {
  if (e.alpha == null || e.beta == null || e.gamma == null) return;
  state.seen = true;
  const m = matrix(e.alpha, e.beta, e.gamma);
  if (last) {
    // 前回からの回転のうち、鉛直の軸まわりの分（上から見て左回りが正）
    const yaw = Math.atan2(dot(m[1], last[0]) - dot(m[0], last[1]), dot(m[0], last[0]) + dot(m[1], last[1]));
    onTurn(-yaw / R);
  }
  last = m;
}

/** 最初のタップの中で呼ぶ。戻り値は、向きを使えるかどうか。 */
export async function request(cb) {
  onTurn = cb;
  const D = window.DeviceOrientationEvent;
  if (!D) return false;
  if (typeof D.requestPermission === 'function') {
    try { if ((await D.requestPermission()) !== 'granted') return false; } catch { return false; }
  }
  if (!listening) { window.addEventListener('deviceorientation', handle); listening = true; }
  for (let i = 0; i < 20 && !state.seen; i++) await new Promise((r) => setTimeout(r, 60));
  return state.seen;
}
export function reset() { last = null; }
