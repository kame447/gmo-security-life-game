# 屋内エリアの配置・動線監査（2026-12-06）

監査基点は `575df2b1`（#165 の監査開始時の先端）。通常プレイの屋内は **41室**。自宅・アパート3室、店舗10室、駅構内2室、中学・高校の各12室、大学・会社各1室。高校プレビュー専用の12室を加え、計53室を確認した。

## 確認方法

- `buildWorld` が読み込む実行時データを使用した。自宅1階には `game/data/world/areas/home-family-interior.json` が適用される。高校プレビューは専用の開始位置から検査した。
- 全入室先から4方向に幅優先探索し、家具・NPC・調査対象の衝突を反映した床を通って、各調査対象を実際に向いて操作できる地点と各出口へ到達できるかを確認した。出口を踏むと別エリアに移るため、同じ室内でその先のタイルには進めないものとして扱った。逆向きにも探索し、出口へ戻れることを調べた。駅は改札・乗車処理の経路を加えた。
- 壁と出入口による外周、家具の配置範囲、NPCの立ち位置を実行時の足元判定と照合した。敷物・窓・開口の見た目を足す装飾や、カフェの着席NPCと椅子は意図した重なり。券売機はカウンターの絵と同じ範囲を調査対象が塞いでいる。
- Chromium の PC（1280×800、キーボード）とスマホ（390×844、タッチ操作）で計106枚を撮影した。階段や教室の戸を歩いて通過し、隣町へは券売機と改札の操作を経て入った。入口と現在地はプレイ中のHUDで確認した。移動・踏切待ち・乗車演出の一部は Playwright の時計を進めて実行した。高校プレビューにはゲームのレビュー用URLから入った。画像の表示範囲は各端末のプレイ画面に従う。
- 回帰テストは [interior-audit.test.ts](../../../game/tests/interior-audit.test.ts) を参照。

比較シートにはエリア名とエリアIDを付けた。各行のリンクから PC とスマホの画面を並べて確認できる。

## 通常プレイの41室

| エリア | 確認した不具合 | 修正 | スクリーンショット |
| --- | --- | --- | --- |
| 自宅 1階 <br>`home-family-interior` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/513b3d6e-6d1b-4e00-82d0-c8e12d66f6e5) |
| 自分の部屋（2階） <br>`home-family-2f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/513b3d6e-6d1b-4e00-82d0-c8e12d66f6e5) |
| 中学校 1階 廊下 <br>`school-corridor-1f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/c9acc2f1-4e9b-4af6-ab69-b06b8dc1cdc6) |
| 中学校 1年1組 <br>`school-classroom-interior` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/c9acc2f1-4e9b-4af6-ab69-b06b8dc1cdc6) |
| 中学校 1年2組 <br>`school-classroom-1-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/c9acc2f1-4e9b-4af6-ab69-b06b8dc1cdc6) |
| 中学校 1年3組 <br>`school-classroom-1-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/c9acc2f1-4e9b-4af6-ab69-b06b8dc1cdc6) |
| 中学校 2階 廊下 <br>`school-corridor-2f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/93350363-aaba-4ee8-8fdd-83bab0384db7) |
| 中学校 2年1組 <br>`school-classroom-2-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](https://github.com/user-attachments/assets/93350363-aaba-4ee8-8fdd-83bab0384db7) |
| 中学校 2年2組 <br>`school-classroom-2-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/93350363-aaba-4ee8-8fdd-83bab0384db7) |
| 中学校 2年3組 <br>`school-classroom-2-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/93350363-aaba-4ee8-8fdd-83bab0384db7) |
| 中学校 3階 廊下 <br>`school-corridor-3f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/93350363-aaba-4ee8-8fdd-83bab0384db7) |
| 中学校 3年1組 <br>`school-classroom-3-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](https://github.com/user-attachments/assets/93350363-aaba-4ee8-8fdd-83bab0384db7) |
| 中学校 3年2組 <br>`school-classroom-3-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/93350363-aaba-4ee8-8fdd-83bab0384db7) |
| 中学校 3年3組 <br>`school-classroom-3-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/93350363-aaba-4ee8-8fdd-83bab0384db7) |
| コンビニ <br>`shop-konbini-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/758d63d2-47b7-4399-9ec9-c0e9e4b210bf) |
| 八百屋 <br>`shop-greengrocer-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/758d63d2-47b7-4399-9ec9-c0e9e4b210bf) |
| 本屋 <br>`shop-bookstore-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/758d63d2-47b7-4399-9ec9-c0e9e4b210bf) |
| 駄菓子屋 <br>`shop-candy-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/758d63d2-47b7-4399-9ec9-c0e9e4b210bf) |
| パン屋 <br>`shop-bakery-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/758d63d2-47b7-4399-9ec9-c0e9e4b210bf) |
| カフェ <br>`shop-cafe-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/758d63d2-47b7-4399-9ec9-c0e9e4b210bf) |
| 薬局 <br>`shop-pharmacy-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/758d63d2-47b7-4399-9ec9-c0e9e4b210bf) |
| 町の駅 構内 <br>`station-main-interior` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/6ab2ed9c-ba1a-4826-b5d3-285a968b19be) |
| 隣町の駅 <br>`station-neighbor-interior` | 隣町の駅に案内の駅員がいない | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/6ab2ed9c-ba1a-4826-b5d3-285a968b19be) |
| 隣町高校 1年1組 <br>`high-school-interior` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/f958f173-c1fc-408a-9719-8a69bf859924) |
| 隣町大学の講義室・交流室 <br>`university-interior` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/513b3d6e-6d1b-4e00-82d0-c8e12d66f6e5) |
| 会社のオフィス <br>`office-interior` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/513b3d6e-6d1b-4e00-82d0-c8e12d66f6e5) |
| 隣町高校 1階 廊下 <br>`high-school-corridor-1f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/f958f173-c1fc-408a-9719-8a69bf859924) |
| 隣町高校 1年2組 <br>`high-school-classroom-1-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/f958f173-c1fc-408a-9719-8a69bf859924) |
| 隣町高校 1年3組 <br>`high-school-classroom-1-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/f958f173-c1fc-408a-9719-8a69bf859924) |
| 隣町高校 2階 廊下 <br>`high-school-corridor-2f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/3025e1a4-b5cc-48c5-9831-1532f6d020e0) |
| 隣町高校 2年1組 <br>`high-school-classroom-2-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](https://github.com/user-attachments/assets/3025e1a4-b5cc-48c5-9831-1532f6d020e0) |
| 隣町高校 2年2組 <br>`high-school-classroom-2-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/3025e1a4-b5cc-48c5-9831-1532f6d020e0) |
| 隣町高校 2年3組 <br>`high-school-classroom-2-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/3025e1a4-b5cc-48c5-9831-1532f6d020e0) |
| 隣町高校 3階 廊下 <br>`high-school-corridor-3f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/3025e1a4-b5cc-48c5-9831-1532f6d020e0) |
| 隣町高校 3年1組 <br>`high-school-classroom-3-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](https://github.com/user-attachments/assets/3025e1a4-b5cc-48c5-9831-1532f6d020e0) |
| 隣町高校 3年2組 <br>`high-school-classroom-3-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/3025e1a4-b5cc-48c5-9831-1532f6d020e0) |
| 隣町高校 3年3組 <br>`high-school-classroom-3-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/3025e1a4-b5cc-48c5-9831-1532f6d020e0) |
| 隣町の喫茶店 <br>`neighbor-shop-cafe-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/fb791d66-1fca-4707-a5fd-eb22a4a9d619) |
| 隣町の本屋 <br>`neighbor-shop-bookstore-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/fb791d66-1fca-4707-a5fd-eb22a4a9d619) |
| 隣町のコンビニ <br>`neighbor-shop-konbini-interior` | 旧配置では店員がレジの横に立ち、客側との境界が途切れる | [#165](https://github.com/kame447/gmo-security-life-game/pull/165) で担当 | [PC・スマホ](https://github.com/user-attachments/assets/fb791d66-1fca-4707-a5fd-eb22a4a9d619) |
| 自宅（隣町のアパート） <br>`neighbor-home-interior` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/513b3d6e-6d1b-4e00-82d0-c8e12d66f6e5) |

