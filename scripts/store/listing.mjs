// docs/store/text.tsv と docs/store/aso/<言語>.txt（周辺の検索語を入れた説明）、ゲーム内の訳文（js/i18n.js）から、掲載文とリリースノートを作る
//   使い方: node scripts/store/listing.mjs
import fs from 'node:fs';
globalThis.window = globalThis;
const { LANGS } = await import('../../js/i18n.js'), { CFG } = await import('../../js/config.js');
export const LOC = { ja: 'ja-JP', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ko: 'ko-KR', 'zh-Hant': 'zh-TW', id: 'id', ru: 'ru-RU', vi: 'vi', tr: 'tr-TR', th: 'th', ar: 'ar', hi: 'hi-IN', bn: 'bn-BD', ur: 'ur', sw: 'sw', ta: 'ta-IN' };
// 30字に収まらない言語だけ、題名の後半を短くする（日・韓・繁体中は、短すぎるので検索されやすい言葉を足す）
const SHORT = { ko: '침묵의 소나: 소리로 찾는 3D 잠수함 게임', 'zh-Hant': '靜默聲納: 用聲音尋找潛艇的 3D 潛艦遊戲', ja: '無音潜航：音で探す 3D潜水艦ゲーム', es: 'Sonar silencioso: Submarino', pt: 'Sonar Silencioso: Submarino', fr: 'Sonar silencieux : Sous-marin', it: 'Sonar silenzioso: Sottomarino', id: 'Sonar Senyap: Kapal Selam', vi: 'Sonar Thầm Lặng: Tàu Ngầm', sw: 'Sonari ya Kimya: Nyambizi', ta: 'அமைதி சோனார்: நீர்மூழ்கி' };
const store = new URL('../../docs/store/', import.meta.url), listings = {}, notes = {};
const len = (s) => [...s].length, check = (l, what, s, max) => { if (len(s) > max) throw new Error(`${l} の${what}が ${len(s)} 字（上限 ${max}）`); };
for (const line of fs.readFileSync(new URL('text.tsv', store), 'utf8').trim().split('\n')) {
  const f = line.replaceAll('\\n', '\n').split('\t'), [l, short, intro] = f, g = LANGS[l];
  if (f.length !== 11) throw new Error(`${l} の列が ${f.length}`);
  const say = (k) => g[k].replaceAll('{P}', CFG.duel.pings).replaceAll('{S}', CFG.duel.torpedoes);
  const list = (...k) => k.map((x) => `・${say(x)}`).join('\n');
  // {ear} などは、ゲーム内の言葉に置き換える
  const more = fs.readFileSync(new URL(`aso/${l}.txt`, store), 'utf8').trim().replace(/\{(\w+)\}/g, (m, k) => { if (!g[k]) throw new Error(`${l} の ${m}`); return g[k]; });
  const title = SHORT[l] ?? `${g.t}: ${g.t2}`;
  const full = [intro, `■ ${g.how}\n${list('h1', 'h2t', 'h3', 'h4t')}`, `■ ${g.start}\n${list('d1', 'd2', 'd3', 'd4', 'd5')}`, `■ ${g.busy}\n${list('b1', 'b2')}`,
    `■ ${g.ear}\n・${g.enemy} / ${g.whale} / ${g.cargo}\n・${g.quiz}\n・${g.aim}`, more, `${f[9]}\n${say('sit')}`].join('\n\n');
  check(l, 'アプリ名', title, 30); check(l, '簡単な説明', short, 80); check(l, '詳しい説明', full, 4000); if (len(full) < 3000) throw new Error(`${l} の詳しい説明が ${len(full)} 字（3000字に足りない）`); check(l, 'リリースノート', f[10], 500);
  listings[LOC[l]] = { title, short, full }; notes[LOC[l]] = f[10];
  console.log(l, len(title), len(short), len(full), title);
}
if (Object.keys(listings).length !== 20) throw new Error('20言語そろっていない');
const put = (n, o) => fs.writeFileSync(new URL(n, store), JSON.stringify(o, null, 2) + '\n');
put('listings/listings.json', listings); put('release-notes.json', notes);
