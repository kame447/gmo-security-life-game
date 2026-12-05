# 年代の体験を通常進行につなぐ入口

各年代は `game/src/story/experience/<年代>-registration.ts` などから `ExperienceRegistration` を1つ公開する。中学の `JH_ADMISSIONS_EVENTS`、`JH_ADMISSIONS_WEB_PAGES`、`ExperienceScene` は既存の定義を使う。共通型と処理は `game/src/story/experience/registry.ts` にある。

| 欄 | 担当が渡すデータ |
| --- | --- |
| `events` | 実行時の追加と差し替えの `StoryEventDef[]`。意味の異なる選択肢に新しい ID を付ける。各 `scene.event` もここに含め、定義の `trigger.eventKey` はイベント ID など専用の値にする。以前の選択肢を画面から外す場合も、評価用の定義に元の ID・`score`・`memory` を保持する。 |
| `steps` | 登録候補の `StoryStep[]`。差し替え・追加位置も宣言する。通常の入場は既存の `place`、操作で始める場面には下の `scenes` も渡す。 |
| `scenes` | `{ scene, mode, at }`。`required` は `scene.event.id` が現在の必須ステップと一致したときに開く。`preparation` は `at.stepIds` に挙げた準備期間中に開く。`at` は `stageId`・`stepIds`・必要なら基盤の `LifeCondition[]` を持つ。 |
| `webPages`・`mail` | Web は `WebPage[]`。メールは `MailTextInput` と固有の `id`、届く段階の `at`。結果通知は受験回ごとに ID を分ける。年度の文面・サイトは各担当のデータに置く。 |
| `placements` | 一時NPC・物が必要な場合は `{ at, areaId, interaction, object? }`。既存NPCなら `scene.trigger` の `eventKey` を再利用する。新しい配置は埋まったタイルや出入口を避け、ステップ移行時に解除する。 |

受付や受け渡しは、選択肢のない一度きりの場面に `scene.handoff` を付ける。`beginExperienceScene` が条件と登録済み定義を確かめてから受取・渡す・見せるを実行する。品物が不足していれば案内を出し、履歴と必須ステップを進めない。判定の内訳を見て「準備に戻る」場合は基盤側の中断を使い、履歴・効果・判定・進行を確定しない。

## 通常進行への接続

- `story/events.ts` の既存の配列に `experienceEventDefinitions(既存定義, 登録一覧)` を適用する。既存の順序を保って同じ ID を差し替え、別々のモジュールが同じ ID を登録したら検出する。振り返りの配列は `highSchoolEvaluationEvents` などで廃止した選択肢を補い、`assertSavedStoryChoices(旧評価定義, 新評価定義)` に渡す。例えば参考書の代金を店で一度支払い、旧 `book` は振り返りで読み取れるようにする。
- `story/experience/integration.ts` が `story/config.ts` の旧ステージに `steps` を指定位置で登録する。操作が必要なステップは入場だけで始めず、必須の追加は保存用の一覧に登録する。既存のステージ順を維持する。
- `story/director.ts` の現在ステップとマップ・スマホの信号を `findExperienceScene` に渡し、開始時に `beginExperienceScene` を呼ぶ。`started` だけを元の開始・完了の処理へ渡す。準備場面は現在の必須ステップを完了させない。`lifeEvents.state.meets(def.when)` は発火の直前にも読む。必須の発生条件を満たさない枝のスキップは `currentStep` の選び方で扱う。
- スマホは本文・Webページ・トークを表示した結果を `experiencePhoneSignal` で拾う。選択肢を伴う場面は閉じたあとの探索に渡し、その時点でも同じステップと条件を確認する。添付を見る・返信を送るなど、表示だけで達成しない操作は担当の登録案で明示する。
- 一時配置は `activeExperiencePlacements` で選び、ステップが変わるときに前の解除処理を呼んでから `installExperiencePlacements` を使う。既存のマップ定義から描画・当たり判定・操作対象を作り直す。専用レビュー入口は通常進行から該当ステップを開始できた後で有効にする。

| 年代 | 通常進行で読み込む定義 |
| --- | --- |
| 中学 | `jhAdmissionsRegistration(STORY_PLACES)` の `steps` を旧進路・入試の区間に入れる。`firstCommute.steps` は高校入学の直前に入れ、コース確定のない旧セーブには既存の入学を使う。 |
| 高校 | `HS_REGISTRATION` を同じ ID のステップと差し替える。進路の4段階は `nextHighSchoolCareerEvent(life)` が返したものだけ候補にし、進路が確定してから卒業する。運用時に `bindHighSchoolHistory(events, lifeState)` を渡し、中学のパスワード選択履歴を流出通知の導入・対処に反映する。店に `HS_REFERENCE_BOOK` と `HS_REFERENCE_OFFER`、スマホに `deliverHighSchoolChat` と `highSchoolChatScene` をつなぐ。 |
| 高校卒業後 | `UNIV_EXPERIENCE` を登録し、`univStage(base, highSchoolRoute(life))` で場所と順序を選ぶ。`activeUnivExperienceEvent(id, route)` は開始時の文面と選択肢に使い、振り返りは静的定義を読む。会社比較は Web ページを表示した時点で `recordUnivWebVisit` に知らせる。フリー Wi-Fi は喫茶店の接客後の任意に登録する。住まいは大学・専門・就職の転居選択を共通の判定に渡す。 |
| 社会人・中年と老後 | `WORK_REGISTRATION`・`LATER_REGISTRATION` の既存 ID を差し替える。請求書と台帳は表示時に記録し、後日対応は固有のメールを開いて探索へ戻ってから始める。アオイとハルの招待は各ステップの解放時に既存のトークへ届ける。USB は受け取ったものを選択確定時に1個消費する。年代をまたぐ影響は既存の分岐を保つ。 |

## 必須ステップの追加と旧セーブ

各年代は追加するステップ ID と、追加位置の直後にあった既存チェックポイントを知らせる。統合時に `LegacyStepInsertion`（`stageId`・`beforeEventId`・`stepIds`）へまとめる。`STORY_STAGES` の登録前の配列を `legacyStages` として保持し、登録後の `stages`・挿入表とともに通常起動の `parseStorySave` に渡す。

旧 v2 は保存された既存ステップを旧配列と照合し、通過したチェックポイントまでの追加分だけを完了扱いにする。例として旧入試を終えていれば受験票で止まらず、新版で出願・受取まで済ませた状態は受付から続く。履歴・判定・能力・持ち物は補完しない。旧中学の出願済み・未受験を旧入試へ戻す分岐と、新入試の不合格後の分岐は、登録時の既存 ID と条件で表現する。

`experiences-v1` の後で必須ステップを足すときは、挿入表に現在の最大値より大きい `sinceRevision` を付け、チェックポイントを新しいステージにも残す。同じ版として出す挿入は同じ番号にする。新規開始と再開は登録表から保存の `stepRevision` を決める。番号のない `experiences-v1` は版1として扱い、保存の版より後で追加され、既存の進行記録が通過を示すステップだけを済ませる。

高校の文化祭の仕上げは `story.hs.photo` の直前。旧 `career` 完了を理由に再応募を追加することはない。高校卒業後は `UNIV_LEGACY_STEP_INSERTIONS` を使い、注文と就職相談の前置きを既存の接客と就職活動の完了位置に対応させる。社会人以降に新しい必須ステップはない。
