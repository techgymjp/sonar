// assets/icon.svg から、アプリとウェブのアイコンを書き出す（使い方: node scripts/icons.cjs）
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), svg = fs.readFileSync(path.join(root, 'assets/icon.svg'), 'utf8');
const RES = 'android/app/src/main/res/mipmap-', DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  // zoom: 1＝元のまま（端末が形を切り抜く）、1.38＝切り抜かれたあとの見た目
  const put = async (file, size, zoom, radius = 0) => {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<style>body{margin:0;background:transparent}div{width:${size}px;height:${size}px;overflow:hidden;border-radius:${radius}%}svg{display:block;width:100%;height:100%;transform:scale(${zoom})}</style><div>${svg}</div>`);
    const f = path.join(root, file); fs.mkdirSync(path.dirname(f), { recursive: true });
    await p.screenshot({ path: f, omitBackground: radius > 0 });
  };
  for (const [d, k] of Object.entries(DENS)) {
    await put(`${RES}${d}/ic_launcher_background.png`, 108 * k, 1);
    await put(`${RES}${d}/ic_launcher.png`, 48 * k, 1.38, 18);
    await put(`${RES}${d}/ic_launcher_round.png`, 48 * k, 1.38, 50);
  }
  await put('docs/store/play/icon-512.png', 512, 1.38);
  await put('img/icon.png', 512, 1.38);
  await b.close();
})();
