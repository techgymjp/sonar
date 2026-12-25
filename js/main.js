import { CFG } from './config.js';
import * as sound from './audio.js';
import * as speak from './speak.js';
import * as sense from './sense.js';
import { isApp, onBack, exitApp, shareApp } from './native.js';
import { ads } from './ads.js';
import { APP_VERSION } from './build-info.js';
import * as turn from './turn.js';
import { createDuel, bearing, peak, score } from './duel.js';
import { playReplay } from './replay.js';
import { createScene } from './scene.js';
import { LANGS, detect, setLang, lang, tr, fullTitle } from './i18n.js';

const $ = (id) => document.getElementById(id);
const URL_SHARE = 'https://techgym.jp/column/claude-code-game-sonar/';
const TOUCH = isApp || matchMedia('(pointer: coarse)').matches;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const say = speak.say;

// ---------- 画面の切り替え ----------
let screen = 'title';
function show(id) {
  for (const s of document.querySelectorAll('main')) s.hidden = s.id !== id;
  screen = id;
  scrollTo(0, 0);
  document.querySelector(`#${id} h2`)?.focus();
  ads.banner(['title', 'how', 'pause', 'result'].includes(id)); // 音を聞く画面では、バナーを出さない
}
// 全画面広告をはさんでから進む。ウェブ版では、すぐ進む
let waiting = false;
async function afterAd(next) {
  if (!isApp) return next();
  if (waiting) return;
  waiting = true;
  await ads.interstitial();
  waiting = false;
  next();
}
function applyLang(code, save) {
  setLang(code, save);
  for (const el of document.querySelectorAll('[data-device]')) el.textContent = tr(el.dataset.device + (TOUCH ? 't' : 'p'));
  $('lang').value = code;
  $('pc-keys').hidden = TOUCH;
  $('pc-keys').textContent = [['↑', 'fwd'], ['Space', 'fire'], ['P', 'ping'], ['Enter', 'line']].map(([k, t]) => `${k}: ${tr(t)}`).join(' / ');
  drawKinds();
  document.querySelector('[data-aid=left]').textContent = `${tr('left')} ${AID_DEG}°`;
  document.querySelector('[data-aid=right]').textContent = `${tr('right')} ${AID_DEG}°`;
  drawLoading();
}

// ---------- 音の準備（出撃の前に済ませる） ----------
let loaded = 0;
function drawLoading() {
  $('start').textContent = loaded < 1 ? `${tr('loading')} ${Math.round(loaded * 100)}%` : tr('start');
  for (const id of ['start', 'busy', 'ear-open']) $(id).disabled = loaded < 1;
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
function onStart(kind) {
  want = kind;
  // 音の開始と向きの許可は、どちらもこのタップの中で求める
  sound.start();
  const asked = TOUCH && !turnOK ? turn.request(onTurn) : null;
  if (checked) return enter();
  show('check');
  if (speak.isOn()) say([tr('check'), tr('seq'), tr('no'), tr('sit')].join(' '));
  testSound();
  asked?.then((ok) => {
    turnOK = ok;
    $('turn-row').hidden = !ok;
    $('denied').hidden = ok;
    $('turn').checked = useTurn;
  });
}

// ---------- 遊び ----------
let want = 'duel';       // 音の確認のあとに始めるもの。duel、busy、ear
let mode = 'duel';       // duel（出撃とにぎやかな海）か practice（方向当て）
let busy = false;
const AID_DEG = 15;
function enter() {
  stopTest();
  checked = true;
  sound.resume();
  if (want === 'ear') return openEar();
  mode = 'duel';
  busy = want === 'busy';
  afterAd(begin);
}
let phase = 'idle';      // idle → listen → （練習だけ torpedo）→ verdict
let heading = 0;         // 聞いている方向（右回りが正）
let enemyAt = 0, shotAt = 0, shotTime = 0, startedAt = 0;
let log = [], timer = 0, turned = false, lock = null;
const keys = { left: false, right: false, up: false };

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
  log = [];
  turned = false;
  heading = 0;
  turn.reset();
  show('play');
  resize();
  keepAwake();
  sound.setSea(true);
  $('fwd').disabled = mode !== 'duel';
  $('count').textContent = '';
  if (mode === 'duel') sortie();
  else { say(tr('go')); round(); }
  nextFrame();
}
// ----- 一時停止 -----
let pausedAt = 0;
function pause() {
  if (screen !== 'play' || phase !== 'listen') return false;
  pausedAt = performance.now();
  releaseAll();
  keys.left = keys.right = keys.up = false;
  speak.hush();
  sense.stop();
  sound.suspend();
  show('pause');
  say(tr('paused'));
  return true;
}
function resume() {
  const gone = performance.now() - pausedAt;
  startedAt += gone;
  if (daze) daze.at += gone;
  if (reveal) reveal.at += gone;
  back2play();
}
function back2play() {
  sound.resume();
  turn.reset();
  show('play');
  resize();
  keepAwake();
  lastFrame = performance.now();
  nextFrame();
}
function toTitle() { speak.hush(); leave(); show('title'); }
// 出てすぐのボタンは押せなくしておく。直前の操作の続きで押してしまうため
const guards = {};
function guard(id) {
  clearTimeout(guards[id]);
  $(id).disabled = true;
  guards[id] = setTimeout(() => { $(id).disabled = false; }, CFG.guardSec * 1000);
}
// 文の切れ目でだけ折り返す（日本語と中国語は、単語の途中で折り返されてしまうため）
function phrase(el, text) {
  el.replaceChildren(...text.split(/(?<=[。、，])|(?=（)/).map((part) => Object.assign(document.createElement('span'), { className: 'part', textContent: part })));
}
function verdict(head, detail) {
  $('verdict').hidden = !head;
  $('play').classList.toggle('done', !!head);
  if (!head) return;
  phrase($('verdict').querySelector('strong'), head);
  $('verdict').querySelector('strong + span').textContent = detail;
  guard('next');
}
// 浮上の場面を出す、しまう
let scene = null;
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
function surface(kind) { // 'hit'（爆発のあと浮上）、'lost'、'empty'
  $('play').classList.add('hit');
  scene?.play(kind, STILL);
}
function dive() {
  scene?.stop();
  $('play').classList.remove('hit');
}

