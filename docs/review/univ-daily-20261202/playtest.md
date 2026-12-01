# 高校卒業後区間の試遊

PR #130 の年代単体の確認。通常進行への登録は #133 が担当する。

## 起動と操作

`game/` で `npm ci` を実行したうえで、`node scripts/e2e-story-univ-slice.mjs` を実行する。Vite のローカルサーバーと Chromium が立ち上がる。レビューセーブを使い、現在の場所と段階を用意する。会話、受け渡し、検索、アドレスの開閉、選択は本番と同じ画面とモデルを操作する。既存セーブと外部接続は使わない。画面を保存せず再検証するときは `SLG_UNIV_NO_SHOTS=1` を付ける。

## 所要時間と導線

PC 1280×800 とスマホ 390×844 で試走した。計測は表示後の脚本入力で、読む時間と移動は含まない。

| 体験 | PC | スマホ |
| --- | ---: | ---: |
| 合同説明会から企業比較、相談、応募まで | 5〜8秒 | 8〜12秒 |
| カードメールの照合から安全な判断まで | 3〜4秒 | 5〜7秒 |
| 母との住居の相談 | 2〜5秒 | 2〜5秒 |
| 共用 PC の二つのログアウト | 1〜2秒 | 2〜3秒 |
| 喫茶店での接客と Wi-Fi の比較 | 4〜5秒 | 5〜7秒 |

応募の入口は、ノートや相談の操作と混ざらないよう、交流室の「応募受付」に置いた。画面上で内訳を見て準備に戻れる。カード確認は受信トレイから Web に切り替え、端末を閉じると判断に戻る。喫茶店は接客と Wi-Fi が同じ店で成立する。どの場面も同じ町への往復、秒数待ち、反復作業を要求しない。

共通 UI の修正（#128 の `b976488`）を取り込んで撮り直した。390×844 の応募画面では最初の候補名まで読め、応募や住居の選択を閉じるとミニマップが戻る。シナリオから確認する順番は、[各イベント文書](../../features/university-experiences.md)に記した。

## 画面

| 体験 | PC | スマホ |
| --- | --- | --- |
| 就活の企業比較 | [検索結果](../univ-job-hunt-20261202/pc-company-comparison.png) | [検索結果](../univ-job-hunt-20261202/phone-company-comparison.png) |
| 応募前の内訳 | [内訳](../univ-job-hunt-20261202/pc-application-breakdown.png) | [内訳](../univ-job-hunt-20261202/phone-application-breakdown.png) |
| カードメールと公式案内 | [差出人と行き先](../univ-phishing-20261202/pc-sender-and-target.png) ・ [公式案内](../univ-phishing-20261202/pc-official-guide.png) | [差出人と行き先](../univ-phishing-20261202/phone-sender-and-target.png) ・ [公式案内](../univ-phishing-20261202/phone-official-guide.png) |
| 一人暮らし | [所持金と費用](../univ-living-20261202/pc-budget.png) | [所持金と費用](../univ-living-20261202/phone-budget.png) |
| 共用 PC | [ログアウト](../univ-shared-pc-20261202/pc-logout.png) | [ログアウト](../univ-shared-pc-20261202/phone-logout.png) |
| 喫茶店の接客 | [注文を受ける](../univ-part-time-20261202/pc-customer-order.png) | [注文を受ける](../univ-part-time-20261202/phone-customer-order.png) |
| 無料 Wi-Fi | [URL 全文](../univ-free-wifi-20261202/pc-full-address.png) | [URL 全文](../univ-free-wifi-20261202/phone-full-address.png) |

## 検証

- `npm run typecheck` と `npm run build` が成功。
- 大学、登録、メール、保存互換の Vitest は基盤と合わせて59件成功。監査修正前の全 Vitest は1,511件と期待失敗1件。
- 大学のブラウザ試走は17経路、既存メールは5項目、序章から再開は9項目、振り返りは24項目成功。
- 職場の共用PCで SNS だけをログアウトするとメールのみが残り、不正投稿の後日談を飛ばす。メールだけをログアウトした場合は SNS の後日談へ進む。就職・専門学校の一人暮らしでは、隣町へ移って各進路の振り返りが出ることも確認した。
- 同じ試行を保存から復元した後の判定、不採用から準備して再応募、地域の合同募集、旧選択の評価を確認した。
- Node のエディター CLI は34件成功。既存の `rollback-unlink` と `recovery-both` はこの環境で失敗し、基準 `ba1aee9` の別ディレクトリでも同じ失敗を再現した。
- 通常進行を序章から通した大学編3進路と、新しい場面を追加した直後の旧セーブ再開は、#133 の登録後に確認する。
