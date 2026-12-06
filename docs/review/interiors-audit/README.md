# 屋内エリアの配置・動線監査（2026-12-06）

監査基点は `575df2b1`（#165 の監査開始時の先端）。通常プレイの屋内は **41室**。自宅・アパート3室、店舗10室、駅構内2室、中学・高校の各12室、大学・会社各1室。高校プレビュー専用の12室を加え、計53室を確認した。

## 確認方法

- `buildWorld` が読み込む実行時データを使用した。自宅1階には `game/data/world/areas/home-family-interior.json` が適用される。高校プレビューは専用の開始位置から検査した。
- 全入室先から4方向に幅優先探索し、家具・NPC・調査対象の衝突を反映した床を通って、各調査対象を実際に向いて操作できる地点と各出口へ到達できるかを確認した。出口を踏むと別エリアに移るため、同じ室内でその先のタイルには進めないものとして扱った。逆向きにも探索し、出口へ戻れることを調べた。駅は改札・乗車処理の経路を加えた。
- 壁と出入口による外周、家具の配置範囲、NPCの立ち位置を実行時の足元判定と照合した。敷物・窓・開口の見た目を足す装飾や、カフェの着席NPCと椅子は意図した重なり。券売機はカウンターの絵と同じ範囲を調査対象が塞いでいる。
- Chromium の PC（1280×800、キーボード）とスマホ（390×844、タッチ操作）で計106枚を撮影した。階段や教室の戸を歩いて通過し、隣町へは券売機と改札の操作を経て入った。入口と現在地はプレイ中のHUDで確認した。移動・踏切待ち・乗車演出の一部は Playwright の時計を進めて実行した。高校プレビューにはゲームのレビュー用URLから入った。画像の表示範囲は各端末のプレイ画面に従う。
- 回帰テストは [interior-audit.test.ts](../../../game/tests/interior-audit.test.ts) を参照。

比較シートにはエリア名とエリアIDを付けた。各行のリンクから PC とスマホの画面を並べて確認できる。

## 店舗と駅の追試

#165 の `292f254b` で、カウンター脇の床1タイルが家具と壁に囲まれ、入口からも出口側からもつながらない状態になった。対象は本町・隣町のコンビニ (12, 2)、本屋・喫茶店 (16, 1) と、本町のパン屋 (14, 1) の7室。

`abf48ee2` で側板を継ぎ足し、通れない箇所を家具で示すようにした。店舗10室に孤立床がなく、各入口から接客位置と出口へ通れることをテストで確認した。PC・スマホでも対象7室に入り、従来のレジ手前の位置で店員を向き、そのまま退店できた。隣町の本屋では、入口正面のベンチ移設後に往復できた。[修正前後の比較](../pr-172/counter-pockets.png)

両駅に案内窓口が追加された。#165 の PC・スマホ確認では、窓口で会話し、券売機で切符を買って改札を通り、隣町の駅で降りて外へ出た。[駅窓口と乗車の確認](https://github.com/kame447/gmo-security-life-game/pull/165)

## 通常プレイの41室

