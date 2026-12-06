# 5サイト版の試遊・検証（2026-11-30）

[試遊用URL](http://127.0.0.1:5300/?skipOpening=1&review=1&bicycleReview=1)
母親の前から開始。会話を進めてスマホのWebで「自転車」を検索する。「自転車 価格比較」で5サイトの価格・評価・口コミ件数・販売条件を比較できる。通常セーブとは分離。

| 場面 | PC | スマホ表示 |
|---|---|---|
| 母の会話 | [画面](desktop-mother-advice.png) | [画面](phone-mother-advice.png) |
| 検索結果 | [画面](desktop-five-search-results.png) | [画面](phone-five-search-results.png) |
| 価格比較 | [画面](desktop-price-comparison.png) | [画面](phone-price-comparison.png) |
| 40件の口コミ | [画面](desktop-mixed-rating.png) | [画面](phone-mixed-rating.png) |
| 低評価の内容 | [画面](desktop-low-rating-details.png) | [画面](phone-low-rating-details.png) |
| 店名での検索 | [画面](desktop-hayate-name-search.png) | [画面](phone-hayate-name-search.png) |
| 商店街の登録情報 | [画面](desktop-directory-registration.png) | [画面](phone-directory-registration.png) |
| 正規サイトの商品 | [画面](desktop-product-site-a.png) | [画面](phone-product-site-a.png) |
| 同名の別サイト | [画面](desktop-product-site-i.png) | [画面](phone-product-site-i.png) |
| 返品・保証条件 | [画面](desktop-return-conditions.png) | [画面](phone-return-conditions.png) |
| 注文時の支払い条件 | [画面](desktop-checkout-difference.png) | [画面](phone-checkout-difference.png) |

開発用の分類：予算内の正常サイト1、予算超過の正常サイト1、未配送・商品相違・なりすましの3サイト。正規店の口コミは正規URLに結びつける。正常店にも割引や低評価を含む。高評価の多い店の口コミ40件は星5/4/3/2/1が24/10/3/1/2件で平均4.325。実際の支払い・個人情報入力・外部接続は一切ない。購入後の被害と家族の支援はゲーム内の仮設定。旧8サイト版の選択肢は評価用に残し、新規注文できない。

型検査・ビルド成功。関連91件、最後の表示変更に関する9件の再試験成功（重複あり）。PC・スマホ表示で実ブラウザ20項目成功、通常店のセールの追加表示も2端末幅で確認。外部通信と通常セーブ変更なし。全CIと実機スマホは未確認。main未マージ。
