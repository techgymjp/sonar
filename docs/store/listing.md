# Google Play に載せる文章と画像（20言語）

パッケージ名：`jp.techgym.sonar`　分類：ゲーム（シミュレーション）　プライバシーポリシー：[日本語](https://techgym.jp/privacy-policy/)・[英語](https://techgym.jp/privacy-policy-en/)

**題名の商標は未確認です。公開の前に J-PlatPat の第9類と第41類を確かめてください。**

登録と申請は techgymjp/play-publisher の Actions で行います（そちらの README を参照）。

| 場所 | 内容 |
| --- | --- |
| `text.tsv` | 元の原稿。列は、言語・簡単な説明・紹介文・画像の見出し6つ・特徴・リリースノート |
| `listings/listings.json` | 掲載文。原稿と、ゲーム内の訳文（`js/i18n.js`）から作る |
| `release-notes.json` | リリースノート |
| `play/<言語コード>/screenshots/` | スクリーンショット 6枚（1080×1920） |
| `play/<言語コード>/feature-graphic.png` | フィーチャーグラフィック（1024×500） |
| `play/icon-512.png` | アイコン（元は `assets/icon.svg`） |

## 作り直す

1. `node scripts/icons.cjs`（アイコンを変えたとき）
2. `node scripts/store/listing.mjs`（字数の上限も確かめる）
3. `python3 -m http.server 8123` を動かし、`node scripts/store/shots.cjs ja,en,…`（実際のゲーム画面を撮る）

## Play Console の質問への答え

- 広告：含む　アプリ内購入：なし　アプリのアクセス権：制限なし（ログイン不要）
- 広告 ID：使用する（目的は「広告またはマーケティング」と「アナリティクス」）
- ターゲットユーザー：13歳以上
- データセーフティ：アプリ自体は個人情報を集めない（記録・設定・向きの検知は端末の中だけ）。AdMob が広告 ID とアプリの操作を、広告・アナリティクスの目的で収集・共有する。通信は暗号化される
- 権限：インターネット、通信状態の確認、振動、広告 ID
- コンテンツのレーティング：魚雷の命中で爆発の絵が出る。人は出ず、血や負傷もない。敵は浮上して降参する。実在の国・海軍・艦名・旗は出ない
- 目の見えない人、耳の聞こえにくい人に「対応」とは、当事者に遊んでもらうまで書かない
