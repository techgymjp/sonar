// アプリに載せるファイルだけを www/ に集める
//   ADMOB_MODE=production … 本番の広告（Google Play 用）。書かなければテスト広告
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'css', 'js']) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
// 検索や共有のための、ウェブ版だけの部分を取り除く
const file = path.join(out, 'index.html'), before = fs.readFileSync(file, 'utf8');
const html = before.replace(/<!-- web-only -->[\s\S]*?<!-- \/web-only -->\n?/g, '');
if (html === before || /web-only|og:/.test(html)) throw new Error('ウェブ版だけの部分が残っています');
fs.writeFileSync(file, html);
// 広告の種類と、タイトルに出す版の番号
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
const version = `v${process.env.VERSION_NAME || require('../package.json').version} (build ${process.env.VERSION_CODE || 'dev'})`;
fs.writeFileSync(path.join(out, 'js/ads-config.js'), `export const AD_MODE = '${mode}';\n`);
fs.writeFileSync(path.join(out, 'js/build-info.js'), `export const APP_VERSION = '${version}';\n`);
console.log(`www/ を作りました（広告: ${mode}、版: ${version}）`);
