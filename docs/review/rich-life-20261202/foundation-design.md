# 能力・人物別の関係・進路判定の基盤

設計案。基準は #126 の `ba1aee9`。判断の理由は [判断記録 0018](../../decisions/0018-life-progression-foundation.md) を参照。

## Baseline からの接続

| 項目 | Baseline | 接続案 |
|---|---|---|
| イベント | `LifeEventDirector` が `LifeCondition` を読んで発生を決め、`LifeState` の `stat`・`flag`・履歴を更新 | 型を拡張し、発生条件と選択確定を同じ進行経路で扱う |
| ストーリー | `StorySave` v2 が年代と選択・必須イベントを持つ。任意イベントも `choices` に入る。`evaluateLife` はその選択と所持金から #62 の日常・セキュリティ評価を再計算 | 既存の選択 ID を維持。`checkResult` の進路を後続の日常イベントの分岐に使う。振り返りの日常タブに能力・関係の変化を加える |
| 保存 | 起動中の保存は `main.ts` → `Game.serialize()` と `story.save()` → `LocalSaveStore`。`app/save-store.ts` に従来の読み書きがあり、両方が `parseSave` を使う。`PhoneSave` v1 がメールとチャットを持つ。`LifeState.toJSON()` は起動処理から呼ばれていない | 外側の `SaveData` v1 に任意の `life` を追加。`life` には既存の `LifeStateData` v1 と追加欄を入れる。`StorySave` v1 → v2 の既存変換、`PhoneSave` v1、復元ポイントは既存経路を使う |
| 人物 | `InteractionDef.id` はエリア上の配置、`eventKey` はきっかけ、`sprite` は描画用。メール・チャットの ID も用途別 | `life/people.ts` の `LifePerson` に通期 ID を登録する。イベントはこの ID を参照する。再会・メッセージの定義を足すときも同じ ID を使う |
| 資産 | `StoryHost.changeMoney`、`ChoiceScore.moneyYen` と `PlayerAssets`。`PlayerAssets.apply` はお金・持ち物をまとめて検証・更新できる | 進路や準備の資産変更には既存 API を使う。購入・受け渡しが成立した後に基盤の効果を適用する |
| スマホ | `PhoneModel.deliverMail`、`deliverChatMessage(threadId, message)`、`webSearch`・`webOpen` と `WebCommercePort` | 各体験の担当が既存 API を組み合わせる。基盤は最終的に確定した日常選択または活動の効果を受け取る |

## 代表体験が使う契約

共通型は `game/src/life/index.ts` から公開する。各 ID は保存するため公開後の改名・再利用を避ける。

| 型・API | 用途 |
|---|---|
| `AbilityId` | `'study' \| 'fitness' \| 'creativity' \| 'communication' \| 'living'` |
| `GrowthAmount` | `'small' \| 'medium' \| 'large'`。暫定で順に 1・2・3 |
| `PersonId`・`LifePerson`・`LIFE_PEOPLE` | ID と表示名のカタログ。既存の母、担任、中学のクラスメイトを先に登録する。代表体験の固有名・追加人物は担当者と合わせる |
| `RelationshipLevel` | `'unmet' \| 'met' \| 'familiar' \| 'close' \| 'trusted'`。記録した関係値を `LIFE_TUNING` の境界で段階にする |
| `LifeEffect` | `{ kind: 'ability', ability, gain, reason }`。`{ kind: 'relationship', personId, gain?, memory?: { id, label }, reason }`。関係は加算、思い出の登録、両方のいずれでもよい |
| `LifeCondition` | `{ kind: 'relationship', personId, minLevel }`、`{ kind: 'shared-memory', personId, memoryId }`、`{ kind: 'check-route', checkId, attempt?, routeId }` を追加 |
| `LifeState.ability(id)` と `.relationship(personId)` | 現在の能力値と、人物別の関係の段階・思い出を読む |
| `LifeState.apply(effects)`・`.meets(conditions)` | 既存の入口。`apply` は実際に起きた `LifeChange[]` を返す。イベント以外で使うときは活動が成立してから一度だけ呼び、既存の保存経路に渡す |
| `LifeChoiceDef.check?: LifeCheckDef` | 日常選択肢に成功率判定を付ける。`id`・`attempt?`・`base`・`abilities?`・`help?`・`preparation?`・`success`・`failure`・`reveal?` を受け取る |
| `LifeState.previewCheck(def): LifeCheckPreview` | 選択前に、成功率と、基本値・各能力・人物の手助け・準備・上下限調整の内訳を返す。状態を変えない |
| `LifeState.resolveCheck(def): LifeCheckResult` と `.checkResult(id, attempt?)` | 判定の確定 API と、発表や後続の分岐での読取 API。解決済みの同一 ID・挑戦回数では記録済みの結果を返す |
| `LifeEventOutcome.check?: LifeCheckResult`・`.changes?: LifeChange[]` | 確定済みの判定と今回の状態変化。既存の `onResolved` が進行更新と保存を同じ処理経路で行う |

