# 0010: headless ブラウザ E2E を CI で実行する

記録日：2026-11-13

状態：CI で運用中。実行時間・ランナー上の安定性・ジョブ上限は継続検証します。

## 背景

探索画面の操作や描画は DOM 非依存の単体テストだけでは確認できません。これまで Playwright の Chromium による機能 E2E は、ブラウザを起動できる環境の担当者が別途実行していました。機能ごとの E2E スクリプトも順次追加されるため、プルリクエストで継続的に実行できる入口を用意します。

## 採用した構成

- `.github/workflows/e2e.yml` を既存 CI と独立させ、`game/**` またはこの workflow の変更を含むプルリクエストと main への push で実行します。
- Ubuntu ランナーに Node.js 24 と npm の依存、Playwright Chromium およびシステム依存を用意します。ソースモジュールを参照するシナリオのため、Vite の開発サーバーを localhost の固定ポートで起動します。
- `scripts/e2e.mjs` と存在する `scripts/e2e-*.mjs` を5つの独立したランナーに分配し、各ランナー内は直列実行します。一つでも失敗したら集約チェック `browser-e2e` を失敗とします。自己起動型エディタのサーバーには別のポートを使います。`perf.mjs` は性能計測であり対象に含めません。
- スクリプトごとにログと `SLG_SHOTS` の画像を分け、シナリオ失敗時も `actions/upload-artifact` で保存します。Vite の起動ログも含めます。準備段階で失敗して保存対象がない場合は Actions のジョブログで確認します。待機とジョブには上限を設けます。

## 実行時間の初回計測

