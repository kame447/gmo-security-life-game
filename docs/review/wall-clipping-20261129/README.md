# 屋内壁クリッピングのレビュー

[PR #81 のレビュー](https://github.com/kame447/gmo-security-life-game/pull/81) と [Issue #15](https://github.com/kame447/gmo-security-life-game/issues/15) の再現確認です。テストはリポジトリの画像と実際の Canvas レンダラーを使います。

`game/` で、ローカルターミナルを2つ開いて順に実行します。

```sh
npm run dev -- --host 127.0.0.1 --port 5181 --strictPort
```

```sh
SLG_URL=http://127.0.0.1:5181 SLG_SHOTS=../docs/review/wall-clipping-20261129 npm run test:e2e -- --wall-clipping
```

2026-11-29にMac実Chromiumで壁・人物の画素照合、動的な壁の絵差し替え、衝突判定とカメラ位置のE2Eがすべて成功しました。絵の差し替えは、既に読み込まれているスプライトのCanvasを実行中に描き替えて確認しています。実際のPNGネットワーク遅延デコード自体は単体テストの責務です。

Playwright の Chromium が未導入の場合は `npx playwright install chromium` で準備します。Mac サンドボックスでは Vite のループバック待ち受けと Chromium の Mach ポートで権限エラーを確認したため、上記はローカルターミナルから実行してください。

| 出力 PNG | 確認箇所 |
| --- | --- |
| `classroom-northwest` / `classroom-northeast` | 教室の北西・北東角で、外壁に頭がはみ出さず、室内側の頭と足が見える |
| `home-beside-partition` / `home-in-front-of-partition` | 間仕切りの横と手前で頭・胴・足が見える |
| `neighbor-station-west` / `neighbor-station-east` / `neighbor-station-south-mat` | 左右と南の外壁が人物を隠し、出口マット内の足が見える |
| `school-partition-fallback` / `school-partition-loaded` | テスト用の間仕切りに載せた学校の黒板と窓のCanvasを実行中に更新した場合、オーバーレイが古い状態で残らない |
| `school-blackboard-loaded` | 読み込み後の黒板・窓を教室の奥壁に配置した際の重なり |

各ファイル名に `.png` が付きます。壁・人物の画素比較、出口の往復イベント、3px 余る高さでのカメラ位置も検査します。通常の探索 E2E は `SLG_URL=http://127.0.0.1:5181 npm run test:e2e` で実行できます。
