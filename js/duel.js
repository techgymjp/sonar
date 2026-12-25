// 一騎打ちの中身。画面や音には触らない（模擬戦で難しさを測れるようにするため）。
// 位置はメートル、方向は北が0度で右回り。数値は config.js の duel にある。
import { CFG } from './config.js';

const RAD = Math.PI / 180;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const move = (o, deg, len) => { o.x += Math.sin(deg * RAD) * len; o.y += Math.cos(deg * RAD) * len; };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const bearing = (from, to) => Math.atan2(to.x - from.x, to.y - from.y) / RAD;

/** on(出来事, 値) で、ピンや発見を画面側に知らせる。 */
export function createDuel(on = () => {}, random = Math.random, busy = false) {
  // 巻き戻したときに同じ動きになるよう、乱数の続きも控えられる形にする
  let seed = Math.floor(random() * 4294967296);
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const C = CFG.duel;
  const between = ([a, b]) => a + rand() * (b - a);
  const me = { x: 0, y: 0, v: 0 };
  const foe = { x: 0, y: 0, h: 0 };
  move(foe, rand() * 360, between(C.startDist));
  const B = CFG.busy, others = [];
  const s = {
    busy, others, angered: 0,
    me, foe, torpedo: null, reload: 0,
    time: 0, noise: 0, dist: gap(me, foe), closest: gap(me, foe), quiet: 0,
    shots: 0, pings: 0, alert: 0, lock: 0, hunted: false, over: null,
    track: [], events: [], fired: [], // 答え合わせ用の記録
  };
  const tell = on;
  on = (what, value) => {
    const by = what === 'foePing' ? foe : me;
    s.events.push({ t: s.time, what, x: by.x, y: by.y });
    tell(what, value);
  };
  const record = (heading) => s.track.push({ t: s.time, mx: me.x, my: me.y, mh: heading, fx: foe.x, fy: foe.y, fh: foe.h, noise: s.noise, hunted: s.hunted, dist: s.dist, o: others.map((c) => [c.x, c.y, c.h]) });
  const landed = () => { const f = s.fired.at(-1); if (f && s.torpedo) f.run = s.torpedo.run; };
  let known = null, goal = null, nextPing = 0;

  // 見回り中の行き先：自艦の近くを通り過ぎる。時間がたつほど近くを通る
  const patrol = () => {
    const near = C.passNear[0] + (C.passNear[1] - C.passNear[0]) * Math.min(1, s.time / C.passNearSec);
    goal = { x: me.x, y: me.y };
    move(goal, rand() * 360, near * (0.7 + 0.6 * rand()));
  };
  const noticed = (amount) => {
    known = { x: me.x, y: me.y };
    s.alert = Math.min(1, s.alert + amount);
    if (s.alert >= 1 && !s.hunted) {
      s.hunted = true;
      s.lock = 0;
      nextPing = C.foePingFirst;
      on('found');
    }
  };
  let facing = 0;
  // 1秒ごとの控え。失敗したとき、少し手前からやり直せるようにする
  const saves = [];
  const NUMBERS = ['angered', 'reload', 'time', 'noise', 'dist', 'closest', 'quiet', 'shots', 'pings', 'alert', 'lock', 'hunted'];
  const save = (heading) => saves.push(structuredClone({
    n: Object.fromEntries(NUMBERS.map((k) => [k, s[k]])), me, foe, others, torpedo: s.torpedo, known, goal, nextPing, seed, heading,
    track: s.track.length, events: s.events.length, fired: s.fired.length,
  }));
  /** 失敗の少し手前に戻す。戻した時点の向きを返す。戻したぶんの成績と記録は消える。 */
  s.rewind = () => {
    const last = s.over === 'caught' ? s.events.findLast((e) => e.what === 'found')?.t - CFG.ads.backCaught : s.fired.at(-1).t - CFG.ads.backShot;
    while (saves.length > 1 && saves.at(-1).n.time > last) saves.pop();
    const b = structuredClone(saves.at(-1));
    Object.assign(s, b.n, { torpedo: b.torpedo, over: null });
    Object.assign(me, b.me);
    Object.assign(foe, b.foe);
    others.forEach((c, i) => Object.assign(c, b.others[i]));
    ({ known, goal, nextPing, seed } = b);
    for (const k of ['track', 'events', 'fired']) s[k].length = b[k];
    return b.heading;
  };
  const end = (how) => { landed(); record(facing); s.over = how; on('end', how); };
  patrol();
  foe.h = bearing(foe, goal);

  // クジラは近くを泳ぎ回り、貨物船はまっすぐ通り過ぎる
  const roam = (w) => { w.goal = { x: me.x, y: me.y }; move(w.goal, rand() * 360, B.whaleRoam * Math.sqrt(rand())); };
  const enter = (c) => {
    const from = rand() * 360, pass = { x: me.x, y: me.y };
    Object.assign(c, { x: me.x, y: me.y });
    move(c, from, B.cargoStart);
    move(pass, from + (rand() < 0.5 ? 90 : -90), between(B.cargoPass));
    c.h = bearing(c, pass);
  };
  if (busy) {
    for (let i = 0; i < B.whales; i++) {
      const w = { kind: 'whale', x: 0, y: 0, h: rand() * 360, angry: false };
      move(w, rand() * 360, between(B.whaleStart));
      roam(w);
      others.push(w);
    }
    const c = { kind: 'cargo', x: 0, y: 0, h: 0 };
    enter(c);
    others.push(c);
  }
  const swim = (dt) => {
    for (const c of others) {
      if (c.kind === 'cargo') {
        move(c, c.h, B.cargoSpeed * dt);
        if (gap(c, me) > B.cargoStart * 1.25) enter(c);
        continue;
      }
      const to = c.angry ? me : c.goal, most = (c.angry ? 160 : 14) * dt;
      c.h += Math.max(-most, Math.min(most, wrap(bearing(c, to) - c.h)));
      move(c, c.h, (c.angry ? B.whaleRush : B.whaleSpeed) * dt);
      if (c.angry && gap(c, me) < 14) { c.angry = false; roam(c); noticed(B.ramAlert); on('ram', c); }
      else if (!c.angry && gap(c, c.goal) < 20) roam(c);
    }
  };

  s.fire = (heading) => {
    if (s.over || s.torpedo || s.reload > 0 || s.shots >= C.torpedoes) return false;
    s.shots++;
    s.fired.push({ t: s.time, x: me.x, y: me.y, h: heading });
    const side = Math.sign(wrap(foe.h - heading)) || 1; // いまの進みに近い側へよける
    s.torpedo = { x: me.x, y: me.y, h: heading, run: 0, wait: C.dodgeAfter[s.hunted ? 1 : 0], away: heading + 90 * side };
    noticed(C.launchAlert);
    return true;
  };
  s.ping = () => {
    if (s.over || s.pings >= C.pings) return false;
    s.pings++;
    s.events.push({ t: s.time, what: 'ping', x: me.x, y: me.y });
    noticed(1);
    return true;
  };
  s.step = (dt, heading, thrust) => {
    if (s.over) return;
    facing = heading;
    if (!saves.length || s.time - saves.at(-1).n.time >= 1) save(heading);
    if (!s.track.length || s.time - s.track.at(-1).t >= C.trackSec) record(heading);
    s.time += dt;
    s.reload = Math.max(0, s.reload - dt);
    // 自艦：押すと進み、離すと惰行する
    me.v += (thrust ? (C.speed - me.v) / C.accelSec : -me.v / C.coastSec) * dt;
    move(me, heading, me.v * dt);
    s.noise = Math.pow(me.v / C.speed, C.noiseCurve);
    if (s.noise < C.quietNoise) s.quiet += dt;

    // 敵：ふだんは見回り、気づくと最後に知った場所へ向かう
    if (s.hunted) {
      if (gap(foe, known) < 15) { goal = { ...known }; move(goal, rand() * 360, C.searchAround); known = goal; }
      goal = known;
    } else if (gap(foe, goal) < 15) patrol();
    const zigzag = s.hunted ? C.zigzagDeg * Math.sin(s.time * 0.9) : 0;
    const dodging = s.torpedo && (s.torpedo.wait -= dt) <= 0;
    const turn = wrap((dodging ? s.torpedo.away : bearing(foe, goal) + zigzag) - foe.h);
    const most = (dodging ? C.dodgeTurn : C.foeTurn) * dt;
    foe.h += Math.max(-most, Math.min(most, turn));
    move(foe, foe.h, (dodging ? C.dodgeSpeed : s.hunted ? C.foeHuntSpeed : C.foeSpeed) * dt);
    swim(dt);
    s.dist = gap(me, foe);
    s.closest = Math.min(s.closest, s.dist);

    // 気づかれ方：音が大きく、近いほど早い
    const reach = s.noise * C.hearRange;
    if (s.dist < C.touchRange) noticed(dt);
    else if (s.dist < reach) noticed((0.15 + 0.5 * (1 - s.dist / reach)) * dt);
    else s.alert = Math.max(0, s.alert - C.calmPerSec * dt);

    if (s.hunted) {
      s.lock = Math.max(0, s.lock - C.lockFade * dt);
      if (s.dist < C.foePingRange) s.lock += C.lockPerNoise * s.noise * dt;
      if (s.lock >= 1) return end('caught');
      if ((nextPing -= dt) <= 0) {
        nextPing = C.foePingSec[0] + (C.foePingSec[1] - C.foePingSec[0]) * Math.min(1, s.lock);
        on('foePing');
        if (s.dist < C.foePingRange) {
          noticed(1);
          s.lock += C.lockPerPing * (1.3 - 0.6 * (s.dist / C.foePingRange));
        }
      }
      if (s.alert < C.escapeAlert) { s.hunted = false; s.lock = 0; patrol(); on('escaped'); }
    }

    // 魚雷：まっすぐ進む
    const t = s.torpedo;
    if (t) {
      for (let left = C.torpedoSpeed * dt; left > 0; left -= 8) {
        move(t, t.h, Math.min(8, left));
        if (gap(t, foe) < C.hitRadius) return end('hit');
        for (const c of others) {
          if (c.kind === 'cargo' && gap(t, c) < B.cargoRadius) return end('cargo');
          // クジラには決して当たらない。よけて、怒って向かってくる
          if (c.kind === 'whale' && !c.angry && gap(t, c) < B.whaleScare) { c.angry = true; s.angered++; on('angry', c); }
        }
      }
      if ((t.run += C.torpedoSpeed * dt) > C.torpedoRange) {
        landed();
        s.torpedo = null;
        s.reload = C.reloadSec;
        on('missed');
        if (s.shots >= C.torpedoes) end('empty');
      }
    }
  };
  return s;
}

/** 終わった出撃から山場を選ぶ。気づかないうちに真後ろを通られた瞬間があれば、それを優先する。 */
export function peak(s) {
  const R = CFG.replay;
  const near = (list) => list.reduce((a, b) => (b.dist < a.dist ? b : a));
  const off = (p) => Math.abs(wrap(Math.atan2(p.fx - p.mx, p.fy - p.my) / RAD - p.mh));
  const back = s.track.filter((p) => !p.hunted && p.dist < R.backMeters && off(p) > R.backDeg);
  const p = near(back.length ? back : s.track);
  return { t: p.t, dist: Math.round(p.dist), back: back.length > 0 };
}
export function score({ end, quiet, shots, pings, whales = 0 }) {
  if (end === 'cargo') return 0;
  const S = CFG.score, hit = end === 'hit';
  return Math.max(0, Math.round((hit ? S.hit : 0) + quiet * (hit ? S.quietSec : S.lostQuietSec) + (shots - (hit ? 1 : 0)) * S.missedShot + pings * S.ping + whales * S.whale));
}
