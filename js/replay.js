// 答え合わせ。出撃中の自分と敵の動きを、明るい海の上から早回しで見せる。
import { CFG } from './config.js';

const RAD = Math.PI / 180;
/** 記録の時刻 t での様子（記録と記録の間はなめらかにつなぐ）。 */
function at(track, t) {
  let i = Math.min(track.length - 1, Math.floor(t / CFG.duel.trackSec));
  while (i > 0 && track[i].t > t) i--;
  while (i < track.length - 1 && track[i + 1].t <= t) i++;
  const a = track[i], b = track[i + 1] ?? a;
  const p = b === a ? 0 : (t - a.t) / (b.t - a.t);
  const mix = (k) => a[k] + (b[k] - a[k]) * p;
  return { i, mx: mix('mx'), my: mix('my'), fx: mix('fx'), fy: mix('fy'), mh: mix('mh'), fh: mix('fh'), o: (a.o ?? []).map((q, k) => q.map((v, n) => (Math.hypot(b.o[k][0] - q[0], b.o[k][1] - q[1]) > 60 ? v : v + (b.o[k][n] - v) * p))) };
}

/**
 * duel：終わった出撃、moment：山場 { t, back }、text：画面に出す文字
 * onCaption(文字)、onDone() で画面側に知らせる。戻り値は止める関数。
 */
