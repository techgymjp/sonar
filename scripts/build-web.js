// アプリに載せるファイルだけを www/ に集める（このアプリに広告はない）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'css', 'js']) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
// 検索や共有のための、ウェブ版だけの部分を取り除く
const file = path.join(out, 'index.html'), before = fs.readFileSync(file, 'utf8');
const html = before.replace(/<!-- web-only -->[\s\S]*?<!-- \/web-only -->\n?/g, '');
if (html === before || /web-only|og:/.test(html)) throw new Error('ウェブ版だけの部分が残っています');
fs.writeFileSync(file, html);
console.log('www/ を作りました');
