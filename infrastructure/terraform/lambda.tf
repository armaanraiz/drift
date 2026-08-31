data "aws_iam_policy_document" "lambda_assume_role" {
  statement {
    effect = "Allow"

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }

    actions = ["sts:AssumeRole"]
  }
}

resource "aws_iam_role" "lambda" {
  name               = "${local.name_prefix}-${var.environment}-lambda-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json

  tags = local.common_tags
}

resource "aws_iam_role_policy_attachment" "lambda_vpc_access" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

resource "aws_iam_role_policy_attachment" "lambda_xray_access" {
  count      = var.enable_xray_tracing ? 1 : 0
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/AWSXRayDaemonWriteAccess"
}

data "aws_iam_policy_document" "lambda_app_access" {
  statement {
    effect = "Allow"
    actions = [
      "secretsmanager:GetSecretValue",
      "secretsmanager:DescribeSecret",
    ]
    resources = [aws_secretsmanager_secret.database.arn]
  }
}

resource "aws_iam_role_policy" "lambda_app_access" {
  name   = "${local.name_prefix}-${var.environment}-lambda-app-access"
  role   = aws_iam_role.lambda.id
  policy = data.aws_iam_policy_document.lambda_app_access.json
}

resource "aws_cloudwatch_log_group" "lambda" {
  name              = "/aws/lambda/${local.name_prefix}-${var.environment}-api"
  retention_in_days = var.log_retention_in_days

  tags = local.common_tags
}

resource "aws_cloudwatch_log_group" "migration_lambda" {
  name              = "/aws/lambda/${local.name_prefix}-${var.environment}-db-migrate"
  retention_in_days = var.log_retention_in_days

  tags = local.common_tags
}

resource "aws_cloudwatch_log_group" "api_gateway_access" {
  count             = var.enable_api_access_logs ? 1 : 0
  name              = "/aws/apigateway/${local.name_prefix}-${var.environment}-${var.api_stage_name}-access"
  retention_in_days = var.log_retention_in_days

  tags = local.common_tags
}

resource "aws_lambda_function" "backend" {
  function_name                  = "${local.name_prefix}-${var.environment}-api"
  package_type                   = "Image"
  image_uri                      = local.lambda_image_uri
  role                           = aws_iam_role.lambda.arn
  architectures                  = ["x86_64"]
  memory_size                    = var.lambda_memory_size
  timeout                        = var.lambda_timeout
  publish                        = true
  reserved_concurrent_executions = var.lambda_reserved_concurrent_executions == -1 ? null : var.lambda_reserved_concurrent_executions

  image_config {
    command = ["backend.lambda_handler.handler"]
  }

  vpc_config {
    subnet_ids         = data.terraform_remote_state.network.outputs.private_app_subnet_ids
    security_group_ids = [aws_security_group.lambda.id]
  }

  environment {
    variables = {
      DB_SECRET_ARN                 = aws_secretsmanager_secret.database.arn
      API_ROOT_PATH                 = "/${var.api_stage_name}"
      POSTGRES_HOST                 = aws_db_instance.postgres.address
      POSTGRES_PORT                 = "5432"
      POSTGRES_DB                   = var.db_name
      AUTH_SECRET_KEY               = var.auth_secret_key
      AUTH_ACCESS_TOKEN_TTL_MINUTES = tostring(var.auth_access_token_ttl_minutes)
      CORS_ORIGINS                  = var.cors_origins
      ENVIRONMENT                   = var.environment
      LOG_LEVEL                     = var.log_level
    }
  }

  tracing_config {
    mode = var.enable_xray_tracing ? "Active" : "PassThrough"
  }

  depends_on = [
    aws_cloudwatch_log_group.lambda,
  ]

  tags = local.common_tags
}

resource "aws_lambda_function" "migration" {
  function_name = "${local.name_prefix}-${var.environment}-db-migrate"
  package_type  = "Image"
  image_uri     = local.lambda_image_uri
  role          = aws_iam_role.lambda.arn
  architectures = ["x86_64"]
  memory_size   = 1024
  timeout       = 120

  image_config {
    command = ["backend.migrate_handler.handler"]
  }

  vpc_config {
    subnet_ids         = data.terraform_remote_state.network.outputs.private_app_subnet_ids
    security_group_ids = [aws_security_group.lambda.id]
  }

  environment {
    variables = {
      DB_SECRET_ARN                 = aws_secretsmanager_secret.database.arn
      API_ROOT_PATH                 = "/${var.api_stage_name}"
      POSTGRES_HOST                 = aws_db_instance.postgres.address
      POSTGRES_PORT                 = "5432"
      POSTGRES_DB                   = var.db_name
      AUTH_SECRET_KEY               = var.auth_secret_key
      AUTH_ACCESS_TOKEN_TTL_MINUTES = tostring(var.auth_access_token_ttl_minutes)
      CORS_ORIGINS                  = var.cors_origins
      ENVIRONMENT                   = var.environment
      LOG_LEVEL                     = var.log_level
    }
  }

  tracing_config {
    mode = var.enable_xray_tracing ? "Active" : "PassThrough"
  }

  depends_on = [
    aws_cloudwatch_log_group.migration_lambda,
  ]

  tags = local.common_tags
}

