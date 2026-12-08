# #377 スマホ幅のトーストの重なり

- 原因（実測、390x844）: `#toast` は `top:52px` 固定。メニュー（45〜74）、左上の案内 `#story-hud`（80〜127）、ミニマップ（80〜168）と重なっていた。
- 修正: スマホ幅（max-width:640px）では `hud.ts` が、上部の `#hud` `#menu` `#story-hud` `#minimap-button` の一番下の 6px 下に `#toast` の top を置く。PC 幅は従来の CSS（top:52px）のまま。`pointer-events:none` は維持。
- 確認: `node scripts/e2e-toast-layout.mjs`（修正前は失敗、修正後は成功）。
- 画像: `before/` が修正前、直下が修正後（`mobile-toast.png` = 390x844、`desktop-toast.png` = 1280x800）。