// ----- 出撃（一騎打ち） -----
let duel = null, lines = [], reveal = null, heardAt = -1e9, nextCreak = 0, nextBreath = 0, thrustOn = false;
const relTo = (o) => bearing(duel.me, o) - heading;
const voiceOf = (c, i) => (c.kind === 'cargo' ? 'cargo' : `whale${i % 2}`);
const ENDS = { hit: 'hit', caught: 'lose', empty: 'empty', cargo: 'cargoEnd' };
let senseOn = store.get('sonar.sense', false);
let daze = null; // クジラに体当たりされたあと
function hearAll(now) {
  sound.point('enemy', relTo(duel.foe), now, sound.carry(duel.dist, duel.noise));
  duel.others.forEach((c, i) => sound.point(voiceOf(c, i), relTo(c), now, sound.carry(Math.hypot(c.x - duel.me.x, c.y - duel.me.y), duel.noise)));
}
// いま聞こえている音の [種類, 強さ]
function heardNow() {
  if (mode === 'practice') return [['enemy', sense.level(enemyAt - heading, { screw: 1 })]];
  return [duel.foe, ...duel.others].map((c) => [c.kind ?? 'enemy', sense.level(relTo(c), sound.carry(Math.hypot(c.x - duel.me.x, c.y - duel.me.y), duel.noise))]);
}
let conts = 0; // 動画を見てやり直した回数
function sortie() {
  clearTimeout(timer);
  conts = 0;
  $('cont-ad').hidden = true;
  lines = [];
  reveal = null;
  thrustOn = false;
  daze = null;
  duel = createDuel(onDuel, Math.random, busy);
  nextCreak = 5;
  nextBreath = 0;
  phase = 'listen';
  startedAt = performance.now();
  dive();
  verdict('');
  $('fire').disabled = false;
  drawAmmo();
  say(`${tr('dgo')} ${speak.isOn() ? tr('vc') : ''}`);
  sound.play('ready');
  hearVoices();
}
function hearVoices() {
  hearAll(true);
  sound.voiceOn('enemy');
  duel.others.forEach((c, i) => sound.voiceOn(voiceOf(c, i)));
  sound.setShrimp(busy);
}
function drawAmmo() {
  const d = mode === 'duel' && duel;
  $('fire').querySelector('b').textContent = tr('fire') + (d ? ` ${CFG.duel.torpedoes - duel.shots}` : '');
  $('fire').querySelector('i').textContent = d ? `${tr('hold')}: ${tr('ping')} ${CFG.duel.pings - duel.pings}` : '';
}
function onDuel(what, how) {
  if (what === 'foePing') {
    heardAt = performance.now();
    sound.playFrom('foePing', relTo(duel.foe), Math.max(0.35, 1 - duel.dist / 700));
  } else if (what === 'missed') { sound.play('miss'); say(`${tr('miss')}. ${tr('torpLeft', { n: CFG.duel.torpedoes - duel.shots })}`); }
  else if (what === 'ram') ram(how);
  else if (what === 'found') say(tr('found'));
  else if (what === 'escaped') { sound.play('ready'); say(tr('lost')); }
  else if (what === 'end') endDuel(how);
}
function ram() {
  const by = (Math.random() < 0.5 ? -1 : 1) * (CFG.busy.dazeDeg[0] + Math.random() * (CFG.busy.dazeDeg[1] - CFG.busy.dazeDeg[0]));
  daze = { at: performance.now(), by, done: 0 };
  lines = []; // 向きが分からなくなるので、残した線も消える
  sound.play('ram');
  say(tr('ram'));
}
function firePing() {
  if (mode !== 'duel' || phase !== 'listen' || !duel.ping()) return;
  reveal = { at: performance.now(), x: duel.foe.x, y: duel.foe.y, h: duel.foe.h, others: duel.others.map((c) => ({ ...c })) };
  // 見えた内容を声でも伝える
  const deg = Math.round(sound.wrap(relTo(duel.foe)));
  say(`${tr('enemy')}: ${tr(deg < 0 ? 'left' : 'right')} ${Math.abs(deg)}°, ${Math.round(duel.dist)} m. ${tr('ping')} ${CFG.duel.pings - duel.pings}`);
  sound.play('ping');
  sound.playFrom('echo', relTo(duel.foe), 1 - Math.min(0.6, duel.dist / 800), duel.dist / 400);
  drawAmmo();
}
function mark() {
  if (mode !== 'duel' || phase !== 'listen') return;
  lines = [...lines, { x: duel.me.x, y: duel.me.y, h: heading }].slice(-4);
}
function endDuel(how) {
  phase = 'verdict';
  $('fire').disabled = $('fwd').disabled = true;
  sound.allOff();
  sound.setSelf(0);
  sound.play(how === 'hit' ? 'hit' : 'miss');
  surface({ hit: 'hit', caught: 'lost' }[how] ?? 'empty');
  const head = tr(ENDS[how]);
  verdict(head, '');
  say(head);
  if (how !== 'hit' && isApp && conts < CFG.ads.continues && ads.rewardReady) { timer = setTimeout(offerRetry, CFG.ads.offerAfter * 1000); return; }
  timer = setTimeout(next, (!scene?.ok ? CFG.nextSec : how === 'hit' ? CFG.scene.showSec : CFG.scene.lostSec) * 1000);
}
// 失敗の様子を見届けてから、動画を見てやり直すかを選べる（アプリだけ）
function offerRetry() {
  if (phase !== 'verdict' || conts >= CFG.ads.continues || !ads.rewardReady) return next();
  const text = tr('contAd', { n: CFG.ads.continues - conts });
  phrase($('cont-ad'), text);
  $('cont-ad').hidden = false;
  if (speak.isOn()) say(text, true);
  timer = setTimeout(next, CFG.ads.offer * 1000);
}
async function retry() {
  if (waiting || phase !== 'verdict') return;
  clearTimeout(timer);
  waiting = true;
  const ok = await ads.rewarded();
  waiting = false;
  $('cont-ad').hidden = true;
  if (!ok) { sound.resume(); return next(); }
  conts++;
  sound.stopFx();
  heading = duel.rewind();
  daze = reveal = null;
  thrustOn = false;
  nextCreak = duel.time + 5;
  nextBreath = duel.time;
  phase = 'listen';
  startedAt = performance.now();
  dive();
  verdict('');
  $('fire').disabled = $('fwd').disabled = false;
  drawAmmo();
  back2play();
  sound.play('ready');
  hearVoices();
  say(tr('dgo'));
}
function runDuel(dt, now) {
  duel.step(dt, heading, thrustOn || keys.up);
  if (phase !== 'listen') return;
  if (daze) { // 1.6秒かけて振り回される
    const p = Math.min(1, (now - daze.at) / 1600), to = daze.by * (1 - (1 - p) ** 3);
    heading += to - daze.done;
    daze.done = to;
    if (now - daze.at > CFG.busy.dazeSec * 1000) daze = null;
  }
  hearAll(false);
  sound.setSelf(duel.noise);
  $('fire').classList.toggle('wait', !!duel.torpedo || duel.reload > 0);
  // 艦の中の音。静かなときのきしみと水滴、追われているときの息
  if (duel.time > nextCreak) {
    if (duel.noise < 0.2) sound.play(Math.random() < 0.5 ? 'creak' : 'drip');
    nextCreak = duel.time + 6 + Math.random() * 8;
  }
  if (duel.hunted && duel.time > nextBreath) { sound.play('breath'); nextBreath = duel.time + 4 - duel.lock; }
}
// 答え合わせ：上から見た動き
let stopReplay = null;
function showReplay() {
  stopReplay?.();
  const m = peak(duel), told = { found: 'found', escaped: 'lost', ram: 'ram' };
  const line = m.back ? tr('mBack', { n: m.dist }) : `${tr('close')} ${m.dist} m`;
  const over = tr(ENDS[duel.over]);
  const captions = duel.events.filter((e) => told[e.what]).map((e) => ({ t: e.t, text: tr(told[e.what]) }));
  $('caption').textContent = '';
  show('replay-view');
  guard('to-result');
  sound.setSea(true);
  stopReplay = playReplay($('map'), duel, m, { me: tr('me'), enemy: tr('enemy'), whale: tr('whale'), cargo: tr('cargo'), captions }, {
    still: STILL,
    onCaption: (t) => phrase($('caption'), t),
    onPeak: () => { phrase($('caption'), line); sound.play('ready'); },
    onDone: () => { phrase($('caption'), m.back ? line : over); say(`${over}. ${line}`); },
  });
}
function finishDuel() {
  leave();
  const d = duel, m = Math.round(d.closest);
  const sec = new Intl.NumberFormat(`${lang()}-u-nu-latn`, { style: 'unit', unit: 'second', unitDisplay: 'short', maximumFractionDigits: 0 }).format(d.quiet);
  const past = store.get('sonar.duel', []), kind = busy ? 'busy' : 'duel', bestKey = busy ? 'sonar.best.busy' : 'sonar.best';
  const entry = { at: Date.now(), kind, conts, whales: d.angered, end: d.over, sec: Math.round(d.time), quiet: Math.round(d.quiet), closest: m, shots: d.shots, pings: d.pings };
  const got = score(entry), best = Math.max(store.get(bestKey, 0), ...past.filter((e) => (e.kind ?? 'duel') === kind).map(score));
  store.set('sonar.duel', [entry, ...past].slice(0, 50));
  store.set(bestKey, Math.max(best, got));
  $('r-score').querySelector('strong').textContent = got;
  $('r-score').querySelector('em').textContent = got > best ? tr('newBest') : `${tr('best')} ${best}`;
  shareLine = tr('dshare', { c: `${m} m`, q: sec }) + (busy ? `\n${tr('whales')}: ${d.angered}` : '') + (conts ? `\n${tr('conts')}: ${conts}` : '');
  $('r-conts-row').hidden = !conts;
  $('r-conts').textContent = conts;
  $('r-whale-row').hidden = !busy;
  $('r-whales').textContent = d.angered;
  phrase($('r-how'), tr(ENDS[d.over]));
  $('r-close').textContent = `${m} m`;
  $('r-quiet').textContent = sec;
  $('r-shots').textContent = d.shots;
  $('r-pings').textContent = d.pings;
  lastRun = 'duel';
  showReplay();
}
function leaveReplay() {
  stopReplay?.();
  stopReplay = null;
  sound.setSea(false);
  showResult(true);
  say(`${$('r-how').textContent}. ${tr('score')} ${$('r-score').querySelector('strong').textContent}. ${tr('close')} ${$('r-close').textContent}. ${tr('quiet')} ${$('r-quiet').textContent}`);
}

