# 屋外エディタの検証負荷（#164）

基準 main: ef184c97a30bd7033dfc086f833da6a345423e43。
#261・#262 の Browser E2E は共通の e2e-world-editor-outdoor.mjs の 50ms 判定で失敗していた。CIの閾値・実行計画は変更しない。

- 屋外候補生成時に既に独立コピーとなっている EditorSession.document を二重コピーしない。ID 発行時も文書を1回取得する。
- 固定目印だけを確認する到達性探索では、全目印に到達した時点で終了する。別の validateDocument は全エリア・出入口・調査対象の到達性を従来通り検証する。配置・衝突・不正編集の検証は維持。
- 既存物IDの検索を Map に変更。検証前の候補間・編集履歴の独立性を回帰試験に追加。

同一Mac、Node/Vitestで木を2マス移動した文書に tree-green を追加する candidate + issues の計測（5回暖機、30回計測、上位側中央値、p95は昇順29番目）:
| 変更前 | 変更後 |
|---|---|
| 中央値143.58ms / p95 175.27ms | 中央値128.11ms / p95 148.76ms |

単一の前後計測であり、端末負荷等の影響がある。CIのブラウザ値との直接比較はできない。
既存の関連35テストと新規1テスト・型検査は成功。
既存の全ブラウザシナリオはPCで配置・保存・試し歩き等12チェックまで成功、50ms 判定は中央値112msで失敗。未達を明示し、性能問題は完了扱いにしない。
追加の独立ブラウザ検証は既存E2EのUI操作ヘルパーで、PC 1280×800、スマホ390×844 / 844×390にて木の移動・Undo/Redo・配置・削除に成功。専用コピーで実施（利用者のセーブや本番マップを変更していない）。

| PC | スマホ縦 | スマホ横 |
|---|---|---|
| ![](desktop-placement.png) | ![](portrait-placement.png) | ![](landscape-placement.png) |

## 12月7日 02:49 追加計測

正規化JSONの生成・比較を繰り返していた箇所に、通常のJSON値に対する一致時の短絡比較を追加。非一致や対象外の値は従来の正規化比較で判定する。可変データのキャッシュは導入していない。
同じMac・Nodeで30回計測した中央値152.94→127.47ms、p95 158.12→142.58ms。個別計測では方針検査58.36→37.07ms。単一の前後比較であり端末負荷の影響を含む。
回帰試験7ファイル95件（ローカル計測用2件を含む）と型検査成功。元のBrowser E2EはPCの12チェック成功後、性能判定110.7ms（50ms基準）で失敗。閾値・検証範囲は変更していない。このためマージ不可。以下は今回の実ブラウザの画面。スマホは別途再検証する。

| 施設移動と出入口の連動 | 保存後の実ゲーム |
|---|---|
| ![](0249-desktop-building-linked.png) | ![](0249-desktop-game-new-start.png) |

追加の実操作: PC・スマホ縦390×844・横844×390で木の移動・Undo/Redo・配置・削除がすべて成功（独立したブラウザ試験）。iPhone実機は未検証。

| PC | スマホ縦 | スマホ横 |
|---|---|---|
| ![](0252-desktop-placement.png) | ![](0252-portrait-placement.png) | ![](0252-landscape-placement.png) |

### 2026-12-07 latest-main retest
Source commit: `8433ca6717d9866024eec08bbd0a7d8ab95ad4b7`. Full outdoor E2E: 24/24, median 40.2 ms (three maxima 38, 40.2, 94.4 ms; limit 50 ms), typecheck and 12 unit tests passed. Separate native desktop/portrait/landscape editor placement, move, undo/redo, delete passed.
