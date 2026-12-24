import { CFG } from './config.js';
import * as sound from './audio.js';
import * as turn from './turn.js';
import { LANGS, detect, setLang, lang, tr, fullTitle } from './i18n.js';

const $ = (id) => document.getElementById(id);
const URL_SHARE = 'https://techgymjp.github.io/sonar/';
const TOUCH = matchMedia('(pointer: coarse)').matches;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const say = (text) => { $('live').textContent = text; };

// ---------- 画面の切り替え ----------
let screen = 'title';
function show(id) {
  for (const s of document.querySelectorAll('main')) s.hidden = s.id !== id;
  screen = id;
  scrollTo(0, 0);
  document.querySelector(`#${id} h2`)?.focus();
}
function applyLang(code, save) {
  setLang(code, save);
  for (const el of document.querySelectorAll('[data-device]')) el.textContent = tr(el.dataset.device + (TOUCH ? 't' : 'p'));
  $('lang').value = code;
  drawLoading();
}

// ---------- 音の準備（出撃の前に済ませる） ----------
let loaded = 0;
function drawLoading() {
  $('start').textContent = loaded < 1 ? `${tr('loading')} ${Math.round(loaded * 100)}%` : tr('start');
  $('start').disabled = loaded < 1;
}

// ---------- 音の確認 ----------
let turnOK = false, useTurn = store.get('sonar.turn', true), checked = false, testTimers = [];
function testSound() {
  stopTest();
  const lamps = [...document.querySelectorAll('.speakers span')];
  [[0, -1], [2, 1], [1, 0]].forEach(([i, pan], n) => {
    testTimers.push(setTimeout(() => {
      lamps.forEach((l, k) => l.classList.toggle('on', k === i));
      sound.play('test', pan);
    }, 500 + n * 1100));
  });
  testTimers.push(setTimeout(() => lamps.forEach((l) => l.classList.remove('on')), 500 + 3 * 1100));
}
function stopTest() {
  testTimers.forEach(clearTimeout);
  testTimers = [];
  sound.stopFx();
  document.querySelectorAll('.speakers .on').forEach((l) => l.classList.remove('on'));
}
function onStart() {
  // 音の開始と向きの許可は、どちらもこのタップの中で求める
  sound.start();
  const asked = TOUCH && !turnOK ? turn.request(onTurn) : null;
  if (checked) return begin();
  show('check');
  testSound();
  asked?.then((ok) => {
    turnOK = ok;
    $('turn-row').hidden = !ok;
    $('denied').hidden = ok;
    $('turn').checked = useTurn;
  });
}

// ---------- 遊び ----------
let phase = 'idle';      // idle → listen → torpedo → verdict
let heading = 0;         // 聞いている方向（右回りが正）
let enemyAt = 0, shotAt = 0, shotTime = 0, startedAt = 0;
let log = [], timer = 0, turned = false, lock = null;
const keys = { left: false, right: false };

function onTurn(deg) {
  if (!useTurn || screen !== 'play') return;
  heading += deg * CFG.turnGain;
  if (phase === 'listen' && Math.abs(deg) > 0.3) turned = true;
}
async function keepAwake() {
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
}
function begin() {
  sound.resume();
  stopTest();
  checked = true;
  log = [];
  turned = false;
  heading = 0;
  turn.reset();
  show('play');
  resize();
  keepAwake();
  sound.setSea(true);
  say(tr('go'));
  round();
  requestAnimationFrame(frame);
}
function round() {
  clearTimeout(timer);
  const away = CFG.minStartDeg + Math.random() * (180 - CFG.minStartDeg);
  enemyAt = heading + (Math.random() < 0.5 ? -away : away);
  phase = 'listen';
  startedAt = performance.now();
  $('play').classList.remove('hit');
  $('verdict').hidden = true;
  $('fire').disabled = false;
  $('count').textContent = `${log.length + 1} / ${CFG.rounds}`;
  sound.play('ready');
  sound.enemyPoint(enemyAt - heading, true);
  sound.enemyOn();
}
function fire() {
  const now = performance.now();
  if (phase !== 'listen' || now - startedAt < CFG.fireGuardSec * 1000) return;
  phase = 'torpedo';
  shotAt = heading;
  shotTime = now;
  $('fire').disabled = true;
  sound.play('launch');
  timer = setTimeout(judge, CFG.torpedoSec * 1000);
}
function judge() {
  const err = Math.round(sound.wrap(enemyAt - shotAt)); // 敵が右にいれば正
  const hit = Math.abs(err) <= CFG.hitDeg;
  log.push({ err, hit, sec: Math.round((shotTime - startedAt) / 100) / 10 });
  phase = 'verdict';
  sound.enemyOff();
  sound.play(hit ? 'hit' : 'miss');
  $('play').classList.toggle('hit', hit);
  const head = tr(hit ? 'hit' : 'miss');
  const detail = hit ? tr('off', { n: Math.abs(err) }) : tr(err > 0 ? 'offR' : 'offL', { n: Math.abs(err) });
  $('verdict').querySelector('strong').textContent = head;
  $('verdict').querySelector('span').textContent = detail;
  $('verdict').hidden = false;
  say(`${head}. ${detail}`);
  timer = setTimeout(next, CFG.nextSec * 1000);
}
function next() {
  if (phase !== 'verdict') return;
  clearTimeout(timer);
  sound.stopFx();
  if (log.length < CFG.rounds) round();
  else finish();
}
function leave() {
  clearTimeout(timer);
  phase = 'idle';
  keys.left = keys.right = false;
  sound.stopFx();
  sound.enemyOff();
  sound.setSea(false);
  lock?.release().catch(() => {});
  lock = null;
  $('play').classList.remove('hit');
}