## 高校プレビュー専用の12室

| エリア | 確認した不具合 | 修正 | スクリーンショット |
| --- | --- | --- | --- |
| 高校 1階 廊下 <br>`school-preview-high-school-corridor-1f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/d7f49cb7-6a31-4132-91cc-0430fe4d7551) |
| 高校 1年1組 <br>`school-preview-high-school-classroom-1-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](https://github.com/user-attachments/assets/d7f49cb7-6a31-4132-91cc-0430fe4d7551) |
| 高校 1年2組 <br>`school-preview-high-school-classroom-1-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/d7f49cb7-6a31-4132-91cc-0430fe4d7551) |
| 高校 1年3組 <br>`school-preview-high-school-classroom-1-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/d7f49cb7-6a31-4132-91cc-0430fe4d7551) |
| 高校 2階 廊下 <br>`school-preview-high-school-corridor-2f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/84f7b1b4-089c-4e0d-a61c-84bc4bfec71e) |
| 高校 2年1組 <br>`school-preview-high-school-classroom-2-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](https://github.com/user-attachments/assets/84f7b1b4-089c-4e0d-a61c-84bc4bfec71e) |
| 高校 2年2組 <br>`school-preview-high-school-classroom-2-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/84f7b1b4-089c-4e0d-a61c-84bc4bfec71e) |
| 高校 2年3組 <br>`school-preview-high-school-classroom-2-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/84f7b1b4-089c-4e0d-a61c-84bc4bfec71e) |
| 高校 3階 廊下 <br>`school-preview-high-school-corridor-3f` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/84f7b1b4-089c-4e0d-a61c-84bc4bfec71e) |
| 高校 3年1組 <br>`school-preview-high-school-classroom-3-1` | 左壁側の床6タイル（x=1、y=4〜9）に入れず、同じ場所から退路もない | [#171](https://github.com/kame447/gmo-security-life-game/pull/171) で本棚を (1, 3) → (1, 2) に移す | [PC・スマホ](https://github.com/user-attachments/assets/84f7b1b4-089c-4e0d-a61c-84bc4bfec71e) |
| 高校 3年2組 <br>`school-preview-high-school-classroom-3-2` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/84f7b1b4-089c-4e0d-a61c-84bc4bfec71e) |
| 高校 3年3組 <br>`school-preview-high-school-classroom-3-3` | なし | — | [PC・スマホ](https://github.com/user-attachments/assets/84f7b1b4-089c-4e0d-a61c-84bc4bfec71e) |

## 校舎の修正を取り込む際の確認

通常版4室とプレビュー3室では、左壁と机・着席NPCの列の間を本棚と後方の棚が塞いでいる。各室の本棚を (1, 2) へ移したデータで再検査し、全7室の各6タイルに入口から到達し、そこから出口へ戻れることを確認した。

このPRのテストでは、#171 の取り込みまで、その7室の6タイルだけを一時的に許容する。取り込み後に例外を外し、到達性のテストを再実行する。各調査対象とNPCへの到達性は、現行の回帰テストでも検査する。
