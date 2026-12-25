// Google Play 用の画像を、実際のゲーム画面から20言語で作る
//   使い方: リポジトリで python3 -m http.server 8123 を動かしてから
//           node scripts/store/shots.cjs ja,en,...
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../..'), store = path.join(root, 'docs/store');
const LOC = { ja: 'ja-JP', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ko: 'ko-KR', 'zh-Hant': 'zh-TW', id: 'id', ru: 'ru-RU', vi: 'vi', tr: 'tr-TR', th: 'th', ar: 'ar', hi: 'hi-IN', bn: 'bn-BD', ur: 'ur', sw: 'sw', ta: 'ta-IN' };
const FONT = (l) => `'Noto Sans',${{ ko: "'Noto Sans CJK KR',", 'zh-Hant': "'Noto Sans CJK TC',", ar: "'Noto Sans Arabic',", ur: "'Noto Sans Arabic',", th: "'Noto Sans Thai',", hi: "'Noto Sans Devanagari',", bn: "'Noto Sans Bengali',", ta: "'Noto Sans Tamil'," }[l] || ''}'Noto Sans CJK JP',sans-serif`;
const TEXT = Object.fromEntries(fs.readFileSync(path.join(store, 'text.tsv'), 'utf8').trim().split('\n').map((l) => l.split('\t')).map((f) => [f[0], f.slice(3, 9)]));
const TITLES = JSON.parse(fs.readFileSync(path.join(store, 'listings/listings.json'), 'utf8'));
const NAMES = ['listen', 'ping', 'fire', 'surrender', 'replay', 'sounds'];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), uri = (b, t = 'png') => `data:image/${t};base64,${b.toString('base64')}`;
// ゲームの中に足す、場面を作るための入口（撮影のときだけ。アプリには入らない）
const HOOK = `
const off = (o, deg, d) => { const a = deg * Math.PI / 180; o.x = duel.me.x + Math.sin(a) * d; o.y = duel.me.y + Math.cos(a) * d; };
const still = () => { duel.step = () => {}; };
window.__shot = {
  listen() { busy = false; mode = 'duel'; begin(); still(); heading = 38; off(duel.foe, 38, 200);
    lines = [{ x: -130, y: -60, h: 62 }, { x: -20, y: -150, h: 31 }]; },
  ping() { leave(); busy = true; mode = 'duel'; begin(); still(); heading = 20;
    off(duel.foe, 28, 230); duel.foe.h = 215; const [a, b, c] = duel.others; off(a, -52, 200); a.h = 70; off(b, 150, 210); b.h = 300; off(c, -115, 330); c.h = 20;
    lines = [{ x: -120, y: -90, h: 52 }]; firePing(); setInterval(() => { if (reveal) reveal.at = performance.now() - 420; }, 5); },
  fight() { leave(); busy = false; mode = 'duel'; begin(); heading = 0;
    // 真後ろを通られ、振り向いて撃つまでを、本物の計算で進める
    for (let n = 0; n < 40; n++) {
      duel = createDuel(() => {}, Math.random, false);
      while (!duel.over && duel.time < 200) {
        const b = bearing(duel.me, duel.foe);
        if (duel.dist < 90 && duel.time > 45) { heading = b; duel.fire(heading); }
        duel.step(1 / 30, duel.time < 60 ? (n * 37) % 360 : heading, duel.time > 12 && duel.time < 18);
      }
      if (duel.over === 'hit' && duel.closest > 25 && duel.time > 48) break;
    }
    const end = duel.over; endDuel(end); clearTimeout(timer); return end; },
  scene(sec) { scene.shot(sec, 'hit'); },
  replay() { showReplay(); },
  sounds() { clearTimeout(timer); senseOn = true; openEar(); listen('whale'); },
};`;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const lang of process.argv[2].split(',')) {
    const rtl = lang === 'ar' || lang === 'ur', out = path.join(store, 'play', LOC[lang]), shots = [];
    const c = await b.newContext({ viewport: { width: 390, height: 629 }, deviceScaleFactor: 1000 / 390, hasTouch: true, isMobile: true });
    await c.addInitScript((l) => { localStorage.setItem('sonar.lang', l); let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }, lang);
    await c.route('**/js/config.js', async (r) => { const x = await r.fetch(); r.fulfill({ response: x, body: (await x.text()) + '\nCFG.scene.slowMs = 1e9; CFG.scene.maxDpr = 2.6; CFG.view.maxDpr = 2.6;' }); });
    await c.route('**/js/main.js', async (r) => { const x = await r.fetch(); r.fulfill({ response: x, body: (await x.text()) + HOOK }); });
    const p = await c.newPage();
    p.on('pageerror', (e) => { console.log(lang, 'ERR', e.message); process.exitCode = 1; });
    await p.goto('http://localhost:8123/'); await p.addStyleTag({ content: `body,button{font-family:${FONT(lang)}!important}*{outline:0!important}#surface{transition:none!important;opacity:1!important}` });
    await p.waitForSelector('#start:enabled', { timeout: 60000 });
    const take = async () => shots.push(await p.screenshot({ timeout: 60000 }));
    await p.evaluate(() => __shot.listen()); await p.waitForTimeout(500); await take();
    await p.evaluate(() => __shot.ping()); await p.waitForTimeout(500); await take();
    const end = await p.evaluate(() => { const e = __shot.fight(); __shot.scene(1.2); return e; }); if (end !== 'hit') throw new Error(`${lang} 命中の場面が作れない: ${end}`);
    await p.waitForTimeout(900); await take();
    await p.evaluate(() => __shot.scene(11)); await p.waitForTimeout(300); await take();
    await p.evaluate(() => __shot.replay()); await p.waitForTimeout(6500); await take();
    await p.evaluate(() => __shot.sounds()); await p.waitForTimeout(700); await take();
    // フィーチャーグラフィックの背景（横長の海）
    const wide = await p.evaluate(async () => { const { createScene } = await import('./scene.js'.replace('./', location.pathname + 'js/')); const v = document.createElement('canvas'); v.style.cssText = 'position:fixed;inset:0;width:390px;height:190.4px;z-index:9'; document.body.append(v); const s = createScene(v); s.shot(11, 'hit'); return v.toDataURL('image/jpeg', 0.95); });
    await c.close();
    fs.rmSync(path.join(out, 'screenshots'), { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'screenshots'), { recursive: true });
    const html = (w, h, body) => `<!DOCTYPE html><html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}"><style>*{box-sizing:border-box;margin:0}body{width:${w}px;height:${h}px;overflow:hidden;position:relative;font-family:${FONT(lang)};color:#eafaff}</style>${body}`;
    const wrap = lang === 'ko' || lang === 'zh-Hant' ? 'keep-all' : 'auto-phrase';
    const q = await b.newPage({ viewport: { width: 1080, height: 1920 } });
    // 文字が枠に入るまで小さくする
    const fit = () => q.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); for (const e of document.querySelectorAll('[data-fit]')) { let s = parseFloat(getComputedStyle(e).fontSize); while ((e.scrollWidth > e.clientWidth || e.offsetHeight > +e.dataset.fit) && s > 14) e.style.fontSize = (s -= 2) + 'px'; } });
    for (let i = 0; i < 6; i++) {
      await q.setContent(html(1080, 1920, `<body style="background:linear-gradient(#0f4a60,#04141c)">
        <div style="position:absolute;inset:20px 50px auto;height:270px;display:flex;align-items:center;justify-content:center"><div data-fit="250" style="width:980px;text-align:center;font-weight:800;font-size:88px;line-height:1.3;text-wrap:balance;word-break:${wrap}">${esc(TEXT[lang][i])}</div></div>
        <img src="${uri(shots[i])}" style="position:absolute;left:40px;top:307px;width:1000px;height:1613px;border-radius:44px 44px 0 0;box-shadow:0 0 0 4px #9fe8ff66,0 10px 60px #000"></body>`));
      await fit(); await q.screenshot({ path: path.join(out, 'screenshots', `${i + 1}-${NAMES[i]}.jpg`), type: 'jpeg', quality: 90 });
    }
    const [main] = TITLES[LOC[lang]].title.split(/\s?[:：]/);
    await q.setViewportSize({ width: 1024, height: 500 });
    await q.setContent(html(1024, 500, `<body><img src="${wide}" style="position:absolute;inset:0;width:1024px;height:500px;object-fit:cover">
      <div style="position:absolute;inset:0;background:linear-gradient(${rtl ? 270 : 90}deg,#02070bf5 0,#02070bd0 46%,#02070b00 78%)"></div>
      <div style="position:absolute;top:0;bottom:0;inset-inline-start:64px;width:540px;display:flex;flex-direction:column;justify-content:center;gap:16px">
      <img src="${uri(fs.readFileSync(path.join(store, 'play/icon-512.png')))}" style="width:104px;border-radius:24px">
      <div data-fit="170" style="width:540px;font-weight:800;font-size:76px;line-height:1.25;text-wrap:balance;word-break:keep-all">${esc(main)}</div>
      <div data-fit="96" style="width:540px;font-weight:600;font-size:32px;line-height:1.4;color:#9fe8ff;text-wrap:balance;word-break:${wrap}">${esc(TEXT[lang][0])}</div></div></body>`));
    await fit(); await q.screenshot({ path: path.join(out, 'feature-graphic.png') });
    await q.close(); console.log(lang, 'できました');
  }
  await b.close();
})();
