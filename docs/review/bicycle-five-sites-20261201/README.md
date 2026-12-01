# 自転車通販イベント：実画面レビュー（2026-12-01）

## 試遊方法

`cd game && npm ci && npm run dev` の後、表示されたローカルURLの `/?skipOpening=1&review=1&bicycleReview=1` を開く。母親との会話から通常の操作で検索・比較・注文を試せる。すべて架空の情報で、外部送信・決済・通常セーブの変更はない。

## 実画面

PC幅1280×800とスマホ幅390×844のChromiumを操作して撮影した31場面×2。端末画面をトリミングしており、URL省略確認のみ320×568。生成画像・合成画像は使用していない。

| 場面 | PC表示 | スマホ表示 |
| --- | --- | --- |
| 母親との対面会話 | [画像](desktop-mother-advice.png) | [画像](phone-mother-advice.png) |
| 検索結果（上部） | [画像](desktop-five-search-results.png) | [画像](phone-five-search-results.png) |
| 検索結果（下部） | [画像](desktop-five-search-results-bottom.png) | [画像](phone-five-search-results-bottom.png) |
| 4店舗の価格比較（上部） | [画像](desktop-price-comparison.png) | [画像](phone-price-comparison.png) |
| 価格比較（下部） | [画像](desktop-price-comparison-bottom.png) | [画像](phone-price-comparison-bottom.png) |
| 評価順への並べ替え | [画像](desktop-rating-comparison.png) | [画像](phone-rating-comparison.png) |
| 40件の評価分布 | [画像](desktop-mixed-rating.png) | [画像](phone-mixed-rating.png) |
| 低評価の口コミ | [画像](desktop-low-rating-details.png) | [画像](phone-low-rating-details.png) |
| はやてサイクルの店名検索 | [画像](desktop-hayate-name-search.png) | [画像](phone-hayate-name-search.png) |
| 偽サイトへの注意口コミ | [画像](desktop-hayate-warning-review.png) | [画像](phone-hayate-warning-review.png) |
| 商店街の登録URL | [画像](desktop-directory-registration.png) | [画像](phone-directory-registration.png) |
| CYCLE SELECTの口コミ | [画像](desktop-obvious-low-rating.png) | [画像](phone-obvious-low-rating.png) |
| 狭い画面のURL省略 | [画像](desktop-narrow-address.png) | [画像](phone-narrow-address.png) |
| URL全文表示 | [画像](desktop-full-address.png) | [画像](phone-full-address.png) |
| 口コミ末尾・固定URL欄 | [画像](desktop-review-bottom.png) | [画像](phone-review-bottom.png) |
| 正規店の法人名義 | [画像](desktop-hayate-transfer-guide.png) | [画像](phone-hayate-transfer-guide.png) |
| CYCLE SELECTの振込先 | [画像](desktop-transfer-guide.png) | [画像](phone-transfer-guide.png) |
| 正規店の振込注文画面 | [画像](desktop-hayate-transfer-checkout.png) | [画像](phone-hayate-transfer-checkout.png) |
| CYCLE SELECTの振込注文画面 | [画像](desktop-transfer-checkout.png) | [画像](phone-transfer-checkout.png) |
| なりすましの注文条件 | [画像](desktop-checkout-difference.png) | [画像](phone-checkout-difference.png) |
| まいにちサイクルの返品・保証条件 | [画像](desktop-return-conditions.png) | [画像](phone-return-conditions.png) |
| はやてサイクル（正規）の商品 | [画像](desktop-product-site-a.png) | [画像](phone-product-site-a.png) |
| はやてサイクル（正規）の会社案内 | [画像](desktop-company-site-a.png) | [画像](phone-company-site-a.png) |
| まちかどバイクの商品 | [画像](desktop-product-site-b.png) | [画像](phone-product-site-b.png) |
| まちかどバイクの会社案内 | [画像](desktop-company-site-b.png) | [画像](phone-company-site-b.png) |
| CYCLE SELECTの商品 | [画像](desktop-product-site-c.png) | [画像](phone-product-site-c.png) |
| CYCLE SELECTの会社案内 | [画像](desktop-company-site-c.png) | [画像](phone-company-site-c.png) |
| はやてサイクル（なりすまし）の商品 | [画像](desktop-product-site-i.png) | [画像](phone-product-site-i.png) |
| はやてサイクル（なりすまし）の会社案内 | [画像](desktop-company-site-i.png) | [画像](phone-company-site-i.png) |
| まいにちサイクルの商品 | [画像](desktop-product-site-j.png) | [画像](phone-product-site-j.png) |
| まいにちサイクルの会社案内 | [画像](desktop-company-site-j.png) | [画像](phone-company-site-j.png) |

## 検証

型検査・ビルド成功。Vitest 97件、ブラウザ20項目成功。実機スマホ・全CIは未確認。詳細は [results.json](results.json)。