| エリア | 確認した不具合 | 修正 | スクリーンショット |
| --- | --- | --- | --- |
| 自宅 1階 <br>`home-family-interior` | なし | — | [PC・スマホ](../pr-172/homes-and-work.png) |
| 自分の部屋（2階） <br>`home-family-2f` | なし | — | [PC・スマホ](../pr-172/homes-and-work.png) |
| 中学校 1階 廊下 <br>`school-corridor-1f` | なし | — | [PC・スマホ](../pr-172/junior-high-1f.png) |
| 中学校 1年1組 <br>`school-classroom-interior` | なし | — | [PC・スマホ](../pr-172/junior-high-1f.png) |
| 中学校 1年2組 <br>`school-classroom-1-2` | なし | — | [PC・スマホ](../pr-172/junior-high-1f.png) |
| 中学校 1年3組 <br>`school-classroom-1-3` | なし | — | [PC・スマホ](../pr-172/junior-high-1f.png) |
| 中学校 2階 廊下 <br>`school-corridor-2f` | なし | — | [PC・スマホ](../pr-172/junior-high-2f-3f.png) |
| 中学校 2年1組 <br>`school-classroom-2-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](../pr-172/junior-high-2f-3f.png) |
| 中学校 2年2組 <br>`school-classroom-2-2` | なし | — | [PC・スマホ](../pr-172/junior-high-2f-3f.png) |
| 中学校 2年3組 <br>`school-classroom-2-3` | なし | — | [PC・スマホ](../pr-172/junior-high-2f-3f.png) |
| 中学校 3階 廊下 <br>`school-corridor-3f` | なし | — | [PC・スマホ](../pr-172/junior-high-2f-3f.png) |
| 中学校 3年1組 <br>`school-classroom-3-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](../pr-172/junior-high-2f-3f.png) |
| 中学校 3年2組 <br>`school-classroom-3-2` | なし | — | [PC・スマホ](../pr-172/junior-high-2f-3f.png) |
| 中学校 3年3組 <br>`school-classroom-3-3` | なし | — | [PC・スマホ](../pr-172/junior-high-2f-3f.png) |
| コンビニ <br>`shop-konbini-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/main-shops.png) |
| 八百屋 <br>`shop-greengrocer-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/main-shops.png) |
| 本屋 <br>`shop-bookstore-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/main-shops.png) |
| 駄菓子屋 <br>`shop-candy-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/main-shops.png) |
| パン屋 <br>`shop-bakery-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/main-shops.png) |
| 喫茶店（監査開始時はカフェ） <br>`shop-cafe-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/main-shops.png) |
| 薬局 <br>`shop-pharmacy-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/main-shops.png) |
| 町の駅 構内 <br>`station-main-interior` | なし | — | [PC・スマホ](../pr-172/stations.png) |
| 隣町の駅 <br>`station-neighbor-interior` | 隣町の駅に案内の駅員がいない | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/stations.png) |
| 隣町高校 1年1組 <br>`high-school-interior` | なし | — | [PC・スマホ](../pr-172/high-school-1f.png) |
| 隣町大学の講義室・交流室 <br>`university-interior` | なし | — | [PC・スマホ](../pr-172/homes-and-work.png) |
| 会社のオフィス <br>`office-interior` | なし | — | [PC・スマホ](../pr-172/homes-and-work.png) |
| 隣町高校 1階 廊下 <br>`high-school-corridor-1f` | なし | — | [PC・スマホ](../pr-172/high-school-1f.png) |
| 隣町高校 1年2組 <br>`high-school-classroom-1-2` | なし | — | [PC・スマホ](../pr-172/high-school-1f.png) |
| 隣町高校 1年3組 <br>`high-school-classroom-1-3` | なし | — | [PC・スマホ](../pr-172/high-school-1f.png) |
| 隣町高校 2階 廊下 <br>`high-school-corridor-2f` | なし | — | [PC・スマホ](../pr-172/high-school-2f-3f.png) |
| 隣町高校 2年1組 <br>`high-school-classroom-2-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](../pr-172/high-school-2f-3f.png) |
| 隣町高校 2年2組 <br>`high-school-classroom-2-2` | なし | — | [PC・スマホ](../pr-172/high-school-2f-3f.png) |
| 隣町高校 2年3組 <br>`high-school-classroom-2-3` | なし | — | [PC・スマホ](../pr-172/high-school-2f-3f.png) |
| 隣町高校 3階 廊下 <br>`high-school-corridor-3f` | なし | — | [PC・スマホ](../pr-172/high-school-2f-3f.png) |
| 隣町高校 3年1組 <br>`high-school-classroom-3-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](../pr-172/high-school-2f-3f.png) |
| 隣町高校 3年2組 <br>`high-school-classroom-3-2` | なし | — | [PC・スマホ](../pr-172/high-school-2f-3f.png) |
| 隣町高校 3年3組 <br>`high-school-classroom-3-3` | なし | — | [PC・スマホ](../pr-172/high-school-2f-3f.png) |
| 隣町の喫茶店 <br>`neighbor-shop-cafe-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/neighbor-shops.png) |
| 隣町の本屋 <br>`neighbor-shop-bookstore-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/neighbor-shops.png) |
| 隣町のコンビニ <br>`neighbor-shop-konbini-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で修正を確認 | [PC・スマホ](../pr-172/neighbor-shops.png) |
| 自宅（隣町のアパート） <br>`neighbor-home-interior` | なし | — | [PC・スマホ](../pr-172/homes-and-work.png) |

## 高校プレビュー専用の12室