resource "aws_apigatewayv2_api" "http" {
  name          = "${local.name_prefix}-${var.environment}-http-api"
  protocol_type = "HTTP"

  tags = local.common_tags
}

resource "aws_apigatewayv2_integration" "lambda" {
  api_id                 = aws_apigatewayv2_api.http.id
  integration_type       = "AWS_PROXY"
  integration_method     = "POST"
  integration_uri        = aws_lambda_function.backend.invoke_arn
  payload_format_version = "2.0"
  timeout_milliseconds   = 30000
}

resource "aws_apigatewayv2_route" "default" {
  api_id    = aws_apigatewayv2_api.http.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.http.id
  name        = var.api_stage_name
  auto_deploy = true

  dynamic "access_log_settings" {
    for_each = var.enable_api_access_logs ? [1] : []
    content {
      destination_arn = aws_cloudwatch_log_group.api_gateway_access[0].arn
      format = jsonencode({
        requestId          = "$context.requestId"
        sourceIp           = "$context.identity.sourceIp"
        requestTime        = "$context.requestTime"
        httpMethod         = "$context.httpMethod"
        routeKey           = "$context.routeKey"
        status             = "$context.status"
        protocol           = "$context.protocol"
        responseLength     = "$context.responseLength"
        integrationError   = "$context.integrationErrorMessage"
        integrationLatency = "$context.integration.latency"
      })
    }
  }

  default_route_settings {
    detailed_metrics_enabled = var.api_enable_detailed_metrics
    throttling_rate_limit    = var.api_http_default_throttle_rate_limit
    throttling_burst_limit   = var.api_http_default_throttle_burst_limit
  }

  tags = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "api_5xx" {
  count               = var.enable_cloudwatch_alarms ? 1 : 0
  alarm_name          = "${local.name_prefix}-${var.environment}-api-5xx"
  alarm_description   = "API Gateway 5xx responses detected."
  namespace           = "AWS/ApiGateway"
  metric_name         = "5xx"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.api_5xx_alarm_threshold
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"

  dimensions = {
    ApiId = aws_apigatewayv2_api.http.id
    Stage = aws_apigatewayv2_stage.default.name
  }

  tags = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "api_latency" {
  count               = var.enable_cloudwatch_alarms ? 1 : 0
  alarm_name          = "${local.name_prefix}-${var.environment}-api-latency"
  alarm_description   = "Average API latency is above the acceptable threshold."
  namespace           = "AWS/ApiGateway"
  metric_name         = "Latency"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.api_latency_alarm_threshold_ms
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"

  dimensions = {
    ApiId = aws_apigatewayv2_api.http.id
    Stage = aws_apigatewayv2_stage.default.name
  }

  tags = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  count               = var.enable_cloudwatch_alarms ? 1 : 0
  alarm_name          = "${local.name_prefix}-${var.environment}-lambda-errors"
  alarm_description   = "Lambda invocation errors detected."
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.lambda_error_alarm_threshold
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"

  dimensions = {
    FunctionName = aws_lambda_function.backend.function_name
  }

  tags = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "lambda_throttles" {
  count               = var.enable_cloudwatch_alarms ? 1 : 0
  alarm_name          = "${local.name_prefix}-${var.environment}-lambda-throttles"
  alarm_description   = "Lambda throttling detected."
  namespace           = "AWS/Lambda"
  metric_name         = "Throttles"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.lambda_throttle_alarm_threshold
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"

  dimensions = {
    FunctionName = aws_lambda_function.backend.function_name
  }

  tags = local.common_tags
}

resource "aws_cloudwatch_dashboard" "observability" {
  count          = var.enable_observability_dashboard ? 1 : 0
  dashboard_name = "${local.name_prefix}-${var.environment}-observability"
  dashboard_body = jsonencode({
    widgets = [
      {
        type   = "metric"
        x      = 0
        y      = 0
        width  = 12
        height = 6
        properties = {
          title   = "API traffic and latency"
          region  = var.aws_region
          stacked = false
          metrics = [
            ["AWS/ApiGateway", "Count", "ApiId", aws_apigatewayv2_api.http.id, "Stage", aws_apigatewayv2_stage.default.name, { label = "Request count", stat = "Sum" }],
            [".", "Latency", ".", ".", ".", ".", { label = "Latency p95", stat = "p95", yAxis = "right" }],
            [".", "IntegrationLatency", ".", ".", ".", ".", { label = "Integration latency p95", stat = "p95", yAxis = "right" }],
            [{ expression = "IF(requests>0,100*errors/requests,0)", label = "5xx error rate %", id = "error_rate", yAxis = "right" }],
            ["AWS/ApiGateway", "5xx", "ApiId", aws_apigatewayv2_api.http.id, "Stage", aws_apigatewayv2_stage.default.name, { id = "errors", visible = false, stat = "Sum" }],
            ["AWS/ApiGateway", "Count", "ApiId", aws_apigatewayv2_api.http.id, "Stage", aws_apigatewayv2_stage.default.name, { id = "requests", visible = false, stat = "Sum" }]
          ]
          view = "timeSeries"
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 0
        width  = 12
        height = 6
        properties = {
          title  = "Lambda health"
          region = var.aws_region
          metrics = [
            ["AWS/Lambda", "Invocations", "FunctionName", aws_lambda_function.backend.function_name, { label = "Invocations", stat = "Sum" }],
            [".", "Errors", ".", ".", { label = "Errors", stat = "Sum" }],
            [".", "Duration", ".", ".", { label = "Duration p95", stat = "p95", yAxis = "right" }],
            [".", "Throttles", ".", ".", { label = "Throttles", stat = "Sum" }]
          ]
          view = "timeSeries"
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 6
        width  = 12
        height = 6
        properties = {
          title  = "Request quality metrics"
          region = var.aws_region
          metrics = [
            ["DRIFT/Application", "RequestCount", "Environment", var.environment, "Service", "api", "Operation", "/health", { label = "Health requests", stat = "Sum" }],
            [".", "RequestErrors", ".", ".", ".", ".", ".", ".", { label = "API errors", stat = "Sum" }],
            [".", "RequestLatencyMs", ".", ".", ".", ".", ".", ".", { label = "Request latency avg", stat = "Average", yAxis = "right" }]
          ]
          view = "timeSeries"
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 6
        width  = 12
        height = 6
        properties = {
          title  = "Business metrics"
          region = var.aws_region
          metrics = [
            ["DRIFT/Application", "AuthSignupSuccess", "Environment", var.environment, "Service", "auth", "Operation", "signup", { label = "Signup success", stat = "Sum" }],
            [".", "AuthLoginSuccess", ".", ".", ".", "auth", ".", "login", { label = "Login success", stat = "Sum" }],
            [".", "AuthLoginFailure", ".", ".", ".", "auth", ".", "login", { label = "Login failure", stat = "Sum" }],
            [".", "CollectionRequests", ".", ".", ".", "data_collection", ".", "collect_data", { label = "Collection requests", stat = "Sum" }],
            [".", "CollectionRecordsFetched", ".", ".", ".", "data_collection", ".", "collect_data", { label = "Records fetched", stat = "Sum", yAxis = "right" }]
          ]
          view = "timeSeries"
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 12
        width  = 12
        height = 6
        properties = {
          title  = "Retrieval cache behaviour"
          region = var.aws_region
          metrics = [
            ["DRIFT/Application", "RetrievalRequests", "Environment", var.environment, "Service", "data_retrieval", "Operation", "fetch_price_history", { label = "Retrieval requests", stat = "Sum" }],
            [".", "RetrievalCacheHit", ".", ".", ".", ".", ".", ".", { label = "Cache hits", stat = "Sum" }],
            [".", "RetrievalCacheMiss", ".", ".", ".", ".", ".", ".", { label = "Cache misses", stat = "Sum" }],
            [{ expression = "IF((hits+misses)>0,100*hits/(hits+misses),0)", label = "Cache hit rate %", id = "cache_rate", yAxis = "right" }],
            ["DRIFT/Application", "RetrievalCacheHit", "Environment", var.environment, "Service", "data_retrieval", "Operation", "fetch_price_history", { id = "hits", visible = false, stat = "Sum" }],
            ["DRIFT/Application", "RetrievalCacheMiss", "Environment", var.environment, "Service", "data_retrieval", "Operation", "fetch_price_history", { id = "misses", visible = false, stat = "Sum" }]
          ]
          view = "timeSeries"
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 12
        width  = 12
        height = 6
        properties = {
          title  = "Dashboard generation activity"
          region = var.aws_region
          metrics = [
            ["DRIFT/Application", "DashboardRequests", "Environment", var.environment, "Service", "dashboard", "Operation", "generate_dashboard", { label = "Dashboard requests", stat = "Sum" }],
            [".", "DashboardHoldingsCount", ".", ".", ".", ".", ".", ".", { label = "Holdings processed", stat = "Average", yAxis = "right" }],
            ["DRIFT/Application", "HealthChecks", "Environment", var.environment, "Service", "api", "Operation", "health", { label = "Health checks", stat = "Sum" }]
          ]
          view = "timeSeries"
        }
      }
    ]
  })
}

resource "aws_lambda_permission" "api_gateway" {
  statement_id  = "AllowExecutionFromApiGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.backend.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.http.execution_arn}/*/*"
}
