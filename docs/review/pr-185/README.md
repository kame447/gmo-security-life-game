# D2 店舗・住宅の出入口での歩行者の滞留

歩行者の行程を戸口と立ち寄り地点ごとに分散した。歩行者は先に出入口を使っているプレイヤーに譲り、出てすぐの一歩が空くまで建物の中で待つ。狭い通路で後退したときは前の経路点まで戻ってから進む。衝突判定は戸口を含む全域で有効。

## 360秒の固定刻み測定

各町の実行時マップで、入口・玄関の足元から半径2タイル（32 px）以内に同時にいた歩行者の最大数と、1体が連続して同じ位置に止まった時間を計測した。背景の住宅の玄関も対象に含む。測定は60 Hzで、NPCの通過を妨げない位置にプレイヤーを置いた。

| 測定地点 | 修正前 2fc4e0a9 | 修正後 4dbfcba2 |
| --- | --- | --- |
| 本町・本屋の最大人数 | 4体 | 1体 |
| 本町・全入口と住宅玄関の最大人数 | 4体 | 2体 |
| 本町・入口付近の最長停止 | 292.3秒 | 0秒 |
| 隣町・全入口と住宅玄関の最大人数 | 1体 | 1体 |
| 隣町・入口付近の最長停止 | 0秒 | 0秒 |

本町の本屋は6体中4体の行程に含まれていた。隣町のカフェは、1体が扉を通過する際に入口で衝突判定が発生した。連続した滞留は両版とも観察されなかった。

学校出口から90秒間の別測定では、world-editor E2Eで停止した歩行の1歩（足元 `647.4,878.2` → `647.4,877.6`）が連続して阻まれる時間が約22.4秒から22 tick（0.37秒）に短縮した。衝突判定が起きた時点から上へ歩くと、そのまま本屋に入れた。

単体回帰はいずれも [pedestrian-journeys.test.ts](../../../game/tests/pedestrian-journeys.test.ts) に追加した。両町で360秒の混雑、学校出口からの90秒の再現と衝突した時点からの入店、退店の初手がふさがっている間の屋内での待機を検証する。

## 出入口の比較

初期配置から実際に歩き、駅で切符を購入して隣町へ移動した。PCは1280×800で矢印キー、スマートフォンは390×844で画面上のスティックとボタンを使った。画面の観測にゲームのデバッグ表示を参照した。プレイヤー・セーブの値は書き換えていない。

| 場所 | PC 修正前 | PC 修正後 | スマホ 修正前 | スマホ 修正後 |
| --- | --- | --- | --- | --- |
| 本町・本屋前 | [画像](before-desktop-town-main-entrance.png) | [画像](after-desktop-town-main-entrance.png) | [画像](before-mobile-town-main-entrance.png) | [画像](after-mobile-town-main-entrance.png) |
| 隣町・カフェ前 | [画像](before-desktop-town-neighbor-entrance.png) | [画像](after-desktop-town-neighbor-entrance.png) | [画像](before-mobile-town-neighbor-entrance.png) | [画像](after-mobile-town-neighbor-entrance.png) |

修正後は全店で屋外から歩いて入店し、店内を移動した。その位置と向きでブラウザを再読み込みして再開し、出口を歩いて通過した。屋外でも再読み込みして位置と向きを照合した。

| 町 | 店舗 | PC | スマホ |
| --- | --- | --- | --- |
| 本町 | 八百屋 | [確認画面](desktop-greengrocer-enter-inside.png) | [確認画面](mobile-greengrocer-enter-inside.png) |
| 本町 | 本屋 | [確認画面](desktop-bookstore-enter-inside.png) | [確認画面](mobile-bookstore-enter-inside.png) |
| 本町 | 駄菓子屋 | [確認画面](desktop-candy-enter-inside.png) | [確認画面](mobile-candy-enter-inside.png) |
| 本町 | コンビニ | [確認画面](desktop-konbini-enter-inside.png) | [確認画面](mobile-konbini-enter-inside.png) |
| 本町 | パン屋 | [確認画面](desktop-bakery-enter-inside.png) | [確認画面](mobile-bakery-enter-inside.png) |
| 本町 | カフェ | [確認画面](desktop-cafe-enter-inside.png) | [確認画面](mobile-cafe-enter-inside.png) |
| 本町 | 薬局 | [確認画面](desktop-pharmacy-enter-inside.png) | [確認画面](mobile-pharmacy-enter-inside.png) |
| 隣町 | 本屋 | [確認画面](desktop-neighbor-shop-bookstore-enter-inside.png) | [確認画面](mobile-neighbor-shop-bookstore-enter-inside.png) |
| 隣町 | カフェ | [確認画面](desktop-neighbor-shop-cafe-enter-inside.png) | [確認画面](mobile-neighbor-shop-cafe-enter-inside.png) |
| 隣町 | コンビニ | [確認画面](desktop-neighbor-shop-konbini-enter-inside.png) | [確認画面](mobile-neighbor-shop-konbini-enter-inside.png) |
