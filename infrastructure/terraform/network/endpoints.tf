resource "aws_security_group" "vpc_endpoints" {
  count       = var.enable_interface_vpc_endpoints ? 1 : 0
  name        = "${local.name_prefix}-shared-vpc-endpoints"
  description = "HTTPS from VPC to interface VPC endpoints"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "HTTPS from VPC"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-shared-vpc-endpoints-sg"
  })
}

resource "aws_vpc_endpoint" "s3" {
  vpc_id            = aws_vpc.main.id
  service_name      = "com.amazonaws.${var.aws_region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids = [
    aws_route_table.private_app.id,
    aws_route_table.private_db.id,
  ]

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-shared-s3-endpoint"
  })
}

locals {
  interface_endpoint_services = {
    secretsmanager = "com.amazonaws.${var.aws_region}.secretsmanager"
    logs           = "com.amazonaws.${var.aws_region}.logs"
    ecr_api        = "com.amazonaws.${var.aws_region}.ecr.api"
    ecr_dkr        = "com.amazonaws.${var.aws_region}.ecr.dkr"
    xray           = "com.amazonaws.${var.aws_region}.xray"
  }
}

resource "aws_vpc_endpoint" "interface" {
  for_each = var.enable_interface_vpc_endpoints ? local.interface_endpoint_services : {}

  vpc_id              = aws_vpc.main.id
  service_name        = each.value
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private_app[*].id
  security_group_ids  = [aws_security_group.vpc_endpoints[0].id]
  private_dns_enabled = true

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-shared-${replace(each.key, "_", "-")}-endpoint"
  })
}
