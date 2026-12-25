// Google AdMob の広告（Androidアプリのときだけ動く。ウェブ版では何もしない）
import { AD_MODE } from './ads-config.js';
import { CFG } from './config.js';
import * as sound from './audio.js';
import * as speak from './speak.js';
const UNITS = {
  test: { // Google 公式のテスト用
    banner: 'ca-app-pub-3940256099942544/9214589741',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  // このゲームの広告ユニット。空の種類は、Google Play 用のビルドでも出さない
  production: {
    banner: 'ca-app-pub-6411535997477460/9118238151',
    interstitial: 'ca-app-pub-6411535997477460/2764903595',
    rewarded: 'ca-app-pub-6411535997477460/2552829800',
  },
};
const RETRY_MS = 20000; // 読み込みに失敗したら少し待って再挑戦する
const cap = window.Capacitor, AdMob = cap?.isNativePlatform?.() ? cap.Plugins?.AdMob : null;
const testing = AD_MODE !== 'production', ids = UNITS[testing ? 'test' : 'production'];

let ready = false, showing = false, needPrivacy = false, done = null;
const slots = {
  inter: { id: ids.interstitial, load: (o) => AdMob.prepareInterstitial(o), show: () => AdMob.showInterstitial() },
  reward: { id: ids.rewarded, load: (o) => AdMob.prepareRewardVideoAd(o), show: () => AdMob.showRewardVideoAd() },
};
async function prepare(kind) {
  const s = slots[kind]; if (!ready || !s.id || s.loaded || s.busy) return;
  s.busy = true;
  try { await s.load({ adId: s.id, isTesting: testing }); s.loaded = true; } catch { setTimeout(() => prepare(kind), RETRY_MS); }
  s.busy = false;
}
// 広告を出し、閉じられたら終わる。読み込めていなければ、出さずにすぐ終わる
function show(kind) {
  const s = slots[kind]; if (!s.loaded || showing) return Promise.resolve(false);
  showing = true; s.loaded = false; updateBanner(); speak.hush(); sound.suspend(); // 音は、広告のあとに始める画面が戻す
  return new Promise((resolve) => {
    done = (ok) => { done = null; showing = false; prepare(kind); resolve(ok); setTimeout(updateBanner, 50); };
    s.show().catch(() => done?.(false));
  });
}

// ---- バナー ---- 高さの分だけ、画面の下に余白を取る（CSS の --banner-h）
let wanted = false, created = false, visible = false, height = 0;
const space = () => { const root = document.documentElement, h = visible ? height : 0; root.style.setProperty('--banner-h', h + 'px'); root.classList.toggle('ad', h > 0); };
function updateBanner() {
  if (!ready || !ids.banner) return;
  const want = wanted && !showing; if (want === visible) return;
  visible = want; space();
  if (!want) AdMob.hideBanner().catch(() => {});
  else if (created) AdMob.resumeBanner().catch(() => {});
  else { created = true; AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing }).catch(() => { created = visible = false; space(); }); }
}

async function init() {
  try { await AdMob.initialize({ initializeForTesting: testing }); } catch { return; }
  AdMob.setApplicationVolume({ volume: CFG.ads.volume }).catch(() => {}); // イヤホンで遊ぶので、広告の音も控えめにする
  // EU などで必要な同意の確認。確認そのものが失敗したときは、同意のいらない地域とみなして続ける
  try {
    let c = await AdMob.requestConsentInfo();
    if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm();
    ready = c.canRequestAds !== false; needPrivacy = c.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch { ready = true; }
  let rewarded = false; const on = (n, f) => AdMob.addListener(n, f);
  on('bannerAdSizeChanged', (i) => { height = i?.height || 0; space(); }); on('bannerAdFailedToLoad', () => { height = 0; space(); });
  on('interstitialAdDismissed', () => done?.(true)); on('interstitialAdFailedToShow', () => done?.(false));
  on('onRewardedVideoAdShowed', () => { rewarded = false; }); on('onRewardedVideoAdReward', () => { rewarded = true; });
  on('onRewardedVideoAdDismissed', () => done?.(rewarded)); on('onRewardedVideoAdFailedToShow', () => done?.(false));
  prepare('inter'); prepare('reward'); updateBanner();
}

export const ads = {
  started: AdMob ? init() : Promise.resolve(),
  get showing() { return showing; },
  get rewardReady() { return !!slots.reward.loaded; },
  get needPrivacy() { return needPrivacy; },
  interstitial: () => show('inter'),
  rewarded: () => show('reward'),                 // 最後まで見たら true
  privacy: () => AdMob?.showPrivacyOptionsForm().catch(() => {}),
  banner(on) { wanted = on; if (AdMob) updateBanner(); },
};
