# 条件によって入れ替わる人物の役割修正

旧 `3732366` の全コマ目視で、転職後の同僚とゲーム課金の相談に来る姉の外見が役割に合わないことを発見した。修正版は `91e3573`。

| 旧外見インデックス | 原因 | 修正した描画 |
| --- | --- | --- |
| 278 | 転職後の条件配置が `friend` を使い、子どもの年齢・橙色の上着を継承 | 別人として成人の顔・体格、波髪、眼鏡、灰緑の仕事用ブレザーを個別定義 |
| 272〜275 | 子どもと姉が同じ配置IDを使い、姉にも子どものシャツ・短パン定義が適用 | 姉の成人の顔・体格、流した髪、カーディガンと長いスカートを個別定義 |

既存の会話・配置ID・イベントキー・条件は変更していない。元の会社の同僚と子どもの外見も変更していない。実際の `STORY_EXPERIENCES` 配置をたどる回帰テストを追加し、人物関連15テストと型検査が成功した。

旧280外見の各配置と年代の全組合せを再評価した `compatibility.json` では、275外見の全プロファイルJSONが同一で、変わった外見は上記5件のみ。`human.ts` のSHA-256も旧版と同一である。旧280枚と旧目視結果は `../all-frames/` に保持し、不変275外見の確認を引き継ぐ。変更5外見はこのディレクトリの各160コマ、計800コマを新しい描画で目視した。

`manifest.json` の `priorIndex` で旧外見に対応する。`review.json` に今回の目視、`before/` に発見時の5枚の複製、`compatibility.json` に全280外見の比較結果がある。新5枚の確認と旧275枚の確認を合成した範囲は280外見・44,800コマであり、旧800コマを足して水増ししない。

## 再現

`91e3573` を含むソースで、リポジトリの `game` から実行する。出力先は別の一時ディレクトリを使う。

```bash
./node_modules/.bin/esbuild ../docs/review/isometric-detail-polish-20261207/people/role-fixes/audit-profiles.ts --platform=node --format=esm --bundle --outfile=/tmp/gmo-audit-profiles.mjs
node /tmp/gmo-audit-profiles.mjs .. /tmp/gmo-role-audit
./node_modules/.bin/esbuild ../docs/review/isometric-detail-polish-20261207/people/player-ages/export-frames.ts --platform=node --format=esm --bundle --outfile=/tmp/gmo-export-frames.mjs
node /tmp/gmo-export-frames.mjs /tmp/gmo-role-audit/profiles.json .. /tmp/gmo-role-pixels
python ../docs/review/isometric-detail-polish-20261207/people/player-ages/render-frames.py /tmp/gmo-role-pixels /tmp/gmo-role-images
```

再描画は目視確認そのものではない。スクリプトを動かしただけでは新しい版の目視完了とは扱わない。

## 条件配置された2人の実画面と会話

修正版 `91e3573` の通常ゲーム画面で、転職後の同僚と姉をそれぞれ表示した。[scene-review.json](scene-review.json) に目視結果、[scene-capture.json](scene-capture.json) に配置・会話イベント・画像のSHA-256を記録した。各人物についてゲーム全景、拡大表示、会話、選択肢の4枚、計8枚を確認している。

| 人物 | 外見・家具との重なり | 通常のZキーで開いた会話 |
| --- | --- | --- |
| 新しい職場の同僚 | 成人の体格・眼鏡・仕事用ブレザー。机の間に立ち、手前のモニターとの前後関係が正しい | 配置ID `office-colleague` から `story.optional.work.break`。マップ名は「新しい職場の同僚」、既存イベントの話者名は「同僚」 |
| 姉 | 成人の体格・流した髪・カーディガンと長いスカート。食卓の奥に立ち、台所の母とも別人として見分けられる | 配置ID `later-game-family` から `story.later.nephew-game`。「姉」が話し、「甥のゲーム課金」の選択肢を表示 |

両方とも条件付きの配置は1件で、家具の当たり判定へのめり込み、ブラウザーの実行エラー、通常のセーブ領域の変更はなかった。この検査は分岐条件を設定した専用セーブからの実画面・会話検査で、最初からの通しプレイではない。最後の選択肢は表示まで確認し、選択していない。

最終コミット `2926097dbeb337fbde0a93088da21a1f664c3617` と撮影元 `91e35736cd95a4299b4de2282db72a2ea7090a19` の `game/src` 差分は、カットシーン用の `scenes/isometric-art.ts` だけである。この2つの通常ゲーム場面が使う人物プロファイル・人物描画・条件配置・室内・会話処理は同一なので、撮影元を変更せず、この記録を最終版にも引き継ぐ。カットシーン自体の最終確認は別の[特殊姿勢の記録](../special-gestures/README.md)にある。

### 実画面検査の再現

`game` の依存関係を導入済みのリポジトリで、ルートから以下を実行する。Chromiumのパスは利用環境に合わせ、出力先には新しいディレクトリを指定する。

```bash
SLG_BROWSER_PATH=/tmp/chromium SLG_SHOTS=/tmp/role-scenes-recapture node docs/review/isometric-detail-polish-20261207/people/role-fixes/capture-scenes.mjs
```

[capture-scenes.mjs](capture-scenes.mjs) は自分でViteを起動し、実行時のコミットとソースSHAを記録する。`game/src` に未コミットの変更がある場合や、出力先に既存の `scene-capture.json` がある場合は停止する。2人それぞれに独立したブラウザー環境と検査用セーブを使い、通常ゲームの読み込み・配置処理・Zキー操作を通す。既存サーバーを使う場合だけ `SLG_URL` を指定する。