// ---------- 結果 ----------
let summary = { h: 0, a: 0, r: CFG.rounds };
function stats(errs, hits) {
  return { h: hits, a: Math.round(errs.reduce((s, e) => s + Math.abs(e), 0) / errs.length), r: errs.length };
}
function finish() {
  leave();
  const errs = log.map((l) => l.err);
  summary = stats(errs, log.filter((l) => l.hit).length);
  const past = store.get('sonar.log', []);
  store.set('sonar.log', [{ at: Date.now(), by: turned ? 'turn' : 'swipe', hits: summary.h, errs, secs: log.map((l) => l.sec) }, ...past].slice(0, 50));
  $('r-hits').innerHTML = `${summary.h}<small> / ${summary.r}</small>`;
  $('r-avg').textContent = `${summary.a}°`;
  $('r-list').innerHTML = log.map((l, i) =>
    `<li class="${l.hit ? 'ok' : ''}"><small>${i + 1}</small>${l.err < 0 ? '◂' : ''}${Math.abs(l.err)}°${l.err > 0 ? '▸' : ''}</li>`).join('');
  $('r-past').hidden = !past.length;
  $('r-past').querySelector('ul').replaceChildren(...past.slice(0, 5).map((p) => {
    const s = stats(p.errs, p.hits), li = document.createElement('li');
    const when = new Intl.DateTimeFormat(`${lang()}-u-nu-latn`, { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(p.at);
    for (const text of [when, `${s.h}/${s.r}`, `${s.a}°`]) {
      const span = document.createElement('span');
      span.textContent = text;
      li.append(span);
    }
    return li;
  }));
  show('result');
  say(`${tr('hits')} ${summary.h} / ${summary.r}. ${tr('avg')} ${summary.a}°`);
}
async function share() {
  const text = `${tr('shareText', summary)}\n${fullTitle()}`;
  if (navigator.share) {
    try { return await navigator.share({ text, url: URL_SHARE }); }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const whole = `${text}\n${URL_SHARE}`;
  try { await navigator.clipboard.writeText(whole); }
  catch {
    const t = document.createElement('textarea');
    t.value = whole;
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    if (!ok) return;
  }
  $('toast').textContent = tr('copied');
  $('toast').classList.add('on');
  say(tr('copied'));
  setTimeout(() => $('toast').classList.remove('on'), 1600);
}

// ---------- なぞる操作 ----------
let drag = null, dragged = false;
$('play').addEventListener('pointerdown', (e) => {
  sound.resume();
  if (drag) return;
  drag = { id: e.pointerId, x: e.clientX, x0: e.clientX };
  dragged = false;
});
addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId) return;
  if (Math.abs(e.clientX - drag.x0) > 10) dragged = true;
  heading += ((e.clientX - drag.x) / Math.min(innerWidth, 520)) * CFG.swipeDegPerWidth * CFG.swipeSign;
  drag.x = e.clientX;
});
// なぞり始めが発射の場所でも、動かしたときは撃たない。
// なぞった直後のタップは click が届かないことがあるので、指を離した時点で撃つ
addEventListener('pointerup', (e) => {
  if (drag?.id !== e.pointerId) return;
  drag = null;
  if (!dragged && e.target.closest?.('#fire')) fire();
});
addEventListener('pointercancel', (e) => { if (drag?.id === e.pointerId) drag = null; });
// キーボードや読み上げ機能からの操作
$('fire').addEventListener('click', (e) => { if (!dragged || e.detail === 0) fire(); });

addEventListener('keydown', (e) => {
  if (screen !== 'play') return;
  if (e.key === 'ArrowLeft') keys.left = true;
  else if (e.key === 'ArrowRight') keys.right = true;
  else if (e.key === ' ' && !e.repeat && e.target.tagName !== 'BUTTON') phase === 'verdict' ? next() : fire();
  else return;
  e.preventDefault();
});
addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft') keys.left = false;
  if (e.key === 'ArrowRight') keys.right = false;
});
addEventListener('blur', () => { keys.left = keys.right = false; });

