# 高校の普通教室・玄関・廊下：確認記録

PR #280 / 2026-12-07。変更の仕様は [high-school-interior.md](../../features/high-school-interior.md)。

## 中学と高校の比較

同じ描画器・画角で撮影。教室や廊下の寸法、扉、席、主要イベントの位置は共通のまま、設備と配置で違いを付けている。

| 中学 | 高校 |
| --- | --- |
| ![中学の教室](jh-classroom.png) | ![高校の教室](hs-classroom.png) |
| ![中学の玄関と廊下](jh-entrance.png) | ![高校の玄関と廊下](hs-entrance.png) |

高校の教室にはスクリーン付きの黒板、機器のある教卓、個人ロッカー、プリント用設備、後方の資料机を配置。玄関は校内案内、下駄箱、活動展示、案内ラック、ベンチを組み合わせ、廊下には探究・部活の展示を置いた。比較画像は [capture-layouts.mjs](capture-layouts.mjs) が実際のワールドと描画器から生成する。

## 検証結果

| 対象 | 結果 |
| --- | --- |
| 保存位置・イベント位置 | 中高の教室寸法、前後の扉、自席、机の配置、先生の位置を維持 |
| 全高校・見学用教室 | 18教室で追加設備へ接近でき、両方の扉へ移動できる |
| 玄関と廊下 | 通常日・歓迎日の両方で2列の移動経路が空き、扉と各NPCへ到達できる |
| 新しい設備の描画 | 全種に画像を生成し、画像の範囲と回転規則を検査。高校の机は中学と異なる描画になる |
| PC実操作 | 1280×800。玄関、クラス案内、自席への移動、先生の入室、ホームルーム、2列自動移動、体育館着席、式まで完走。先生の入室中の再読込も復帰 |
| タッチ実操作 | 390×844。同じ初日を完走。行進中の再読込から復帰して体育館へ到達 |
| 会場 | 71人の着席NPCと主人公で72席。独立した式映像を起動しない |

`game/` で次を実行。6ファイル・54テスト成功。TypeScriptの型検査も成功。

```sh
npx vitest run tests/high-school-details.test.ts tests/isometric-high-school.test.ts tests/school-campus.test.ts tests/school-welcome.test.ts tests/school-procession.test.ts tests/isometric-interior.test.ts
npm run typecheck
```

実ブラウザは既存の `scripts/e2e-school-procession.mjs` に `SLG_SCHOOL=high-school` を指定し、ローカルViteとChromiumを同じNodeプロセスから起動して実施した。描画確認用の比較画像は静止画、進行確認は実際のキー／タッチ操作による。自動移動の通過エリア、段階、再読込した位置は [result.json](result.json) に記録した。

## 実プレイの画面

| PC：先生の入室 | タッチ：先生の入室 |
| --- | --- |
| ![PCの高校教室](pc-high-school-02-teacher-entry.png) | ![タッチの高校教室](mobile-high-school-02-teacher-entry.png) |

| PC：玄関 | タッチ：玄関 |
| --- | --- |
| ![PCの玄関](pc-high-school-01-entrance.png) | ![タッチの玄関](mobile-high-school-01-entrance.png) |

上記の初回画像は高校内装単独ブランチの結果。並行作業の会話、行進間隔、漢字看板の描画変更は含めていない。新しい校内案内・探究・部活の看板は漢字看板の変更と共通の描画APIを使い、その文字サイズに合わせて表示面を確保している。

## 最終統合版：日本語見出しのコントラスト

文字描画と内装を合わせた確認で、看板APIが指定色を暗くするため、淡い文字指定も紺の見出し上で灰色になることを発見した。新しい高校設備の見出しだけを、明るい背景と濃い文字へ変更した。文字API、家具の位置、寸法、当たり判定は同じ。

変更前は統合版 `f0959350`、変更後は表面仕上げの検証修正と日本語描画も含む統合版 `5fecf906`。一時的な描画差し替えは使わず、それぞれの統合コードをローカルViteとChromiumで動かして撮影した。PCとタッチの両方でクラス案内を実際に調べ、進行と通常セーブの維持も再確認した。結果は [integrated-heading-result.json](integrated-heading-result.json)。

| PC：変更前 | PC：変更後 |
| --- | --- |
| ![紺地で弱く見える文字](header-before-pc.png) | ![明るい地と濃い文字](header-after-pc.png) |

| タッチ：変更前 | タッチ：変更後 |
| --- | --- |
| ![タッチの変更前](header-before-mobile.png) | ![タッチの変更後](header-after-mobile.png) |

色変更後に `isometric-high-school.test.ts` と `isometric-interior.test.ts` の2ファイル・12テスト、および型検査が成功。変更前後のPC・タッチ画像を目視し、「校内案内」「部活」の線が背景から区別できることを確認した。

### 最終統合版の同画角比較

| 中学 | 高校 |
| --- | --- |
| ![統合版の中学教室](integrated-jh-classroom.png) | ![統合版の高校教室](integrated-hs-classroom.png) |
| ![統合版の中学玄関](integrated-jh-entrance.png) | ![統合版の高校玄関](integrated-hs-entrance.png) |
