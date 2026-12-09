# 修学旅行アルバムの提出後検証（2026-12-09）

検証対象: PR #451 の実装 HEAD `d0d7b4a717adee4d7381b90c8f559f02b22ba7c6`。独立 worktree、localhost の Vite と Chromium。実装差分は変更していない。最新 main `d651d133` との統合前の検証である。

- 型検査、hs-trip-album / story-hs-slice の単体試験 41 件成功。
- PC 1280×800 のクリックで削除依頼、スマホ相当 390×844 のタップで友達限定・放置をそれぞれ確認。6枚表示、閲覧前に削除選択肢がないこと、閲覧後の返信、選択の保存と再読込後のアルバム状態を検査。削除は5枚、友達限定は6枚・友達だけ、放置は6枚・全員。
- 初回 PC 試験では再開直後に会話等を消化せずスマホを開こうとしてタイムアウト。通常の会話・ガイド操作を経由する再試験で3経路成功。
- 各経路は既存のローカルレビュー用セーブを修学旅行写真ステップに移した部分試験。PicDays はゲスト閲覧。通常の登録済みアカウントでの通し進行、学校での通信不足代替経路、大学以降の分岐、実機は未検証。
- 実画面では最初の4枚が表示領域に入り、残りは下方にある。現実装はフィード描画時点で閲覧フラグが立つため、最後までスクロールせずに返信候補が出る点は受入時に要確認。
- #336 と director.ts の編集範囲が重複するため、実装編集・最新 main 統合・マージは保留。

## 実画面

| 経路 | 返信前 | アルバム | 返信候補 | 送信後 | 再開後 |
|---|---|---|---|---|---|
| PC 削除 | [画面](desktop-ask-before.png) | [画面](desktop-ask-album.png) | [画面](desktop-ask-options.png) | [画面](desktop-ask-reply.png) | [画面](desktop-ask-after-reload.png) |
| スマホ 友達限定 | [画面](mobile-limit-before.png) | [画面](mobile-limit-album.png) | [画面](mobile-limit-options.png) | [画面](mobile-limit-reply.png) | [画面](mobile-limit-after-reload.png) |
| スマホ 放置 | [画面](mobile-leave-before.png) | [画面](mobile-leave-album.png) | [画面](mobile-leave-options.png) | [画面](mobile-leave-reply.png) | [画面](mobile-leave-after-reload.png) |
