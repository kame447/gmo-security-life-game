# 主人公の全年代と犬の散歩の描画確認

`3732366` の実描画を確認した記録。主人公はタイプA（元の短い茶髪）とタイプB（おかっぱ）について、導入・中学・高校制服・高校私服・大学・社会人・高齢就労・老後の8段階を扱った。

| 確認対象 | 目視した範囲 | 記録 |
| --- | --- | --- |
| 主人公 | 16外見 × 8方向 × 20動作コマ = 2,560コマ | `manifest.json`、`review.json`、`profile-000.png`〜`profile-015.png` |
| 犬の散歩 | 8方向 × 待機1・歩行4 = 40組の人・犬・リードの合成描画 | `dog-all-frames.png`、`dog-capture.json` |
| 散歩の実場面 | 町の歩道上、右下向き・左上向きの2場面 | `dog-scene-se.png`、`dog-scene-nw.png` |

主人公の中学A/B（320コマ）は親ディレクトリの代表12外見の確認と重複する。この記録で新たに追加した範囲は14外見・2,240コマ。カスタマイズ可能な全髪型・全配色の組合せを目視したという意味ではない。

人物一覧は `humanPixels` の実際の整数画素を2倍の矩形として描画した。足元確認のため半透明の接地影だけ省略し、人体・服・自転車は省略していない。左側は待機・歩行・走行・自転車0、右側は自転車1〜3・着席・読書・犬散歩のコマ。各側の列は南、南東、東、北東、北、北西、西、南西。

犬の記録は Chromium 上で実際の `projectedTraffic` が返す人物・リード・犬を合成した。実場面は通常の `Renderer` と `AmbientLife` を使い、姿勢とカメラを固定したもの。経路の往復、停止、当たり判定、イベントの通しプレイの代わりではない。表示画像を開いた結果とハッシュは各JSONに保存している。

## 再描画

リポジトリの `game` で依存関係がインストール済み、PythonにPillowが入っている環境で実行する。出力先を別の一時ディレクトリにし、確認済み画像を上書きしない。

```bash
cd game
./node_modules/.bin/esbuild ../docs/review/isometric-detail-polish-20261207/people/player-ages/export-frames.ts --platform=node --format=esm --bundle --outfile=/tmp/gmo-export-frames.mjs
node /tmp/gmo-export-frames.mjs players .. /tmp/gmo-player-pixels
python ../docs/review/isometric-detail-polish-20261207/people/player-ages/render-frames.py /tmp/gmo-player-pixels /tmp/gmo-player-images
```

同じスクリプトの第1引数を `../docs/review/isometric-detail-polish-20261207/people/all-frames/manifest.json` にすると、保存済み全280外見のプロファイルから同じ160コマを再描画できる。NPCの `profile-000.png` はこの再現手順で元のPNGとバイト単位で一致した。フォントはDejaVu Sansを使用し、別環境では `--font` でファイルパスを指定できる。

`capture-dog.mjs` は `SLG_URL`（開発サーバーURL）と任意の `SLG_BROWSER_PATH`（Chromium実行ファイル）を環境変数として受け取り、Playwrightで実描画を取得する。`SLG_REVIEW_OUT` で別の出力先を指定でき、省略すると新しい一時ディレクトリに保存する。再実行した記録は未目視の状態になり、今回の確認済み記録を自動では上書きしない。ソースのコミットIDは実行時に取得する。別の checkout を描画する場合は、その開発サーバーURLと `SLG_SOURCE_ROOT` を同じ checkout に合わせる。ゲーム状態の保存や本番コードの変更は行わない。
