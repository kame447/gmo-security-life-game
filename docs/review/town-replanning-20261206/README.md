# 両町の再設計・建物の個別設計：実装レビュー

確認日：2026-12-06。関連：[PR #226](https://github.com/kame447/gmo-security-life-game/pull/226)、[判断記録 0021](../../decisions/0021-realistic-town-replanning.md)。

現在の実装は、本町・隣町の街全体を共通の2:1投影で描く斜め俯瞰です。建物は本町41棟、隣町26棟の計67棟で、`main` から取り込んだ駅南の居酒屋を含みます。建物だけを斜めにした段階の記録は [oblique/README.md](oblique/README.md)、最初の平面配置の変更前後は本書後半に残しています。これらを最新統合後の受入結果とは扱いません。

画像はゲームの実際の地形・建物・描画処理から出力しています。画像生成で実画面を置き換えていません。

実装済みの試遊版は [本町の商店街](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/?review=1&townReview=main) と [隣町の大学前](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/?review=1&townReview=neighbor) を直接開けます。所有者向けに実ソースの本番ビルドを配置しています。`review=1` の一時試遊は通常の保存データを読み書きしません。

## 現在の描画と操作

| 対象 | 実装内容 |
| --- | --- |
| 両町の屋外 | 道・歩道・線路・列車・車・踏切・小物・建物・人物の足元を共通の地面2軸へ投影。高さは垂直に保つ |
| 建物の接地と重なり | 論理配置の下側を接地範囲とし、上側の背後の地面を歩ける。建物・人物・車両を接地範囲に基づく共通の描画順で扱う |
| キー・タッチ・画面座標 | 屋外の画面方向から地面へ逆変換。衝突・経路・入口・保存・交通時刻は地面の座標で維持 |
| 編集と地図 | 配置編集は平面図、試遊は斜め俯瞰。ミニマップと全体地図は北が上 |
| 屋内・駅構内 | 従来の描画と操作を維持 |

視覚的な参考にした公式6作品と採用理由は [判断記録0021の参考作品](../../decisions/0021-realistic-town-replanning.md#斜め俯瞰の参考作品) を参照してください。各作品の厳密な投影方式が同じとは断定せず、地面の向き、直立した高さ、配置・重なり、車両と線路の統一を参考にしています。参照作品の画像・スプライトは素材として取り込んでいません。

## 街全体を斜め俯瞰にした実画面

下表は `isometric/` に再撮影した現行67棟の画面です。[撮影マニフェスト](isometric/after-manifest.json) は本町41棟・隣町26棟、`projection: isometric` を記録しています。居酒屋 `neighbor-izakaya` も含め、24枚のPNGを出力し、撮影時のブラウザー実行エラーは0でした。この撮影完了と、最新統合後の一式の受入完了は区別します。

| 対象 | 全体図 | PCの実画面 | スマートフォンの実画面 |
| --- | --- | --- | --- |
| 本町 | [街全体](isometric/after-town-main.png) | [駅前](isometric/after-pc-main-station.png) / [商店街](isometric/after-pc-main-shops.png) | [駅前](isometric/after-mobile-main-station.png) / [商店街](isometric/after-mobile-main-shops.png) |
| 隣町 | [街全体](isometric/after-town-neighbor.png) | [駅前](isometric/after-pc-neighbor-station.png) / [大学](isometric/after-pc-neighbor-campus.png) | [駅前](isometric/after-mobile-neighbor-station.png) / [大学](isometric/after-mobile-neighbor-campus.png) |

## 共通投影の独立描画レビュー

ヘッドレスChromiumの実ブラウザーで次を確認しました。検証対象の一部は居酒屋を含む最新統合前の実装であり、後述の最終受入とは区別します。

| 確認 | 観測した結果 |
| --- | --- |
| 全景と部分表示の一致 | 本町18ケース、隣町14ケース、計32ケースでピクセル差分0。住宅・施設・マップ端、640×480と320×540の描画領域を比較し、視野外の省略による欠けや前後関係の変化を検査 |
| 列車と踏切の実画面 | 両町で下り・上りの計4画面と拡大描画を確認。線路・車体・遮断機が共通の地面軸に沿い、ブラウザー実行エラー0 |
| 車輪の接地 | 手前レールより2px外に出ていた車輪面を修正。車体の地面奥行きを線路1行の16pxとし、車輪を側面から2px内側のレール上へ配置。列車の南端・経路・時刻・踏切判定は維持 |
| 修正後の関連テスト | `isometric-props`、`town-train`、`isometric-renderer` の3ファイル16件成功。描画境界、接地・線路追従、交通状態を描画処理が変更しないことを確認 |

描画性能は1280×800のブラウザーで、30フレームの準備描画後に各100フレームを測定しました。単位は1フレームあたりのミリ秒です。

| 場所 | 描画時間の平均 | 描画時間のp95 | 並べ替えの平均 | 追加の地形焼き込み |
| --- | ---: | ---: | ---: | ---: |
| 本町の踏切付近 | 1.12ms | 1.40ms | 0.32ms | 0枚 |
| 隣町の踏切付近 | 1.44ms | 3.10ms | 0.35ms | 0枚 |

実際のフレーム間隔の平均は本町16.67ms、隣町17.18ms、最大は25.4ms、66.5msでした。描画時間の最大はそれぞれ8.1ms、6.5msで、フレーム間隔とは異なる指標です。これはヘッドレス環境の測定であり、利用者のMacやスマートフォン実機の操作感を検証した結果ではありません。

### 操作・衝突・保存の確認

最新67棟を含む状態で `e2e-isometric.mjs` を実行しました。PCキー入力とスマートフォンのネイティブタッチ入力で、本町の本屋・コンビニと隣町の本屋・大学の計8ケースが成功しました。裏通路の横断、建物に隠れること、正面壁での停止、手前での人物表示を検証し、両町の本屋は実際の入店も確認しています。ブラウザー実行エラーは0です。[実行結果](isometric/walk/manifest.json) を保存しています。

| 裏へ入る前 | 建物の裏 | 反対側へ出た後 |
| --- | --- | --- |
| ![裏通路へ入る](isometric/walk/pc-main-bookstore-rear-start.png) | ![建物に隠れる](isometric/walk/pc-main-bookstore-behind.png) | ![反対側へ出る](isometric/walk/pc-main-bookstore-rear-exit.png) |

全67棟の接地範囲・入口・主人公とNPCの裏側経路は139件の単体テストで成功しました。通常ゲームE2Eの13要約項目、画面座標変更後のストーリー画面33件、屋外エディタのPC・スマートフォン縦横24件、本番ビルドも成功しています。公開用ビルドでも本町・隣町の直接起動、斜め俯瞰、実キー移動、ブラウザーエラー0を確認しました（[記録](isometric/production/report.json)）。最新コミット全体の受入状況は [PR #226のチェック一覧](https://github.com/kame447/gmo-security-life-game/pull/226/checks) を参照してください。

利用者のMac側との作業接続は切れており、既存の `127.0.0.1:5466` は最新化していません。確認結果はヘッドレスブラウザーの実入力によるもので、実機での操作感は別途確認が必要です。

## 初回の配置見直し時点の記録

以下は最初の平面配置の変更前後と、その段階の検証結果です。利用者が確認した平面案に沿って、本町と隣町を再配置しました。

## 全体配置の変更前・変更後

| 町 | 変更前 | 変更後 |
| --- | --- | --- |
| 本町 | ![本町・変更前](before-town-main.png) | ![本町・変更後](after-town-main.png) |
| 隣町 | ![隣町・変更前](before-town-neighbor.png) | ![隣町・変更後](after-town-neighbor.png) |

本町は128×96タイルで、駅と送迎広場、商店街、川沿いの遊び場を歩行経路で結び、駅南にも住宅を置いた。隣町は104×80タイルに広げ、高校の校庭、大学の中庭、駅前の広場、会社、川沿いの住宅をそれぞれ確保した。表の画像は表示幅をそろえているため、両町の縮尺は同一ではない。

両町とも玄関から歩道・横断歩道・橋・踏切へつながる通路を設け、駅前の車道は外周道路へ接続した。元の施設ID・出入口IDを維持し、施設の移設に合わせて屋内からの戻り先と高校初登校の待ち合わせ場所を更新した。

## 初回の外観一覧と現行の建物数

現行は本町41棟、隣町26棟の計67棟です。以下の初回撮影では居酒屋追加前の隣町25棟を扱っています。背景住宅46棟は敷地ごとに異なる名前付き設計を持ち、自宅2棟と駅・学校・体育館・大学・会社・各店舗にも専用外観を用意しました。屋根、階数、壁材、窓、庇、バルコニー、外階段、張り出しを組み合わせ、住宅の庭・駐車場・駐輪場所も個別に配置しています。

以下の一覧は、実配置の寸法と入口位置を使って同じスプライト描画器から出力している。各画像の名前は配置物IDで、外観の対応は [after-manifest.json](after-manifest.json) から確認できる。

| 対象 | 外観一覧 |
| --- | --- |
| 本町の背景住宅 | [1](after-town-main-homes-1.png) / [2](after-town-main-homes-2.png) / [3](after-town-main-homes-3.png) |
| 本町の自宅・駅・学校・店舗など | [施設一覧](after-town-main-facilities-1.png) |
| 隣町の背景住宅 | [1](after-town-neighbor-homes-1.png) / [2](after-town-neighbor-homes-2.png) |
| 隣町の自宅・駅・学校・店舗など | [施設一覧](after-town-neighbor-facilities-1.png) |

背景住宅は外観と敷地の作り込みを対象とし、全戸の室内は追加していない。既存の出入り可能な施設とゲーム進行は引き継いだ。

## 隣町の店舗内部

| カフェ：カウンターと客席 | 本屋：書架と閲覧席 | コンビニ：陳列棚とレジ |
| --- | --- | --- |
| ![カフェ](after-neighbor-shop-cafe-interior.png) | ![本屋](after-neighbor-shop-bookstore-interior.png) | ![コンビニ](after-neighbor-shop-konbini-interior.png) |

カフェ20×15、本屋21×14、コンビニ17×12タイル。それぞれ入口から店員・商品・会話相手まで歩ける間取りを作り、既存の買い物・会話の識別子を保っている。

## PC・スマートフォンでの実画面

PCは1280×800、スマートフォンは390×844のブラウザー表示で撮影した。施設への入口を比較できるよう、変更前後とも同じ施設の玄関前を基準にしている。

| 地点 | PC | スマートフォン |
| --- | --- | --- |
| 本町の駅前 | [変更前](before-pc-main-station.png) → [変更後](after-pc-main-station.png) | [変更前](before-mobile-main-station.png) → [変更後](after-mobile-main-station.png) |
| 本町の自宅 | [変更前](before-pc-main-home.png) → [変更後](after-pc-main-home.png) | [変更前](before-mobile-main-home.png) → [変更後](after-mobile-main-home.png) |
| 本町の商店 | [変更前](before-pc-main-shops.png) → [変更後](after-pc-main-shops.png) | [変更前](before-mobile-main-shops.png) → [変更後](after-mobile-main-shops.png) |
| 隣町の駅前 | [変更前](before-pc-neighbor-station.png) → [変更後](after-pc-neighbor-station.png) | [変更前](before-mobile-neighbor-station.png) → [変更後](after-mobile-neighbor-station.png) |
| 隣町の大学 | [変更前](before-pc-neighbor-campus.png) → [変更後](after-pc-neighbor-campus.png) | [変更前](before-mobile-neighbor-campus.png) → [変更後](after-mobile-neighbor-campus.png) |
| 隣町の住まい | [変更前](before-pc-neighbor-home.png) → [変更後](after-pc-neighbor-home.png) | [変更前](before-mobile-neighbor-home.png) → [変更後](after-mobile-neighbor-home.png) |

## 初回配置変更時の検証結果

| 検証 | 結果と確認範囲 |
| --- | --- |
| Vitest全体 | 186ファイル、2355成功・既存の期待された失敗1件。施設への到達、屋内外の往復、車・歩行者・犬、鉄道・踏切、地図、買い物、保存、ストーリーの安全・危険両ルートを含む。地形キャッシュの追加修正前の全体実行 |
| 地形キャッシュと描画関連 | 追加修正後、4ファイル89件成功。全体表示の48チャンクを再利用し、2フレーム目の地形再生成が0枚になること、通常表示に戻ると保持上限が24枚へ戻ること、描画順序が変わらないことを確認 |
| ビルド | 編集データ検証・TypeScript型検査・Viteビルド成功 |
| Node CLI | 3スイート38件成功。編集CLI・保存・複数エリア保存 |
| 隣町ブラウザーE2E | PC・スマートフォンの両方で成功。歩行、学校・大学・会社・店舗・駅への出入り、地図表示、保存と再開。証跡：[neighbor-e2e](neighbor-e2e/) |
| 屋外編集ブラウザーE2E | 24項目すべて成功。PCで木・店舗・自宅の移動、保存と再起動、3ファイル同時保存、駅の保護、追加・削除・Undo/Redo。スマートフォン縦横でタッチ移動・入退店・保存禁止・再読込。入口と出口はポータル遷移時の実座標を照合。証跡：[editor-e2e](editor-e2e/)、[成功ログ](editor-e2e/validation.log) |
| 最新main統合後のストーリー | `02d242d`で4ファイル92件成功。並行更新された学校生活・入試案内と新しい待ち合わせ場所の両立、安全・危険両ルート、列車往復と保存復元を確認 |

新しい配置で発見した、犬の散歩道への上書き、川岸に置かれた木、高校初登校の待ち合わせ座標、孤立した駅前車道、花壇の未対応描画を修正した。街全体の表示では、地形48枚を固定24枚のキャッシュで繰り返し作り直す問題も修正した。可視範囲に必要な枚数だけ保持し、小さな表示へ戻ると従来の上限へ縮退する。

ここでのPC・スマートフォン検証はヘッドレスブラウザー上の表示と入力操作であり、利用者の実機での操作感・フレーム時間を保証する計測ではない。最新コミットのリモートCI結果はPRのチェック一覧を参照する。

## 撮影条件・再現

変更前：`3370d058f6ddbe9829609bb20b7a9aea29f6e33d`。変更後の配置・外観：`f6f80ba`の実装状態（`main`の`b2c3245`を統合済み）。その後の地形キャッシュ修正は表示内容を変更しない。

撮影後に`main`の`d4281c6`まで統合した。町の配置・建物の外観は同一で、並行更新された主人公の外見・入試案内・入力欄の処理も保持している。

[capture.mjs](capture.mjs) はゲーム配下のViteとPlaywrightを使用する。全体図は実レンダラーで16px/タイル、人物・UIを抑えた配置確認用の表示として生成する。プレイ画面は通常のゲーム表示を撮影する。古い町の寸法と建物一覧は [before-manifest.json](before-manifest.json) に記録した。

```sh
node docs/review/town-replanning-20261206/capture.mjs --phase after
node docs/review/town-replanning-20261206/capture.mjs --phase before --root /path/to/baseline
node docs/review/town-replanning-20261206/capture.mjs --phase after --projection isometric --out docs/review/town-replanning-20261206/isometric
```

実行環境に合わせて `SLG_BROWSER_PATH` と `SLG_BROWSER_ARGS` を指定できる。独自の保存許可・アクセス制限を緩める必要はない。