複数の出願先で同じ判定を使うときは、同じイベントの選択肢に同じ `id`・`attempt` を指定する。`success` と `failure` はどちらも `{ id, label, result, effects? }` を持ち、後続から参照できる。`choice.effects` は出願や挑戦をした事実に対する共通効果。`reveal` の既定は `'now'`。`'later'` の選択直後は通常の `choice.result` を表示し、発表のイベントが確定済みの進路を使う。発表まで非公開にしたい分岐別の効果も、その後続イベントで適用する。

例に使う進路 ID と文章は説明用。

```ts
const application: LifeChoiceDef = {
  id: 'apply-creative',
  label: '情報技術科に出願する',
  result: ['出願を受け付けた。試験の日に高校へ行こう。'],
  check: {
    id: 'story.jh.admission',
    base: 'standard',
    abilities: [
      { ability: 'creativity', weight: 'main' },
      { ability: 'study', weight: 'supporting' },
    ],
    help: [{ personId: 'school.junior-high.classmate', label: '同級生との勉強会', memoryId: 'jh.exam-study' }],
    preparation: [{ flag: 'jh.exam.guides-read', label: '学校案内を確認', bonus: 'small' }],
    success: { id: 'creative', label: '情報技術科', result: ['情報技術科に進むことになった。'] },
    failure: { id: 'general', label: '普通科', result: ['併願していた普通科に進むことになった。'] },
    reveal: 'later',
  },
};
```

## 判定とセーブの取り決め

- `LIFE_TUNING` に新規の暫定値を集める。能力は初期値 0・上限 30、増加量は 1／2／3。関係は初期値 0、段階の境界は 1／3／6／10。判定確率は 5〜95% に収める。基本値の候補は 35／45／55%。能力の係数は主 3・副 1 ポイント/単位、合計最大 35 ポイント。手助けと準備は 5 ポイントを一つの目安とし、各合計最大 15 ポイント。内訳には丸めや上限による調整値も出す。
- 判定は `rollSeed`（32 bit）、`id`、`attempt`（省略時は初回）から求めたしきい値 `0..99` と整数の成功率を比べる。新規開始時に種を一度作って保存する。種のない旧セーブは旧データ用の固定文字列とワールド ID から決定的に補う。保存日時、行動や選択で変動する欄は種に使わない。
- `choose` が出願などの選択を確定した時点で `LifeCheckResult` を履歴に入れる。同じ ID と挑戦回数を再び扱う場合は履歴を読む。確定前の保存に戻っても、同じ準備で同じ出願をすればしきい値と結果が一致する。準備が増えるとしきい値に対する成功率が上がる。旧セーブの読取でも同じ準備の結果は一致する。試験当日の行動は手応えの描写に使える。
- 失敗側には成功側と異なる進路 ID、表示名、空でない結果台詞を必須とする。通常のイベント完了、別進路の確定、次の出来事への進行を保証する。再挑戦を用意する場合は、前回の失敗を条件に別の機会を定義し、同じ判定 ID に次の挑戦回数を指定する。起動時に失敗側の欠落、空の結果、同一の進路、参照先のない判定条件、別イベントに重複した判定 ID と挑戦回数を検出する。
- 検証用サンプル以外の `security` イベントに、能力・人物別の関係・日常判定を条件や効果として付けない。進路に合否ボーナスや失敗減点を付けず、能力・関係・所持金にそれぞれ個別の変化を持たせる。既存のスコアと、新しい成長・関係の表示を別々に計算する。

## 表示と組み込み

- 探索から「能力と人間関係」を開けるパネルを既存のモーダルに接続する。現在の能力、理由の付いた変化、人物名、関係の段階、共有した思い出を表示する。
- 選択肢の中に成功率と根拠を表示する。「判定は一度きり（やり直しても結果は変わりません）」を選択前に明示し、出願時に進路の結果を表示するかどうかは `reveal` を使う。能力の変化は「学力 +3（ユイと勉強会）」の形式で表示する。
- `story/director.ts` の変更は #108 の scope 重複につき判断待ち。必要なら `life/story.ts` に条件と日常の振り返りの接続を置き、`StoryDirector` の呼び出しを数行に絞る。候補は `currentStep` と任意イベントから `lifeEvents.state.meets(...)` へ渡す箇所、および `evaluate()` から `lifeEvents.state` の変化を日常タブに渡す箇所。代表体験が `story/config.ts` に追加する定義との接続点を調整する。

## 検証と未決定事項

- `STORY_EVENTS` の固有 ID を集計し、操作用の `story.advance` を除く。序章の自転車、任意イベント、条件で現れる被害イベントは各一件とする。baseline の内訳は日常 41 件、セキュリティ 33 件（約 55:45）。目標 7:3〜6:4 と差がある。これを検証で報告し、全体の配分は個別イベントの担当と調整する。実際に体験した一周分は任意活動と分岐で変わる。
- 固定 JSON で `story` v1／v2、旧 `life` v1、破損欄を読んで再保存する。新規の種の引き継ぎ、同じ条件での確定直前・直後の再読み込み、失敗時の進行、セキュリティ評価の不変をテストする。
- 1280×800 と 390×844 の実画面で、能力と人物の関係、判定の内訳を確認する。既存の全体進行と振り返りのテストを通す。
- 調整表の具体値、各人物の名前と再会の割当、コース別の内訳・入試後の台詞、最終的な日常とセキュリティの配分は試遊と個別イベントのレビューで決める。