// ----- 耳ならし -----
const KINDS = ['enemy', 'whale', 'cargo'];
const kindVoice = { enemy: 'enemy', whale: 'whale0', cargo: 'cargo' };
let quiz = null, playingKind = '';
function drawKinds() {
  $('kinds').replaceChildren(...KINDS.map((k) => {
    const b = document.createElement('button');
    b.textContent = tr(k);
    b.dataset.kind = k;
    b.addEventListener('click', () => (quiz ? answer(k) : listen(k)));
    return b;
  }));
}
const kindButton = (k) => document.querySelector(`#kinds [data-kind=${k}]`);
function openEar() {
  quiz = null;
  playingKind = '';
  drawKinds();
  $('ear-menu').hidden = false;
  $('ear-text').textContent = tr('earNote');
  sound.setSea(true);
  show('ear');
  if (speak.isOn()) say(`${tr('ear')}. ${tr('earNote')}`);
  $('ear-wave').hidden = !senseOn;
  if (senseOn) requestAnimationFrame(earFrame);
}
// 耳ならしの音を、波形と振動でも見せる
let earSound = null;
function earFrame(now) {
  if (screen !== 'ear' || !senseOn) return;
  requestAnimationFrame(earFrame);
  const c = $('ear-wave').getContext('2d'), { width: w, height: h } = $('ear-wave');
  c.clearRect(0, 0, w, h);
  c.strokeStyle = '#9fe8ff'; c.lineWidth = 3;
  c.beginPath();
  for (let i = 0; i <= 160; i++) c.lineTo((i / 160) * w, h / 2 + (earSound ? 50 * Math.sin((i / 160) * Math.PI) * sense.wave([earSound], i / 160, now / 1000) : 0));
  c.stroke();
  if (earSound) sense.buzz([earSound], now);
}
function listen(k) {
  sound.resume();
  speak.hush();
  if (playingKind) { sound.voiceOff(kindVoice[playingKind], 0.3); kindButton(playingKind).classList.remove('on'); }
  earSound = null;
  if (playingKind === k) { playingKind = ''; return; }
  earSound = [k, sense.level(0, sound.carry(100))];
  playingKind = k;
  kindButton(k).classList.add('on');
  sound.point(kindVoice[k], 0, true, sound.carry(100));
  sound.voiceOn(kindVoice[k]);
}
function startQuiz() {
  if (playingKind) listen(playingKind);
  quiz = { log: [], now: '', open: false };
  $('ear-menu').hidden = true;
  ask();
}
function ask() {
  const [a, b] = CFG.ear.dist;
  quiz.now = KINDS[Math.floor(Math.random() * KINDS.length)];
  quiz.open = true;
  drawKinds();
  $('ear-text').textContent = `${quiz.log.length + 1} / ${CFG.ear.rounds}  ${tr('q')}`;
  if (speak.isOn()) say(`${quiz.log.length + 1}. ${tr('q')}`);
  const at = (Math.random() * 2 - 1) * CFG.ear.spreadDeg, far = sound.carry(a + Math.random() * (b - a));
  sound.point(kindVoice[quiz.now], at, true, far);
  earSound = [quiz.now, Math.max(0.45, sense.level(at, far))]; // 向きは問わないので、見える大きさは保つ
  sound.voiceOn(kindVoice[quiz.now]);
}
function answer(k) {
  if (!quiz.open) return;
  quiz.open = false;
  const ok = k === quiz.now;
  quiz.log.push({ is: quiz.now, said: k });
  earSound = null;
  sense.stop();
  sound.allOff(0.5);
  sound.play(ok ? 'right' : 'miss');
  kindButton(quiz.now).classList.add('good');
  if (!ok) kindButton(k).classList.add('bad');
  const text = ok ? tr('correct') : tr('wrong', { x: tr(quiz.now) });
  $('ear-text').textContent = text;
  say(text);
  timer = setTimeout(() => (quiz.log.length < CFG.ear.rounds ? ask() : finishQuiz()), CFG.ear.nextSec * 1000);
}
function closeEar() {
  clearTimeout(timer);
  quiz = null;
  playingKind = '';
  earSound = null;
  sense.stop();
  sound.allOff(0.3);
  sound.setSea(false);
}
function finishQuiz() {
  const log = quiz.log, n = log.filter((q) => q.is === q.said).length;
  closeEar();
  store.set('sonar.ear', [{ at: Date.now(), log }, ...store.get('sonar.ear', [])].slice(0, 50));
  $('r-hits').innerHTML = `${n}<small> / ${log.length}</small>`;
  $('r-list').innerHTML = log.map((q, i) => `<li class="${q.is === q.said ? 'ok' : ''}"><small>${i + 1}</small>${q.is === q.said ? '○' : '×'}</li>`).join('');
  $('r-past').hidden = $('r-avg-row').hidden = true;
  shareLine = tr('qshare', { h: n, r: log.length });
  lastRun = 'quiz';
  showResult(false);
  say(`${tr('hits')} ${n} / ${log.length}`);
}

