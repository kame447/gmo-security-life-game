# 看板の読みやすさ — 2026-12-07

## 確認した見え方

建物名・校内札の文字の縦横が潰れず、文字の並びは壁面の傾きに沿うことを確認した。スマートフォンでは屋外の画角を近づけ、店名と高校名を読める大きさにしつつ、プレイヤーと対象の入口が同じ画面内に入ることを確認した。

| 場面 | 変更前 | 変更後 |
| --- | --- | --- |
| PC・コンビニ | [画像](before-pc-dpr1-shop.png) | [画像](after-pc-dpr1-shop.png) |
| PC・高校外観 | [画像](before-pc-dpr1-high-school.png) | [画像](after-pc-dpr1-high-school.png) |
| PC・職員室札 | [画像](before-pc-dpr1-staff.png) | [画像](after-pc-dpr1-staff.png) |
| PC・中学校の門柱 | [画像](before-pc-dpr1-gate.png) | [画像](after-pc-dpr1-gate.png) |
| PC・駅の乗降札 | [画像](before-pc-dpr1-station.png) | [画像](after-pc-dpr1-station.png) |
| スマートフォン DPR 2・コンビニ | [画像](before-mobile-dpr2-shop.png) | [画像](after-mobile-dpr2-shop.png) |
| スマートフォン DPR 2・高校外観 | [画像](before-mobile-dpr2-high-school.png) | [画像](after-mobile-dpr2-high-school.png) |
| スマートフォン DPR 2・職員室札 | [画像](before-mobile-dpr2-staff.png) | [画像](after-mobile-dpr2-staff.png) |

スマートフォンの変更後画像は DPR 1 / 2 / 3 で取得した。PNG はデバイス画素数なので、DPR 2 / 3 の画像を原寸表示すると実機の CSS 表示より大きく見える。比較時は各画像を幅 390 CSS px に揃える。

| DPR | コンビニ | 高校外観 | 職員室札 |
| --- | --- | --- | --- |
| 1 | [画像](after-mobile-dpr1-shop.png) | [画像](after-mobile-dpr1-high-school.png) | [画像](after-mobile-dpr1-staff.png) |
| 2 | [画像](after-mobile-dpr2-shop.png) | [画像](after-mobile-dpr2-high-school.png) | [画像](after-mobile-dpr2-staff.png) |
| 3 | [画像](after-mobile-dpr3-shop.png) | [画像](after-mobile-dpr3-high-school.png) | [画像](after-mobile-dpr3-staff.png) |

追加確認として [高校 1 階の男子トイレ札と連絡通路案内](after-pc-dpr1-high-school-staff.png)、[体育館の入学式札](after-pc-dpr1-gym.png) を取得した。

## 取得条件

- 実アプリの Vite 開発サーバーと Chromium を起動し、レビュー用探索モードで撮影した。
- PC は 1280 × 800 CSS px、DPR 1。スマートフォンは 390 × 844 CSS px、タッチ操作あり、DPR 1 / 2 / 3。
- 各場面でプレイヤーを同じ座標へ配置し、アプリの `PlayfieldViewport` が決めたサイズと `Renderer` の通常カメラを使う。各画像は `#view` Canvas を PNG 化したもので、HTML の HUD や操作ボタンは含まない。
- Playwright のページ全体スクリーンショットが動作中の Canvas でタイムアウトしたため、実際の `Renderer.draw` を `instant: true` で描画した直後の Canvas を保存する方法を使った。文字の別画像への置換、拡大加工、合成は行っていない。
- 変更前は文字修正を含まない同一ベースの作業ブランチで取得した。屋外装飾は有効化していないため、この比較の対象は文字と画角。
- 詳しい座標、描画倍率、描画領域は [captures.json](captures.json) に記録した。
- この記録は見え方の確認。登校イベント全体の操作検証は別の統合レビューで扱う。

## 自動検査

対象は看板字形、共通文字投影、校内札、駅の乗降札、画角、建物と室内描画、学校マップ、編集画面、街の既存回帰テスト。PC・横画面・マウス・校内・列車表示の画角を保つ条件も検査した。

最終結果は 13 テストファイル・104 テスト成功。TypeScript と `git diff --check` も成功した。

```sh
cd game
npx vitest run tests/sign-font.test.ts tests/projected-sign-text.test.ts tests/isometric-school-labels.test.ts tests/boarding-sign.test.ts tests/playfield-viewport.test.ts tests/isometric-props.test.ts tests/isometric-buildings.test.ts tests/isometric-interior.test.ts tests/school-campus.test.ts tests/school-signs.test.ts tests/f5-facade.test.ts tests/building-designs.test.ts tests/town-design.test.ts --maxWorkers=1
npx tsc --noEmit
```
