environment    = "production"
api_stage_name = "prod"
domain_name    = "drift.financial"

# terraform_state_bucket: set via TF_VAR_terraform_state_bucket in CI, or add here for local applies.

lambda_memory_size                    = 1024
lambda_reserved_concurrent_executions = -1
enable_xray_tracing                   = true
enable_api_access_logs                = true
api_enable_detailed_metrics           = true
enable_cloudwatch_alarms              = true
enable_observability_dashboard        = true
db_backup_retention_period            = 0
log_retention_in_days                 = 14
api_http_default_throttle_rate_limit  = 10000
api_http_default_throttle_burst_limit = 5000
cors_origins                          = "https://drift.financial,https://www.drift.financial"

# Cost guardrails should be managed only in production.
enable_cost_guardrails        = true
enable_cost_anomaly_detection = false
enable_custom_domain_stack    = true
# Set this via TF_VAR_cost_alert_email in CI/local before apply.