2026-11-13 の [PR #32 の成功実行](https://github.com/kame447/gmo-security-life-game/actions/runs/43408362129)（head `944ea6b`、GitHub Actions `ubuntu-latest`）では、`browser-e2e` ジョブ全体が **1分43秒**、Chromium とシステム依存の導入が21秒、ブラウザシナリオ実行のステップが1分12秒でした。対象は main 時点の `scripts/e2e.mjs` だけで、13項目が成功し、ログ・画像の artifact は約444 KBでした。これは1回の観測値であり、ランナーの混雑や追加されるシナリオにより増減します。

初回実行は色付き Vite ログの起動判定が一致せず56秒で失敗し、起動ログの artifact を保存しました。その判定を修正して上記の成功を確認しています。

## 2026-12-04: 実行時間による均等分割

[PRの成功実行（55シナリオ）](https://github.com/kame447/gmo-security-life-game/actions/runs/47143849133) では Browser E2E が17分14秒、最も長いゲームプレイグループが17分05秒でした。ジョブの固定分類では追加シナリオがゲームプレイに集中するため、待ち時間が増大していました。

- `game/scripts/ci/e2e-shards.mjs` は実測時間の大きいシナリオから、積算時間が最小のグループに順次割り当てます。全ファイルを毎回検出し、新規シナリオには60秒の仮の重みを使います。欠落や重複、無効な分割数はエラーにします。
- 同じ55シナリオの実測値で再計算した最大グループ時間は4分割532秒、5分割426秒、6分割393秒。準備時間とランナー待ちを除いた推計です。6分割の追加ランナーによる利得が小さいため、まず5分割を採用します。
- スクリプトの実測秒数と成否を artifact の `timings.tsv` に記録し、実行時間の偏りを今後再評価できるようにします。未計測シナリオや処理内容の変化によって推計と実測は異なります。
- CI / Browser E2E は同一PRの新しいコミットによって不要になった実行を中止します。他PRや main の push は独立したグループとし、中止対象にしません。全シナリオを検証する方針は維持します。
- 差分に応じて検証対象を減らす方式は別途検討します（[#125](https://github.com/kame447/gmo-security-life-game/pull/125)）。今回は未適用です。

## 2026-12-04: 鉄道構造テストを画面別に分割

第1段階の [mainの修正前実行](https://github.com/kame447/gmo-security-life-game/actions/runs/47040071260) と [修正後実行](https://github.com/kame447/gmo-security-life-game/actions/runs/47158193225) はゲーム本体が同一で、実行開始から完了までそれぞれ9分36秒、7分33秒でした。修正後は全34シナリオが成功しました。

- 鉄道構造テスト1本が約390秒を占めていたため、desktop / portrait / landscape の3画面を独立した実行単位に分割します。各画面の検証内容は変更せず、ローカルで引数を付けずに実行すれば従来どおり全画面を検証します。
- 画面の定義はテストと分割プランで共有し、不正な画面指定はエラーとします。CIは全画面を1回ずつ実行し、失敗を集約します。ログと画像は画面別のディレクトリに保存します。
- 第1段階の計測で時間の重みを更新し、5グループの最長推定は326秒（34スクリプト、36実行単位、準備・ランナー待機を除く）となりました。第2段階の実測は別途確認します。

## 2026-12-06: 69実行単位の再計測

[#164](https://github.com/kame447/gmo-security-life-game/issues/164) の基準。main は `2fc4e0a9`、PR E2E は統合修正の `2c0d2257`。下表は Actions API のジョブ・ステップ時間と `timings.tsv` の秒数。経過時間は run 作成から完了、runner 時間は実行されたジョブの合計。キューは各ジョブの作成から開始まで（集約ジョブや plan の依存待ちは別）。API の秒単位への丸めと終端処理により、各ステップの合計とジョブ時間には差が出る。

| CI ジョブ | main キュー / 準備 / 処理 / 合計（秒） | PR キュー / 準備 / 処理 / 合計（秒） |
| --- | --- | --- |
| docs | 2 / 6 / 空白1・リンク1 / 11 | 2 / 7 / 空白0・リンク1 / 10 |
| game | 2 / 9 / プラン検証1・npm ci 2・build 8・test 268 / 289 | 2 / 7 / プラン検証0・npm ci 1・build 6・test 191 / 206 |
| terraform | 2 / 8 / fmt 2・init と validate 11 / 23 | 2 / 10 / fmt 2・init と validate 16 / 31 |
| terraform-lint | 2 / 7 / init 1・lint 1 / 11 | 2 / 10 / init 2・lint 1 / 16 |
| terraform-security | 2 / 7 / HIGH 5・CRITICAL 3 / 18 | 2 / 8 / HIGH 6・CRITICAL 3 / 19 |
| terraform-plan | 実行条件を満たさず | 実行条件を満たさず |

[main CI](https://github.com/kame447/gmo-security-life-game/actions/runs/47618147495) は経過292秒、runner 352秒。[成功したPR CI](https://github.com/kame447/gmo-security-life-game/actions/runs/47618930862) は経過210秒、runner 282秒。この PR CI は開始時の空コミットを検証した。同一 PR の更新で、進行中の [CI](https://github.com/kame447/gmo-security-life-game/actions/runs/47619405609) と [E2E](https://github.com/kame447/gmo-security-life-game/actions/runs/47614392347) が中止されたことも確認した。

| E2E | シャード | キュー | 準備 | npm ci | Chromium・OS依存 | シナリオ実行ステップ | artifact | ジョブ合計 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| main | 1 | 2 | 8 | 2 | 16 | 347 | 1 | 375 |
| main | 2 | 2 | 15 | 2 | 30 | 528 | 3 | 581 |
| main | 3 | 2 | 8 | 1 | 14 | 540 | 1 | 566 |
| main | 4 | 3 | 10 | 2 | 24 | 598 | 3 | 641 |
| main | 5 | 3 | 13 | 1 | 26 | 463 | 2 | 507 |
| PR | 1 | 2 | 13 | 2 | 25 | 345 | 3 | 391 |
| PR | 2 | 2 | 10 | 2 | 20 | 572 | 3 | 610 |
| PR | 3 | 2 | 12 | 2 | 18 | 619 | 2 | 656 |
| PR | 4 | 2 | 10 | 2 | 19 | 588 | 3 | 626 |
| PR | 5 | 2 | 9 | 2 | 20 | 497 | 1 | 532 |

[main E2E](https://github.com/kame447/gmo-security-life-game/actions/runs/47618147492) は経過650秒、runner 2,674秒（集約ジョブはキュー2秒・実行4秒）。[PR E2E](https://github.com/kame447/gmo-security-life-game/actions/runs/47617878992) は経過663秒、runner 2,818秒（集約ジョブはキュー1秒・実行3秒）。両方とも `e2e-bicycle-reputation.mjs` と `e2e-world-editor.mjs` が失敗し、69実行単位すべての結果が出た。CI の game ジョブがビルドと単体テストを担当している。E2E はソースモジュールを直接読み込むシナリオと、Vite の開発サーバーで保存後を検証するシナリオを含む。

既存の5分割におけるシナリオの積算は main が 346 / 527 / 539 / 597 / 462 秒、PR が 344 / 570 / 617 / 586 / 496 秒。今回の重みで配分し直すと、同じ時間データを使った積算は main が 482 / 500 / 493 / 497 / 499 秒、PR が 513 / 521 / 529 / 529 / 521 秒。独立した旧PRの [全件実行](https://github.com/kame447/gmo-security-life-game/actions/runs/47614667838) では推計最長が522秒から526秒に増えた。負荷の偏りは実行ごとに再評価する。新規シナリオには60秒を割り当てる。

Chromium は Playwright の既定ヘッドレス実行に必要なヘッドレスシェルと FFmpeg を導入する。Linux のシステム依存は引き続き導入する。従来のステップではフル版 Chromium の取得と展開も行い、main のシャード4ではこのアーカイブに197.8 MiB と約4秒を使っていた。

### 差分選択の観測

利用できた [直近8件のプレビュー](https://github.com/kame447/gmo-security-life-game/actions/workflows/e2e-selection-shadow.yml) はすべて全件を選択し、7件で同一 SHA の E2E を確認できた。そのうち4件は全件を完走して既存の失敗を報告し、3件は同じ PR の更新で中止された。選択範囲を絞った実運用のデータが得られるまで、shadow で観測を続ける。

<details>
<summary>基準に使った全シナリオの実測秒数</summary>

| 実行単位（scripts/ 配下） | main | PR |
| --- | ---: | ---: |
| `e2e-all-stores-commerce.mjs` | 25 | 23 |
| `e2e-ambient-life.mjs` | 10 | 11 |
| `e2e-bag-hotbar.mjs` | 16 | 16 |
| `e2e-bag-inventory.mjs` | 12 | 15 |
| `e2e-bicycle-reputation.mjs` | 15（失敗） | 15（失敗） |
| `e2e-bicycle-touch.mjs` | 15 | 17 |
| `e2e-bicycle.mjs` | 6 | 6 |
| `e2e-character-create.mjs` | 5 | 5 |
| `e2e-crossing-gates.mjs` | 71 | 71 |
| `e2e-dialog-log-during-dialog.mjs` | 4 | 3 |
| `e2e-dialog-touch.mjs` | 14 | 16 |
| `e2e-editor.mjs` | 4 | 4 |
| `e2e-family-father.mjs` | 7 | 6 |
| `e2e-hud-narrow.mjs` | 64 | 86 |
| `e2e-inventory.mjs` | 15 | 14 |
| `e2e-jh-admissions.mjs` | 45 | 46 |
| `e2e-life-events.mjs` | 4 | 5 |
| `e2e-life-foundation.mjs` | 11 | 11 |
| `e2e-local-cloud-review.mjs` | 5 | 5 |
| `e2e-local-commerce.mjs` | 9 | 11 |
| `e2e-local-review-hub.mjs` | 101 | 109 |
| `e2e-local-world-story.mjs` | 20 | 19 |
| `e2e-map-editor.mjs` | 6 | 7 |
| `e2e-minimap.mjs` | 10 | 10 |
| `e2e-mobile-choice.mjs` | 9 | 9 |
| `e2e-mobile-room.mjs` | 10 | 11 |
| `e2e-modal-layout.mjs` | 3 | 5 |
| `e2e-named-friends.mjs` | 4 | 5 |
| `e2e-opening-entry.mjs` | 2 | 3 |
| `e2e-pedestrian-journeys.mjs` | 2 | 3 |
| `e2e-phone-chat.mjs` | 15 | 16 |
| `e2e-phone-contacts.mjs` | 24 | 25 |
| `e2e-phone-mail.mjs` | 5 | 7 |
| `e2e-phone-screen-pin.mjs` | 9 | 9 |
| `e2e-phone-simple.mjs` | 11 | 12 |
| `e2e-phone-social-apps.mjs` | 38 | 34 |
| `e2e-phone-web.mjs` | 7 | 7 |
| `e2e-prologue-onboarding.mjs` | 25 | 24 |
| `e2e-rail-structure.mjs#desktop` | 163 | 162 |
| `e2e-rail-structure.mjs#landscape` | 96 | 103 |
| `e2e-rail-structure.mjs#portrait` | 96 | 103 |
| `e2e-review-gesture.mjs` | 3 | 3 |
| `e2e-rich-life.mjs` | 82 | 84 |
| `e2e-school-campus.mjs` | 70 | 71 |
| `e2e-shop.mjs` | 18 | 22 |
| `e2e-station-main-integration.mjs` | 17 | 22 |
| `e2e-station-staff-preview.mjs` | 5 | 5 |
| `e2e-store-contract.mjs` | 17 | 16 |
| `e2e-store-customers-review.mjs` | 14 | 16 |
| `e2e-store-interiors.mjs` | 129 | 140 |
| `e2e-storefront-review.mjs` | 7 | 8 |
| `e2e-story-hs-father.mjs` | 4 | 4 |
| `e2e-story-hs-slice.mjs` | 18 | 19 |
| `e2e-story-jh-park-project.mjs` | 14 | 13 |
| `e2e-story-result.mjs` | 17 | 17 |
| `e2e-story-univ-slice.mjs` | 31 | 34 |
| `e2e-story-usability.mjs` | 49 | 52 |
| `e2e-story-work-slice.mjs` | 16 | 17 |
| `e2e-story.mjs` | 16 | 16 |
| `e2e-touch-stick.mjs` | 10 | 10 |
| `e2e-town-train.mjs` | 63 | 63 |
| `e2e-train-travel.mjs` | 181 | 178 |
| `e2e-world-editor-entity-list.mjs` | 27 | 36 |
| `e2e-world-editor-npc-four-areas.mjs` | 200 | 215 |
| `e2e-world-editor-npc.mjs` | 61 | 70 |
| `e2e-world-editor-outdoor.mjs` | 133 | 127 |
| `e2e-world-editor-panel-input.mjs` | 15 | 18 |
| `e2e-world-editor.mjs` | 166（失敗） | 186（失敗） |
| `e2e.mjs` | 75 | 82 |

</details>


## 要検証・見直し条件

30 分のジョブ上限と artifact の保存期間は仮置きです。シナリオが増えたときの実行時間・使用量や、ランナーの負荷、描画・操作タイミングによる不安定さを継続して確認します。失敗はログと画像で原因を調べ、実際の不具合と環境による揺れを区別します。検証を黙って無効化したり成功扱いにしたりしません。必要ならシナリオ分割・待機方法・時間上限を見直します。

CI 上の headless 実行は、実ディスプレイの操作感や性能基準の達成を示すものではありません。

## 関連文書

- [プロトタイプの起動・検証](../../game/README.md)
- [幼少期マップの Canvas 2D プロトタイプ](0003-map-prototype-canvas2d.md)
