// Androidアプリ（Capacitor）だけの機能。ウェブ版では何もしない
const cap = window.Capacitor, P = cap?.isNativePlatform?.() ? cap.Plugins : null;
export const isApp = !!P;
export const onBack = (fn) => P?.App?.addListener('backButton', fn);
export const exitApp = () => P?.App?.exitApp();
/** 共有メニューを出したら true */
export async function shareApp(text, url) {
  if (!P?.Share) return false;
  try { await P.Share.share({ text, url }); } catch { /* 閉じただけのときもここに来る */ }
  return true;
}
// アプリの中ではブラウザの読み上げが使えないので、端末の読み上げを直接使う
export const tts = P?.TextToSpeech ?? null;
