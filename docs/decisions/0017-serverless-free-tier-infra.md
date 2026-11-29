# 0017: EC2・ALB・VPC をやめ、CloudFront・S3・API Gateway・Lambda の無料枠で動かす

決定日：2026-11-29

関連：[0001](0001-aws-infra-terraform.md)・[0002](0002-infra-operations.md)（この決定で EC2・ALB・VPC エンドポイントの部分を置き換える）、Issue #20（クラウドセーブ）

## 背景

0001・0002 の構成は、VPC インターフェースエンドポイント 4 つ（月 約 40 USD）、ALB（月 約 18 USD〜）、EC2（月 約 10 USD）で
常時お金がかかる（東京リージョンの目安で合計 月 70 USD 前後）。いずれも常時無料枠がない。
一方、ゲームはブラウザだけで動く静的なサイトで、サーバーが必要なのはログイン後のクラウドセーブ（#20）だけである。
利用者から、無料枠の範囲で動く最小構成にしたいという要望があった。

## 採用する方針

- ゲームは S3 に置き、CloudFront（OAC）から配信する。
- API は CloudFront の `/api/*` から API Gateway（HTTP API）→ Lambda → DynamoDB。ゲームと同じオリジンにする。
- 認証は Cognito ユーザープールのまま。トークンの検証は API Gateway の JWT オーソライザーで行い、Lambda は `sub` で利用者を識別する。
- API Gateway で流量を絞り、AWS Budgets でクレジット適用前の金額を監視する。
- VPC・EC2・ALB・VPC エンドポイント・Parameter Store の JWKS・CloudWatch アラーム・アクセスログ用バケットは削除する。

## 理由

- CloudFront・Lambda・DynamoDB・Cognito は常時無料枠があり、このゲームの規模では収まる。
- Lambda を挟むと、セーブデータのサイズ・形式・競合をサーバー側で検査できる。
  Cognito ID プールでブラウザから DynamoDB へ直接書く案より、セキュリティを題材にするゲームとして筋が通る。
- API Gateway の JWT オーソライザーを使えば、トークン検証のコードを Lambda に書かなくてよい。

## 代替案

- Cognito ID プールでブラウザから DynamoDB へ直接書く：Lambda も API Gateway も要らず完全に 0 円だが、サーバー側で検査できない。
- Lambda の関数 URL：API Gateway の費用もなくなるが、トークン検証を自前で書く必要がある。CloudFront の OAC を使うと POST の本文のハッシュをブラウザで計算する必要もある。
- 0001 の構成を維持：常時の費用がかかる。

## 今後見直す条件

- 利用者が増えて無料枠を超える場合、独自ドメインや WAF を入れる場合。
- サーバー側で長時間の処理や常時接続が必要になった場合。
