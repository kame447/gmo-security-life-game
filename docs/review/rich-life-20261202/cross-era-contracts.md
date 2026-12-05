# 年代をまたぐ進路・人物・思い出の契約

2026-12-02 JST。年代の担当間で参照する ID の一覧。新しい共有 ID は、発生元と参照する年代を決めてから追加する。

## 進路

- [高校 #132](https://github.com/kame447/gmo-security-life-game/pull/132)が `hs-career.ts` に `HighSchoolRoute = 'university' | 'vocational' | 'employment'`、`highSchoolRoute(life)`、`nextHighSchoolCareerEvent(life)` を公開する。排他的な確定フラグは `hs.route.{university,vocational,employment}`。他の年代は公開関数で読む。未設定の旧セーブは大学として続け、過去の判定結果は補わない。
- `story.hs.career` は既存 ID を維持し、`info`・`econ`・`edu` を大学内の選択として保持する。準備に戻る操作では選択結果・効果・判定・ステップを進めない。卒業は進路確定後に解放する。
- [高校卒業後 #130](https://github.com/kame447/gmo-security-life-game/pull/130)は既存の `university`（ステージ順の3番目）を維持し、表示名と日常の体験を確定進路で切り替える。就職型の後で社会人編に入るときは、初出社や収入処理の扱いを確認する。 [社会人以降 #131](https://github.com/kame447/gmo-security-life-game/pull/131)も進路別の差分が必要なときに同じ公開関数を使う。

## 人物とトーク

| PersonId | 呼び名・役割 | つながり |
| --- | --- | --- |
| `family.mother` | 母 | 序章・受験準備・各年代の家族相談。トーク `family`。 |
| `family.father` | 父 | #134 の実家 `home-family-interior`、配置 ID `home-father`、会話キー `home.father`。通期 ID は #135 の人物カタログ。 |
| `school.junior-high.teacher` | 中学の担任 | 序章の学校と中学の準備。 |
| `school.junior-high.classmate` | アオイ | 昼休み・贈り物・受験勉強から高校・卒業後の近況、社会人の約束へ。トーク `aoi`。 |
| `town.park.friend` | ハル | 序章の公園、高校の修学旅行、卒業後の交流と老後の再会。トーク `friend`。 |
| `school.high-school.teacher` | 高校の先生 | 3コースで同一の通期IDを使い、呼び名をコースに合わせる。 |
| `school.university.senior`・`school.university.teacher` | 進路の先輩・指導の先生 | 区間の表示名は進路に依存しない。就職型にも先輩との接点を用意する。トーク `neighbor` は先輩などの枠。 |
| `work.office.mentor`・`work.office.junior`・`work.office.colleague` | 会社の先輩・後輩・同期 | 仕事の相談、共同作業、職場の出来事。 |
| `town.bookstore.clerk`・`town.neighborhood.grandma` | 本屋の店員・近所のおばあさん | 本屋への再訪と町の生活。 |

人物カタログは [基盤 #128](https://github.com/kame447/gmo-security-life-game/pull/128)の `game/src/life/people.ts`。トークの登録は #132。マップのイベントキーや一時配置 ID と PersonId は、異なる役割のキーとして保持する。

## 思い出と後日の分岐

- [中学 #129](https://github.com/kame447/gmo-security-life-game/pull/129)の受験準備は `jh.exam.teacher`（担任）、`jh.exam.study-together`（アオイ）、`jh.exam.family`（母）、`jh.exam.friend`（ハル）。保持する人物と体験を対にする。
- `story.jh.gift` の相手はアオイ。新しい手渡し `give-paperback`／`give-handmade-card` は `jh.gift.book`／`jh.gift.card` を記録する。旧 `book`／`card` の得点と思い出は評価用定義に保持する。`juniorHighGiftKind` は新旧の選択 ID を受け取り、社会人の `story.work.partner` の会話へ贈り物を引き継ぐ。
- 父との思い出 ID は、中学で `jh.father.bike-tires`・`jh.father.bike-light`、高校で `hs.father.festival-board`・`hs.father.career-planning`、高校卒業後に `post-school.father-first-day`、中年・老後に `later.father-repair-tools`。
- `story.hs.trip-photo` の公開を放置した `leave` と相談した `ask` の意味を保つ。公開の後日談 `story.univ.footprint` は年代を越える分岐として残す。人物関係や進路でセキュリティの判断・被害・相談・対処の可否は変えない。
