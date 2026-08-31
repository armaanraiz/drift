resource "random_string" "bucket_suffix" {
  length  = 8
  upper   = false
  numeric = true
  special = false
}

resource "aws_s3_bucket" "events" {
  bucket = "${local.name_prefix}-${var.environment}-events-${random_string.bucket_suffix.result}"

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-${var.environment}-events"
  })
}
