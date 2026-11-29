# 駅の「のりば」看板の文字はみ出し修正（PR #111・試作）

## 何を直したか
- 修正前: 16px の tile の内側 12px の板に `bold 6px` で「のりば」（約18px）を描いており、はみ出して潰れていた。
- 修正後: 5px 四方のドット絵の文字を矩形で描く（1行目「のり」、2行目「ば」）。板を tile 全幅（16x14）に広げ、文字は内側の面（14x12）に収まる。見た目は暫定。
- 変更は `game/src/render/boarding-sign.ts`（新規）と `ground.ts` の `T.BOARDING_SIGN` 数行のみ。看板の名前・台詞・当たり判定は変えていない。

## おりばの看板について
`git grep` で main・#93・#106 のどれにも「おりば」の文字列は無い。到着側の看板も無く、**おりばの看板は未実装**（追加するかは利用者の判断）。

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
