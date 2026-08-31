locals {
  create_cost_guardrails     = var.enable_cost_guardrails && lower(var.environment) == "production"
  create_cost_anomaly_alerts = local.create_cost_guardrails && var.enable_cost_anomaly_detection
}

resource "aws_budgets_budget" "monthly_account_budget" {
  count        = local.create_cost_guardrails ? 1 : 0
  name         = "${local.name_prefix}-monthly-account-budget"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_amount_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  lifecycle {
    precondition {
      condition     = length(trimspace(var.cost_alert_email)) > 0
      error_message = "Set cost_alert_email when enable_cost_guardrails is true in production."
    }
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.cost_alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.cost_alert_email]
  }
}

resource "aws_ce_anomaly_monitor" "account" {
  count             = local.create_cost_anomaly_alerts ? 1 : 0
  name              = "${local.name_prefix}-account-cost-monitor"
  monitor_type      = "DIMENSIONAL"
  monitor_dimension = "SERVICE"

  lifecycle {
    precondition {
      condition     = length(trimspace(var.cost_alert_email)) > 0
      error_message = "Set cost_alert_email when enable_cost_guardrails is true in production."
    }
  }
}

resource "aws_ce_anomaly_subscription" "account" {
  count            = local.create_cost_anomaly_alerts ? 1 : 0
  name             = "${local.name_prefix}-cost-anomaly-alerts"
  frequency        = "DAILY"
  monitor_arn_list = [aws_ce_anomaly_monitor.account[0].arn]

  threshold_expression {
    dimension {
      key           = "ANOMALY_TOTAL_IMPACT_ABSOLUTE"
      match_options = ["GREATER_THAN_OR_EQUAL"]
      values        = [tostring(var.cost_anomaly_alert_threshold_usd)]
    }
  }

  subscriber {
    type    = "EMAIL"
    address = var.cost_alert_email
  }
}
