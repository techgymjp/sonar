// 調整する数値は、すべてこのファイルにまとめてある。
// 角度は「度」、音量差は「dB」、時間は「秒」、周波数は「Hz」。

export const CFG = {
  // ---- 決まりごと ----
  rounds: 10,           // 1回の挑戦で探す回数
  hitDeg: 12,           // 正面とみなす角度。ずれがこの角度以内なら命中
  minStartDeg: 30,      // 敵は、始めに向いている方向からこの角度以上離れて現れる
  torpedoSec: 2.4,      // 撃ってから結果が出るまで
  nextSec: 4.5,         // 結果を見せてから、自動で次へ進むまで（目を閉じたまま続けられる）
  fireGuardSec: 0.4,    // 始まった直後の誤射を防ぐ時間

  // ---- 向きの変え方 ----
  swipeDegPerWidth: 130, // 画面の横幅いっぱいになぞると何度回るか
  swipeSign: 1,          // 1＝右へなぞると右を向く、-1＝逆
  keyDegPerSec: 70,      // PC の左右キー
  turnGain: 1,           // スマホを1度回したとき、何度回すか

  // ---- 敵の音 ----
  enemy: {
    volume: 0.8,        // 敵の音全体の大きさ（0〜1）
    engine: 0.42,       // 低い機械音
    screw: 0.62,        // スクリューの音
    screwRevPerSec: 1.25, // スクリューの回転（1秒あたり。0.125 の倍数にする）
    blades: 4,          // 羽根の数
    fadeIn: 0.9,        // 鳴り始めにかける時間
  },

  // ---- 敵ではない音（low＝低い音、high＝細かい音） ----
  whale: { volume: 0.62, low: 0.5, high: 0.4, fadeIn: 1.2 },
  cargo: { volume: 0.7, low: 0.55, high: 0.45, fadeIn: 1.2 },
  shrimp: 0.035,        // エビのはじける音（にぎやかな海だけ）

  // ---- 正面からのずれによる音の変わり方 ----
  space: {
    focusDeg: 24,       // 正面の「はっきり聞こえる幅」。小さいほど正面が鋭くなる
    engineOffDb: 5,     // 正面を外れたときに下がる量（機械音）
    screwOffDb: 11,     // 同（スクリュー）
    engineBackDb: 8,    // 真後ろでさらに下がる量（機械音）
    screwBackDb: 12,    // 同（スクリュー）
    cutFront: 9000,     // こもり方：この周波数より高い音を削る。正面
    cutSide: 1500,      // 真横
    cutBack: 480,       // 真後ろ
    earDelay: 0.0007,   // 左右の耳に届く時間の差（真横のとき）
    earDb: 13,          // 左右の音量の差（真横のとき）
    earShape: 0.75,     // 1より小さいと、正面近くでも左右差がつきやすい
    earShadowHz: 1700,  // 遠い側の耳のこもり方（真横のとき）
    glide: 0.04,        // 音の変化のなめらかさ
  },

  // ---- 距離による音の変わり方（出撃だけ） ----
  range: {
    near: 60, far: 450,  // この距離のあいだで変わる（メートル）
    engineDb: 10,        // 遠いときに下がる量（機械音）
    screwDb: 17,         // 同（スクリュー）。遠いと細かい音が消える
    cut: 0.4,            // 遠いときのこもり方（1で変化なし）
    selfMask: 0.94,      // 全速のとき、自分の音で敵の音がどれだけ消えるか（0〜1）
  },

  // ---- 出撃（一騎打ち） ----
  duel: {
    startDist: [320, 430], // 敵が現れる距離
    torpedoes: 3,
    pings: 3,
    pingHoldSec: 0.5,      // 右下をこの時間押し続けるとピン
    revealSec: 1.2,        // ピンで見える時間
    // 自艦
    speed: 22,             // 全速（メートル毎秒）
    accelSec: 1.3,         // 速さが乗るまで
    coastSec: 2.2,         // 離してから静かになるまで
    noiseCurve: 1.5,       // 大きいほど、ゆっくりなら音が立ちにくい
    quietNoise: 0.08,      // これより静かなら「静かに待った時間」に数える
    // 敵の動き
    foeSpeed: 7.5,
    foeHuntSpeed: 13,
    foeTurn: 25,           // 1秒に曲がれる角度
    zigzagDeg: 30,         // 追ってくるときの蛇行
    passNear: [170, 30],   // 見回りで自艦のどれくらい近くを通るか（始め、後）
    passNearSec: 150,      // 後の値になるまでの時間
    searchAround: 70,      // 見失った場所のまわりを探す広さ
    // 気づかれ方
    hearRange: 420,        // 全速の音が敵に届く距離
    touchRange: 35,        // 静かでも気づかれる距離
    launchAlert: 1,        // 魚雷の音で気づかれる度合い（1で必ず）
    calmPerSec: 0.065,     // 静かなとき、敵が忘れていく速さ
    escapeAlert: 0.3,      // ここまで下がると振り切れる
    // 敵のピン
    foePingFirst: 1.3,     // 気づいてから最初のピンまで
    foePingSec: [4.2, 1.3],// ピンの間隔（始め、捕まる直前）
    foePingRange: 180,     // ピンで見つかる距離
    lockPerPing: 0.3,      // 見つかるたびに追い詰められる量（合計1で負け）
    lockPerNoise: 0.4,     // 敵の近くを全速で進むと、1秒で追い詰められる量
    lockFade: 0.03,        // 1秒ごとにゆるむ量
    // 魚雷
    torpedoSpeed: 75,
    torpedoRange: 620,
    reloadSec: 4,          // 次の魚雷を撃てるまで
    dodgeAfter: [1.0, 0.3],// 撃たれてからよけ始めるまで（気づいていないとき、追っているとき）
    dodgeSpeed: 26,        // よける速さ。遠くから撃つほど、よけきられる
    dodgeTurn: 90,
    trackSec: 0.25,        // 動きを記録する間隔
    hitRadius: 26,         // 敵のこの距離以内を通れば命中
  },

  // ---- にぎやかな海 ----
  busy: {
    whales: 2,
    whaleStart: [130, 330], // クジラが現れる距離
    whaleSpeed: 4,
    whaleRoam: 300,        // 自艦からこの範囲を泳ぐ
    whaleScare: 55,        // 魚雷がこの距離まで近づくと、よけて怒る
    whaleRush: 34,         // 怒って向かってくる速さ
    ramAlert: 0.4,         // 体当たりの音で敵に気づかれる度合い
    dazeSec: 3.5,          // 体当たりのあと、向きの線が消えている時間
    dazeDeg: [120, 300],   // 体当たりで回される角度
    cargoStart: 480,       // 貨物船が現れる距離
    cargoPass: [110, 260], // 自艦のどれくらい近くを通るか
    cargoSpeed: 9,
    cargoRadius: 38,       // 魚雷がこの距離に入ると失敗
  },

  // ---- 耳ならし ----
  ear: { rounds: 10, spreadDeg: 60, dist: [110, 260], nextSec: 1.8 },

  // ---- 音を波形と振動でも表す設定 ----
  sense: { width: 20, curve: 0.8, gain: 1.25, buzzFrom: 0.28, buzzEvery: [1.7, 0.55] },

  guardSec: 1.1,        // 決着と答え合わせの始まりから、「次へ」「結果」を押せるようになるまで（秒）。操作の続きで場面が飛ばないように

  // ---- 広告（アプリだけ） ----
  ads: {
    continues: 3,      // 1回の出撃で、動画を見てやり直せる回数
    offerAfter: 2.5,   // 失敗してから、やり直しの案内を出すまで（秒）
    offer: 8,          // 案内を出しておく長さ（秒）
    volume: 0.4,       // 広告の音量（0〜1）
    backCaught: 4,     // 捕まったとき：見つかる何秒前に戻すか
    backShot: 1.5,     // 撃ち尽くした、貨物船に撃ったとき：最後に撃つ何秒前に戻すか
  },

  // ---- 読み上げ ----
  voice: { rate: 1.1, volume: 0.9 },

  // ---- 得点（出撃） ----
  // quietSec は静かに待った1秒ごと。命中しなければ lostQuietSec のほうを使う
  score: { hit: 500, quietSec: 10, lostQuietSec: 1, missedShot: -50, ping: -100, whale: -100 },

  // ---- 浮上の場面（立体） ----
  scene: {
    showSec: 9.5,       // 命中を見せる時間（出撃）
    showSecShort: 6.5,  // 同（練習）
    lostSec: 6.5,       // 命中せずに終わったとき
    riseAfterBlast: 2.2,// 爆発してから、敵が浮き上がり始めるまで
    blast: 1,           // 爆発の大きさ
    riseSec: 3.4,       // 浮き上がるまで
    fps: 30,
    maxDpr: 1.25,       // 描く細かさの上限（軽くするため）
    slowMs: 48,         // 1枚にこれより時間がかかる端末では、細かさを自動で下げる
    mirrorSize: 512,    // 水面に映る像の細かさ
    distance: 84, eyeHeight: 9, lookX: -1.5, lookTall: 3, lookWide: 5, // カメラ
    fovTall: 46, fovWide: 27,
    yawDeg: 24,         // 船体の向き（0で艦首がこちらを向く）
    float: -1.3,        // 浮く高さ
    swell: 1,           // 波の大きさ
  },

  // ---- 答え合わせ（上からの映像） ----
  replay: {
    seconds: 11,        // 全体をこの秒数に早回しする
    slow: 0.22,         // 山場での遅さ（1で変化なし）
    ringSpeed: 90,      // ピンの輪が広がる速さ（メートル毎秒）
    maxScale: 1.6,      // 拡大の上限（1メートルが何ピクセルか）
    backDeg: 120,       // 正面からこれ以上ずれていれば「真後ろ」
    backMeters: 170,    // 真後ろをこの距離より近く通られたら知らせる
  },

  // ---- その他の音（大きな音を急に鳴らさない） ----
  master: 0.9,
  ambience: 0.1,        // 海の音
  selfNoise: 0.42,      // 全速で進むときの、自分の水音
  fxCeiling: 0.4,       // 効果音はどれもこの音量を超えない
  fx: { launch: 0.25, hit: 0.38, miss: 0.22, ready: 0.18, test: 0.32, ping: 0.26, echo: 0.2, foePing: 0.36, creak: 0.1, drip: 0.07, breath: 0.09, ram: 0.38, right: 0.2 },

  // ---- 画面 ----
  view: {
    ringMeters: 480,    // 円の半径が何メートルにあたるか（出撃）
    fps: 30,            // 描く回数の上限（軽くするため）
    maxDpr: 1.5,        // 描く細かさの上限（軽くするため）
  },
};
