# 入学式の動線・登壇・帰還の検証

実装コミット: 99573eb8。型検査と関連単体テスト27件成功。ブラウザE2Eは中学PC 1280×800・高校スマホ相当390×844の2ケースが成功。実機スマホは未検証。式の途中から旧座席の保存を読み込んでも教室に戻ることを確認した。

| 段階 | 中学・PC | 高校・スマホ相当 |
| --- | --- | --- |
| 校長登壇 | [画像](pc-school-04c-principal-entry.png) | [画像](mobile-high-school-04c-principal-entry.png) |
| 式辞 | [画像](pc-school-05-ceremony.png) | [画像](mobile-high-school-05-ceremony.png) |
| 教室帰還 | [画像](pc-school-06-classroom-return.png) | [画像](mobile-high-school-06-classroom-return.png) |

[PC結果](pc-result.json) / [スマホ相当結果](mobile-result.json)。

教室への帰還は廊下の再演ではなく、自席へ自動遷移する。#287と重なるdirector.tsは変更せず、式の完了保存時に帰還する。#281の描画改善との統合後に再検証する。
