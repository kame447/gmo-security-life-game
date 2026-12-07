# 老後編の追加監査と修正

2026-12-08 JST / Issue #85 / PR #314。

前回の実装 `a0a98173` を再監査し、利用者の「修正まで続けてください」に基づいて金額・評価・通常会話・スマホ操作を修正した。修正コードは [`b63cbf2d`](https://github.com/kame447/gmo-security-life-game/commit/b63cbf2dbd37015e80c180447d385af506abf0d2)。最新main `dbae3fa5` を取り込み、`integration.ts` の中学メモリンク登録と老後の追加場面、`story.test.ts` の保存版判定を両立した。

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

その後、並行作業で追加された保存移行の機能識別子 `later-week-v1` と旧保存のテストデータを取り込み、保存・追加監査の2ファイル35テストと型検査を再確認した。35件は上記243件の一部であり、別件数として加算しない。`b63cbf2d` で本番ビルドも再実行し、442モジュールの変換が成功した。

```sh
cd game
npx vitest run tests/later-life-flow.test.ts tests/later-life-save.test.ts tests/later-security-consistency.test.ts tests/later-life-audit.test.ts tests/story-later-slice.test.ts tests/story-later-father.test.ts tests/story-save-progression.test.ts tests/story.test.ts tests/story-dialogue-voices.test.ts tests/app-screens.test.ts tests/story-result-flow.test.ts tests/story-result-panel.test.ts tests/isometric-people.test.ts tests/npc-dialogue.test.ts tests/playtest-feedback-20261206.test.ts
npm run typecheck
npm run build
git diff --check
```

レビューでは、公式ページからメールへ移ると確認用のイベント予約が上書きされる経路も実コードで再現した。`main.ts` の既存スマホ変更通知で、ページを実際に開いた時点に記録するよう修正し、実 `PhoneModel` を使う回帰検査に含めた。判定カードに残っていた購入上限の説明も、実際の保護者承認の操作に合わせた。

`b63cbf2d` の [GitHub CI](https://github.com/kame447/gmo-security-life-game/actions/runs/47926535496) と [Scope Guard](https://github.com/kame447/gmo-security-life-game/actions/runs/47926535485) は成功した。全体Browser E2Eの結果とは分けて扱う。

## 実UIでの検査

Macの隔離した検証用コピーで、ChromiumのPC 1280×800とスマホ幅390×844を使用した。開始時のテスト保存だけで進行と位置を設定し、その後は実際の会話・ボタン・検索・選択・保存・再開をキーボードとタッチ操作で進めた。

| 確認対象 | 各画面幅で確認したパターン |
| --- | --- |
| 課金 | 子どもへの購入承認設定、甥に渡した端末のカード解除 |
| 還付 | 通常残高から30万円、残高15万円、残高0円、公式ページを確認して電話を断る |
| 記念日 | 通常残高で料理、49,999円で旅行不可・料理可、50,000円で旅行して残高0円 |
| 孫 | 安全設定の確認、写真の使い方を教わる |

対象は11パターン×2画面幅の計22ケース。初回は21件成功・1件失敗だった。失敗はスマホの公式窓口確認ケースで、安全な判断後の判定カードを読み終わる前に検査が保存ボタンを押したために起きた。ゲーム側の進行は完了しており、検査スクリプトに判定カードの読了待ちを追加した。

最終コードへ同期した追補では、子どもの課金・15万円の送金・公式窓口確認を両画面幅で再実行し、6件すべて成功した。初回の失敗ケースも、安全判断、判定カードの読了、保存・再開まで成功した。追補6件は初回と重複するため、27ケース成功とは数えず、対象22ケースを確認した結果として扱う。ゲームの本体コードへの追加修正は不要だった。

- 初回の原本: [結果JSON](report-initial.json) / [ログ](browser-initial.log) / [ソース806ファイルのハッシュ](source-initial.json)
- 追補の原本: [結果JSON](report-supplement.json) / [ログ](browser-supplement.log) / [ソース806ファイルのハッシュ](source-supplement.json)

追補のソースは `b63cbf2d` と検査スクリプトの待機・撮影修正に一致する。実行前にクラウド側とMac側の806ファイルを照合した。初回からの差分は検査スクリプト、子どもの判定カードの説明、保存移行の機能識別子、旧保存のテストデータの4ファイルだけで、各差分のハッシュも記録している。

画像は判断に必要な6枚を選んで保存した。JSONに記載された全撮影画像をこのリポジトリへ収録したものではない。全画像の原本は、ソース記録に記載した隔離検証先の初回・追補フォルダに残している。[実行環境・撮影画像のハッシュ・収録有無](evidence-provenance.json)も保存した。選定6枚は原本とのハッシュ一致を確認済みで、検証後に専用Viteサーバーを停止した。

| 確認点 | 保存した画像 |
| --- | --- |
| 旅行代の境界 | [49,999円では旅行不可](browser/pc-partner-low-choice.png) / [50,000円では旅行可](browser/pc-partner-exact-choice.png) |
| 送金に気づいた直後の連絡案内 | [PC](browser/pc-refund-low-immediate-followup.png) / [スマホ幅](browser/mobile-refund-low-immediate-followup.png) |
| 独立した公式窓口の閲覧 | [公式案内ページ](browser/pc-refund-safe-official-contact.png) |
| 実際に引かれた15万円の表示 | [スマホ幅の明細と対応選択](supplement/mobile-refund-low-transfer-record.png) |

再実行する場合は、別途Viteを起動して次を実行する。出力先を分け、元の記録を上書きしない。

```sh
cd game
SLG_URL=http://127.0.0.1:5481 SLG_OUTPUT=/tmp/later-audit-recheck SLG_CASES=billing,refund,partner,grandchild node scripts/e2e-later-life-flow.mjs
```

## 他の年代改修との接続

並行コミット `0469e7bf` の機能識別子を保持した。この識別子を使った移行判定には PR #311 の汎用 `stepFeatures` 処理が必要なため、#311 を先に統合してから追従する。今回の追加修正と最新 #311・#312 を合わせた統合版は、この検査では実行していない。前回の合成版197テストの結果を、今回の最終版の統合保証として扱わない。

## 検証範囲

ブラウザー検査は今回変えた場面の直前保存から実UIを操作し、PCとスマホ幅で確認した。旧検証画像は上書きせず、このフォルダへ追加分を保存した。新規ゲームから全人生をブラウザーで再通しした結果、実機スマホの確認、mainへの統合・公開版の更新とは区別する。

写真・散歩は既存の時間経過をまとめる場面を使っている。写真撮影アプリや町歩きミニゲーム、追加の家族分岐を実装したものではない。
