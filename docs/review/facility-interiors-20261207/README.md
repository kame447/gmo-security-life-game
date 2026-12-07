# 施設再設計の統合記録（2026-12-08）

対象: [PR #274](https://github.com/kame447/gmo-security-life-game/pull/274)、最終PR head `8b9749c4fe696da95272e908e36851515d7f0963`、mainへの統合コミット `ca8140718e249c6de0519cf1c6b00ae62c68d69f`。この文書はゲーム本体を変更しない。

## 実装の概要

| 対象 | 変更 | 再現・確認先 |
| --- | --- | --- |
| 会社 | 12階構成、エレベーター、食堂、転職後の接続 | [会社の単体検査](../../../game/tests/office-tower.test.ts)、[ブラウザー検査](../../../game/scripts/e2e-office-tower.mjs) |
| 高校・大学 | 教室・特別教室、大学キャンパスとイベントの接続 | [大学キャンパス検査](../../../game/tests/university-campus.test.ts)、[イベント接続検査](../../../game/tests/facility-interiors-events.test.ts) |
| 店舗・駅 | 通路、客・店員の動線、施設と交通の接続 | [店舗](../../../game/tests/facility-interiors-shops.test.ts)、[駅](../../../game/tests/facility-interiors-stations.test.ts) |
| 旧セーブ | 改装後の位置復旧 | [保存互換検査](../../../game/tests/facility-interiors-save.test.ts) |
| 入学初日・階段 | 中高の入学式を通常のマップ上で進行し、階段を一体形状へ修正 | [初日の画像・操作記録](../school-first-day-20261207/README.md) |

## 確認結果と限界

- 最終PR headはビルド、単体3分割・集約、Browser E2E 5分割・集約、docsが成功。Scope Guardはキャンセルされた試行が1件あるが、成功した試行も確認した。[Browser E2E](https://github.com/kame447/gmo-security-life-game/actions/runs/47830848181)、[PRのチェック一覧](https://github.com/kame447/gmo-security-life-game/pull/274/checks)。
- 入学初日のPC・スマホ相当×中高4ケースの操作確認および保存復旧は、上記の初日レビューに記録されている。
- [以前の通しプレイ記録](../isometric-detail-polish-20261207/full-life-final/report.json)はソース `2926097dbeb337fbde0a93088da21a1f664c3617` のもので、#274最終headの通しプレイとしては扱わない。
- #274の説明には施設別操作・画像確認の報告があるが、この資料の作成時点で `030daec` 固定版の独立した通し結果、全施設の個別画像・元の公式図面一覧を回収できていない。確認済みと未回収の証拠を区別する。
- #275の資料範囲のうち、既存記録への索引と最終CIの記録を確定する。追加の通しプレイや全施設の画像再収集はこの文書で実行済みとは主張しない。

関連: #237、#274、#275、#280、#286。
