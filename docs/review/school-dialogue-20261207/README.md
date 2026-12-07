# 学校の通常会話と担任名：確認記録

PR #279 / 2026-12-07。変更の仕様は [school-dialogue.md](../../features/school-dialogue.md)。

## 確認した結果

| 対象 | 結果 |
| --- | --- |
| 同じ玄関にいる生徒 | 中高それぞれ10人の最初の台詞が重複せず、各人に3つ以上の台詞がある |
| 着席生徒と廊下 | 教室では人物ごとの話題が異なり、廊下では場所に書かれた台詞を維持する |
| 特別教室 | 保健室・図書室・理科室・情報教室の担当者が、通常日も式の前後も元の仕事の話をする |
| 式の前後 | 案内係が式後に「式は無事に終わりました」と話す。再読込でも式前の案内へ戻らない |
| 担任名 | 普通科は森先生、情報技術科は佐伯先生、総合実務科は高瀬先生。自己紹介・ホームルーム・式後・通常会話・進路相談の表示が一致する |
| 古いセーブと他の教員 | 進路不明・複数フラグでは汎用名を維持。試験監督、養護教諭、理科教員、資料係を担任へ改名しない |
| ブラウザ | PC 1280×800、タッチ 390×844 で計14ケース成功。実際の Z キー／A ボタンで話しかけ、画面上の話者と台詞を検査。通常のセーブは全ケースで不変 |

## 単体・進行回帰

`game/` で次を実行。12ファイル・208テスト成功。TypeScriptの型検査も成功。

```sh
npx vitest run tests/school-teacher.test.ts tests/school-dialogue.test.ts tests/story-school-entrance.test.ts tests/npc-dialogue.test.ts src/life/background-dialogue.test.ts src/life/npc-dialogue-repeat.test.ts tests/story-required-map-goals.test.ts tests/story-save-progression.test.ts tests/story-hs-slice.test.ts tests/story.test.ts tests/story-contact-exchange.test.ts tests/story-dialogue-voices.test.ts
npm run typecheck
```

## 実ブラウザ

ローカルViteとChromiumを同じNodeプロセスから起動。`public/review/school-first-day/scenes.json` の保存データを、式前・式後・3進路に分けて読み込み、確認用の保存枠から起動した。会話を直接注入せず、マップ上の対象へ向けて操作し、実際の会話状態・表示・通常セーブを確認した。各ケースの話者・台詞・エラーは [browser-result.json](browser-result.json) に記録している。

### 式の前後

| PC：中学・式前 | PC：中学・式後 |
| --- | --- |
| ![式前の玄関案内](pc-jh-before.png) | ![式後の帰りの案内](pc-jh-after.png) |

| タッチ：高校・式前 | タッチ：高校・式後 |
| --- | --- |
| ![高校の式前](mobile-hs-before.png) | ![高校の式後](mobile-hs-after.png) |

### 3進路の担任名

| 普通科 | 情報技術科 | 総合実務科 |
| --- | --- | --- |
| ![森先生](mobile-teacher-academic.png) | ![佐伯先生](mobile-teacher-technical.png) | ![高瀬先生](mobile-teacher-applied.png) |

PC側も同じ3進路を確認し、`pc-teacher-*.png` に記録した。これらは会話変更単独ブランチの画像で、高校内装と日本語看板の並行変更は含めていない。

## 統合時の追補：屋外の保護者と案内教員

PR #276 の正門・校舎前の歓迎NPCを組み合わせると、高校のIDを持つ保護者まで教室の生徒として扱われる経路を発見した。屋外の歓迎NPCは独立した役割として扱い、式前は配置側の台詞を維持する。式後は保護者が記念写真や翌日の準備、教員が帰りの案内、新入生が式の感想を話す。2人の保護者と3人の新入生の最初の発話も異なる。

中高それぞれ6人の独立fixtureを使い、屋外機能をimportせずに式前・式後・会話コントローラー復元後を検査した。追補後の関連5ファイル・64テスト成功、型検査成功。

```sh
npx vitest run tests/school-dialogue.test.ts tests/school-teacher.test.ts tests/npc-dialogue.test.ts src/life/background-dialogue.test.ts src/life/npc-dialogue-repeat.test.ts
npm run typecheck
```

この追補の実ブラウザ確認は、屋外・文字・行進・会話・内装を合わせた最終試遊版で行う。