// ---------- 描画（軽くするため、線を数本だけ） ----------
const cv = $('view'), g = cv.getContext('2d', { alpha: false });
let W = 0, H = 0, lastFrame = 0, lastPoint = NaN;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, CFG.view.maxDpr);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', () => { if (screen === 'play') resize(); });

function ray(deg, len, color, width) {
  const a = (deg * Math.PI) / 180;
  g.strokeStyle = color; g.lineWidth = width;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a) * len, -Math.cos(a) * len); g.stroke();
}
function label(deg, len, text, color) {
  const a = (deg * Math.PI) / 180;
  g.fillStyle = color;
  g.fillText(text, Math.sin(a) * len, -Math.cos(a) * len);
}
function frame(now) {
  if (screen !== 'play') return;
  requestAnimationFrame(frame);
  if (now - lastFrame < 1000 / CFG.view.fps - 4) return;
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (keys.left !== keys.right) heading += (keys.right ? 1 : -1) * CFG.keyDegPerSec * dt;
  const rel = sound.wrap(enemyAt - heading);
  if (phase !== 'verdict' && !(Math.abs(rel - lastPoint) < 0.1)) { sound.enemyPoint(rel); lastPoint = rel; }
  if (phase === 'verdict' && log.at(-1).hit) return; // 明るい海面が覆うので描かない

  const len = Math.min(W * 0.4, H * 0.27);
  const deg = phase === 'listen' ? heading : shotAt;
  g.fillStyle = '#000306';
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(W / 2, H * 0.42);
  g.strokeStyle = '#0c1d25'; g.lineWidth = 1;
  g.beginPath(); g.arc(0, 0, len, 0, 7); g.stroke();
  ray(deg, len, '#3f7f93', 1.2);

  if (phase === 'listen') {
    const amp = CFG.view.waveShowsSignal ? 2 + 12 * sound.hearing(rel).screw : 5;
    g.rotate((deg * Math.PI) / 180);
    g.strokeStyle = '#9fe8ff'; g.lineWidth = 1.4;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const p = i / 40, t = now / 1000;
      const x = Math.sin(p * Math.PI) * amp * (Math.sin(p * 31 - t * 7) * 0.65 + Math.sin(p * 53 + t * 5) * 0.35);
      g.lineTo(x, -len * (0.45 + p * 0.35));
    }
    g.stroke();
  } else if (phase === 'torpedo') {
    const p = Math.min(1, (now - shotTime) / (CFG.torpedoSec * 1000)), a = (deg * Math.PI) / 180;
    g.fillStyle = '#9fe8ff';
    g.beginPath(); g.arc(Math.sin(a) * len * p, -Math.cos(a) * len * p, 2, 0, 7); g.fill();
  } else if (phase === 'verdict') {
    ray(enemyAt, len, '#ffcf87', 2.5);
    const from = ((shotAt - 90) * Math.PI) / 180, by = (log.at(-1).err * Math.PI) / 180;
    g.strokeStyle = '#6b5a3c'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(0, 0, len * 0.4, from, from + by, by < 0); g.stroke();
    g.font = '15px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    label(enemyAt, len + 24, tr('enemy'), '#ffcf87');
    // 2つの文字が重なりそうなときは、撃った方向の文字を中心の反対側へ
    const mine = tr('you');
    label(shotAt, Math.abs(log.at(-1).err) < 40 ? -(g.measureText(mine).width / 2 + 14) : len + 24, mine, '#7fb5c6');
  }
  g.restore();
}

// ---------- はじまり ----------
for (const [code, l] of Object.entries(LANGS)) $('lang').add(new Option(l.name, code));
applyLang(detect());
$('lang').addEventListener('change', (e) => applyLang(e.target.value, true));
$('start').addEventListener('click', onStart);
$('how-open').addEventListener('click', () => show('how'));
for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => show(b.dataset.go));
$('heard').addEventListener('click', begin);
$('replay').addEventListener('click', () => { sound.resume(); testSound(); });
$('turn').addEventListener('change', (e) => { useTurn = e.target.checked; store.set('sonar.turn', useTurn); });
$('quit').addEventListener('click', () => { leave(); show('title'); });
$('next').addEventListener('click', next);
$('again').addEventListener('click', () => { sound.resume(); begin(); });
$('share').addEventListener('click', share);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return sound.suspend();
  turn.reset();
  if (screen === 'play') { sound.resume(); keepAwake(); }
});

sound.prepare((p) => { loaded = p * 0.99; drawLoading(); }).then(() => { loaded = 1; drawLoading(); });
