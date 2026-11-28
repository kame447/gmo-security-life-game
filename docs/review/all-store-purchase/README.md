# 全7店舗の購入画面・確認用資料

利用者がローカル版で確認した7店舗の品ぞろえと購入操作を、既存の店内・店員・買い物UIを使って再実装せず統合するPRです。価格と品ぞろえは暫定値であり、幸福度やセキュリティイベントの得点は変更していません。

## 操作

gameディレクトリで npm run dev を実行し、表示されたURLに次のクエリを付けて開きます。

- コンビニ: ?review=1&shopReview=1
- 八百屋: ?review=1&shopReview=greengrocer
- 本屋: ?review=1&shopReview=bookstore
- 駄菓子屋: ?review=1&shopReview=candy
- パン屋: ?review=1&shopReview=bakery
- カフェ: ?review=1&shopReview=cafe
- 薬局: ?review=1&shopReview=pharmacy

各店の実際の店員に向き合う位置から買い物画面を開くレビュー専用fixtureです。通常の保存データを読み書きしません。通常プレイでは店に入って店員に話しかけて購入できます。

## スクリーンショット

以下はPlaywright Chromiumの実ゲーム画面をPC1280×800・スマホ縦390×844で撮影した画像です。

| 店舗 | PC | スマホ縦 |
| --- | --- | --- |
| コンビニ | ![](desktop-konbini.png) | ![](portrait-konbini.png) |
| 八百屋 | ![](desktop-greengrocer.png) | ![](portrait-greengrocer.png) |
| 本屋 | ![](desktop-bookstore.png) | ![](portrait-bookstore.png) |
| 駄菓子屋 | ![](desktop-candy.png) | ![](portrait-candy.png) |
| パン屋 | ![](desktop-bakery.png) | ![](portrait-bakery.png) |
| カフェ | ![](desktop-cafe.png) | ![](portrait-cafe.png) |
| 薬局 | ![](desktop-pharmacy.png) | ![](portrait-pharmacy.png) |

## 検証

- 全7店舗の全18販売枠: アイテム定義・価格・店員ロール・実決済の一致
- 残高不足、所持上限、二重確定を拒否し、残高と所持品を壊さない
- 既存セーブで購入後の所持金・所持品が復帰する
- PCとスマホ縦で計16件のBrowser E2E成功、外部リクエスト0、レビューセーブ隔離
- 店員のroleを確認するエディタテストの旧固定値を更新、店舗外の店員風NPCは引き続き購入扱いしない

手元では game/scripts/e2e-all-stores-commerce.mjs を SLG_URL に開発サーバーを指定して実行できます。必要な画像の保存先は SLG_SHOTS で指定します。