// ----- 方向当て -----
function round() {
  clearTimeout(timer);
  const away = CFG.minStartDeg + Math.random() * (180 - CFG.minStartDeg);
  enemyAt = heading + (Math.random() < 0.5 ? -away : away);
  phase = 'listen';
  startedAt = performance.now();
  dive();
  verdict('');
  $('fire').disabled = false;
  $('fire').classList.remove('wait');
  drawAmmo();
  $('count').textContent = `${log.length + 1} / ${CFG.rounds}`;
  sound.play('ready');
  sound.point('enemy', enemyAt - heading, true);
  sound.voiceOn('enemy');
}
function fire() {
  const now = performance.now();
  if (phase !== 'listen' || now - startedAt < CFG.fireGuardSec * 1000) return;
  if (mode === 'duel') {
    if (duel.fire(heading)) { sound.play('launch'); drawAmmo(); if (speak.isOn()) say(tr('torpLeft', { n: CFG.duel.torpedoes - duel.shots })); }
    return;
  }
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
  sound.allOff();
  sound.play(hit ? 'hit' : 'miss');
  if (hit) surface('hit');
  const head = tr(hit ? 'hit' : 'miss');
  const detail = hit ? tr('off', { n: Math.abs(err) }) : tr(err > 0 ? 'offR' : 'offL', { n: Math.abs(err) });
  verdict(head, detail);
  say(`${head}. ${detail}`);
  timer = setTimeout(next, (hit && scene?.ok ? CFG.scene.showSecShort : CFG.nextSec) * 1000);
}
function next() {
  if (phase !== 'verdict') return;
  clearTimeout(timer);
  sound.stopFx();
  if (mode === 'duel') return finishDuel();
  if (log.length < CFG.rounds) round();
  else finish();
}
function leave() {
  $('cont-ad').hidden = true;
  clearTimeout(timer);
  phase = 'idle';
  keys.left = keys.right = keys.up = thrustOn = false;
  releaseAll();
  sound.setSelf(0);
  sound.stopFx();
  sound.allOff();
  sound.setShrimp(false);
  sound.setSea(false);
  lock?.release().catch(() => {});
  lock = null;
  dive();
}

