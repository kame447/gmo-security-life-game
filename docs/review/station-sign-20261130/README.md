# 駅の「のりば」看板の文字はみ出し修正（PR #111・試作）

## 何を直したか
- 修正前: 16px の tile の内側 12px の板に `bold 6px` で「のりば」（約18px）を描いており、はみ出して潰れていた。
- 修正後（2版目）: 建物の看板と同じドット文字 `sign-font.ts`（10×10）で「のりば」を描く。1 tile に入らないため、板を横3 tile（48x14）にし、中央が `T.BOARDING_SIGN`、両隣の床の tile（`T.PLATFORM`）が板の左右を描く。見た目は暫定。
  - 1版目の自作5pxの文字は「の」が「@」のように見えて読めなかったため廃止。
  - `sign-font.ts` に「の」「は」（「ば」は「は」に濁点）を同じ作法で追加。
- 地図データ・当たり判定・看板の名前と台詞は変えていない（両隣の tile は歩ける床のまま。見た目だけ板の下になる）。変更は `boarding-sign.ts`（新規）、`ground.ts` の数行、`sign-font.ts`（文字の追加）。

## おりばの看板について
両方の駅の共通ホームに「おりば」の看板を追加した。乗降の位置は変えず、ドアから左右3タイルにそれぞれの案内を配置する。板は横3タイル、中央のみ通行不可。乗車操作・改札・切符の処理は変更しない。

## 画面の比較
| | 修正前 | 修正後 |
|---|---|---|
| PC 1280x800 | desktop-before.png | desktop-after.png |
| スマホ縦 390x844 | mobile-before.png | mobile-after.png |

スマホ縦は画面が狭く拡大率が 1 倍になるため、看板自体が小さく表示される（文字は板の内側に収まる）。

## 撮り方
```
cd game && npm ci && npx vite --port 5314 --strictPort --host 127.0.0.1
node docs/review/station-sign-20261130/capture.mjs <before|after>   # 別のターミナルで
```
確認後は Vite を止める。

## 実操作で確認する
`gh pr checkout 111 && cd game && npm ci && npm run dev` の後、`/?skipOpening=1` を開き、駅（まちのえき）に入ってホームの看板を見る。
