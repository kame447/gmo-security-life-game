# 判断の記録

合意したゲーム企画は [全体企画書](../product.md) に記載する。個別の重要な設計判断とその理由を、このディレクトリに記録する。

[AWSインフラ構成の判断](0001-aws-infra-terraform.md)

[運用・認証・ログの判断](0002-infra-operations.md)

[マップ分割構造と制作工程](map-structure-and-pipeline.md)

[幼少期マップの Canvas 2D プロトタイプ（提案／要検証）](0003-map-prototype-canvas2d.md)

[ゲームのコードを責務ごとのモジュールに分ける](0004-game-module-structure.md)

[主要タスクと人生の節目による進行](0005-task-based-life-progression.md)

[ゲーム内スマートフォンの状態と画面（候補／要検証）](0006-phone-foundation.md)

[バッグとホットバーの共通インベントリ（採用）](0013-bag-candidate-comparison.md)

[GUIの編集結果を限定したJSON差分として扱う（独立サンプルでのプロトタイプ）](0007-editor-data-boundary.md)

[生成マップの編集結果を永続化する方式の検討（未採用）](0009-map-editor-persistence-options.md)

[headless ブラウザ E2E を CI で実行する（提案／要検証）](0010-ci-headless-e2e.md)

[実行中のエリアからミニマップを生成する（提案／要検証）](0012-runtime-minimap.md)

[列車の確認と到着を分担し、既存のエリア変更通知を使う（試作／要検証）](0014-train-arrival-area-enter.md)

[踏切の通行制限と歩行退避（試作／要検証）](crossing-gates-safety.md)

[序章と、制限時間・強制イベントによるステージ進行（制限時間は 0016 で置き換え）](0015-story-time-limited-stages.md)

[ステージ全体の制限時間をやめ、必須イベントの解放と自分で選ぶ節目で進める](0016-story-milestone-unlock.md)

[EC2・ALB・VPC をやめ、CloudFront・S3・API Gateway・Lambda の無料枠で動かす（0001・0002 の EC2 部分を置き換え）](0017-serverless-free-tier-infra.md)

[能力と人物別の関係を引き継ぎ、進路の判定を出願時に確定する（設計レビュー中）](0018-life-progression-foundation.md)

[2026-12-06 試遊の指摘への対応（試作）](0020-playtest-20261206.md)

[新規開始のプロフィールと性格による能力差](0019-life-personality.md)

[駅を中心とする両町の再配置と建物ごとの外観](0021-realistic-town-replanning.md)

[校舎を側面入室と共通の配置契約で組み立てる](school-campus-side-entry.md)

[大学・社会人の出来事を、本物に近いパソコン・スマホ画面で操作する（2026-12-08）](postschool-real-screens-20261208.md)

[PicDays をストアに載せるのを高校の SNS 導入まで待つ](picdays-store-unlock-20261208.md)

[main への push の CI は、待機中の古い run だけを取り消す](ci-main-push-concurrency-20261208.md)

[日常はマップで体験させ、画面・書類・判断だけを専用UIにする](map-vs-modal-experience-20261208.md)
