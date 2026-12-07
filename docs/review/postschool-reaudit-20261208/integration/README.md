# PR310・311・312・314 統合検証

最終検証ツリー: `ccc27df8fb31ea62d48a0befa1632b7d191de65e`。30ファイル・530テストがすべて成功し、型検査と差分の空白検査も成功した。作業ツリーは clean。元の PR311 作業ツリーのファイルは編集していない。

## 固定した版

| 対象 | コミット | 扱い |
| --- | --- | --- |
| PR311 初期修正版 | `239311e9` | 一時worktreeの作成元 |
| PR310 | `5641535c` | 高校の時系列・選考の流れ |
| PR312 初回 | `9348d1ca` | 当初指定版より新しいため報告して固定 |
| PR314 初回 | `a0a98173` | 老年期の時系列・日常会話 |
| PR311 と最新mainの統合 | `9998b112` | メールUI・中学ranking・お小遣い等を保持 |
| PR312 中間統合 | `f17dcd99` | main統合・USB途中保存guard・移行テストを追加 |
| PR312 中間テスト更新 | `e6659af9` | E2Eスクリプトのみ +3/-2。後続の製品修正と一緒に取り込み済み |
| PR312 最終製品固定 | `d545f348` | 思い出は保持し、既存の交際相手を新たな顔見知りとして表示しない |
| PR314 最終固定 | `b63cbf2d` | 実送金額、公式案内の確認、課金後の対処評価、長年の同僚・家族の日常会話を反映 |

## 確認結果

- 3つの内定先を、実際の PR312 登録イベントへ接続して検証した。初日、給与手続き、最初の担当仕事、ミス訂正、1年目の案件、後輩への引継ぎが対象。選択ID、結果、能力変化の理由、思い出と保存後の再開を確認した。
- 全ての社会人通知件名に、別職種の「見積書」が残らない。元通知の登録時点と受信IDは保持する。
- `workCareerEvaluationEvents` を評価の最外側へ、`bindWorkCareerHistory` を routeEvent と work/later の履歴反映後の最外側へ置いた。
- 高校・社会人・老年期の登録と進行順、大学の面接と結果メール、カフェ採用・研究開始の旧保存条件を保持した。
- 社会人と老年期の住宅条件は、どちらかが再開を拒否したらスキップする形で合成した。父の準備会話と老年期後半のチェックポイントを両方保持した。

結果の機械読取用要約は `result.json`、全テスト結果は `targeted-tests-final.json`、型検査ログは `typecheck-final.log`。

## 保存番号の衝突と補修

| 実際の元保存 | 補修前 | 補修後 |
| --- | --- | --- |
| PR314で旅行写真まで進んだ高校 revision 6 | 文化祭から初日終了へ巻き戻る | 文化祭から再開 |
| PR310で定年まで進んだ老年期 revision 6、feature記録なし | 新しい一週間が現れる | 既存情報ではPR314の新規進行と区別できないため、現行挙動を保持 |

元PRをGitオブジェクトから直接読み込み、元版と統合版の実 StoryDirector で再開した。`collision-reproductions.json` と `collision-after-fix.json` に元保存と LifeState、統合前後の次のイベントを記録した。`reproduce-save-collisions.mjs` で再現できる。

共通の数値revisionだけでは、別々に導入された機能を識別できなかった。汎用保存へ `stepFeatures` を追加した。一覧なしは不明、空配列は導入機能なしと確認できる状態、文字列配列は導入済み機能の一覧として扱う。別ブランチのlayoutが知らない正常なIDも保持する。不正なmetadataは不明として扱い、勝手に機能未導入へ変えない。

feature記録がある保存では数値revisionより機能の有無を優先し、未導入の機能だけを既存チェックポイントから移行する。高校の既存未記録保存は、初日終了の必須記録がなく旧チェックポイントを過ぎていることを根拠に補完する。古い老年期の曖昧な保存は現状を維持する。一度読み込んだ保存には現在の一覧が付くため、同じ移行を繰り返さない。

汎用補修は `16134ce2` と `c7783798`。親側PR311への取込は親エージェントが別途実施した。初回の汎用差分は、統合側に既にある `whenChoice` 型・ガードを前提とするため、PR311単体ではそれも保持する必要がある（親側取込で対応済み）。

## 分離した差分

差分・競合記録の空白を原文どおり保つため、下記の `.patch` / `.diff` は [patches.zip](patches.zip) に収録した。`artifact-manifest.json` の `archivedFiles` に各ファイルのSHA-256を記録している。使用前に次のように展開する。

```sh
unzip docs/review/postschool-reaudit-20261208/integration/patches.zip -d /tmp/postschool-integration-patches
```

