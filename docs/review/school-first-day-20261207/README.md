# 入学初日の演出レビュー（2026-12-07）

PR #274、既存Issue #85・#100の入学初日に関する試遊指摘への対応。対象は中学・高校の両方。

## 確認する流れ

学校の入口から教室へ歩き、自分の席を調べる。担任が入室し、短い自己紹介と体育館への案内をする。会話を閉じるとクラスが二列になり、廊下を経由して体育館の自席まで自動で移動する。式はゲーム画面の通常の会話で進み、従来の式の映像は再生されない。

入口・廊下に生徒と案内の先生を配置し、初日には看板・花・飾りを表示する。体育館は42×32タイル、3クラス・72席。主人公と生徒NPC71人が参加する。通常日には会話と装飾を切り替える。

- [初日から試す確認ページ](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/review/school-first-day/index.html)
- [実装仕様](../../features/school-first-day.md)
- [実操作検証スクリプト](../../../game/scripts/e2e-school-procession.mjs)

確認ページは中学・高校の専用の保存枠を使用する。通常のプレイデータを上書きせず、入口から変更部分を試せる。
中学のPCボタン・高校のスマホ相当のボタンを実際に操作し、正しい年代・入口への遷移、自動保存後と再読み込み後の通常セーブの保持、ブラウザ例外がないことを確認した。

## 実施結果

| 対象 | 結果 | 保存と再読み込み |
| --- | --- | --- |
| PC・中学 | 入口→教室着席→先生入室→廊下の二列移動→体育館着席→式終了まで成功 | 先生の入室中 |
| PC・高校 | 同上 | 先生の入室中 |
| スマホ相当・中学 | 同上。カメラ修正後にも再検証成功 | 廊下の移動中 |
| スマホ相当・高校 | 同上。カメラ修正後にも再検証成功 | 廊下の移動中 |

PCは1280×800、スマホ相当は390×844のChromiumで検証した。実機での確認ではない。操作・会話送り・保存には通常のキー／タッチ操作を使い、演出の待ち時間だけブラウザの時計を進めた。検証用データは独立した保存枠に用意している。

演出中の移動・自宅へ戻る操作を止めること、保存画面を開いている間は行進が止まること、式後に移動とメニューが使えることも確認した。スマホの先生入室では、先生と主人公の両方が画面に収まる座標検査と画像確認を実施した。

型検査・本番ビルドが成功。統合後に進行・保存・入力制御・階段描画を含む5ファイル70テストが成功した。さらに学校の配置、人物描画、接地・マップ整合性の関連検査も成功した。全テストの高並列実行は描画検査の時間超過があったため中断し、該当検査を低並列で再実行して元の制限時間内で成功を確認した。全スイート完走や人生全編の通し操作を確認したという結果ではない。

既存ブランチで並行して追加された操作モード切替と階段の一体化（`5044243`まで）を取り込んで、型検査・本番ビルド・関連テストを実施した。

## 画像と記録

以下は既存の限定公開プレビューに置く確認資料。閲覧範囲は変更していない。

- [入口の人物と装飾](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/review/school-first-day/entrance.png)
- [廊下の二列移動](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/review/school-first-day/procession.png)
- [スマホ相当の先生入室](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/review/school-first-day/mobile-teacher.png)
- [スマホ相当の体育館](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/review/school-first-day/mobile-ceremony.png)
- [体育館の舞台と生徒](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/review/school-first-day/gym-front.png)（描画確認用に画角を調整した画像）
- [4ケースの実操作結果](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/review/school-first-day/results.json)
- [カメラ修正後のスマホ再検証結果](https://gmo-life-isometric-20261206.shochinman77.chatgpt.site/review/school-first-day/mobile-camera-results.json)

## 再実行

```sh
cd game
npm run typecheck
npx vitest run tests/school-procession.test.ts tests/story-school-entrance.test.ts tests/story-save-progression.test.ts tests/ui-controller.test.ts tests/isometric-interior.test.ts --maxWorkers=2
npm run build
```

ブラウザ検証は通常の開発サーバを起動し、`SLG_URL=http://127.0.0.1:5173 node scripts/e2e-school-procession.mjs` を実行する。必要に応じて `SLG_BROWSER_PATH` と `SLG_BROWSER_ARGS` を指定する。`SLG_DEVICE=mobile`、`SLG_SCHOOL=school` で対象を限定できる。
