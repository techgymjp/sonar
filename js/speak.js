// 読み上げ。オンなら声で読み、オフならスマホの読み上げ機能（VoiceOver、TalkBack）に任せる。
import { CFG } from './config.js';
import { lang } from './i18n.js';

const synth = window.speechSynthesis;
export const canSpeak = !!synth && 'SpeechSynthesisUtterance' in window;
let on = false, live = null;
export const isOn = () => on;
export function setup(el, value) { live = el; on = canSpeak && value; }
export function setOn(value) { on = canSpeak && value; if (!on) synth?.cancel(); }
/** queue が true なら、前の読み上げのあとに続ける。 */
export function say(text, queue = false) {
  if (!on) {
    // 同じ文でも読み直されるよう、いったん空にする
    if (queue && live.textContent) text = `${live.textContent} ${text}`;
    live.textContent = '';
    setTimeout(() => { live.textContent = text; }, 30);
    return;
  }
  if (!queue) synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = { 'zh-Hant': 'zh-TW', ja: 'ja-JP', en: 'en-US', pt: 'pt-BR' }[lang()] ?? lang();
  const voice = synth.getVoices().find((v) => v.lang.replace('_', '-').startsWith(u.lang.slice(0, 2)) && (u.lang !== 'zh-TW' || /TW|Hant/.test(v.lang)));
  if (voice) u.voice = voice;
  u.rate = CFG.voice.rate; u.volume = CFG.voice.volume;
  synth.speak(u);
}
export const hush = () => synth?.cancel();
