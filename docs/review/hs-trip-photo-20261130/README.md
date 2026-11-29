# 修学旅行の写真を見て判断する簡易SNS画面（試作）

PR #115。設計と未決定事項は [docs/features/event-evidence.md](../../features/event-evidence.md)。

## 確認方法
`gh pr checkout 115 && cd game && npm ci && npm run dev` の後、次を開く（Zキーで会話を進めると選択肢の上にSNS画面が出る）。
- `/?skipOpening=1&localReview=event-hs-trip-photo`（修学旅行の写真）
- `/?skipOpening=1&localReview=event-hs-photo`（文化祭の写真：名札・校門の看板）
- `/?skipOpening=1&localReview=event-hs-sns-profile`（プロフィールとQR・見た目だけ）
- 入口: `/review.html` の「セキュリティイベントの選択肢を確認」から各イベントの「導入から見る」。

撮影: `cd game && npx vite --port 5315 --strictPort --host 127.0.0.1` を起動して `node scripts/capture-hs-trip-photo.mjs`。外部リクエストが出たら失敗する。

## 画面（PC 1280x800 / スマホ縦 390x844）
- pc-trip-photo.png / phone-trip-photo.png
- pc-festival-photo.png / phone-festival-photo.png
- pc-sns-profile.png / phone-sns-profile.png

## 確認結果
- 6枚とも、写真・番号つき手がかり枠・公開範囲・代替テキストが選択肢の上に表示され、選択肢は従来どおり選べる。
- 撮影中の外部リクエスト・コンソールエラーなし。
- スマホ縦（390x844）: 写真を小さくし、パネルの高さを抑えて、左上の「高校生（2/5）」表示と右上のミニマップに重ならないようにした（PR #115 レビュー対応、`event-evidence.css` の media query のみ）。手がかり一覧が長いイベントはパネル内をスクロールして読む。
