output "vpc_id" {
  description = "Shared VPC ID for all environments."
  value       = aws_vpc.main.id
}

output "private_app_subnet_ids" {
  description = "Private application subnet IDs (Lambda)."
  value       = aws_subnet.private_app[*].id
}

output "private_db_subnet_ids" {
  description = "Private database subnet IDs (RDS)."
  value       = aws_subnet.private_db[*].id
}

output "ecr_repository_url" {
  description = "Shared ECR repository URL (tag images per environment)."
  value       = aws_ecr_repository.backend.repository_url
}

output "ecr_repository_arn" {
  description = "Shared ECR repository ARN."
  value       = aws_ecr_repository.backend.arn
}