| ファイル | 内容 |
| --- | --- |
| `generic-feature-migration.patch` | 汎用stateと移行回帰テスト |
| `generic-feature-empty-list.patch` | 空一覧の明示、別layout往復検査、既存新規保存fixtureの引数修正 |
| `feature-marker-310.patch` | 高校のfeatureIdと初日終了の識別子 |
| `feature-marker-312.patch` | 社会人timelineのfeatureId |
| `feature-marker-314.patch` | 老年期weekのfeatureIdと旧版fixtureのmetadata未設定 |
| `feature-marker-ranking.patch` | 中学rankingのfeatureId。数値revisionは適用先の既存値を保持する |
| `actual-career-test.patch` | 実PR312イベントを使う3職種の結合検査 |
| `integrated-fixture-adaptation.patch` | 勧誘→比較・応募→後日の内定の順序に既存テストを合わせる |
| `integrated-dialogue-fixture.patch` | 配属3年と以前からの交際を両立した地の文に既存テストを合わせる |
| `combined-runtime-and-tests.patch` | 初期239311e9から最終検証HEADまでの製品コード・テスト・仕様文書と対象E2Eスクリプト2件の合成差分 |
| `merge-partner-memory-update.patch` | 最新312の思い出付与と関連検査の取り込み |
| `merge-later-audit-resolution.patch` | 最新314の競合解消後の差分 |
| `integrated-later-audit-fixtures.patch` | 新しいライブ選択・台詞にfixtureとE2Eを追随。旧選択の保存評価検査を保持 |

## 統合手順

1. PR311修正版 `239311e9` から新しい detached worktree を作り、元作業ツリーを変更せずに検証した。
2. PR310 `5641535c`、PR312 `9348d1ca`、PR314 `a0a98173` の順でローカルmergeした。
3. 親の最新main統合 `9998b112` を取り込み、中学rankingと高校・社会人・老年期の登録を全て残した。
4. 保存補修の汎用差分と高校・老年期feature設定を加え、実元保存で再検証した。
5. PR312 `f17dcd99` を取り込み、USB拾得後の進行guard、数値revision整合、追加テストを保持した。
6. 社会人とrankingのfeature設定、最新の文面を反映するfixture差分を加えて検査した。
7. PR312 `d545f348` と PR314 `b63cbf2d` を最終製品版として取り込み、3つの内定先・同居と交際継続・転職後の文脈を保持して競合を解消した。
8. 旧選択の保存評価検査を残し、新しいライブ選択にテストとE2Eの期待を合わせ、30ファイル530件・型検査・保存再現を最終HEADで再実行した。

競合の元状態は `merge-*-conflicts.diff`、解消後の差分は `merge-*-resolution.patch` に保存した。これらは各merge直前HEADに対する対象ファイル全体の差分であり、競合マーカー入りファイルへそのまま適用する差分ではない。再現時は対応するローカルmergeコミットを参照するか、最終の合成差分を初期239311e9へ適用する。

同じ既存環境での再検査は `bash verify-integrated.sh /path/to/integrated-worktree`。この検査では関係するflow/save/handoff/dialogueテストだけを実行し、world editorの全件は実行していない。ブラウザ検査は親がMacで別途実施した。

## 操作上の記録

scope-guard はCLIのGitHub認証がなく照会できなかった。ログを保存し、照会不能時は続行できる既存ルールに従った。hookの無効化や回避は行っていない。ローカル検証コミットのみを作り、このエージェントからpushやPR編集はしていない。

親側の公開marker：310 `ad60cf3c`、312 `8d3fe162`、314 `0469e7bf`。公開312はdocs/evidenceのみ更新の `9fbb63a9` を基点としてmarkerを保持し、製品は `d545f348` と同一。最終314 `b63cbf2d` にもmarkerを保持している。314の旧保存fixtureは元版parserの型との互換のため、spread後に `stepFeatures: undefined` を付ける同義表現を採用した。補修後の実保存再現も最終HEADで取得した。

## 最終追加修正の解消方針

研修の実画面は最新314の `defer-review` / `review-procedure` を採用した。旧 `avoid` / `learn`、312の `practice` / `improve` は保存評価カタログに残し、得点・思い出を変えない。仕事中の定期研修・以前の職場と今の職場・当時の対応済みという文脈は保持した。対応するE2Eの研修操作も `review-procedure` へ更新し、構文検査を通した。ここでブラウザの実行は行っていない。

還付金詐欺では `moneyYen` を work/later 両方の履歴反映へ渡し、実支出額を保存して後続の明細に使う。公式窓口へ実際にアクセスした記録を確認してから、安全確認の選択を出す。課金と孫の写真の意味変更には新しい選択IDを使い、旧保存の評価を保持する。

転職後のwork時代は3か月後の仕事の会話を保持し、later時代は長年働いた今の職場の人として話す。新生活前は同居させず、交際継続の選択ではカフェに相手がいる既存の接続を残した。独立した読み取り監査でも、これらの接続と評価の保持を確認した。
