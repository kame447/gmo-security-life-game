variable "project" {
  description = "リソース名の接頭辞"
  type        = string
  default     = "security-life-game"
}

variable "environment" {
  description = "環境名（dev / prod など）"
  type        = string
  default     = "dev"
}

variable "region" {
  description = "AWS リージョン"
  type        = string
  default     = "ap-northeast-1"
}

variable "api_path_pattern" {
  description = "CloudFront から API Gateway へ転送するパス"
  type        = string
  default     = "/api/*"
}

variable "cognito_domain_prefix" {
  description = "Cognito Hosted UI のドメインプレフィックス。null ならアカウント ID から自動生成"
  type        = string
  default     = null
}

variable "cognito_allow_self_signup" {
  description = "ユーザー自身のサインアップを許可するか。false なら管理者のみがユーザーを作成できる"
  type        = bool
  default     = true
}

variable "cognito_extra_callback_urls" {
  description = "CloudFront 以外に許可するログイン後のリダイレクト先（ローカル開発用など）"
  type        = list(string)
  default     = []
}

variable "cognito_extra_logout_urls" {
  description = "CloudFront 以外に許可するログアウト後のリダイレクト先"
  type        = list(string)
  default     = []
}

variable "log_retention_days" {
  description = "Lambda のログ（CloudWatch Logs）の保存日数"
  type        = number
  default     = 14
}

variable "content_security_policy" {
  description = "CloudFront で付ける Content-Security-Policy。null なら self と Cognito だけを許可する既定値"
  type        = string
  default     = null
}

variable "api_throttle_burst" {
  description = "API Gateway のバースト上限（リクエスト数）"
  type        = number
  default     = 20
}

variable "api_throttle_rate" {
  description = "API Gateway の定常レート上限（リクエスト/秒）"
  type        = number
  default     = 10
}

variable "budget_alert_emails" {
  description = "予算アラートの通知先。空なら予算アラートを作らない。tfvars で渡し、コミットしない"
  type        = list(string)
  default     = []
}

variable "budget_limit_usd" {
  description = "月の予算（USD、クレジット適用前）。無料枠の範囲なら 0 に近い"
  type        = number
  default     = 1
}
