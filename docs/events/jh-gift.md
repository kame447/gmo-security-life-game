# 中学の誕生日

本屋に着くと、アオイが読みたがっていた文庫本と、手持ちの紙で作れるカードのことを思い出す。文庫本はいつもの店員から、店の品ぞろえにある価格で購入する。本屋の奥にいるアオイに話しかけると、かばんにある文庫本か、手描きのカードを渡せる。お金がなくてもカードを選べる。中断して店員に戻ることもできる。

文庫本を渡すと、かばんから1冊減る。カードはかばんの紙に休み時間の思い出を描く。どちらもアオイとのつながりが育ち、渡した品について本人からトークにお礼が届く。その時期の用事は手渡した時点で進む。

## 操作

手渡しの場面では、選択肢の代わりに贈り物の画面を使う。アオイの話を思い出す、かばんの中を見る、文庫本・カード・言葉だけを見比べる、カードの絵柄と言葉を選ぶ、を自由に行い、納得したところで渡す。文庫本はかばんにあるときだけ渡せる。カードは絵柄と言葉を選んでから渡せる。絵柄と言葉は見た目だけで、保存や結果には使わない。どれを選んでも結果の選択 ID・効果・お礼は上の表のとおり。

## #133 の接続

- `game/src/story/experience/jh-gift.ts` の `juniorHighGiftRegistration(STORY_PLACES.bookstore)` を登録一覧に足す。旧 `story.jh.gift` をこの登録の `steps` で差し替える。`LegacyStepInsertion` は `junior-high`、`beforeEventId: 'story.jh.gift'`、`stepIds: ['story.jh.gift.prepare']` とする。
- `juniorHighGiftEvaluationEvents(統合後の評価定義, STORY_EVALUATION_EVENTS)` を `assertSavedStoryChoices` の前に適用する。プレイ用から旧 `book`・`card` は外れるが、評価は旧定義と同じ内容を使う。成人期のアオイの会話は `juniorHighGiftKind(life の履歴または保存済み選択 ID)` で新旧を読む。
- `LifeEventDirector` へ渡す統合版の定義に `bindJuniorHighGiftInventory(events, bookQuantity)` を適用する。`bookQuantity` は `Game` 生成後に `game.assets.quantity(JH_GIFT_BOOK_ITEM)` を読む。生成前の定義検証では 0 を返す。
- `LifeEventPanel` の確定時に `finishJuniorHighGift(game.assets, outcome)` を呼ぶ。その後に `story.onLifeOutcome(outcome)` を呼び、返った品種情報があれば `deliverJuniorHighGiftThanks(game.phone, kind, Date.now())` を呼ぶ。これで履歴・かばんを反映した状態でトークの保存が走る。

## 確認

`game/` で `npx vitest run tests/jh-gift.test.ts` を実行する。統合版では中学のスマホアプリの出来事を終え、本屋で支度から手渡しまで進める。店員から文庫本を買う経路と、所持金0円でカードを渡す経路で、お礼がトークのアオイに届くことを確認する。旧 `story.jh.gift` 済みのセーブは、支度に戻らず次の出来事から続く。