| エリア | 確認した不具合 | 修正 | スクリーンショット |
| --- | --- | --- | --- |
| 高校 1階 廊下 <br>`school-preview-high-school-corridor-1f` | なし | — | [PC・スマホ](../pr-172/preview-1f.png) |
| 高校 1年1組 <br>`school-preview-high-school-classroom-1-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](../pr-172/preview-1f.png) |
| 高校 1年2組 <br>`school-preview-high-school-classroom-1-2` | なし | — | [PC・スマホ](../pr-172/preview-1f.png) |
| 高校 1年3組 <br>`school-preview-high-school-classroom-1-3` | なし | — | [PC・スマホ](../pr-172/preview-1f.png) |
| 高校 2階 廊下 <br>`school-preview-high-school-corridor-2f` | なし | — | [PC・スマホ](../pr-172/preview-2f-3f.png) |
| 高校 2年1組 <br>`school-preview-high-school-classroom-2-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](../pr-172/preview-2f-3f.png) |
| 高校 2年2組 <br>`school-preview-high-school-classroom-2-2` | なし | — | [PC・スマホ](../pr-172/preview-2f-3f.png) |
| 高校 2年3組 <br>`school-preview-high-school-classroom-2-3` | なし | — | [PC・スマホ](../pr-172/preview-2f-3f.png) |
| 高校 3階 廊下 <br>`school-preview-high-school-corridor-3f` | なし | — | [PC・スマホ](../pr-172/preview-2f-3f.png) |
| 高校 3年1組 <br>`school-preview-high-school-classroom-3-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](../pr-172/preview-2f-3f.png) |
| 高校 3年2組 <br>`school-preview-high-school-classroom-3-2` | なし | — | [PC・スマホ](../pr-172/preview-2f-3f.png) |
| 高校 3年3組 <br>`school-preview-high-school-classroom-3-3` | なし | — | [PC・スマホ](../pr-172/preview-2f-3f.png) |

## 校舎の修正を取り込む際の確認

通常版4室とプレビュー3室では、左壁と机・着席NPCの列の間を本棚と後方の棚が塞いでいる。各室の本棚を (1, 2) へ移したデータで再検査し、全7室の各6タイルに入口から到達し、そこから出口へ戻れることを確認した。

#165 と #171 の `8559f3b1` を組み合わせた隔離コピーでは、例外を外した監査テストが通過した。PC・スマホとも全7室で左壁側の (1, 6) まで歩き、教室から廊下へ戻れた。[修正前後の比較](../pr-172/classroom-aisles.png)

このPRのテストでは、#171 の取り込みまで、その7室の6タイルだけを一時的に許容する。取り込み後に例外を外す。各調査対象とNPCへの到達性は、現行の回帰テストでも検査する。

## F2 校内の改修を組み合わせた確認

#172 の `3fa43a74` に、#183 の `27b1fee1`（#171 を含む）、#196 の `b62a14f8`、#201 の `5531ab9d` を隔離コピーで合わせた。クラス案内の全幅を検査すると、両校で案内の左端 (10, 4) の手前にある下駄箱が行き止まりになった。#183 の `12001025` で案内を x=11〜14、y=4 に移し、#201 の `8843a915` で玄関からの経路と掲示の全幅を検査した。案内の前の4マスと左右の教室への経路をすべて使える。これらの組み合わせでは、7教室の一時例外を外した屋内監査も通過した。

通常プレイの中学・高校それぞれで、各学年3クラスと各階の廊下、職員室、トイレ、体育館を、PCのキーとスマホの方向ボタンで往復した。隣町の高校へは実際に切符を買って電車で移動した。

| 場所 | PC | スマホ |
| --- | --- | --- |
| 中学 昇降口 | [画面](../pr-172/f2-desktop-school-corridor-1f.png) | [画面](../pr-172/f2-mobile-school-corridor-1f.png) |
| 中学 体育館 | [画面](../pr-172/f2-desktop-school-gym-interior.png) | [画面](../pr-172/f2-mobile-school-gym-interior.png) |
| 高校 昇降口 | [画面](../pr-172/f2-desktop-high-school-corridor-1f.png) | [画面](../pr-172/f2-mobile-high-school-corridor-1f.png) |
| 高校 体育館 | [画面](../pr-172/f2-desktop-high-school-gym-interior.png) | [画面](../pr-172/f2-mobile-high-school-gym-interior.png) |

`interior-audit.test.ts` は入試席と担任の対策プリントを、ストーリーと同じ処理で一時配置する。教室の全到着点から、実行時に対象を向いて操作できる位置まで到達できることと、入試席の床に立てることを検査する。通常の家具・NPC・掲示の監査は、追加された共用室も含めて実行時の屋内配置を列挙する。統合コピーではこの監査と、校内経路、掲示、校門と銘板、入学式、家具の回転の6ファイル40件が通過した。
