# 中学・高校の校舎内レビュー

[Issue #100](https://github.com/kame447/gmo-security-life-game/issues/100) のDraft案。1階に1年生、2階に2年生、3階に3年生の教室を3室ずつ配置した。中学の校庭と校舎外観は既存の屋外マップを使う。

## 開き方と操作

`game/` で `npm run dev` を実行する。以下は既定ポートで起動した場合のURL。

| 確認する場所 | 開き方 |
| --- | --- |
| 中学校 | [中学校の玄関前から始める](http://127.0.0.1:5173/?review=1&schoolReview=junior-high)。正面へ進むと1階の廊下へ入る |
| 高校 | [高校の1階から始める](http://127.0.0.1:5173/?review=1&schoolReview=high-school)。玄関側から1階廊下を探索できる |
| 本編の序章 | [自宅から序章を始める](http://127.0.0.1:5173/?skipOpening=1&story=1)。お使いでは、町の学校入口 → 1階廊下の「1-1」 → 先生の順に地図の印をたどる |

レビュー用URLでは読み込み・書き込みともにゲームのセーブを使わない。序章のURLは通常の保存を使うので、既存データがある場合は別ブラウザープロファイルで確認する。

1. 矢印キーまたは WASD で歩く。スマホでは「タッチそうさ」から方向ボタンを出す。
2. 廊下左の掲示板に向かい、Z またはタッチ操作の「A」で校舎案内を読む。上側のドアは左から1組、2組、3組。
3. ドアを通って教室に入り、机の間を歩く。先生・生徒に話しかけたり、掲示板を調べたりできる。下側のマットから元の廊下へ戻る。
4. 廊下右の「↑2F」「↑3F」で上り、「↓2F」「↓1F」で下りる。階段間の踊り場に着く。中学では、1階下側の玄関マットから町に戻る。

## 配置図

ゲームの地形・配置・ドット絵描画コードから生成した静止画。HUD・主人公・遷移マーカー・ブラウザーのカメラ表示は含まれない。看板は静止画用の字形で描画し、教室家具は手続き描画を使用した。

| 中学1階の玄関と廊下 | 中学1年1組 |
| --- | --- |
| ![玄関マット、3教室へのドア、右側の上り階段](junior-high-1f-map.png) | ![1年1組の黒板、教卓、机、窓、掲示板、先生と友達](junior-high-class-1-1-map.png) |

| 高校2階の廊下 | 高校3年3組 |
| --- | --- |
| ![2階の教室3室への入口と、右端の上り下りの階段](high-school-2f-map.png) | ![3年3組の机の後列、掲示板、収納と生徒](high-school-class-3-3-map.png) |

2026-11-29、Macの実Chromiumで中学の全9教室・高校の全9教室・各校の階段往復を確認し、PC版2校とスマホ縦版の高校で3シナリオが成功しました。画像は screenshots/ に保存済みです。再実行する場合は、`game/` で開発サーバーを起動後、次でPC・スマホ幅の操作テストと画面採取を行える。

```sh
SLG_OUTPUT=../docs/review/school-campus-20261129/screenshots node scripts/e2e-school-campus.mjs
```

## マップとストーリーの接続

- 各校の廊下は25×8、教室は18×12タイルのレビュー用寸法。廊下・教室・町はそれぞれ別エリア。
- 中学は `school-corridor-1f` から3階までと9教室の計12エリア。1年1組は既存の `school-classroom-interior`。先生・友達のイベントキー、立ち位置、既存家具の座標を引き継ぐ。町からの `school-enter` と町へ戻る `school-exit` は玄関に対応する。
- 序章の開始地点は自宅2階。先生のお使いは `school.teacher` で達成する。場所で始まる既存の中学イベントは1年1組に到着してから発生する。学年ごとの本編イベント配置は今後の検討。
- 高校は `school-preview-high-school-*` の12エリア。既定の `buildWorld()` は25エリアで、高校プレビューを追加すると37エリア。高校プレビューの玄関は屋内の開始点として使う。
- 高校の外観・町や駅への接続・正式ID・ストーリーの仮置き解除は i2rin 担当の [Issue #86](https://github.com/kame447/gmo-security-life-game/issues/86) と調整後に扱う。


## 2026-11-29 の実ゲーム画面

![中学校の玄関と1階の廊下](screenshots/junior-high-desktop-1f.png)
![中学1年1組で先生と生徒のいる教室](screenshots/junior-high-desktop-class-1-1.png)
![高校1階の廊下](screenshots/high-school-desktop-1f.png)
![高校2階の廊下](screenshots/high-school-desktop-2f.png)
![高校3年3組の教室](screenshots/high-school-desktop-class-3-3.png)
![スマホ縦で高校1階の廊下](screenshots/high-school-mobile-1f.png)
![スマホ縦で高校2階の廊下](screenshots/high-school-mobile-2f.png)

高校の校門や街からの正式な出入口は Issue #86 に従って後から統合します。内装だけを先行して正式採用したものではありません。
