# 人物と会話の確認

[Issue #85 の A2・A7・B3・B4・B5](https://github.com/kame447/gmo-security-life-game/issues/85#issuecomment-7453586212)、[F3](https://github.com/kame447/gmo-security-life-game/issues/85#issuecomment-7453802763)

修正前は `2fc4e0a9`。PC は 1280×800 のキーボード操作、スマホは 390×844 の方向パッドとタップ操作で確認した。ブラウザ内ではマップの位置と進行を読み取って操作を案内し、プレイヤーの位置や保存内容は書き換えていない。

| 項目 | 操作と確認 | PC | スマホ |
| --- | --- | --- | --- |
| A2 | ゲーム開始後に「成長」を開く。序章の開始から、父と母の両方が家族欄に出る | [前](people-before-desktop-family.png) / [後](people-after-desktop-family.png) | [前](people-before-mobile-family.png) / [後](people-after-mobile-family.png) |
| A7 | 公園でハルに近づく。修正前は頭上の名前と話しかける操作で、修正後は自動で自己紹介が始まる | [前・頭上](people-before-desktop-park-approach.png) / [後・接近](people-after-desktop-park-approach.png) / [後・自己紹介](people-after-desktop-park-hello.png) | [前・頭上](people-before-mobile-park-approach.png) / [後・接近](people-after-mobile-park-approach.png) / [後・自己紹介](people-after-mobile-park-hello.png) |
| B3 | 序章で父に続けて二度話しかける。同じ場所で二つの台詞が順に出る | [前・1回目](people-before-desktop-father-0.png) / [前・2回目](people-before-desktop-father-1.png) / [後・1回目](people-after-desktop-father-0.png) / [後・2回目](people-after-desktop-father-1.png) | [前・1回目](people-before-mobile-father-0.png) / [前・2回目](people-before-mobile-father-1.png) / [後・1回目](people-after-mobile-father-0.png) / [後・2回目](people-after-mobile-father-1.png) |
| B5 | 母からスマホを受け取る。開き方の案内を「お知らせ」として表示する | [前](people-before-desktop-phone-speaker.png) / [後](people-after-desktop-phone-speaker.png) | [前](people-before-mobile-phone-speaker.png) / [後](people-after-mobile-phone-speaker.png) |

公園では「保存する」を押して再読み込みし、会話せずに再開することと、ハルの連絡先が1件あることを確認した。[PC の再開](people-after-desktop-park-resume.png) / [スマホの再開](people-after-mobile-park-resume.png)

## 中学での交流と誕生日

PC で序章のお使い、自転車の注文、入学式まで進めた。スマホはそのプレイで作った入学式当日の保存データから再開した。両端末で教室のアオイに近づき、帰宅して自室で休み、翌週に帰宅部を選んだ。自己紹介だけの時点では昼休みの交流が出る。相手の趣味を聞き、次に話しかけたときにお祝いを選べた。

贈り物の準備を選ぶと、主人公の考えと操作の案内が別の欄名で出る。保存・再開後にカードを渡すと、手渡した結果とアオイの台詞が順に出る。もう一度保存・再開し、同じ相手に話しかけても誕生日が繰り返されないことを確認した。

| 場面 | PC | スマホ |
| --- | --- | --- |
| 自己紹介、条件達成の前後 | [自己紹介](people-after-desktop-aoi-hello.png) / [条件前](people-after-desktop-birthday-before-threshold.png) / [条件後](people-after-desktop-birthday-ready.png) | [自己紹介](people-after-mobile-aoi-hello.png) / [条件前](people-after-mobile-birthday-before-threshold.png) / [条件後](people-after-mobile-birthday-ready.png) |
| 会話の話者 | [心の声](people-after-desktop-birthday-inner.png) / [お知らせ](people-after-desktop-birthday-notice.png) / [結果](people-after-desktop-birthday-result.png) / [アオイ](people-after-desktop-birthday-aoi.png) | [心の声](people-after-mobile-birthday-inner.png) / [お知らせ](people-after-mobile-birthday-notice.png) / [結果](people-after-mobile-birthday-result.png) / [アオイ](people-after-mobile-birthday-aoi.png) |

修正前の誕生日の実画面と、F3 の高校訪問の前後画像は未採取。旧セーブの進行と受験時の会話の分岐は下記の回帰テストで確認した。

## 回帰テスト

- `life-personality.test.ts` で、父母が家族として始まり、旧セーブにあるそれぞれの思い出、母の入試準備の支援、他の人物の関係値を保つことを確認した。
- `story-contact-exchange.test.ts` で、入学式前に先行してアオイが名乗らないこと、隣接した最初の一度だけ自己紹介と連絡先交換を行うこと、保存再開時の重複防止を確認した。
- `jh-gift.test.ts` で、関係値の前後、部活の希望を決める前、教室の外、旧セーブ、準備途中と完了後からの再開を確認した。`story.test.ts` は、誕生日を祝う安全経路と見送る危険経路の両方で最終ステージまで進める。
- `dialog-log.test.ts` で、同じ会話中の人物・心の声・地の文・通知が、その行で表示した話者のまま記録されることを確認した。
- `npc-dialogue.test.ts` で、台詞が順に変わっても関係値やマップ定義に変化がないこと、見学・受付・試験日と二次試験・結果待ち・合格後・入学式・授業・放課後で高校の会話が変わることを確認した。
