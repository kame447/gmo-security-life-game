# 中学の誕生日

数日前にクラスメイトの雑談でアオイの誕生日を知る。本屋に寄れば、アオイが読んでいる文庫本を買える。手持ちの紙でカードも作れる。文庫本はいつもの店員から、店の品ぞろえにある価格で購入する。当日にアオイに話しかけると、かばんにある文庫本か手描きのカードを渡せる。お祝いの言葉だけでもよい。

文庫本を渡すと、かばんから1冊減る。カードはかばんの紙に休み時間の思い出を描く。どちらもアオイとのつながりが育ち、渡した品について本人からトークにお礼が届く。その時期の用事は手渡した時点で進む。

## 流れ（#386）

1. 教室でアオイと雑談していると、別のクラスメイトが「もうすぐ誕生日だよね？」と口をはさみ、誕生日を知る（`story.jh.gift.prepare`）。アオイ本人は誕生日を告げず、贈り物も求めない。選択は `plan-gift`（覚えておく）と `skip`（聞き流す）。
2. ほかの出来事（授業・放課後・用事）を1つ以上挟む。挟むまでは当日にならない。履歴にない旧セーブ（`story.choices` だけに残る `plan-gift`）は挟んだものとみなす。
3. 当日、教室でアオイに声をかける（`story.jh.gift`）。文庫本・手作りのカード・お祝いの言葉・あとにする（`give-paperback`・`give-handmade-card`・`congratulate`・`keep-looking`）。

購入とカード作りは任意。言葉だけでも、品を渡したときと同じ関係性（small）と採点（つながり +1）で完了し、不利益はない。`congratulate` の効果は旧セーブでは「なし」だったため、旧セーブの評価も同じ値に上がる。

## 操作

手渡しの場面では、選択肢の代わりに贈り物の画面を使う。カードを作る、文庫本・カード・お祝いの言葉・あとにする、のどれでも選べる。文庫本はかばんにあるときだけ渡せる。カードは絵柄と言葉を選んでから渡せる。絵柄と言葉は見た目だけで、保存や結果には使わない。

## #133 の接続

- `game/src/story/experience/jh-gift.ts` の `juniorHighGiftRegistration(STORY_PLACES.bookstore)` を登録一覧に足す。旧 `story.jh.gift` をこの登録の `steps` で差し替える。`LegacyStepInsertion` は `junior-high`、`beforeEventId: 'story.jh.gift'`、`stepIds: ['story.jh.gift.prepare']` とする。
- `juniorHighGiftEvaluationEvents(統合後の評価定義, STORY_EVALUATION_EVENTS)` を `assertSavedStoryChoices` の前に適用する。プレイ用から旧 `book`・`card` は外れるが、評価は旧定義と同じ内容を使う。成人期のアオイの会話は `juniorHighGiftKind(life の履歴または保存済み選択 ID)` で新旧を読む。
- `LifeEventDirector` へ渡す統合版の定義に `bindJuniorHighGiftInventory(events, bookQuantity)` を適用する。`bookQuantity` は `Game` 生成後に `game.assets.quantity(JH_GIFT_BOOK_ITEM)` を読む。生成前の定義検証では 0 を返す。
- `LifeEventPanel` の確定時に `finishJuniorHighGift(game.assets, outcome)` を呼ぶ。その後に `story.onLifeOutcome(outcome)` を呼び、返った品種情報があれば `deliverJuniorHighGiftThanks(game.phone, kind, Date.now())` を呼ぶ。これで履歴・かばんを反映した状態でトークの保存が走る。

## 確認

`game/` で `npx vitest run tests/jh-gift.test.ts` を実行する。統合版では中学のスマホアプリの出来事を終え、本屋で支度から手渡しまで進める。店員から文庫本を買う経路と、所持金0円でカードを渡す経路で、お礼がトークのアオイに届くことを確認する。旧 `story.jh.gift` 済みのセーブは、支度に戻らず次の出来事から続く。
