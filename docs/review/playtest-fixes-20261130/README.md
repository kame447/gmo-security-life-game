# 統合版 #117 の実画面の一括確認（PC・スマホ縦）

注：以下は11月30日早朝の旧版の撮影記録。自転車は[新しい対面会話・8店舗・口コミ比較の確認記録](../bicycle-reputation-20261130/README.md)を参照。現在の試遊版は新仕様。

対象: poc/playtest-fixes-review-20261130 の HEAD 3eac7a2（#113 の移植・#115・#119・story-usability 期待値修正）。Vite ポート 5331 で撮影（利用者が開く URL は親の統合版 5300 に読み替え）。

再撮影: `cd game && npx vite --port 5331 --strictPort --host 127.0.0.1` を起動し、`SLG_URL=http://127.0.0.1:5331 node ../docs/review/playtest-fixes-20261130/capture.mjs`。試作が増えたら capture.mjs の SCENES に1行足す。

| 画面 | 開く URL | PC 1280x800 | スマホ 390x844 | コンソールエラー（PC/スマホ） | 外部リクエスト（PC/スマホ） |
|---|---|---|---|---|---|
| 一覧 | http://127.0.0.1:5300/review.html | [画面](pc-review-index.png) | [画面](phone-review-index.png) | 0/0 | 0/0 |
| 自転車: 母のチャット→検索「自転車」3件／「ざっし」結果なし | http://127.0.0.1:5300/?review=1&bicycleReview=1 | [1-mother-chat](pc-bicycle-1-mother-chat.png) [2-no-result](pc-bicycle-2-no-result.png) [3-results](pc-bicycle-3-results.png) | [1-mother-chat](phone-bicycle-1-mother-chat.png) [2-no-result](phone-bicycle-2-no-result.png) [3-results](phone-bicycle-3-results.png) | 0/0 | 0/0 |
| 修学旅行の写真（#115） | http://127.0.0.1:5300/?skipOpening=1&localReview=event-hs-trip-photo | [画面](pc-trip-photo.png) | [画面](phone-trip-photo.png) | 0/0 | 0/0 |
| 文化祭の写真（#115） | http://127.0.0.1:5300/?skipOpening=1&localReview=event-hs-photo | [画面](pc-festival-photo.png) | [画面](phone-festival-photo.png) | 0/0 | 0/0 |
| SNSプロフィール（#115） | http://127.0.0.1:5300/?skipOpening=1&localReview=event-hs-sns-profile | [画面](pc-sns-profile.png) | [画面](phone-sns-profile.png) | 0/0 | 0/0 |
| 年代別の外見一覧（#119） | http://127.0.0.1:5300/appearance-review.html | [画面](pc-appearance-review.png) | [画面](phone-appearance-review.png) | 0/0 | 0/0 |
| 中学生の服装（自宅） | http://127.0.0.1:5300/?skipOpening=1&localReview=age-junior-high | [画面](pc-age-junior-high.png) | [画面](phone-age-junior-high.png) | 0/0 | 0/0 |
| 高校生の服装（自宅） | http://127.0.0.1:5300/?skipOpening=1&localReview=age-high-school | [画面](pc-age-high-school.png) | [画面](phone-age-high-school.png) | 0/0 | 0/0 |
| 大学生の服装（自宅） | http://127.0.0.1:5300/?skipOpening=1&localReview=age-university | [画面](pc-age-university.png) | [画面](phone-age-university.png) | 0/0 | 0/0 |
| 社会人の服装（自宅） | http://127.0.0.1:5300/?skipOpening=1&localReview=age-work | [画面](pc-age-work.png) | [画面](phone-age-work.png) | 0/0 | 0/0 |
| 中年・老後の服装（自宅） | http://127.0.0.1:5300/?skipOpening=1&localReview=age-later | [画面](pc-age-later.png) | [画面](phone-age-later.png) | 0/0 | 0/0 |

合計: 22 場面すべて撮影成功。コンソールエラー 0 件、127.0.0.1 以外への外部リクエスト 0 件。

## 補足
- 修学旅行・文化祭・SNSの画面は、会話を Z キーで進め、選択肢の上に証拠（SNS）画面が出た時点で撮影。
- 年代別の `age-*` は各年代の自宅1階の画面。外見の比較は appearance-review.html が見やすい。
- 自転車: 母のチャットに URL・店名はなく、ウェブで「自転車」を検索すると 3 件、「ざっし」は見つかりませんでした。