export function playReplay(canvas, duel, moment, text, { onCaption, onPeak, onDone, still = false }) {
  const C = CFG.replay, { track, events, fired } = duel, end = duel.time;
  const g = canvas.getContext('2d', { alpha: false });
  let W, H, scale, ox, oy;
  function fit() {
    const dpr = Math.min(devicePixelRatio || 1, CFG.view.maxDpr);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 2隻の動きがすべて収まるように縮尺を決める
    const xs = track.flatMap((p) => [p.mx, p.fx]), ys = track.flatMap((p) => [p.my, p.fy]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const top = 120, bottom = 130, side = 52;
    scale = Math.min((W - side * 2) / Math.max(60, x1 - x0), (H - top - bottom) / Math.max(60, y1 - y0), C.maxScale);
    ox = W / 2 - ((x0 + x1) / 2) * scale;
    oy = (top + H - bottom) / 2 + ((y0 + y1) / 2) * scale;
  }
  const X = (x) => ox + x * scale, Y = (y) => oy - y * scale;

  function sea() {
    const s = g.createLinearGradient(0, 0, 0, H);
    s.addColorStop(0, '#d9f1ee'); s.addColorStop(1, '#8fd0d6');
    g.fillStyle = s; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1;
    for (let k = 0; k < H + 60; k += 58) {
      g.beginPath();
      for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, k + 16 * Math.sin(x * 0.013 + k) + 7 * Math.sin(x * 0.034 + k * 2));
      g.stroke();
    }
  }
  function trail(now, x, y, color, width, only) {
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    let pen = false;
    for (let i = 0; i <= now.i; i++) {
      const p = track[i];
      if (only && !only(p)) { pen = false; continue; }
      pen ? g.lineTo(X(p[x]), Y(p[y])) : g.moveTo(X(p[x]), Y(p[y]));
      pen = true;
    }
    if (pen) g.lineTo(X(now[x]), Y(now[y]));
    g.stroke();
  }
  function boat(x, y, h, color) {
    g.save();
    g.translate(X(x), Y(y)); g.rotate(h * RAD);
    g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(0, 0, 5.5, 16, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, -3, 2, 4, 0, 0, 7); g.fill();
    g.restore();
  }
  function word(s, x, y, color, size = 15) {
    g.font = `600 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const half = g.measureText(s).width / 2 + 6;
    x = Math.min(W - half, Math.max(half, x));
    g.lineWidth = 4; g.strokeStyle = 'rgba(235,250,248,.9)'; g.lineJoin = 'round';
    g.strokeText(s, x, y);
    g.fillStyle = color; g.fillText(s, x, y);
  }
  // クジラと貨物船。クジラは尾びれ、貨物船は四角い積み荷で見分ける
  function other(kind, [x, y, h]) {
    g.save();
    g.translate(X(x), Y(y)); g.rotate(h * RAD);
    if (kind === 'whale') {
      g.fillStyle = '#46627a';
      g.beginPath(); g.moveTo(0, -15); g.bezierCurveTo(8, -11, 7, 3, 1.5, 12); g.lineTo(8, 18); g.lineTo(0, 15.5); g.lineTo(-8, 18); g.lineTo(-1.5, 12); g.bezierCurveTo(-7, 3, -8, -11, 0, -15); g.fill();
    } else {
      g.fillStyle = '#5b5f63';
      g.beginPath(); g.moveTo(0, -27); g.lineTo(7, -18); g.lineTo(7, 24); g.lineTo(-7, 24); g.lineTo(-7, -18); g.fill();
      ['#d08a3e', '#e8e2d2', '#4f8f8b'].forEach((c, k) => { g.fillStyle = c; g.fillRect(-5, -15 + k * 10, 10, 8); });
      g.fillStyle = '#fff'; g.fillRect(-5, 16, 10, 5);
    }
    g.restore();
    // 名前は画面の中に収める。船が画面の外にいる間は出さない
    if (X(x) < 0 || X(x) > W || Y(y) < 0 || Y(y) > H) return;
    word(text[kind], X(x), Y(y) + (Y(y) > H - 130 ? -36 : 36), '#3a4d58', 13);
  }
  const ME = '#0b4a6b', FOE = '#c2452d';

  function draw(t, done) {
    const now = at(track, t);
    sea();
    trail(now, 'mx', 'my', ME, 2);
    trail(now, 'mx', 'my', 'rgba(11,74,107,.35)', 9, (p) => p.noise > 0.2); // 音を立てた所は太く
    trail(now, 'fx', 'fy', FOE, 2);
    trail(now, 'fx', 'fy', 'rgba(194,69,45,.3)', 9, (p) => p.hunted);       // 追っていた所は太く
    for (const f of fired) {
      if (t < f.t) continue;
      const len = Math.min((t - f.t) * CFG.duel.torpedoSpeed, f.run ?? Infinity);
      g.setLineDash([5, 5]); g.strokeStyle = ME; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X(f.x), Y(f.y)); g.lineTo(X(f.x + Math.sin(f.h * RAD) * len), Y(f.y + Math.cos(f.h * RAD) * len)); g.stroke();
      g.setLineDash([]);
    }
    for (const e of events) {
      if (e.what !== 'ping' && e.what !== 'foePing') continue;
      const age = t - e.t, mine = e.what === 'ping';
      if (age < 0) continue;
      const r = age * C.ringSpeed, a = 1 - age / 2.5;
      if (a > 0) { g.strokeStyle = mine ? `rgba(11,74,107,${a})` : `rgba(194,69,45,${a})`; g.lineWidth = 2; g.beginPath(); g.arc(X(e.x), Y(e.y), r * scale, 0, 7); g.stroke(); }
      g.fillStyle = mine ? ME : FOE; g.beginPath(); g.arc(X(e.x), Y(e.y), 3, 0, 7); g.fill();
    }
    // 自分が耳を向けていた方向
    if (!done) {
      const a = (now.mh - 90) * RAD, r = 70;
      const beam = g.createRadialGradient(X(now.mx), Y(now.my), 0, X(now.mx), Y(now.my), r);
      beam.addColorStop(0, 'rgba(255,255,255,.85)'); beam.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = beam;
      g.beginPath(); g.moveTo(X(now.mx), Y(now.my)); g.arc(X(now.mx), Y(now.my), r, a - 0.3, a + 0.3); g.fill();
    }
    now.o.forEach((q, k) => other(duel.others[k].kind, q));
    boat(now.mx, now.my, now.mh, ME);
    boat(now.fx, now.fy, now.fh, FOE);
    // 山場：2隻を結ぶ線と距離
    if (done || Math.abs(t - moment.t) < moment.hold) {
      const m = at(track, moment.t);
      const [ax, ay, bx, by] = [X(m.mx), Y(m.my), X(m.fx), Y(m.fy)];
      g.strokeStyle = '#20313a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      if (done) { g.fillStyle = '#20313a'; for (const [x, y] of [[ax, ay], [bx, by]]) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); } }
      // 線の横に置き、艦や線に重ならないようにする
      const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L, s = nx < 0 ? -1 : 1;
      word(`${moment.dist} m`, (ax + bx) / 2 + nx * s * 36, (ay + by) / 2 + ny * s * 22, '#20313a', 18);
    }
    // 名前は、相手と反対の側に置く
    const up = now.my >= now.fy ? -1 : 1;
    word(text.me, X(now.mx), Y(now.my) + up * 30, ME);
    word(text.enemy, X(now.fx), Y(now.fy) - up * 30, FOE);
  }

  // 早回し。山場の近くだけゆっくりにする
  const rate = Math.max(1, end / C.seconds);
  moment = { ...moment, hold: rate * 0.45 };
  let t = 0, last = 0, raf = 0, shown = -1, peaked = false, finished = false;
  function captions() {
    let k = shown;
    const list = text.captions;
    while (k + 1 < list.length && list[k + 1].t <= t) k++;
    if (k !== shown) { shown = k; onCaption(list[k].text); }
  }
  function finish() {
    t = end; finished = true;
    draw(end, true);
    onDone();
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / CFG.view.fps - 4) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const slow = Math.abs(t - moment.t) < moment.hold ? C.slow : 1;
    t += dt * rate * slow;
    captions();
    if (!peaked && t >= moment.t - moment.hold / 2) { peaked = true; onPeak(); }
    if (t >= end) { cancelAnimationFrame(raf); return finish(); }
    draw(t, false);
  }
  const onResize = () => { fit(); if (finished) draw(end, true); };
  addEventListener('resize', onResize);
  fit();
  if (still) finish();
  else { draw(0, false); raf = requestAnimationFrame((n) => { last = n; frame(n); }); }
  return () => { cancelAnimationFrame(raf); removeEventListener('resize', onResize); };
}
