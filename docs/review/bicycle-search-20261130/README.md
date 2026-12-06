# 自転車通販: 母は検索を勧める（PR #93 統合版への移植・試作）

PR #113（feat/bicycle-search-flow-20261130）の変更を #93 の HEAD 14e2ca1 に合わせて移植したもの。仕様と手順は PR #113 の docs/review/bicycle-search-20261130/README.md を参照。

検証（Vite ポート 5321）: `node scripts/e2e-story.mjs` 9/9、`e2e-local-commerce.mjs` 15、`e2e-storefront-review.mjs` 18 成功。画面は本ディレクトリと story/。
