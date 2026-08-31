environment    = "staging"
api_stage_name = "staging"

# terraform_state_bucket: set via TF_VAR_terraform_state_bucket in CI, or add here for local applies.

lambda_memory_size                    = 512
lambda_reserved_concurrent_executions = 3
enable_xray_tracing                   = false
enable_api_access_logs                = false
api_enable_detailed_metrics           = false
enable_cloudwatch_alarms              = false
enable_observability_dashboard        = false
db_backup_retention_period            = 0
log_retention_in_days                 = 3
api_http_default_throttle_rate_limit  = 1000
api_http_default_throttle_burst_limit = 400