// ---------- 結果 ----------
let shareLine = '', lastRun = 'duel';
function showResult(isDuel) {
  $('r-how').hidden = $('r-duel').hidden = $('r-score').hidden = $('watch').hidden = !isDuel;
  $('r-aim').hidden = $('r-list').hidden = isDuel;
  if (isDuel) $('r-past').hidden = true;
  show('result');
}
function stats(errs, hits) {
  return { h: hits, a: Math.round(errs.reduce((s, e) => s + Math.abs(e), 0) / errs.length), r: errs.length };
}
function finish() {
  leave();
  const errs = log.map((l) => l.err);
  const summary = stats(errs, log.filter((l) => l.hit).length);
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
  $('r-avg-row').hidden = false;
  lastRun = 'practice';
  shareLine = tr('shareText', summary);
  showResult(false);
  say(`${tr('hits')} ${summary.h} / ${summary.r}. ${tr('avg')} ${summary.a}°`);
}
async function share() {
  const text = `${shareLine}\n${fullTitle()}`;
  if (await shareApp(text, URL_SHARE)) return;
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

// ---------- 指とキー ----------
// 指ごとに見る。左下を押したまま、別の指でも同じ指でも向きを変えられる
const fingers = new Map();
let downOn = ''; // 最後に指を置いたボタン
const TAP = 10; // これより動いたら「なぞり」とみなす（ピクセル）
function releaseAll() {
  for (const f of fingers.values()) clearTimeout(f.hold);
  fingers.clear();
  thrustOn = false;
  $('fwd').classList.remove('on');
}
$('play').addEventListener('pointerdown', (e) => {
  sound.resume();
  const at = e.target.closest?.('button')?.id ?? '';
  downOn = at;
  const f = { x: e.clientX, x0: e.clientX, at, moved: false, hold: 0 };
  if (at === 'fwd') { thrustOn = true; $('fwd').classList.add('on'); }
  if (at === 'fire' && mode === 'duel') {
    f.hold = setTimeout(() => { if (!f.moved) { f.at = ''; f.moved = true; firePing(); } }, CFG.duel.pingHoldSec * 1000);
  }
  fingers.set(e.pointerId, f);
});
addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  if (Math.abs(e.clientX - f.x0) > TAP) { f.moved = true; clearTimeout(f.hold); }
  heading += ((e.clientX - f.x) / Math.min(innerWidth, 520)) * CFG.swipeDegPerWidth * CFG.swipeSign;
  f.x = e.clientX;
});
function lift(e, done) {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  fingers.delete(e.pointerId);
  liftedAt = performance.now();
  clearTimeout(f.hold);
  if (f.at === 'fwd') { thrustOn = false; $('fwd').classList.remove('on'); }
  if (!done || f.moved) return;
  // なぞった直後のタップは click が届かないことがあるので、指を離した時点で撃つ
  if (f.at === 'fire') fire();
  else if (!f.at) mark();
}
addEventListener('pointerup', (e) => lift(e, true));
addEventListener('pointercancel', (e) => lift(e, false));
$('play').addEventListener('contextmenu', (e) => e.preventDefault());
$('play').addEventListener('mousedown', (e) => e.preventDefault()); // 押したボタンに Space が効かないように
// キーボードや読み上げ機能からの操作（指の操作は上で済んでいる）
// 読み上げ機能の「押す」は、端末によって指の動きを伴わないので、直前に指を離したかで見分ける
let liftedAt = -1e9;
const byAid = () => performance.now() - liftedAt > 700;
$('fire').addEventListener('click', () => { if (byAid()) fire(); });
for (const b of document.querySelectorAll('[data-aid]')) b.addEventListener('click', () => {
  if (phase !== 'listen') return;
  if (b.dataset.aid === 'ping') firePing();
  else heading += b.dataset.aid === 'left' ? -AID_DEG : AID_DEG;
});
$('fwd').addEventListener('click', () => { if (byAid()) $('fwd').classList.toggle('on', thrustOn = !thrustOn); });

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (screen === 'pause' || screen === 'play')) { if (!e.repeat) $(screen === 'pause' ? 'resume' : 'quit').click(); return; }
  if (screen !== 'play') return;
  const onButton = e.target.tagName === 'BUTTON', once = !e.repeat;
  if (e.key === 'ArrowLeft') keys.left = true;
  else if (e.key === 'ArrowRight') keys.right = true;
  else if (e.key === 'ArrowUp') keys.up = true;
  else if (e.key === ' ' && !onButton) { if (once) phase === 'verdict' ? $('next').disabled || next() : fire(); }
  else if (e.key === 'Enter' && !onButton) { if (once) phase === 'verdict' ? $('next').disabled || next() : mark(); }
  else if (e.key.toLowerCase() === 'p') { if (once) firePing(); }
  else return;
  e.preventDefault();
});
addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft') keys.left = false;
  if (e.key === 'ArrowRight') keys.right = false;
  if (e.key === 'ArrowUp') keys.up = false;
});
addEventListener('blur', () => { keys.left = keys.right = keys.up = false; releaseAll(); });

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
// 海底の線。ピンの瞬間だけ見える
function seabed(scale, alpha) {
  g.strokeStyle = `rgba(90,170,215,${alpha * 0.55})`;
  g.lineWidth = 1;
  const { x: mx, y: my } = duel.me, R = CFG.view.ringMeters;
  for (let k = -4; k <= 4; k++) {
    const base = Math.round(my / 110) * 110 + k * 110;
    g.beginPath();
    for (let dx = -R; dx <= R; dx += R / 12) {
      const wx = mx + dx, wy = base + 34 * Math.sin(wx * 0.011 + base) + 18 * Math.sin(wx * 0.027 + base * 2);
      g.lineTo(dx * scale, -(wy - my) * scale);
    }
    g.stroke();
  }
}
function drawDuel(len, now) {
  const scale = len / CFG.view.ringMeters, { me, torpedo } = duel;
  const px = (o) => [(o.x - me.x) * scale, -(o.y - me.y) * scale];
  g.save();
  g.beginPath(); g.arc(0, 0, len, 0, 7); g.clip();
  for (const [i, l] of lines.entries()) {
    const [x, y] = px(l), a = (l.h * Math.PI) / 180;
    g.strokeStyle = i === lines.length - 1 ? '#7a6a48' : '#4d452f'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * len * 3, y - Math.cos(a) * len * 3); g.stroke();
    g.fillStyle = '#7a6a48'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill();
  }
  if (reveal) {
    const p = Math.max(0, now - reveal.at) / (CFG.duel.revealSec * 1000); // 描画の時刻は、押した時刻より少し前のことがある
    if (p >= 1) reveal = null;
    else {
      const a = Math.min(1, p * 8) * (1 - p ** 3);
      seabed(scale, a);
      g.save();
      g.translate(...px(reveal)); g.rotate((reveal.h * Math.PI) / 180);
      g.fillStyle = `rgba(190,235,255,${a})`;
      g.beginPath(); g.ellipse(0, 0, 4.5, 14, 0, 0, 7); g.fill();
      g.restore();
      for (const c of reveal.others) {
        g.save();
        g.translate(...px(c)); g.rotate((c.h * Math.PI) / 180);
        g.fillStyle = `rgba(110,170,205,${a})`;
        g.beginPath();
        if (c.kind === 'whale') { g.ellipse(0, -2, 5.5, 11, 0, 0, 7); g.moveTo(0, 7); g.lineTo(6, 15); g.lineTo(-6, 15); } // 尾びれ
        else { g.moveTo(0, -20); g.lineTo(6, -13); g.lineTo(6, 18); g.lineTo(-6, 18); g.lineTo(-6, -13); }
        g.fill();
        g.restore();
      }
      g.strokeStyle = `rgba(159,232,255,${a * 0.6})`;
      g.beginPath(); g.arc(0, 0, len * Math.min(1, p * 2.5), 0, 7); g.stroke();
    }
  }
  if (torpedo) { const [x, y] = px(torpedo); g.fillStyle = '#9fe8ff'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
  g.restore();
  // 敵のピンが届いたとき、円だけが光る（方向は出さない）
  const f = 1 - (now - heardAt) / 500;
  if (f > 0) { g.strokeStyle = `rgba(255,140,110,${f * 0.8})`; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, len, 0, 7); g.stroke(); }
}
let frameId = 0; // 繰り返しは、いつも1本だけにする
function nextFrame() { cancelAnimationFrame(frameId); frameId = requestAnimationFrame(frame); }
function frame(now) {
  if (screen !== 'play') return;
  nextFrame();
  if (now - lastFrame < 1000 / CFG.view.fps - 4) return;
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (keys.left !== keys.right) heading += (keys.right ? 1 : -1) * CFG.keyDegPerSec * dt;
  if (mode === 'duel' && phase === 'listen') runDuel(dt, now);
  if (mode === 'duel' && phase === 'verdict') return;
  const rel = sound.wrap(enemyAt - heading);
  if (mode === 'practice' && phase !== 'verdict' && !(Math.abs(rel - lastPoint) < 0.1)) { sound.point('enemy', rel); lastPoint = rel; }
  if (phase === 'verdict' && log.at(-1).hit) return; // 明るい海面が覆うので描かない

  const len = Math.min(W * 0.4, H * 0.27);
  const deg = phase === 'listen' ? heading : shotAt;
  g.fillStyle = '#000306';
  g.fillRect(0, 0, W, H);
  g.save();
  const jolt = daze ? 16 * Math.exp(-(now - daze.at) / 420) : 0;
  g.translate(W / 2 + jolt * Math.sin(now * 0.07), H * 0.42 + jolt * Math.sin(now * 0.09));
  g.strokeStyle = '#0c1d25'; g.lineWidth = 1;
  g.beginPath(); g.arc(0, 0, len, 0, 7); g.stroke();
  if (mode === 'duel') drawDuel(len, now);
  if (mode === 'duel' && daze) return g.restore(); // 体当たりの直後は、自分の向きが見えない
  ray(deg, len, '#3f7f93', 1.2);

  if (phase === 'listen') {
    const list = senseOn ? heardNow() : null;
    if (list) sense.buzz(list, now);
    const amp = mode === 'duel' ? 4 + 12 * duel.noise : 5; // 自分が音を立てると乱れる
    g.rotate((deg * Math.PI) / 180);
    g.strokeStyle = '#9fe8ff'; g.lineWidth = 1.4;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const p = i / 40, t = now / 1000;
      const x = Math.sin(p * Math.PI) * amp * (Math.sin(p * 31 - t * 7) * 0.65 + Math.sin(p * 53 + t * 5) * 0.35)
        + (list ? Math.sin(p * Math.PI) * CFG.sense.width * sense.wave(list, p, t) : 0);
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
$('start').addEventListener('click', () => onStart('duel'));
$('busy').addEventListener('click', () => onStart('busy'));
$('ear-open').addEventListener('click', () => onStart('ear'));
$('quiz').addEventListener('click', () => afterAd(() => { sound.resume(); startQuiz(); }));
$('practice').addEventListener('click', () => { closeEar(); afterAd(() => { mode = 'practice'; begin(); }); });
$('ear-back').addEventListener('click', () => { const back = quiz; closeEar(); back ? openEar() : show('title'); });
speak.setup($('live'), store.get('sonar.voice', false));
$('voice-row').hidden = !speak.canSpeak;
$('voice').checked = speak.isOn();
$('voice').addEventListener('change', (e) => {
  store.set('sonar.voice', e.target.checked);
  speak.setOn(e.target.checked);
  if (e.target.checked) say(`${tr('voice')}. ${tr('sit')}`);
});
$('how-open').addEventListener('click', () => {
  show('how');
  if (speak.isOn()) say([...document.querySelectorAll('#how h2, #how h3, #how li, #how > p:not([hidden])')].map((el) => el.textContent).join(' '));
});
$('sense').checked = senseOn;
$('sense').addEventListener('change', (e) => { senseOn = e.target.checked; store.set('sonar.sense', senseOn); if (senseOn) navigator.vibrate?.(80); });
if (isApp) {
  $('app-foot').hidden = false;
  $('ver').textContent = APP_VERSION;
  $('ad-set').addEventListener('click', ads.privacy);
  ads.started.then(() => { $('ad-set').hidden = !ads.needPrivacy; });
  ads.banner(true);
  // 端末の「戻る」。タイトルではアプリを閉じ、ほかの画面では1つ戻る
  onBack(() => {
    if (ads.showing || waiting) return;
    if (screen === 'title') return exitApp();
    if (screen === 'play') return $('quit').click();
    if (screen === 'pause') return $('give-up').click();
    if (screen === 'how' || screen === 'result') return document.querySelector(`#${screen} [data-go]`).click();
    if (screen === 'ear') return $('ear-back').click();
    if (screen === 'replay-view') return leaveReplay();
    stopTest();
    speak.hush();
    show('title');
  });
}
for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => { speak.hush(); afterAd(() => show(b.dataset.go)); });
$('heard').addEventListener('click', enter);
$('replay').addEventListener('click', () => { sound.resume(); testSound(); });
$('turn').addEventListener('change', (e) => { useTurn = e.target.checked; store.set('sonar.turn', useTurn); });
$('quit').addEventListener('click', () => { if (!pause()) toTitle(); });
$('resume').addEventListener('click', () => afterAd(resume));
$('give-up').addEventListener('click', () => afterAd(toTitle));
$('cont-ad').addEventListener('click', retry);
$('next').addEventListener('click', () => { if (byAid() || downOn === 'next') next(); }); // 「進む」に置いた指を離しただけなら、進まない
$('again').addEventListener('click', () => afterAd(() => { sound.resume(); if (lastRun === 'quiz') { openEar(); startQuiz(); } else begin(); }));
$('share').addEventListener('click', share);
$('to-result').addEventListener('click', leaveReplay);
$('watch').addEventListener('click', () => { sound.resume(); showReplay(); });
document.addEventListener('visibilitychange', () => {
  if (ads.showing) return;
  if (document.hidden) { pause(); speak.hush(); sense.stop(); releaseAll(); return sound.suspend(); }
  turn.reset();
  if (screen === 'play') { sound.resume(); keepAwake(); }
  if (screen === 'replay-view' || screen === 'ear') sound.resume();
});

// 音と、浮上の場面の描画を、出撃の前に用意する
sound.prepare((p) => { loaded = p * 0.85; drawLoading(); }).then(() => {
  scene = createScene($('surface'));
  loaded = 1;
  drawLoading();
});
