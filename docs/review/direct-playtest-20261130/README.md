# 11月30日・直接試遊用の統合版

本編にマージしない試作。Mac上の http://127.0.0.1:5300/review.html#latest から個別レビューを開く。各場面は独立した保存スロットを使用する。通常の保存は上書きしない。

14:07 JST に 00ff273 の実装（所持金、家の手伝い、OS更新、修学旅行写真）をPC・スマホ縦で12場面検証。14:12 JST に 187fb73 で両駅の看板を追加検証（4場面）。関連の型検査と104件・102件のテスト群に成功（重複するテストを含む）。ブラウザ検証は選択・金額変化と表示の確認で、全編通しプレイや全CIの完了ではない。

| 場面 | ローカルURL | PC | スマホ |
|---|---|---|---|
| 誕生日の贈り物 | /?skipOpening=1&localReview=event-jh-gift | [画像](desktop-gift.png) | [画像](phone-gift.png) |
| 参考書 | /?skipOpening=1&localReview=event-hs-study | [画像](desktop-study.png) | [画像](phone-study.png) |
| 一人暮らし | /?skipOpening=1&localReview=event-univ-living | [画像](desktop-living.png) | [画像](phone-living.png) |
| 家の手伝い | /?skipOpening=1&localReview=event-optional-hs-chores | [画像](desktop-income.png) | [画像](phone-income.png) |
| スマホの更新 | /?skipOpening=1&localReview=event-jh-os-update | [画像](desktop-update.png) | [画像](phone-update.png) |
| 修学旅行 | /?skipOpening=1&localReview=event-hs-trip-photo | [画像](desktop-photo.png) | [画像](phone-photo.png) |
| 本町の駅 | /?skipOpening=1&localReview=station-sign-main | [画像](desktop-station-sign-main.png) | [画像](phone-station-sign-main.png) |
| 隣町の駅 | /?skipOpening=1&localReview=station-sign-neighbor | [画像](desktop-station-sign-neighbor.png) | [画像](phone-station-sign-neighbor.png) |

未完了：#116 入試の前後、#120 結婚後の生活拠点、#121 帰宅・就寝の負担、#119/#124 外見の重複整理、引っ越し費用の負担者・不足額の扱い。#108/#109 等との重複は個別PRの統合時に確認する。実際の時間進行や既存セーブの形式・採点・配点を変更しない。家の手伝いの3,000円は仮額。
