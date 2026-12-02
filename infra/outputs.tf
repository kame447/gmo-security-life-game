output "cloudfront_domain_name" {
  description = "ユーザーがアクセスする URL のドメイン"
  value       = aws_cloudfront_distribution.main.domain_name
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.main.id
}

output "frontend_bucket" {
  description = "フロントエンドのビルド成果物をアップロードするバケット"
  value       = aws_s3_bucket.frontend.bucket
}

output "dynamodb_table_name" {
  value = aws_dynamodb_table.main.name
}

output "cognito_user_pool_id" {
  value = aws_cognito_user_pool.main.id
}

output "cognito_user_pool_client_id" {
  description = "フロントエンドに埋め込むクライアント ID（シークレットなし）"
  value       = aws_cognito_user_pool_client.web.id
}

output "cognito_issuer" {
  description = "バックエンドで JWT を検証するときの issuer"
  value       = local.cognito_issuer
}

output "cognito_hosted_ui_domain" {
  value = local.cognito_hosted_ui
}

output "api_function_name" {
  description = "API の Lambda 関数名（ログは /aws/lambda/<この名前>）"
  value       = aws_lambda_function.api.function_name
}

output "api_endpoint" {
  description = "API Gateway の URL（通常は CloudFront の /api/* 経由で使う）"
  value       = aws_apigatewayv2_api.main.api_endpoint
}
