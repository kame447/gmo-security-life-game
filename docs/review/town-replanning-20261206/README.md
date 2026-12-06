# 両町の再設計・建物の個別設計：実装レビュー

最新の建物の斜め描画・裏通路・PC/タッチ操作の結果は [追加修正の記録](oblique/README.md) にあります。以下は初回の配置見直し時点の比較です。

確認日：2026-12-06。関連：[PR #226](https://github.com/kame447/gmo-security-life-game/pull/226)、[判断記録 0021](../../decisions/0021-realistic-town-replanning.md)。

利用者が確認した平面案に沿って、本町と隣町を再配置した。画像はゲームの実際の地形・建物・描画処理から出力したもので、完成予想図ではない。

## 全体配置の変更前・変更後

| 町 | 変更前 | 変更後 |
| --- | --- | --- |
| 本町 | ![本町・変更前](before-town-main.png) | ![本町・変更後](after-town-main.png) |
| 隣町 | ![隣町・変更前](before-town-neighbor.png) | ![隣町・変更後](after-town-neighbor.png) |

本町は128×96タイルで、駅と送迎広場、商店街、川沿いの遊び場を歩行経路で結び、駅南にも住宅を置いた。隣町は104×80タイルに広げ、高校の校庭、大学の中庭、駅前の広場、会社、川沿いの住宅をそれぞれ確保した。表の画像は表示幅をそろえているため、両町の縮尺は同一ではない。

両町とも玄関から歩道・横断歩道・橋・踏切へつながる通路を設け、駅前の車道は外周道路へ接続した。元の施設ID・出入口IDを維持し、施設の移設に合わせて屋内からの戻り先と高校初登校の待ち合わせ場所を更新した。

## 66棟の外観

本町41棟、隣町25棟。背景住宅46棟は敷地ごとに異なる名前付き設計を持つ。自宅2棟と駅・学校・体育館・大学・会社・各店舗18棟にも専用外観を用意した。屋根、階数、壁材、窓、庇、バルコニー、外階段、張り出しを組み合わせ、住宅の庭・駐車場・駐輪場所も個別に配置した。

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

## 検証結果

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
```

実行環境に合わせて `SLG_BROWSER_PATH` と `SLG_BROWSER_ARGS` を指定できる。独自の保存許可・アクセス制限を緩める必要はない。
