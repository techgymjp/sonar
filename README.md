# 無音潜航

画面は真っ暗。耳だけで敵の潜水艦の方向を当てる、縦画面のブラウザゲーム。
https://techgymjp.github.io/sonar/

- 耳ならし：音の聞き比べ、聞き分け10問、方向当て10回（段階1）
- 出撃（段階2）：進む、自分の音、ピン、敵の反撃がある一騎打ち
- 答え合わせ（段階3）：出撃のあと、自分と敵の動きを上から早回しで見せる。得点と最高得点も出す
- 命中すると爆発し、敵が浮上して降参する。海と潜水艦は WebGL の3D（架空の艦）
- にぎやかな海（段階4）：クジラ2頭と貨物船の音に、敵の音がまぎれている
- 読み上げ：設定で声を出すか、端末の読み上げ機能に任せる。当事者にはまだ試してもらっていないので「対応」とは書かない
- 水温の層と敵2隻（深い海）はまだない
- ビルド不要。`main` の中身がそのまま GitHub Pages で公開される
- 手元で動かす：`python3 -m http.server`

| ファイル | 中身 |
|---|---|
| `js/config.js` | **調整する数値はすべてここ**（こもり方、音量、正面とみなす角度など） |
| `js/audio.js` | 音づくりと、方向による聞こえ方。音源ファイルは使わず、起動時に計算する |
| `js/duel.js` | 出撃の中身（敵の動き、気づかれ方、命中）。画面と音に触らないので、単体で模擬戦ができる |
| `js/replay.js` | 上からの答え合わせ |
| `js/scene.js` | 3Dの海、潜水艦、爆発。使えない端末では背景の色だけになる |
| `js/speak.js` | 読み上げ |
| `js/sense.js` | 音の向きと強さを、波形と振動でも表す設定 |
| `js/native.js` | アプリのときだけの処理（戻るボタン、共有、読み上げ） |
| `js/ads.js` | アプリのときだけの広告（AdMob）。ウェブ版では何もしない |
| `js/turn.js` | スマホの向き |
| `js/i18n.js` | 20言語の文言 |
| `js/main.js` | 進行、操作、描画、結果、シェア |

記録は端末の中（localStorage の `sonar.log`）に直近50回分残る。
`errs` は1発ごとのずれ（度。敵が右にいれば正）、`secs` は撃つまでの秒数、`by` は向き（turn）か、なぞり（swipe）か。

出撃の記録は `sonar.duel`。`end` は hit（命中）、caught（捕まった）、empty（撃ち尽くした）、`closest` は最接近（m）、`quiet` は静かに待った秒数。

`sonar.duel` の `kind` は duel（出撃）か busy（にぎやかな海）、`whales` は怒らせたクジラの数、`end` の cargo は貨物船に撃って失敗。
聞き分けの記録は `sonar.ear`。`is` が鳴った音、`said` が答え。

## Androidアプリ

techgymjp/jet-fighter と同じ構成（Capacitor 8、パッケージ名 `jp.techgym.sonar`）。
`main` に push すると、GitHub Actions が動作確認用のAPK（テスト広告）を作る。

- リリース画面：https://github.com/techgymjp/sonar/releases/tag/android-latest
- APK：https://github.com/techgymjp/sonar/releases/latest/download/muon-senko.apk

<img src="docs/apk-qr.png" width="200" alt="リリース画面のQRコード">

Google Play 用の署名付きAABは、鍵のある techgymjp/play-publisher で作る（このリポジトリに `ANDROID_KEYSTORE_BASE64` など4つの Secrets を登録しても、Actions の Artifacts にできる）。鍵とパスワードはリポジトリに入れない。
ストアの文章と画像は [docs/store/listing.md](docs/store/listing.md)。
手元で動かすには `npm ci`、`npm run android:sync`、`npm run android:open`。

### 広告

| 種類 | 出す場面 |
|---|---|
| バナー | タイトル、遊び方、一時停止、結果の画面の下。音を聞く画面には出さない |
| 全画面 | 遊び始める、もう一度、一時停止からの再開、タイトルに戻る、のたび |
| 動画（見るかどうかは選べる） | 出撃に失敗したとき、見ると少し手前からやり直せる（1回の出撃で3回まで） |

広告のあいだはゲームの音を止め、広告の音量も下げる。回数、戻す秒数、音量は `js/config.js` の `ads`。
**本番のIDはまだ入っていない。** 受け取ったら `js/ads.js` の `production` と `android/app/src/main/res/values/strings.xml` の `admob_app_id` に入れる。空の種類は、本番のビルドでは出ない。
確認用APKはテスト広告、Google Play 用のAABだけが本番の広告。本番の広告は自分でタップしない。

## ライセンス

著作権はテックジム株式会社に帰属する。許可なく複製、改変、再配布、公開、販売はできない。テックジムの受講生が学習目的で使うことは許可する（商用利用は禁止）。くわしくは [LICENSE](LICENSE)。
