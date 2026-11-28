# 自転車通販とメールの画面レビュー

対象は Draft PR #98。ストーリーのお使いを済ませて母親に報告すると、メッセージに通販3店の URL が届く。商品画像・仕様、会社案内、お届けや支払い、返品条件を見比べられる。予算内の注文を確定し、スマホを閉じて到着の会話を進めると自転車に乗れるようになる。サイトの内容と SEC-002 の安全判定・得点は検討中。

開発サーバーの `/?review=1&bicycleReview=1` で、報告後の母親との会話から試せる。この URL はゲームの通常セーブを読み書きしない。メールはリンクの表示文言を押すと実際のアドレスが出る。「Webで開く」で図書館などの架空ページに移り、ページをたどってから戻ると元のメールに戻る。

## ブラウザで確認する

`game/` で開発サーバーを起動する。

```sh
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

別のターミナルを開き、同じく `game/` から実行する。

```sh
SLG_URL=http://127.0.0.1:5173 SLG_SHOTS=../docs/review/web-commerce node scripts/e2e-web-commerce.mjs
```

PC とスマホ縦画面で、候補の比較、予算超過、会社案内や配送条件の確認、注文取消と確定、入手、図書館メールへの復帰を操作する。端末ごとに Playwright の一時コンテキストを作り、通常セーブキーへのアクセスとゲームのオリジン以外への通信を検査する。`SLG_SHOTS` を指定すると各画面を PNG に保存する。

## 画面と確認結果

親の環境で実ブラウザの10項目が通過した。PC は1280×800、スマホは390×844で撮影した。撮影後、Web のボタン生成を共通化し、E2E に `pagehide` 後のセーブアクセス検査を加えた。最終版のブラウザ再実行は残っている。

- 候補3件の会話と商品ページ。[PCの会話](desktop-bicycle-results.png)、[PCの商品ページ](desktop-bicycle-product.png)、[スマホの商品ページ](mobile-bicycle-product.png)
- 販売者情報と注文前後。[PCの会社案内](desktop-bicycle-company.png)、[スマホの注文確認](mobile-bicycle-confirm.png)、[スマホの注文完了](mobile-bicycle-ordered.png)
- メールの実際のリンク先と開いたページ。[スマホのメール](mobile-mail-destination.png)、[スマホの図書館ページ](mobile-mail-web.png)
