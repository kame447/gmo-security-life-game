# 人物と会話の確認

[Issue #85 の A2・A7・B3・B4・B5](https://github.com/kame447/gmo-security-life-game/issues/85#issuecomment-7453586212)、[F3](https://github.com/kame447/gmo-security-life-game/issues/85#issuecomment-7453802763)

初回の修正前は `2fc4e0a9`。修正後の画像は #180 を取り込んだ `6456a04f` で撮り直した。PC は 1280×800 のキーボード操作、スマホは 390×844 の方向パッドとタップ操作で確認した。ブラウザ内ではマップの位置と進行を読み取って操作を案内し、プレイヤーの位置や保存内容は書き換えていない。

| 項目 | 操作と確認 | PC | スマホ |
| --- | --- | --- | --- |
| A2 | ゲーム開始後に「成長」を開く。序章の開始から、父と母の両方が家族欄に出る | [前](people-before-desktop-family.png) / [後](people-after-desktop-family.png) | [前](people-before-mobile-family.png) / [後](people-after-mobile-family.png) |
| A7 | 公園でハルに近づく。修正前は頭上の名前と話しかける操作で、修正後は自動で自己紹介が始まる | [前・頭上](people-before-desktop-park-approach.png) / [後・接近](people-after-desktop-park-approach.png) / [後・自己紹介](people-after-desktop-park-hello.png) | [前・頭上](people-before-mobile-park-approach.png) / [後・接近](people-after-mobile-park-approach.png) / [後・自己紹介](people-after-mobile-park-hello.png) |
| B3 | 序章で父に続けて二度話しかける。同じ場所で二つの台詞が順に出る | [前・1回目](people-before-desktop-father-0.png) / [前・2回目](people-before-desktop-father-1.png) / [後・1回目](people-after-desktop-father-0.png) / [後・2回目](people-after-desktop-father-1.png) | [前・1回目](people-before-mobile-father-0.png) / [前・2回目](people-before-mobile-father-1.png) / [後・1回目](people-after-mobile-father-0.png) / [後・2回目](people-after-mobile-father-1.png) |
| B5 | 母からスマホを受け取る。開き方の案内を「お知らせ」として表示する | [前](people-before-desktop-phone-speaker.png) / [後](people-after-desktop-phone-speaker.png) | [前](people-before-mobile-phone-speaker.png) / [後](people-after-mobile-phone-speaker.png) |

公園では「保存する」を押して再読み込みし、会話せずに再開することと、ハルの連絡先が1件あることを確認した。[PC の再開](people-after-desktop-park-resume.png) / [スマホの再開](people-after-mobile-park-resume.png)

父の自転車点検は、追補前の `6a752b37` と比較した。自宅1階で父に話しかけて前後のタイヤを点検した。主人公の行動は「結果」、父の助言は「お父さん」と表示される。両端末で保存して再読み込みし、選んだ点検の記録が残り、父に話しかけても同じ点検が再発しないことを確認した。[PC 前](people-before-desktop-b5-father.png) / [PC 後](people-after-desktop-b5-father.png) / [スマホ前](people-before-mobile-b5-father.png) / [スマホ後](people-after-mobile-b5-father.png)

## 中学での交流と誕生日

修正前は PC とスマホとも、通常プレイで作った入学式当日のセーブから再開した。帰宅部を選び、アオイとの最初の交流で関係値が1点のまま、ハルからの誘いとアプリの設定を終えた。アオイに声をかけると誕生日を祝う選択肢が出た。準備を選んで保存し、再読み込みしてアオイに話しかけると、贈り物の選択に続いた。

PC で序章のお使い、自転車の注文、入学式まで進めた。スマホはそのプレイで作った入学式当日の保存データから再開した。両端末で教室のアオイに近づき、帰宅して自室で休み、翌週に帰宅部を選んだ。自己紹介だけの時点では昼休みの交流が出る。相手の趣味を聞き、次に話しかけたときにお祝いを選べた。

贈り物の準備を選ぶと、主人公の考えと操作の案内が別の欄名で出る。保存・再開後にカードを渡すと、手渡した結果とアオイの台詞が順に出る。もう一度保存・再開し、同じ相手に話しかけても誕生日が繰り返されないことを確認した。

| 場面 | PC | スマホ |
| --- | --- | --- |
| 修正前の誕生日 | [関係値1点で準備](people-before-desktop-birthday-before-threshold.png) / [保存後に再開](people-before-desktop-birthday-resume.png) | [関係値1点で準備](people-before-mobile-birthday-before-threshold.png) / [保存後に再開](people-before-mobile-birthday-resume.png) |
| 自己紹介、条件達成の前後 | [自己紹介](people-after-desktop-aoi-hello.png) / [条件前](people-after-desktop-birthday-before-threshold.png) / [条件後](people-after-desktop-birthday-ready.png) | [自己紹介](people-after-mobile-aoi-hello.png) / [条件前](people-after-mobile-birthday-before-threshold.png) / [条件後](people-after-mobile-birthday-ready.png) |
| 会話の話者 | [心の声](people-after-desktop-birthday-inner.png) / [お知らせ](people-after-desktop-birthday-notice.png) / [結果](people-after-desktop-birthday-result.png) / [アオイ](people-after-desktop-birthday-aoi.png) | [心の声](people-after-mobile-birthday-inner.png) / [お知らせ](people-after-mobile-birthday-notice.png) / [結果](people-after-mobile-birthday-result.png) / [アオイ](people-after-mobile-birthday-aoi.png) |

## 高校入試の通常会話

ゲームのローカル確認メニューにある「コース選びから始める」から始めた。修正前の PC 版で学校案内を読み、普通科に出願して受験票を受け取った。本町駅で切符を買って隣町まで乗車し、隣町高校の1年1組まで歩いて保存した。比較はこの操作で作った受付前のセーブから始めた。

両端末で同じ生徒に話しかけ、先生に受験票を見せてからもう一度話しかけた。保存して再読み込みし、試験前の会話が出ることを確認した。指定の席を調べて受験し、スマホの合格通知を読んで先生に話したあと、同じ生徒の会話を確認した。修正前は四つの場面で「次の授業まで少し時間があるね」と表示された。修正後の話者欄は受付と試験開始前の待機では「受験生」、合格後は「見学に来た生徒」となり、合格後の台詞には入学の準備が出る。

| 場面 | PC | スマホ |
| --- | --- | --- |
| 受付前 | [前](people-before-desktop-f3-reception.png) / [後](people-after-desktop-f3-reception.png) | [前](people-before-mobile-f3-reception.png) / [後](people-after-mobile-f3-reception.png) |
| 受付後、試験開始前 | [前](people-before-desktop-f3-exam.png) / [後](people-after-desktop-f3-exam.png) | [前](people-before-mobile-f3-exam.png) / [後](people-after-mobile-f3-exam.png) |
| 試験開始前から保存再開 | [前](people-before-desktop-f3-resumed.png) / [後](people-after-desktop-f3-resumed.png) | [前](people-before-mobile-f3-resumed.png) / [後](people-after-mobile-f3-resumed.png) |
| 合格通知を読んだ後 | [前](people-before-desktop-f3-admitted.png) / [後](people-after-desktop-f3-admitted.png) | [前](people-before-mobile-f3-admitted.png) / [後](people-after-mobile-f3-admitted.png) |

## 回帰テスト

- `life-personality.test.ts` で、父母が家族として始まり、旧セーブにあるそれぞれの思い出、母の入試準備の支援、他の人物の関係値を保つことを確認した。
- `story-contact-exchange.test.ts` で、入学式前に先行してアオイが名乗らないこと、隣接した最初の一度だけ自己紹介と連絡先交換を行うこと、保存再開時の重複防止を確認した。
- `jh-gift.test.ts` で、関係値の前後、部活の希望を決める前、教室の外、旧セーブ、準備途中と完了後からの再開を確認した。`story.test.ts` は、誕生日を祝う安全経路と見送る危険経路の両方で最終ステージまで進める。
- `dialog-log.test.ts` で、人物・心の声・地の文・通知が表示時の話者名で記録され、父の自転車点検と進路相談、進路の先輩との模擬面接でも直接の台詞に話者名が付くことを確認した。
- `npc-dialogue.test.ts` で、台詞が順に変わっても関係値やマップ定義に変化がないこと、見学・受付・試験日と二次試験・結果待ち・合格後・入学式・授業・放課後で高校の会話が変わることを確認した。旧形式の保存から、退職と嘱託での継続勤務に応じて会社の会話が変わることも確認した。
