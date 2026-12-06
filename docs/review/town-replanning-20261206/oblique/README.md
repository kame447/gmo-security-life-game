# 建物の斜め描画と裏通路の確認（2026-12-06）

本町41棟・隣町25棟、計66棟の外観と接地範囲を修正した実ゲームの記録です。元の16pxタイルと個別の外観を保ち、屋根・正面・右側面を別々のドットの面として描きます。

建物の上半分は通行できる裏側の地面、下半分程度は建物の接地範囲です。主人公・固定NPC・歩行NPCは建物の裏で隠れ、正面へ回ると前に描かれます。入口、移動方向、建物の配置座標は維持しています。

## 実画面

| 裏へ入る前 | 建物の裏を通過中 | 反対側へ出た後 |
| --- | --- | --- |
| ![本屋の左側](pc-main-bookstore-before-rear.png) | ![本屋の裏では屋根と壁に隠れる](pc-main-bookstore-behind.png) | ![本屋の右側へ出る](pc-main-bookstore-after-rear.png) |

主人公はキー操作で左から右へ歩いています。中央の画像では建物に隠れており、別の場所へ移動したり削除したりしていません。比較中は撮影スクリプトだけでカメラを建物に固定しています。

| 本町の主要施設 | 隣町の主要施設 |
| --- | --- |
| ![本町](after-town-main-facilities-1.png) | ![隣町](after-town-neighbor-facilities-1.png) |

[本町全体](after-town-main.png) / [隣町全体](after-town-neighbor.png) / [スマホで建物の裏](mobile-main-bookstore-behind.png) / [スマホで正面の壁](mobile-main-bookstore-front.png)

住宅の外観一覧：[本町1](after-town-main-homes-1.png) / [本町2](after-town-main-homes-2.png) / [本町3](after-town-main-homes-3.png) / [隣町1](after-town-neighbor-homes-1.png) / [隣町2](after-town-neighbor-homes-2.png)

## 確認内容

- 全66棟で、主人公が建物の裏を横断でき、下側の壁を通り抜けず、有効な入口だけ開いていることを自動検証。
- 全66棟で、玄関側から側道を通って裏へ回れることと、NPCの実際の経路探索でも裏を横断できることを検証。
- 主人公・固定NPC・歩行NPCについて、裏では建物より先に、正面では後に描く順序を検証。接地範囲が画面外でも、画面内の屋根が消えないことも検査。
- PCのキー入力とスマホのタッチ入力で、本町の本屋・コンビニ、隣町の本屋・大学の裏を横断し、正面の壁で停止する計8ケースを実行。結果は [操作記録](walkbehind-manifest.json)。
- 屋外エディタのPC・スマホ縦横の実操作24項目に成功。移動、Undo/Redo、入口・帰還先の連動、入退店、保存・再起動、屋内外3ファイル同時保存を含む。配置検証中央値38.5ms（既存基準50ms以内）。
- エディタデータ検証、TypeScript型検査、本番ビルド、必須Node CLI38件は成功。
- ローカル全体Vitestは198ファイル2551件を実行し、2544成功・旧仕様依存6失敗・既存の期待された失敗1件。接地範囲への変更に合わせて監査と期待値を修正し、該当20件の再試験はすべて成功。最終headの全体結果は [PR #226のチェック](https://github.com/kame447/gmo-security-life-game/pull/226/checks) を参照。

## 出典と再現

描画・衝突の実装は `a4ea7b082c92f8ebc8e37dd80788fbacb881c305`。同じソースを試遊用Macへ反映し、`http://127.0.0.1:5466/` の実ゲームをキーとタッチで操作して撮影しました。ブラウザの新しいコンテキストを使用し、利用者の保存データには触れていません。

```sh
# リポジトリのルートから実行。
node docs/review/town-replanning-20261206/capture.mjs --phase after --out docs/review/town-replanning-20261206/oblique
SLG_URL=http://127.0.0.1:5466 node docs/review/town-replanning-20261206/capture-oblique.mjs --out docs/review/town-replanning-20261206/oblique
```

全体図・個別外観は [撮影一覧](after-manifest.json)、実入力の結果は操作記録へ保存しています。親フォルダの画像は、今回の斜め描画・裏通路追加より前の記録です。
