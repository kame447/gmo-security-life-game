# 相談・共同作業・受け渡しを組み立てる

PR #129 の先行版。`game/src/story/experience/scene.ts` に共通の型と処理があります。各年代では、既存の人生イベントの台詞・選択肢に、場面を開く操作と必要な持ち物の変化を付けます。

```ts
import type { ExperienceScene } from './scene';

export const shareNotes = {
  trigger: { type: 'interact', eventKey: 'school.high.friend' },
  event: {
    id: 'story.hs.share-notes',
    title: '放課後にノートを見せる',
    category: 'daily',
    trigger: { eventKey: 'story.hs.share-notes' },
    intro: ['ここの図、説明を足すならどこがよさそう？'],
    prompt: 'どこから一緒に見直す？',
    choices: [
      { id: 'title', label: '図が何を表すか見出しにする', result: ['図を見る前に意味が分かるようになった。'] },
      { id: 'units', label: '数字の単位を書き足す', result: ['数字を読み違えた理由が分かった。'] },
    ],
  },
  handoff: {
    kind: 'show', itemId: 'notebook',
    unavailable: ['ノートを持ってきたら、一緒に見よう。'],
  },
} satisfies ExperienceScene;
```

- NPC や物には `interact` と既存の `eventKey` を指定します。同じキーが複数の場所にあり、場面を限定する場合は `areaIds` を指定します。相談と共同作業は同じ選択肢 UI で進みます。能力と人物別の関係が変わる場面では #128 の `LifeEffect` を選択肢に付けます。
- `handoff` は個数を省略すると1個です。`receive` で受け取り、`give` で渡し、`show` で所持を確認します。該当場面が未達成で、開始できると確かめてから `applyExperienceHandoff` を呼びます。失敗時は `unavailable` を表示し、達成を記録せず次回も試せるようにします。渡す品を選択肢で決める場合は、場面を開く時点で品物を消費せず、選択を確定する処理で受け渡します。
- スマホを実際に操作すると、`experiencePhoneSignal` が開いているメールの ID、Web ページの URL、トークの ID を返します。Web はゲーム内に登録したページを対象にします。`matchesExperienceTrigger` で同じ操作を判定できます。閲覧を準備として記録する場合は、進行が有効なときに一度だけ反映し、通常のセーブへ保存します。メールやトークへの配信は既存の `PhoneModel` API を使います。

中学の定義は `game/src/story/experience/jh-admissions-scenes.ts` にあります。共通の進行処理と通常プレイへの接続は後続コミットで行います。
