# 自転車通販・口コミ検索・価格比較（2026-11-30）

注：このページは8サイト版の履歴です。現在は[5サイト版の試遊記録](../bicycle-five-sites-20261130/README.md)を参照してください。

[Macの試遊ページ](http://127.0.0.1:5300/?skipOpening=1&review=1&bicycleReview=1)を開くと、母親に報告する直前の自宅から始まる。Zキー（タッチ操作では決定）で母に話し、スマホのWebで「自転車」を検索する。関連検索の「自転車 価格比較」で比較サイトへ移れる。店名でも検索できる。通常のセーブデータと分離された試遊版であり、本編へは未マージ。

## 画面
| 場面 | PC | スマホ |
|---|---|---|
| 母との会話 | [画像](desktop-mother-advice.png) | [画像](phone-mother-advice.png) |
| 8店舗の検索 | [画像](desktop-eight-results.png) | [画像](phone-eight-results.png) |
| 価格比較 | [画像](desktop-price-comparison.png) | [画像](phone-price-comparison.png) |
| 評価で並び替え | [画像](desktop-rating-comparison.png) | [画像](phone-rating-comparison.png) |
| 店名検索 | [画像](desktop-shop-name-search.png) | [画像](phone-shop-name-search.png) |
| 高評価が目立つ店 | [画像](desktop-high-rating-first.png) | [画像](phone-high-rating-first.png) |
| 低評価に絞る | [画像](desktop-low-rating-evidence.png) | [画像](phone-low-rating-evidence.png) |
| 評判が悪い店 | [画像](desktop-obvious-low-rating.png) | [画像](phone-obvious-low-rating.png) |

## 検証
型検査成功、関連ユニットテスト94件成功、PC・スマホ表示の実ブラウザ22項目成功（各端末8店舗、比較一覧と絞り込み、正常な新規店舗の注文、評価が高く見える未配送店舗の選択と母への相談）。通常セーブを保持し、外部への通信0件。実際のスマホ端末・全編通しプレイ・全CIは未確認。最初の型検査の未使用import、ブラウザ試験の戻る回数の誤りは修正して再検証済み。

8店舗中2店舗が未配送となる試作。星評価は架空の投稿から実際に集計し、平均1.5の店と平均4.4の店を設けた。正常な店にも低評価を含め、星の数だけを正解判定に使わせない。未配送時の買い直し費用で不足する分は母が補う仮設定。元の3店舗の選択肢IDと価格、予算20,000円は維持。追加した店舗の価格・内容は試遊で調整できる。
