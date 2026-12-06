# 年代別の服装・家族の見た目（試作・暫定）

PR #119。ストーリー段階に応じて、主人公の服と おかあさんの髪の白さが変わる試作です。

## 確認方法
`cd game && npm ci && npm run dev` の後、次を開く（ポートは dev の表示に従う。撮影時は 5317）。

- 並べて比較: `/appearance-review.html`（`?hairStyle=bob&hairColor=black&silhouette=type-b&outfit=overalls&outfitColor=green` で選んだ外見のまま比較）
- ゲーム内（自宅1階・おかあさんの隣）: `/?skipOpening=1&localReview=age-junior-high` / `age-high-school` / `age-university` / `age-work` / `age-later`
- 入口: `/review.html` の「年代別の服装と家族の見た目」

## 内容
| 段階 | 主人公 | おかあさん |
|---|---|---|
| 中学生 | 紺ブレザー・赤ネクタイ・グレーのズボン | 元の髪 |
| 高校生 | 墨色ブレザー・青緑ネクタイ・明るいグレーのズボン | 元の髪 |
| 大学生 | 利用者が選んだ服 | 白髪少し |
| 社会人 | スーツ（濃紺・えんじネクタイ） | 白髪半分ほど |
| 中年・老後 | 利用者が選んだ服 | ほぼ白髪 |

髪型・髪色・かたちは利用者の選択のまま。保存形式は変更なし（段階の服は描画時だけ重ね、保存される外見は元のまま）。

## 画像
`pc-compare-default.png` `pc-compare-custom.png` `phone-compare-*.png`（並べた比較）、`{pc,phone}-game-<段階>.png`（ゲーム内）。撮影: `node scripts/capture-age-appearance.mjs`（Vite を 5317 で起動後）。

## 検証
typecheck OK / build OK / `tests/age-appearance.test.ts` ほか関連 OK。`npm test` 全体は 76 件失敗だったが、タイムアウト（並列負荷）によるもので単独再実行では通過。ただし `story-usability.test.ts` 1 件は変更前の HEAD でも失敗（既存）。
