# 人生体験の並行開発に向けた PR・Issue の地図

2026-12-02 JST。調査開始時に GitHub のオープン PR 26 本を確認し、着手後に作成された基盤と中学担当の2本を追記した。比較の基準は [#126] の `ba1aee9`。作業開始時の `git status` は変更なし。調査文書は Draft [#127](https://github.com/kame447/gmo-security-life-game/pull/127) で扱う。

## 並行作業で先に調整する点

- 最優先は `game/src/story/director.ts`（実差分7本、宣言のみ4本）。進行・マップ入場・選択結果・セーブの接続点が集まる。代表体験ごとの処理を年代別に置き、共通入口への追記は一人に集める。
- 次に `story/events.ts`（4本、宣言のみ4本）、`story/config.ts`（3本、宣言のみ2本）、`game/review.html`（4本、宣言のみ2本）と `app/local-review-fixtures.ts`（3本、宣言のみ2本）。進路の定義・キー・レビュー入口の登録で集中する。 [#108] の施設と立入条件、[#109] の店名、[#115] と基盤の選択肢UIは実差分同士の調整候補。
- 自転車関連は `app/bicycle-messages.ts` と `phone/web/model.ts` が各5本。旧3店版と統合版が重なる。新しい体験は [#126] の既存の入口を使い、検索共通部と自転車専用データに手を入れる必要が生じた時点で担当を決める。
- [#126] は [#93] の `e3843ff` に2コミットを追加。 [#93] は `main` の `294a360` を取り込み、[#90] の `26c9e9f` は基準コミットの祖先。 [#93] のオープン状態と広い宣言範囲は維持し、未承認イベントを含むため採用は個別に判断する。 [#117] もレビュー専用の統合版。 `#93..#117` には複数のマージベースがあるため、各 PR の変更件数は GitHub の Files changed を使った。

## オープン PR 一覧

base の [#93] は `feat/gmo-playtest-events-20261128`、[#98] は `feat/bicycle-web-commerce-review-20261129`。担当欄は GitHub の PR 作成者（[#124] はアサイン先も同じ）。scope 欄は有効なブロックのパターン数と対象領域に掛かるパターン。テスト・素材などを含む scope 全文は PR 本文で確認できる。CI は成功／スキップ／取消の順。失敗は0件。取消は [#108]・[#109]・[#124] の `scope-guard`。

| PR・head | base | 担当 | 状態 | 更新 JST | CI | 変更ファイル全件／対象領域 | scope ／対象領域に掛かるパターン |
| --- | --- | --- | --- | --- | --- | ---: | --- |
| [#82] `feat/world-editor-entity-search` `2820232` | `main` | @kame447 | Draft | 2026-11-29 07:42 | 13／1／0 | [14／0](https://github.com/kame447/gmo-security-life-game/pull/82/files) | 11 件 |
| [#84] `docs/story-stage-proposals` `755e9c1` | `main` | @misanga1225 | Open | 2026-11-24 22:58 | 6／1／0 | [2／0](https://github.com/kame447/gmo-security-life-game/pull/84/files) | ブロックなし |
| [#90] `feat/life-reflection` `26c9e9f` | `main` | @kame447 | Open | 2026-11-28 02:40 | 6／1／0 | [18／4](https://github.com/kame447/gmo-security-life-game/pull/90/files) | 10 件。`game/src/story/director.ts`、`game/src/ui/modal-panels.ts`、`game/src/ui/story-result-panel.ts`、`game/src/ui/story-result.css` |
| [#93] `feat/gmo-playtest-events-20261128` `e3843ff` | `main` | @kame447 | Draft | 2026-12-01 22:05 | 11／1／0 | [212／47](https://github.com/kame447/gmo-security-life-game/pull/93/files) | 12 件。`game/src/**`、`game/data/world/**`、`game/review.html` |
| [#98] `feat/bicycle-web-commerce-review-20261129` `4dacb22` | `main` | @kame447 | Draft | 2026-11-29 21:22 | 11／1／0 | [44／21](https://github.com/kame447/gmo-security-life-game/pull/98/files) | ブロックなし |
| [#101] `fix/wall-clipping-all-indoors-20261129` `e0f595a` | `main` | @kame447 | Draft | 2026-12-01 17:41 | 12／1／0 | [15／0](https://github.com/kame447/gmo-security-life-game/pull/101/files) | ブロックなし |
| [#102] `fix/station-staff-inside-20261129` `df44397` | `main` | @kame447 | Draft | 2026-11-29 10:28 | 11／1／0 | [15／0](https://github.com/kame447/gmo-security-life-game/pull/102/files) | ブロックなし |
| [#103] `feat/ambient-town-life-20261129` `4d52127` | `main` | @kame447 | Draft | 2026-11-29 10:24 | 11／1／0 | [11／0](https://github.com/kame447/gmo-security-life-game/pull/103/files) | ブロックなし |
| [#104] `feat/school-9class-3floor-20261129` `babcfbe` | `main` | @kame447 | Draft | 2026-11-29 10:26 | 11／1／0 | [44／1](https://github.com/kame447/gmo-security-life-game/pull/104/files) | ブロックなし |
| [#106] `feat/station-ticket-vending-20261129` `ffacd5d` | `main` | @kame447 | Draft | 2026-11-29 19:39 | 11／1／0 | [95／0](https://github.com/kame447/gmo-security-life-game/pull/106/files) | 95 件 |
| [#108] `feat/campus-places` `36eae8a` | `main` | @i2rin | Open | 2026-11-29 19:27 | 12／1／1 | [40／2](https://github.com/kame447/gmo-security-life-game/pull/108/files) | 29 件。`game/src/story/config.ts`、`game/src/story/director.ts` |
| [#109] `fix/cafe-display-name` `90f0ad1` | `main` | @haRusuZu41 | Open | 2026-11-30 16:05 | 14／1／2 | [15／2](https://github.com/kame447/gmo-security-life-game/pull/109/files) | 15 件。`game/src/story/config.ts`、`game/src/story/events.ts` |
| [#111] `fix/station-sign-readability-20261130` `fa7631e` | `main` | @kame447 | Draft | 2026-12-01 21:40 | 11／1／0 | [20／0](https://github.com/kame447/gmo-security-life-game/pull/111/files) | 11 件 |
| [#112] `feat/choice-wallet-display-20261130` `a509bbd` | [#93] | @kame447 | Draft | 2026-12-01 21:39 | 6／1／0 | [0／0](https://github.com/kame447/gmo-security-life-game/pull/112/files) | 9 件。`game/src/ui/life-event-panel.ts`、`game/src/ui/life-event.css`、`game/src/events/life-events.ts`、`game/src/story/events.ts` |
| [#113] `feat/bicycle-search-flow-20261130` `1f34eee` | [#98] | @kame447 | Draft | 2026-11-30 03:53 | 12／1／0 | [39／4](https://github.com/kame447/gmo-security-life-game/pull/113/files) | 11 件。`game/src/app/bicycle-messages.ts`、`game/src/phone/web/**`、`game/src/story/director.ts`、`game/src/ui/phone-web.ts` |
| [#114] `poc/os-update-now-choice-20261130` `d756fb9` | [#93] | @kame447 | Draft | 2026-12-01 21:39 | 6／1／0 | [0／0](https://github.com/kame447/gmo-security-life-game/pull/114/files) | 5 件。`game/src/story/events.ts` |
| [#115] `poc/hs-trip-photo-20261130` `848973d` | [#93] | @kame447 | Draft | 2026-12-01 21:39 | 11／1／0 | [14／4](https://github.com/kame447/gmo-security-life-game/pull/115/files) | 8 件。`game/src/ui/event-evidence.ts`、`game/src/ui/event-evidence-view.ts`、`game/src/ui/event-evidence.css`、`game/src/ui/life-event-panel.ts` |
| [#116] `poc/hs-exam-flow-20261130` `abb1c77` | [#93] | @kame447 | Draft | 2026-12-01 21:39 | 6／1／0 | [0／0](https://github.com/kame447/gmo-security-life-game/pull/116/files) | 13 件。`game/src/story/exam-flow.ts`、`game/src/story/director.ts`、`game/src/story/events.ts`、`game/src/app/local-review-fixtures.ts`、`game/src/app/local-event-review.ts`、`game/review.html` |
| [#117] `poc/playtest-fixes-review-20261130` `788b224` | [#93] | @kame447 | Draft | 2026-12-02 00:45 | 11／1／0 | [326／26](https://github.com/kame447/gmo-security-life-game/pull/117/files) | 11 件。`game/src/**`、`game/review.html` |
| [#118] `poc/hs-optional-income-20261130` `11d8aa8` | [#93] | @kame447 | Draft | 2026-12-01 21:39 | 6／1／0 | [0／0](https://github.com/kame447/gmo-security-life-game/pull/118/files) | 5 件。`game/src/story/optional.ts`、`game/src/story/director.ts` |
| [#119] `poc/age-appearance-20261130` `245ac3a` | [#93] | @kame447 | Draft | 2026-12-01 21:39 | 11／1／0 | [31／2](https://github.com/kame447/gmo-security-life-game/pull/119/files) | 16 件。`game/src/app/local-review-fixtures.ts`、`game/review.html` |
| [#120] `poc/married-home-base-20261130` `a2458b5` | [#93] | @kame447 | Draft | 2026-12-01 21:39 | 6／1／0 | [0／0](https://github.com/kame447/gmo-security-life-game/pull/120/files) | 12 件。`game/src/story/residence.ts`、`game/src/story/config.ts`、`game/src/story/events.ts`、`game/src/story/director.ts`、`game/src/app/local-review-fixtures.ts`、`game/review.html` |
| [#121] `poc/travel-sleep-flow-20261130` `bd01969` | [#93] | @kame447 | Draft | 2026-12-01 21:39 | 6／1／0 | [0／0](https://github.com/kame447/gmo-security-life-game/pull/121/files) | 3 件。`game/src/story/director.ts` |
| [#124] `feat/player-aging` `f347dc5` | `main` | @i2rin | Open | 2026-11-30 16:16 | 12／1／1 | [23／0](https://github.com/kame447/gmo-security-life-game/pull/124/files) | 10 件 |
| [#125] `ci/browser-test-selection-shadow` `aeec285` | `main` | @kame447 | Draft | 2026-12-01 21:50 | 12／1／0 | [4／0](https://github.com/kame447/gmo-security-life-game/pull/125/files) | 4 件 |
| [#126] `feat/bicycle-five-sites-20261201` `ba1aee9` | [#93] | @kame447 | Open | 2026-12-02 00:44 | 11／1／0 | [95／14](https://github.com/kame447/gmo-security-life-game/pull/126/files) | 32 件。`game/review.html`、`game/src/app/bicycle-commerce.ts`、`game/src/app/bicycle-messages.ts`、`game/src/phone/web/commerce.ts`、`game/src/phone/web/model.ts`、`game/src/phone/web/types.ts`、`game/src/story/director.ts`、`game/src/story/events.ts`、`game/src/ui/phone-web-order.ts`、`game/src/ui/phone-web-reputation.ts`、`game/src/ui/phone-web-storefront.ts`、`game/src/ui/phone-web-town.ts`、`game/src/ui/phone-web.css`、`game/src/ui/phone-web.ts` |

## 実際に変わった対象ファイル

対象領域は `game/src/{story,events,phone,ui,state,app}/`、`game/data/world/`、`game/review.html`。各 PR の Files changed に載るパスを1 PR につき1回数えた。scope は別列に置き、実際にそのファイルを変えた PR を除いた。上流やレビュー統合版に同じ改修が入る場合も、GitHub の PR 差分本数としてそれぞれ数える。変更された全ファイルのパスと差分は上の「変更ファイル」リンクから確認できる。

| ファイル | 実差分本数 | 実差分の PR | scope 宣言のみの PR |
| --- | ---: | --- | --- |
| `game/src/story/director.ts` | 7 | [#90]・[#93]・[#98]・[#108]・[#113]・[#117]・[#126] | [#116]・[#118]・[#120]・[#121] |
| `game/src/app/bicycle-messages.ts` | 5 | [#93]・[#98]・[#113]・[#117]・[#126] | — |
| `game/src/phone/web/model.ts` | 5 | [#93]・[#98]・[#113]・[#117]・[#126] | — |
| `game/review.html` | 4 | [#93]・[#117]・[#119]・[#126] | [#116]・[#120] |
| `game/src/app/bicycle-commerce.ts` | 4 | [#93]・[#98]・[#117]・[#126] | — |
| `game/src/phone/web/commerce.ts` | 4 | [#93]・[#98]・[#117]・[#126] | [#113] |
| `game/src/story/events.ts` | 4 | [#93]・[#109]・[#117]・[#126] | [#112]・[#114]・[#116]・[#120] |
| `game/src/ui/phone-web-order.ts` | 4 | [#93]・[#98]・[#117]・[#126] | — |
| `game/src/ui/phone-web-storefront.ts` | 4 | [#93]・[#98]・[#117]・[#126] | — |
| `game/src/ui/phone-web-town.ts` | 4 | [#93]・[#98]・[#117]・[#126] | — |
| `game/src/ui/phone-web.css` | 4 | [#93]・[#98]・[#117]・[#126] | — |
| `game/src/ui/phone-web.ts` | 4 | [#93]・[#98]・[#117]・[#126] | [#113] |
| `game/src/app/local-review-fixtures.ts` | 3 | [#93]・[#117]・[#119] | [#116]・[#120] |
| `game/src/phone/web/types.ts` | 3 | [#113]・[#117]・[#126] | [#93] |
| `game/src/story/config.ts` | 3 | [#93]・[#108]・[#109] | [#117]・[#120] |
| `game/src/ui/life-event-panel.ts` | 3 | [#93]・[#115]・[#117] | [#112] |
| `game/src/ui/smartphone.ts` | 3 | [#93]・[#98]・[#117] | — |
| `game/src/app/local-event-review-catalog.ts` | 2 | [#93]・[#117] | — |
| `game/src/app/local-event-review.ts` | 2 | [#93]・[#117] | [#116] |
| `game/src/phone/chat/links.ts` | 2 | [#93]・[#98] | [#117] |
| `game/src/phone/chat/model.ts` | 2 | [#93]・[#98] | [#117] |
| `game/src/phone/model.ts` | 2 | [#93]・[#98] | [#117] |
| `game/src/story/optional.ts` | 2 | [#93]・[#117] | [#118] |
| `game/src/story/state.ts` | 2 | [#93]・[#98] | [#117] |
| `game/src/ui/event-evidence-view.ts` | 2 | [#115]・[#117] | [#93] |
| `game/src/ui/event-evidence.css` | 2 | [#115]・[#117] | [#93] |
| `game/src/ui/event-evidence.ts` | 2 | [#115]・[#117] | [#93] |
| `game/src/ui/modal-panels.ts` | 2 | [#90]・[#93] | [#117] |
| `game/src/ui/phone-chat.css` | 2 | [#93]・[#98] | [#117] |
| `game/src/ui/phone-chat.ts` | 2 | [#93]・[#98] | [#117] |
| `game/src/ui/phone-mail.css` | 2 | [#93]・[#98] | [#117] |
| `game/src/ui/phone-mail.ts` | 2 | [#93]・[#98] | [#117] |
| `game/src/ui/phone-web-bicycle-art.ts` | 2 | [#93]・[#98] | [#117] |
| `game/src/ui/phone-web-elements.ts` | 2 | [#93]・[#98] | [#117] |
| `game/src/ui/phone-web-reputation.ts` | 2 | [#117]・[#126] | [#93] |
| `game/src/ui/story-result-panel.ts` | 2 | [#90]・[#93] | [#117] |
| `game/src/ui/story-result.css` | 2 | [#90]・[#93] | [#117] |
| `game/data/world/areas/home-family-interior.json` | 1 | [#93] | — |
| `game/src/app/local-cloud-review.ts` | 1 | [#93] | [#117] |
| `game/src/app/local-event-review.css` | 1 | [#93] | [#117] |
| `game/src/app/local-save.ts` | 1 | [#93] | [#117] |
| `game/src/app/save-slot.ts` | 1 | [#93] | [#117] |
| `game/src/app/school-review.ts` | 1 | [#104] | [#93]・[#117] |
| `game/src/events/life-events.ts` | 1 | [#117] | [#93]・[#112] |
| `game/src/events/samples/childhood.ts` | 1 | [#93] | [#117] |
| `game/src/phone/budget-config.ts` | 1 | [#93] | [#117] |
| `game/src/story/map-goals.ts` | 1 | [#93] | [#117] |
| `game/src/ui/controller.ts` | 1 | [#93] | [#117] |
| `game/src/ui/dialog-log.css` | 1 | [#93] | [#117] |
| `game/src/ui/hud.ts` | 1 | [#93] | [#117] |
| `game/src/ui/life-event.css` | 1 | [#117] | [#93]・[#112] |
| `game/src/ui/local-cloud-review-panel.ts` | 1 | [#93] | [#117] |
| `game/src/ui/local-cloud-review.css` | 1 | [#93] | [#117] |
| `game/src/ui/save-panel.css` | 1 | [#93] | [#117] |
| `game/src/ui/save-panel.ts` | 1 | [#93] | [#117] |
| `game/src/ui/smartphone.css` | 1 | [#117] | [#93] |

対象は 56 パス。`game/src/state/` に実差分なし。

- `game/src/main.ts` は実差分 10 本（[#90]・[#93]・[#98]・[#103]・[#104]・[#106]・[#117]・[#119]・[#124]・[#126]）、scope 宣言のみ 1 本（[#116]）。Scope Guard の共有ファイル。
- `game/src/world/towns/neighbor.ts` は実差分 5 本（[#93]・[#106]・[#108]・[#111]・[#117]）、scope 宣言のみ 0 本。
- `game/src/story/score.ts` は実差分 0 本、scope 宣言のみ 2 本（[#93]・[#117]）。

## 着手後に開いた基盤・中学代表体験

2026-12-02 02:56 JST 時点。基盤の4差分は文書なので、上の対象ファイルの実差分件数は増えていない。scope の重なりは以下も含めて確認する。

| PR・head | base・担当 | 状態・更新 JST | CI 成功／スキップ／実行中 | 実差分と scope |
| --- | --- | --- | --- | --- |
| [#128] `feat/life-foundation-20261202` `69231fa` | [#126]、@kame447（life-foundation） | Draft、2026-12-02 02:55 | 5／1／1 | [4件](https://github.com/kame447/gmo-security-life-game/pull/128/files)。判断記録と目次、プレイヤー状態仕様、基盤設計文書。scope は21件。コードの主な接点は `game/src/life/`、`events/{life-state,life-events,director}.ts`、`state/save.ts`、`app/local-save.ts`、`main.ts`、`ui/{modal-panels,life-event-panel,story-result-panel}.ts` と新規UI。 |
| [#129] `feat/jh-admissions-20261202` `10224a0` | [#126]、@kame447（slice-jh-exam） | Draft、2026-12-02 02:54 | 6／1／0 | [0件](https://github.com/kame447/gmo-security-life-game/pull/129/files)。scope は4件。 `game/src/story/experience/jh-admissions.ts`、`game/src/story/experience/jh-admissions-scenes.ts`、`game/src/data/jh-admissions-web.ts`、`game/tests/jh-admissions.test.ts`。 |

[#128] の選択肢パネルの宣言は [#115] の実差分、[#112] の宣言と重なる。 [#129] が宣言した個別ファイルと [#128] の具体的なパスに直接の重なりはない。 [#129] の通常進行・レビュー入口をつなぐ段階で、 [#108]・[#109] と `story/config.ts`・`events.ts`・`director.ts` の担当を確認する。既存の包括 scope [#93]・[#117] は新しいコードにも掛かる。

## PoC と周辺 PR の扱い案

「今回」は共通基盤と各年代の代表体験。採用の可否は親が判断する。GitHub で差分0件の PoC は、本文の記述と試せる変更を区別した。 [#117] の由来は [レビュー用の統合コミット](https://github.com/kame447/gmo-security-life-game/pull/117/commits)で確認できる。

| PR | 今回への扱い | 根拠と担当境界 |
| --- | --- | --- |
| [#112] 金銭選択肢の所持金 | 必要な体験で吸収候補 | PR 自体は差分0件。 [#117] の `00ff273` に試作がある。費用の比較や不足が判断材料になる場合に共通UIへ小さく取り込む。全イベントの所持金表示と初期資金は #20 の判断。 |
| [#113] 検索で自転車3店 | 役割を [#126] に引き継ぎ済み | [#98] の上の旧版。架空Webで自分で検索する考え方は基準にある。旧3店の選択肢・価格・採点は移植候補から外す。 |
| [#114] 即時OS更新 | 別に残す | PR 自体は差分0件。 [#117] の `00ff273` に試作がある。約束と更新時期という具体的な判断は #85 の既存指摘へ。配点や被害条件の変更は別途合意。 |
| [#115] 修学旅行のSNS写真 | 高校の手掛かり表現に吸収候補 | 公開範囲や写り込みを見て考えられる。 [#117] への統合は `a72d3c9`。本文・選択システム・採点への接続を切り離し、採用時は既存のセキュリティ評価から独立した能力設計と両立させる。大学の後日談の画像、SNS通知の仕様は別途判断。 |
| [#116] 高校入試の前後 | 中学代表体験に吸収 | 受付、前後の案内、試験中だけ応答変更、出発前・到着後・終了後のレビュー入口は設計材料。現在の差分0件で、[^exam-commits] にも試作本体はなく、[#117] も作業中と記載。再実装が必要。受験票のアイテム化、新規校舎、制限時間はこの案の前提にしない。 |
| [#117] 統合試遊 | 比較・試遊用に残す | [#112]・[#114]・[#118] は `00ff273`、[#115] は `a72d3c9`、[#119] は `0330096`。自転車の現行版は [#126] が基準。他に `5b5bb38` を経た上流のAWS・ドキュメントなども含むため、承認された個別の変更だけ取得する。 |
| [#118] 高校の任意収入 | 高校の任意日常体験に吸収候補 | PR 自体は差分0件。 [#117] の `00ff273` に家の手伝いの試作。部活を選んでも別の収入・生活経験を得られる。対象者、金額、再発条件は要合意。 |
| [#119] 主人公・家族NPCの年代別外見 | 別に残す | 主人公の制服・スーツは [#124]（@i2rin）と競合。家族NPCの外見は表示の担当に残す。年代を越えて相手を識別する人物IDの契約だけ今回共有する。 |
| [#120] 結婚後の居住拠点 | 別に残す | PR 自体は差分0件。新居・実家・帰宅先は施設と進行を横断し、物件・家族構成は未決定。今回の関係と再会は既存施設で検証できる。 |
| [#121] 帰宅・就寝移動と2周目 | 移動負担の観点を吸収、仕様は別に残す | PR 自体は差分0件。各年代で往復や単調な操作を試遊で確認する。就寝の変更、2周目・採点・正解表示は別の判断。 |
| [#98] 旧通販3店 | 旧経路の資料として残す | 新しい体験は [#126] にある検索・比較・相談と異なる結果の流れを参照。旧UI・候補URLの追加移植は重複する。 |
| [#90] 振り返り | 基準の既存実装を利用 | 日常とセキュリティの2軸、表示・再表示は既に基準に入っている。別パネルを作らず #62 との責務を保つ。 |
| [#108] 専用施設、[#104] 校舎、[#109] カフェ表記 | 別に残す | [#108] の専用施設には共通の試作由来部分と、立入条件・見た目などの個別差分がある。 [#104] は教室・階層、[#109] は名称。今回のイベントは基準の施設・部屋IDを再利用し、位置・入口・名称を変更する場合は担当者と順序を決める。 |
| [#102] 駅員、[#106] 券売機、[#111] 看板 | 別に残す | 駅の操作と表示は交通側の責務。入試の試遊では現行経路を使い、乗車料金や切符を新しい進路条件には使わない。 |
| [#103] 街の環境表現、[#101] 壁描画、[#124] 主人公の外見 | 別に残す | 見た目・日常感には関係するが、NPCとのやり取りや判定契約の依存にしない。 |
| [#84] 年代別の出来事案、[#82] エディタ、[#125] CI | [#84] は参考、残りは計画外 | [#84] の案・SECの年代候補は未採用。エディタ検索とCI選択観測に代表体験の変更を混ぜない。 |

[^exam-commits]: [#116 のコミット一覧](https://github.com/kame447/gmo-security-life-game/pull/116/commits)。`git diff --name-only e3843ff...abb1c77` でも差分0件。

## 既存 Issue への追記案

OPEN 21件と CLOSED 9件の計30件から、目的・受け入れ条件と親子関係を照合した。表の Issue はすべて OPEN。登録済みの親子関係は #38 → #20・#21・#22（CLOSED）・#79。本文上の #18 → #62・#85、#38 → #73、#7（CLOSED）→ #86 は GitHub の親子リンクとしては未登録。役割の対応には本文の関係も使った。[全 Issue 一覧](https://github.com/kame447/gmo-security-life-game/issues?q=is%3Aissue)

| Issue | 現在の受け入れ条件・未決定事項 | 今回の記録先 |
| --- | --- | --- |
| [#18 進行](https://github.com/kame447/gmo-security-life-game/issues/18) | 必須と任意の進行、結果と経験の分離、失敗時の進行不能防止、任意の節目移行、状態と履歴の引き継ぎ。受験・就職で参照する選択・能力、代替達成条件、繰り返し利得の扱いは要設計。旧時限案より [0016](../../decisions/0016-story-milestone-unlock.md) を参照。 | **基盤の主記録。** 能力と人物別の関係、条件・率とその根拠、試行の固定、失敗と再挑戦を追記し、保存は #20、体験は #85 へつなぐ。 |
| [#85 各年代の出来事](https://github.com/kame447/gmo-security-life-game/issues/85) | 中学・高校の必須／任意候補、前の年代の選択が効く分岐、日常とセキュリティの配分、高校以後の区切り、仕様書更新後の実装。移動、入試の前後、外見、個別イベントの採否などに保留あり。 | **代表体験と全年代の主記録。** 中学入試と後続4年代の担当・試遊条件・承認状態を追記。変わった個別イベントは `docs/events/`、共通の進行は機能文書へ。 |
| [#62 評価](https://github.com/kame447/gmo-security-life-game/issues/62) | 日常（お金・つながり・成長）とセキュリティ（判断・被害・対処）の2軸を都度計算し、合否なしの振り返り。重み・お金の式・称号・被害が生活に及ぼす影響は未決定。 | 判定に使う能力・人物別の関係と既存 `score` の責務、学校・職業の固定序列を設けないこと、セキュリティ評価と能力判定の独立を追記。 |
| [#20 資産・保存](https://github.com/kame447/gmo-security-life-game/issues/20) | 資産と所持品の一貫性、スマホ・本編のセーブと復元、旧版・破損への保護、保存失敗時の通知・保全。セーブ担当は @misanga1225。表示や初期資金、クラウド接続の承認は既存の論点。 | `LifeState`／`StorySave` の移行、試行の結果と効果の一貫性、通常・旧セーブ・復元の受け入れ条件を担当と調整して追記。 |
| [#73 メール](https://github.com/kame447/gmo-security-life-game/issues/73) | `deliverMail`、一覧・既読・本文、架空のアドレス・リンク、表示とリンク先の区別、タッチ・キー、旧セーブ・E2E。返信・削除・添付・通信残量は未決定。 | 通知や手掛かりは既存の受信契約を使う。契約を更新する場合のみ #73 に追記。 |
| [#79 ゲーム内Web](https://github.com/kame447/gmo-security-life-game/issues/79) | 架空サイトの検索・結果・閲覧・戻る、文字としての表示、通信残量、PC・タッチ・キー、外部通信0件とE2E。表記ゆれ・通信量・履歴の保存は未決定。 | [#126] と同じ入口と架空データ契約を使う。検索基盤の変更は #79、掲載する出来事の採否は #85。 |
| [#86 専用施設](https://github.com/kame447/gmo-security-life-game/issues/86) | 高校・大学・会社の入場で発火し、ミニマップが施設を指し、ストーリー通しとE2Eが通る。 [#108] の時期別の立入と [#104] の教室側との接続は別の調整。 | 代表体験が参照する施設／エリアIDを記録。場所や時期別の入場ルールに差分が必要なら @i2rin と調整。 |
| [#38 生活基盤](https://github.com/kame447/gmo-security-life-game/issues/38) | 所持品・所持金・買い物・スマホ・セーブの実ゲーム上の整合と、子 Issue の受け入れ条件。 | 横断の連携と進捗のみ参照させる。個別契約は #20・#73・#79、年代進行は #18 に置く。 |

新規 Issue は現時点で不要。今回の調査単体に対応する既存 Issue はなく、[#127](https://github.com/kame447/gmo-security-life-game/pull/127) に成果を置く。実装記録は #18・#85 への追記を優先する。教室の #100、鉄道の #36・#105、買い物・店舗の #21・#33、NPC編集の #25 に既存の独立責務がある。Issue の作成・更新は親の判断後に行う。

## 年代別のファイル担当案

中学は [#129] が宣言済みのパスを使う。残りの年代のパスは提案。基準では年代の定義が共有の `story/config.ts`・`story/events.ts` にある。各担当は受入条件ごとの小さい差分を用意し、既存の `story.*` イベントID・選択肢ID・ステージ順を維持する。場所や人物の同一性には表示名から独立した既存IDを使い、再会する人物のIDを両担当で合意する。施設拡張は #86、店舗・地図の担当と調整する。

通期の人物IDは、母が `family.mother`、中学の先生が `school.junior-high.teacher`、クラスメイトのアオイが `school.junior-high.classmate`、公園の友達のハルが `town.park.friend`。各年代からこのIDを参照し、既存のマップ上のイベントキー（例 `home.mother`、`school.teacher`）は進行のきっかけとして扱う。

| 年代 | 担当パス（提案） | 体験の候補と既存の入口 |
| --- | --- | --- |
| 中学 | `game/src/story/experience/jh-admissions*.ts`、担当 slice-jh-exam | `story.jh.career` → `story.jh.exam`。中学校で担任・友人と相談、既存メールと校舎への移動、隣町の `high-school-interior` で受付・判定、別の進路や再挑戦。 [#116] の設計案を参照。 |
| 高校 | `game/src/story/experience/hs-*.ts` | `story.hs.festival` の共同作業、または `story.hs.study`・`story.hs.career` の本屋・担任との進路準備。校内と `neighbor-shop-bookstore-interior` を再利用。 [#115] のセキュリティの手掛かりや [#118] の任意収入は採否を別々に判断する。 |
| 大学 | `game/src/story/experience/univ-*.ts` | `story.univ.job-hunt` または `story.univ.thesis`。 `university-interior` の先輩・先生、隣町の店、資料の受け渡し。準備に応じた候補と不採用後の別の経験を設け、社会人編に再会のきっかけを渡す。 |
| 社会人 | `game/src/story/experience/work-*.ts` | `story.work.mistake` または `story.work.job-offer`。 `office-interior` で先輩に相談・共同で対応し、転職を残留・異動と並ぶ選択にする。大学時代の先輩との再会は既存チャットや隣町のカフェを使う案。 |
| 中年・老後 | `game/src/story/experience/later-*.ts` | `story.later.reunion` または `story.later.parents`。 `neighbor-shop-cafe-interior` または既存の家を使い、以前に出会った人物や家族と連絡・再会する。助けを求める／受ける経路を残し、仕事・結婚・所持金で参加を決めない。 |

年代固有のテストは `game/tests/story-<年代>-slice.test.ts`、ブラウザ操作は `game/scripts/e2e-story-<年代>-slice.mjs`、内容と試遊条件は `docs/events/<年代>-<体験>.md` と担当のレビュー用パスに置く。施設やスマホの共通UIを要求する場合は、先に内容と呼び出し契約を共有する。

| 入口 | 書き手・登録の案 |
| --- | --- |
| `story/config.ts`・`events.ts`・`optional.ts` | 統合担当が年代モジュールを取り込み、`STORY_STAGES` の対象段階と `STORY_EVENTS`／`OPTIONAL_STORY_EVENTS` に import と必要な定義だけ登録。既存の順序・条件・IDから移動する部分は、その年代の差分として検証する。 `story/director.ts` の共通フックも統合担当へ集める。 |
| `events/life-state.ts`・`life-events.ts`・`director.ts`、保存と判定表示 | life-foundation が契約と日常／セキュリティの境界を所有。基準の `main.ts` では新規の `LifeEventDirector` を組み立て、`Game.serialize()` に `story.save()` を足して `app/local-save.ts` の `LocalSaveStore` に渡す。現行入口に加え `state/save.ts`・`phone/save.ts`・`app/save-store.ts` の既存契約を確認。 `StorySave` の進行・選択と `LifeState` の `stat` が同じ効果を二重計上しないようにする。 |
| `ui/life-event-panel.ts` とスマホ | 選択肢の内訳表示は基盤側が所有し、各年代は定義から根拠を渡す。新しい画面ごとのスマホ状態や判定を増設せず、既存のメール、Web、チャットのインターフェースを使う。 [#115] を採用するときは手掛かり描画の差し込みと共通パネルの順番を調整する。 |
| `app/local-event-review-catalog.ts` と `game/review.html` | 現行カタログは任意イベントと選択肢のあるセキュリティイベントを自動収集する。統合担当が日常の必須イベント用の入口と独立したレビューセーブを一度接続し、年代担当は場面と初期状態だけ提供する。 `review.html` のグループ追加は必要時にまとめて行う。 |
| `game/src/main.ts`・`ui/controller.ts`・`ui/hud.ts` | `.github/scope-guard.json` の共有ファイル。通常起動の接続点だけを編集し、PR 本文に箇所を書く。 `game/review.html` とストーリーの各登録ファイルは共有指定されていないため、共通編集を一人に割り当てる。 |

着手順は、life-foundation が型・保存・結果表示の契約を先に公開し、中学担当が通常進行と専用レビューで1本通し、その検証と並行して他の年代がイベント定義・台詞・施設内の導線を準備する。統合担当は各年代の調整済みの登録をまとめ、別 PR の担当ファイルと重なる変更を共通入口から追い出すか、取り込み順を親に確認する。

通し検証は序章から振り返りまでを PC とスマホ幅で試遊し、成功、不合格・不採用からの進行、再挑戦、通常ロード、旧セーブ、判定前の復旧点への復元を含める。通常セーブの同一試行で結果や効果が変わらず、レビュー専用のやり直しは通常セーブと分離されることを確認する。日常とセキュリティの7:3〜6:4は実際の分岐経路と任意体験で確かめる。定義したイベント数には同時に起きない分岐が含まれる。

[#82]: https://github.com/kame447/gmo-security-life-game/pull/82
[#84]: https://github.com/kame447/gmo-security-life-game/pull/84
[#90]: https://github.com/kame447/gmo-security-life-game/pull/90
[#93]: https://github.com/kame447/gmo-security-life-game/pull/93
[#98]: https://github.com/kame447/gmo-security-life-game/pull/98
[#101]: https://github.com/kame447/gmo-security-life-game/pull/101
[#102]: https://github.com/kame447/gmo-security-life-game/pull/102
[#103]: https://github.com/kame447/gmo-security-life-game/pull/103
[#104]: https://github.com/kame447/gmo-security-life-game/pull/104
[#106]: https://github.com/kame447/gmo-security-life-game/pull/106
[#108]: https://github.com/kame447/gmo-security-life-game/pull/108
[#109]: https://github.com/kame447/gmo-security-life-game/pull/109
[#111]: https://github.com/kame447/gmo-security-life-game/pull/111
[#112]: https://github.com/kame447/gmo-security-life-game/pull/112
[#113]: https://github.com/kame447/gmo-security-life-game/pull/113
[#114]: https://github.com/kame447/gmo-security-life-game/pull/114
[#115]: https://github.com/kame447/gmo-security-life-game/pull/115
[#116]: https://github.com/kame447/gmo-security-life-game/pull/116
[#117]: https://github.com/kame447/gmo-security-life-game/pull/117
[#118]: https://github.com/kame447/gmo-security-life-game/pull/118
[#119]: https://github.com/kame447/gmo-security-life-game/pull/119
[#120]: https://github.com/kame447/gmo-security-life-game/pull/120
[#121]: https://github.com/kame447/gmo-security-life-game/pull/121
[#124]: https://github.com/kame447/gmo-security-life-game/pull/124
[#125]: https://github.com/kame447/gmo-security-life-game/pull/125
[#126]: https://github.com/kame447/gmo-security-life-game/pull/126
[#128]: https://github.com/kame447/gmo-security-life-game/pull/128
[#129]: https://github.com/kame447/gmo-security-life-game/pull/129
