variable "project_name" {
  description = "Project name used for resource naming."
  type        = string
  default     = "drift"
}

variable "environment" {
  description = "Deployment environment name."
  type        = string
  default     = "dev"
}

variable "aws_region" {
  description = "AWS region for the deployment."
  type        = string
  default     = "ap-southeast-2"
}

variable "terraform_state_bucket" {
  description = "S3 bucket holding Terraform state (same bucket as this stack's backend; used to read shared network state)."
  type        = string
  validation {
    condition     = length(trimspace(var.terraform_state_bucket)) > 0
    error_message = "Set terraform_state_bucket (or TF_VAR_terraform_state_bucket) to your Terraform state bucket."
  }
}

variable "terraform_network_state_key" {
  description = "S3 object key for the shared network Terraform state file."
  type        = string
  default     = "drift/network/terraform.tfstate"
  validation {
    condition     = var.terraform_network_state_key != "drift/${var.environment}/terraform.tfstate"
    error_message = "Point terraform_network_state_key at shared network state (e.g. drift/network/terraform.tfstate), not the app stack state for this environment. Using the app key merges network resources into the dependency graph and causes cycles with Lambda/RDS."
  }
}

variable "db_name" {
  description = "PostgreSQL database name."
  type        = string
  default     = "drift"
}

variable "db_username" {
  description = "Master username for the PostgreSQL database."
  type        = string
  default     = "drift_admin"
}

variable "db_instance_class" {
  description = "RDS instance class."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_allocated_storage" {
  description = "Allocated storage for the PostgreSQL instance in GB."
  type        = number
  default     = 20
}

variable "db_engine_version" {
  description = "PostgreSQL engine version."
  type        = string
  default     = "16.13"
}

variable "lambda_image_uri" {
  description = "Container image URI for the Lambda function."
  type        = string
  default     = ""
}

variable "lambda_memory_size" {
  description = "Memory size for the Lambda function in MB (use lower values in dev/staging to reduce cost)."
  type        = number
  default     = 512
}

variable "lambda_timeout" {
  description = "Lambda timeout in seconds."
  type        = number
  default     = 30
}

variable "lambda_reserved_concurrent_executions" {
  description = "Reserved concurrency for the API Lambda (-1 means unreserved). Lower values cap runaway spend in non-production."
  type        = number
  default     = -1
  validation {
    condition     = var.lambda_reserved_concurrent_executions >= -1
    error_message = "lambda_reserved_concurrent_executions must be -1 or greater."
  }
}

variable "api_stage_name" {
  description = "API Gateway stage name."
  type        = string
  default     = "prod"
}

variable "api_http_default_throttle_rate_limit" {
  description = "HTTP API default stage: steady-state requests per second. Must be > 0 when default_route_settings is used; omitting this in Terraform can set 0 and cause all traffic to receive HTTP 429."
  type        = number
  default     = 10000
}

variable "api_http_default_throttle_burst_limit" {
  description = "HTTP API default stage: burst concurrent requests. Must be > 0 when default_route_settings is used."
  type        = number
  default     = 5000
}

variable "auth_secret_key" {
  description = "JWT signing secret for API authentication."
  type        = string
  sensitive   = true
}

variable "auth_access_token_ttl_minutes" {
  description = "JWT access token lifetime in minutes."
  type        = number
  default     = 1440
}

variable "cors_origins" {
  description = "Comma-separated origins allowed to call the API."
  type        = string
  default     = "http://localhost:5173,http://localhost:3000"
}

variable "skip_final_snapshot" {
  description = "Skip the final snapshot when destroying RDS."
  type        = bool
  default     = true
}

variable "log_retention_in_days" {
  description = "CloudWatch log retention period."
  type        = number
  default     = 7
}

variable "log_level" {
  description = "Application log verbosity for the backend Lambda."
  type        = string
  default     = "INFO"
}

variable "enable_xray_tracing" {
  description = "Enable active AWS X-Ray tracing for Lambda functions (enable in production; off in dev/staging saves cost)."
  type        = bool
  default     = false
}

variable "enable_api_access_logs" {
  description = "Enable API Gateway access logs."
  type        = bool
  default     = false
}

variable "api_enable_detailed_metrics" {
  description = "Enable API Gateway detailed metrics (adds CloudWatch custom metric cost)."
  type        = bool
  default     = false
}

variable "enable_cloudwatch_alarms" {
  description = "Enable CloudWatch alarm resources."
  type        = bool
  default     = false
}

variable "enable_observability_dashboard" {
  description = "Enable CloudWatch dashboard for the environment."
  type        = bool
  default     = false
}

variable "api_5xx_alarm_threshold" {
  description = "Number of API Gateway 5xx responses that triggers the alarm."
  type        = number
  default     = 1
}

variable "api_latency_alarm_threshold_ms" {
  description = "Average API latency threshold in milliseconds for the alarm."
  type        = number
  default     = 2500
}

variable "lambda_error_alarm_threshold" {
  description = "Number of Lambda errors that triggers the alarm."
  type        = number
  default     = 1
}

variable "lambda_throttle_alarm_threshold" {
  description = "Number of Lambda throttles that triggers the alarm."
  type        = number
  default     = 1
}

variable "db_backup_retention_period" {
  description = "RDS automated backup retention in days."
  type        = number
  default     = 0
}

variable "enable_cost_guardrails" {
  description = "Create account-level cost guardrail resources (budget + anomaly detection). Apply in one environment only."
  type        = bool
  default     = false
}

variable "enable_cost_anomaly_detection" {
  description = "Create Cost Explorer anomaly monitor/subscription resources. Disable if account monitor quota is exhausted."
  type        = bool
  default     = false
}

variable "cost_alert_email" {
  description = "Email recipient for AWS budget and anomaly alerts."
  type        = string
  default     = ""
}

variable "monthly_budget_amount_usd" {
  description = "Monthly account budget amount in USD."
  type        = number
  default     = 30
}

variable "cost_anomaly_alert_threshold_usd" {
  description = "Threshold in USD for cost anomaly alert notifications."
  type        = number
  default     = 5
}

variable "domain_name" {
  description = "Root custom domain for Drift (e.g. drift.financial)."
  type        = string
  default     = ""
  validation {
    condition     = !var.enable_custom_domain_stack || length(trimspace(var.domain_name)) > 0
    error_message = "Set domain_name when enable_custom_domain_stack is true."
  }
}

variable "api_subdomain" {
  description = "Subdomain for API custom domain."
  type        = string
  default     = "api"
}

variable "enable_custom_domain_stack" {
  description = "Create Route53, ACM, CloudFront frontend, and API custom domain resources."
  type        = bool
  default     = false
}
