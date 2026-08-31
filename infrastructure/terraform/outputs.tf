output "api_base_url" {
  description = "Invoke URL for the deployed HTTP API."
  value       = aws_apigatewayv2_stage.default.invoke_url
}

output "deployment_environment" {
  description = "Terraform deployment environment."
  value       = var.environment
}

output "api_stage_name" {
  description = "API Gateway stage name used for this deployment."
  value       = var.api_stage_name
}

output "observability_dashboard_name" {
  description = "CloudWatch dashboard name for application observability."
  value       = try(aws_cloudwatch_dashboard.observability[0].dashboard_name, null)
}

output "api_gateway_access_log_group_name" {
  description = "CloudWatch log group name for API Gateway access logs."
  value       = try(aws_cloudwatch_log_group.api_gateway_access[0].name, null)
}

output "lambda_function_name" {
  description = "Lambda function name."
  value       = aws_lambda_function.backend.function_name
}

output "migration_lambda_function_name" {
  description = "Migration Lambda function name."
  value       = aws_lambda_function.migration.function_name
}

output "ecr_repository_url" {
  description = "Shared ECR repository URL for the backend image (tag per environment)."
  value       = data.terraform_remote_state.network.outputs.ecr_repository_url
}

output "db_instance_endpoint" {
  description = "Direct RDS PostgreSQL endpoint."
  value       = aws_db_instance.postgres.address
}

output "db_proxy_endpoint" {
  description = "Database endpoint used by the Lambda function."
  value       = aws_db_instance.postgres.address
}

output "db_secret_arn" {
  description = "Secrets Manager ARN for database credentials."
  value       = aws_secretsmanager_secret.database.arn
}

output "assets_bucket_name" {
  description = "Name of the deployment assets bucket."
  value       = aws_s3_bucket.events.bucket
}

output "route53_name_servers" {
  description = "Route 53 nameservers to set at Namecheap registrar."
  value       = try(aws_route53_zone.primary[0].name_servers, [])
}

output "frontend_bucket_name" {
  description = "S3 bucket hosting the static frontend build."
  value       = try(aws_s3_bucket.frontend[0].bucket, null)
}

output "frontend_cloudfront_distribution_id" {
  description = "CloudFront distribution id for frontend invalidations."
  value       = try(aws_cloudfront_distribution.frontend[0].id, null)
}

output "frontend_cloudfront_domain_name" {
  description = "CloudFront domain for frontend."
  value       = try(aws_cloudfront_distribution.frontend[0].domain_name, null)
}

output "frontend_public_url" {
  description = "Frontend public URL."
  value       = var.enable_custom_domain_stack ? "https://${var.domain_name}" : null
}

output "api_custom_domain_url" {
  description = "Custom domain URL for backend API."
  value       = var.enable_custom_domain_stack ? "https://${var.api_subdomain}.${var.domain_name}/${var.api_stage_name}" : null
}
