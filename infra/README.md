# infra

AWS 環境の Terraform。無料枠に収まる最小構成（判断の経緯は [0017](../docs/decisions/0017-serverless-free-tier-infra.md)）。

## 構成

```
User ──HTTPS──> CloudFront ─┬─ /*      ─> S3（ゲームの静的ファイル、OAC 経由のみ）
   │                        └─ /api/*  ─> API Gateway（HTTP API、JWT 認証）─> Lambda ─> DynamoDB
   └──HTTPS──> Cognito（ユーザープール / Hosted UI）でログインし、トークンを /api/* に付けて送る

AWS Budgets ─> 予算を超えそうならメール
```

- 利用者の入口は CloudFront。ゲームと API は同じオリジンなので CORS は不要。
- S3 バケットは非公開で、HTTPS 以外のアクセスを拒否する。CloudFront（OAC）からのみ読める。
- `/api/*` はキャッシュせず API Gateway へ転送する。`GET /api/health` 以外は API Gateway の JWT オーソライザーが
  Cognito のトークン（issuer とクライアント ID）を検証し、通ったものだけが Lambda に届く。
  Lambda はトークンの `sub` で利用者を識別する。
- API Gateway は流量を絞る（`api_throttle_burst` / `api_throttle_rate`）。攻撃や連打で無料枠を使い切らないため。
- Lambda の権限はこのアプリの DynamoDB テーブルの読み書きと、自分のロググループへの書き込みだけ。
- CloudFront は全レスポンスにセキュリティヘッダー（HSTS、CSP、X-Frame-Options など）を付ける。CSP は `content_security_policy` で上書きできる。
  `game/index.html` にインラインの `<style>` があるため、`style-src` だけ `'unsafe-inline'` を許可している。
- 拡張子のないパス（`/` や `/play` など）は CloudFront Function で `/index.html` を返す。
- 認証は Cognito ユーザープール。フロントエンド用クライアントはシークレットなし（SRP / 認可コード + PKCE）。
  ログイン後のリダイレクト先は CloudFront のドメイン（`cognito_extra_callback_urls` で追加可）。
- Lambda の中身（`lambda/api/index.mjs`）は仮置き。`GET /api/health` と `GET /api/me`（`sub` を返す）だけ動く。
  クラウドセーブの読み書きは Issue #20 で実装する。

## 費用

常時無料枠の範囲で動く想定（2026-11 時点の AWS の無料枠。利用者が増えたら見直す）。

| サービス | 無料の範囲 |
|---|---|
| CloudFront | 月 1TB の転送・1,000 万リクエスト・CloudFront Functions 200 万回 |
| Lambda | 月 100 万リクエスト・40 万 GB 秒 |
| DynamoDB（オンデマンド） | 25GB の保存。読み書きは使った分だけ（少量なら月数円以下） |
| Cognito | 月 1 万アクティブユーザー（Lite / Essentials） |
| API Gateway（HTTP API） | 新規アカウントの無料枠かクレジット。超えると 100 万回あたり約 1.3 USD |
| S3 | ゲームの静的ファイル（数 MB）の保存と、CloudFront からの読み出し |
| AWS Budgets | 予算 2 個まで |

`budget_alert_emails` を渡すと、クレジット適用前の金額が `budget_limit_usd`（既定 1 USD）の 50% を超えたとき、
または月末の予測が上限を超えそうなときにメールが届く。

## デプロイ（CLI だけで行う）

前提：AWS CLI v2、Terraform 1.10 以降、Node.js。デプロイ先のアカウントで AdministratorAccess 相当の権限を持つプロファイル。

### 1. 認証

```sh
# IAM Identity Center（推奨）
aws configure sso --profile slg      # SSO の開始 URL・リージョン・アカウント・ロールを入力
aws sso login --profile slg
# または IAM ユーザーのアクセスキー
aws configure --profile slg

export AWS_PROFILE=slg
aws sts get-caller-identity          # デプロイ先のアカウント ID であることを確かめる
```

### 2. state 置き場（アカウントごとに一度だけ）

```sh
cd infra/bootstrap
terraform init
terraform apply          # state_bucket と github_plan_role_arn が出力される

cd ..
cp backend.hcl.example backend.hcl   # bucket を state_bucket の値に書き換える
terraform init -backend-config=backend.hcl
```

- `bootstrap/` の state はローカル（`infra/bootstrap/terraform.tfstate`）。コミットせず、なくさないように保管する。
- アカウントに GitHub の OIDC プロバイダが既にある場合は `-var create_github_oidc_provider=false` を付ける。
- CI で plan を動かすには、GitHub のリポジトリ変数に `AWS_PLAN_ROLE_ARN`（github_plan_role_arn）と `TF_STATE_BUCKET`（state_bucket）を設定する。設定するまで plan ジョブはスキップされる。

### 3. インフラ

```sh
cd infra
cat > terraform.tfvars <<'EOF'       # *.tfvars は .gitignore 済み。コミットしない
budget_alert_emails = ["you@example.com"]
EOF
terraform plan
terraform apply
```

### 4. ゲームの配置

```sh
cd game
npm ci
npm run build
BUCKET=$(terraform -chdir=../infra output -raw frontend_bucket)
DIST=$(terraform -chdir=../infra output -raw cloudfront_distribution_id)
aws s3 sync dist "s3://$BUCKET" --delete
aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*"
echo "https://$(terraform -chdir=../infra output -raw cloudfront_domain_name)/"
```

確認：`curl https://<cloudfront_domain_name>/api/health` が `{"ok":true}` を返す。

### その他

- フロントエンドに渡す認証設定：`terraform output` の `cognito_user_pool_id` / `cognito_user_pool_client_id` / `cognito_hosted_ui_domain`
- API のログ：`aws logs tail /aws/lambda/$(terraform output -raw api_function_name) --follow`
- 片付け：`terraform destroy`（state バケットは `prevent_destroy` のため bootstrap 側で別に消す）

## CI（.github/workflows/ci.yml）

- `terraform fmt -check` と `validate`（`infra/` と `infra/bootstrap/`）
- tflint（`.tflint.hcl`。AWS ルールセットを含む）
- trivy による設定スキャン。HIGH 以上を一覧に出し、CRITICAL があれば失敗する。受け入れた指摘は理由とともに `.trivyignore` に書く
- `terraform plan`（読み取り専用ロール、ロックなし）。同じリポジトリからの pull request で、上記のリポジトリ変数があるときだけ動く

## 未決定事項（仮置き）

- クラウドセーブの API の形（パス・保存形式・競合の扱い）と DynamoDB のキー設計（`pk` / `sk` で仮置き）。Issue #20
- 独自ドメインと証明書、WAF（WAF は有料のため現在はなし）
- 認証仕様（サインイン方式、属性、MFA の必須化、セルフサインアップ可否、トークン有効期限）。現在はメール + 任意 TOTP で仮置き
- Cognito のメール送信（現在は Cognito 既定で送信数に上限あり。本番は SES が必要）
- 環境の分け方（dev / prod）。backend の `key` と `environment` 変数で分ける想定だが未確定
- アクセスログ（費用を抑えるため現在は取っていない）
- ビルドにエディタやプレビューのページ（`world-editor.html` など）も含まれ、そのまま公開される。保存は開発サーバーでしか動かない
