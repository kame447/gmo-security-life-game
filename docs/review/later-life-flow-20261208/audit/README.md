# 老後編の追加監査と修正

2026-12-08 JST / Issue #85 / PR #314。

前回の実装 `a0a98173` を再監査し、利用者の「修正まで続けてください」に基づいて金額・評価・通常会話・スマホ操作を修正した。最新main `dbae3fa5` を取り込み、`integration.ts` の中学メモリンク登録と老後の追加場面、`story.test.ts` の保存版判定を両立した。

## 修正の確認項目

| 対象 | 確認した内容 |
| --- | --- |
| 課金 | 子・甥の4選択で被害1件、購入設定と相談をした側の対処1件、設定を変えない側の対処0件。旧選択の評価を維持 |
| 還付 | 30万円・15万円・0円の残高から実際に選択し、引落・結果・次の明細・被害件数を照合。保存再開後も元の送金額を保持し、二重引落・固定返金なし |
| 窓口確認 | 公式ページの実訪問を即時記録し、スマホを閉じずにメールへ戻っても確認済み。再閲覧で履歴を増やさず、別ページ・別段階では記録しない |
| 研修 | 未対応の別事件に研修の選択を足しても、対処件数や対処点数が上がらない |
| 旅行・孫 | 任意旅行は満額5万円を要求し、無料の料理が残る。孫の写真側も安全確認側も、つながり1・成長1 |
| 通常会話 | 親の新しい支援選択、後年の職場、週3日勤務・退職の台詞が汎用会話で上書きされない。ヘルパーの訪問場面後は常駐表示しない |
| 旧保存 | 旧選択の得点・思い出、既に通過した場面、保存再開後の金額と履歴を維持 |

昇進がUSBの安全側だけに限られるという前の監査の記述は、実際の登録で条件が外れることを確認して訂正済み。昇進条件は変更していない。

## 単体・統合検査

関連15ファイル243テスト、型検査、差分検査が成功。本番ビルドも成功（442モジュール）。旧選択を直接使う保存互換検査と、新しい実プレイの選択を使う検査を分けて保持した。

```sh
cd game
npx vitest run tests/later-life-flow.test.ts tests/later-life-save.test.ts tests/later-security-consistency.test.ts tests/later-life-audit.test.ts tests/story-later-slice.test.ts tests/story-later-father.test.ts tests/story-save-progression.test.ts tests/story.test.ts tests/story-dialogue-voices.test.ts tests/app-screens.test.ts tests/story-result-flow.test.ts tests/story-result-panel.test.ts tests/isometric-people.test.ts tests/npc-dialogue.test.ts tests/playtest-feedback-20261206.test.ts
npm run typecheck
npm run build
git diff --check
```

レビューでは、公式ページからメールへ移ると確認用のイベント予約が上書きされる経路も実コードで再現した。`main.ts` の既存スマホ変更通知で、ページを実際に開いた時点に記録するよう修正し、実 `PhoneModel` を使う回帰検査に含めた。判定カードに残っていた購入上限の説明も、実際の保護者承認の操作に合わせた。

## 検証範囲

ブラウザー検査は今回変えた場面の直前保存から実UIを操作し、PCとスマホ幅で確認する。旧検証画像を上書きせず、このフォルダへ追加分を保存する。新規ゲームから全人生をブラウザーで再通しした結果、実機スマホの確認、mainへの統合・公開版の更新とは区別する。

写真・散歩は既存の時間経過をまとめる場面を使っている。写真撮影アプリや町歩きミニゲーム、追加の家族分岐を実装したものではない。
