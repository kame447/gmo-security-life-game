# 店舗の玄関マット修正（#33 / #85）

2026-12-05の試遊指摘に対応する第一段階。店舗入口のすぐ内側に歩行可能な玄関マットを配置する。到着タイルを避ける旧テストは、マットが入口から離れる原因となるため、出入口に接することと通行可能なことを受入条件に変更する。

他担当の #109 の名称変更を保護するため `shops/definitions.ts` は変更しない。店舗を生成する際に出口との位置関係を導出する。隣町で同じ店舗生成を使う統合版にも適用予定。扉の描画、レジ裏の店員、全建物の実画面確認は別途 #33 / #85 で未完了として追跡する。

Mac接続が途中で切断されたため、ローカル検証・統合版・スマホ配信更新は未実施。CIと復旧後の実画面確認が必要。

## 統合試遊版での検証
- 2026-12-05 05:30 JST、修正差分を統合試遊版に適用し、Vitest関連4ファイル72件・typecheck成功。
- 05:32 JST、統合版のレビュー用実画面で本町7店舗をPC (1280×800) とスマホ相当 (390×844) の両方で起動。実際のworldで玄関マットが出口に接し、solid=falseであることを確認。14枚を撮影。レビュー用入口からの表示確認であり、通しプレイ・実機操作の証拠ではない。
- スマホLAN用ビルド更新成功、HTTP 200確認。
- 店員と扉、全施設の通し操作・実機確認は未完了。

| 店舗 | PC | スマホ相当 |
| --- | --- | --- |
| コンビニ | ![PC](desktop-konbini.png) | ![スマホ](portrait-konbini.png) |
| 八百屋 | ![PC](desktop-greengrocer.png) | ![スマホ](portrait-greengrocer.png) |
| 本屋 | ![PC](desktop-bookstore.png) | ![スマホ](portrait-bookstore.png) |
| 駄菓子屋 | ![PC](desktop-candy.png) | ![スマホ](portrait-candy.png) |
| パン屋 | ![PC](desktop-bakery.png) | ![スマホ](portrait-bakery.png) |
| カフェ | ![PC](desktop-cafe.png) | ![スマホ](portrait-cafe.png) |
| 薬局 | ![PC](desktop-pharmacy.png) | ![スマホ](portrait-pharmacy.png) |
