// 読み上げ。オンなら声で読み、オフならスマホの読み上げ機能（VoiceOver、TalkBack）に任せる。
import { CFG } from './config.js';
import { lang } from './i18n.js';
import { tts } from './native.js';

const synth = window.speechSynthesis;
export const canSpeak = !!tts || (!!synth && 'SpeechSynthesisUtterance' in window);
let on = false, live = null;
export const isOn = () => on;
export function setup(el, value) { live = el; on = canSpeak && value; }
export function setOn(value) { on = canSpeak && value; if (!on) hush(); }
/** queue が true なら、前の読み上げのあとに続ける。 */
export function say(text, queue = false) {
  if (!on) return announce(text, queue);
  const code = CODES[lang()] ?? lang();
  if (tts) {
    // 端末にその言語の声がないときは、画面の読み上げ機能に渡す
    tts.speak({ text, lang: code, rate: CFG.voice.rate, volume: CFG.voice.volume, queueStrategy: queue ? 1 : 0 }).catch(() => announce(text, false));
    return;
  }
  if (!queue) synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = code;
  const voice = synth.getVoices().find((v) => v.lang.replace('_', '-').startsWith(u.lang.slice(0, 2)) && (u.lang !== 'zh-TW' || /TW|Hant/.test(v.lang)));
  if (voice) u.voice = voice;
  u.rate = CFG.voice.rate; u.volume = CFG.voice.volume;
  synth.speak(u);
}
const CODES = { 'zh-Hant': 'zh-TW', ja: 'ja-JP', en: 'en-US', pt: 'pt-BR' };
function announce(text, queue) {
  // 同じ文でも読み直されるよう、いったん空にする
  if (queue && live.textContent) text = `${live.textContent} ${text}`;
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 30);
}
export const hush = () => { synth?.cancel(); tts?.stop().catch(() => {}); };
