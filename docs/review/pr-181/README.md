# PR #181 授業・初出勤の映像と中学の部活体験

PC は 1280×800、スマホは 390×844 のタッチ画面。修正前は #180 統合後の main `9e59ce1c`、修正後は #181 と #180 の統合 `ad1d5fab` で、同じ保存記録から「つづきから」を選んだ。大学の初回講義は初回の検証で取得した画面を掲載している。

## A10 部活体験

| 場面 | PC | スマホ |
| --- | --- | --- |
| 修正前のパス練習 | [PC](before-club-pc.png) | [スマホ](before-club-mobile.png) |
| 体験選択と入部希望 | [PC](club-menu-pc.png) | [スマホ](club-menu-mobile.png) |
| サッカーでパスをつないで得点 | [PC](soccer-pc.png) | [スマホ](soccer-mobile.png) |
| バスケのシュートがネットを通る | [PC](basketball-pc.png) | [スマホ](basketball-mobile.png) |
| 町の風景を描き上げる | [PC](drawing-pc.png) | [スマホ](drawing-mobile.png) |
| 鍵盤でアオイと音を合わせる | [PC](music-pc.png) | [スマホ](music-mobile.png) |
| 保存から再開したあとの能力と人間関係 | [運動部](club-resumed-pc.png) | [文化部](club-resumed-mobile.png) |

4種目を試し、完走とスキップの両方で結果が読めることを確認した。能力・人間関係・入部選択への反映は入部届を出したときだけ起きた。提出してから保存し、再開後に選択と履歴が1件だけ残ることを確認した。

## A-映像 授業と初出勤

| 場面 | 修正前 PC ／ スマホ | 修正後 PC ／ スマホ |
| --- | --- | --- |
| 中学で担任に話しかける | [PC](before-lesson-pc.png) ／ [スマホ](before-lesson-mobile.png) | [PC](class-lesson-pc.png) ／ [スマホ](class-lesson-mobile.png) |
| 大学の初回講義 | | [PC](university-lecture-pc.png) ／ [スマホ](university-lecture-mobile.png) |
| オフィスで先輩に話しかける | [PC](before-work-pc.png) ／ [スマホ](before-work-mobile.png) | [PC](first-workday-pc.png) ／ [スマホ](first-workday-mobile.png) |

PC は Esc、スマホは「映像をスキップ」をタップし、会話と選択に戻れた。授業の再生中に再読み込みすると、選択の確定前から再開できた。初出勤は選択後に「保存してタイトルへ」から再開し、初出勤の履歴1件で次の出来事へ進めた。動きを減らす設定では、各カットの静止画と字幕を表示した。320×568 でも 44px 以上のボタンが画面に収まり、タップで進めた。

[狭い画面の授業](lesson-narrow.png)・[狭い画面の部活体験](soccer-narrow.png)・[狭い画面の初出勤](work-narrow.png)

## 検証の起点

画像の取得時は、旧 `game/scripts/e2e-rich-life.mjs` でタイトルから各年代を通し、既存の位置合わせ補助を使って担任・職場の先輩の前へ進んだ。前後比較は、その場でゲームの保存ボタンから作った記録を読み込んで実施した。話しかける操作、映像の操作、入部届、保存、再開は画面から操作した。能力・選択履歴・映像の状態は読み取りで確認した。

現行のブラウザ回帰テストは `game/scripts/e2e-life-events.mjs`。担任・職場の先輩に会う直前のテスト用セーブから、PC とタッチで進める。

`game/tests/story-cutscenes.test.ts` は再生順、提示できない場合の継続、部活の効果と保存を検証する。入学式の表示と通学後の流れは、共通プレイヤーを呼び出す [#183](https://github.com/kame447/gmo-security-life-game/pull/183) で検証を続ける。
