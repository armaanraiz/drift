resource "random_password" "db_password" {
  length           = 24
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

# Include vpc_id in the subnet group name so a new shared VPC forces a new group (name is ForceNew).
# Do not set create_before_destroy on this resource: Terraform propagates it to RDS/Lambda/API Gateway
# and produces dependency cycles (and deposed subnet group destroy nodes). If DeleteDBSubnetGroup fails
# during a one-time name migration, run a second apply or use -replace=aws_db_instance.postgres per README.
locals {
  db_subnet_group_name = "${local.name_prefix}-${var.environment}-db-${substr(sha256(data.terraform_remote_state.network.outputs.vpc_id), 0, 8)}"
}

resource "null_resource" "network_vpc" {
  triggers = {
    vpc_id = data.terraform_remote_state.network.outputs.vpc_id
  }
}

resource "aws_db_subnet_group" "postgres" {
  name       = local.db_subnet_group_name
  subnet_ids = data.terraform_remote_state.network.outputs.private_db_subnet_ids

  tags = merge(local.common_tags, {
    Name = local.db_subnet_group_name
  })
}

resource "aws_security_group" "lambda" {
  name        = "${local.name_prefix}-${var.environment}-lambda-sg"
  description = "Lambda security group"
  vpc_id      = data.terraform_remote_state.network.outputs.vpc_id

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-${var.environment}-lambda-sg"
  })
}

resource "aws_security_group" "database" {
  name        = "${local.name_prefix}-${var.environment}-db-sg"
  description = "RDS PostgreSQL security group"
  vpc_id      = data.terraform_remote_state.network.outputs.vpc_id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.lambda.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-${var.environment}-db-sg"
  })
}

resource "aws_db_instance" "postgres" {
  identifier              = "${local.name_prefix}-${var.environment}-postgres"
  allocated_storage       = var.db_allocated_storage
  db_subnet_group_name    = aws_db_subnet_group.postgres.name
  engine                  = "postgres"
  engine_version          = var.db_engine_version
  instance_class          = var.db_instance_class
  db_name                 = var.db_name
  username                = var.db_username
  password                = random_password.db_password.result
  port                    = 5432
  multi_az                = false
  skip_final_snapshot     = var.skip_final_snapshot
  deletion_protection     = false
  publicly_accessible     = false
  backup_retention_period = var.db_backup_retention_period
  storage_encrypted       = true
  apply_immediately       = true
  vpc_security_group_ids  = [aws_security_group.database.id]

  tags = local.common_tags

  lifecycle {
    replace_triggered_by = [null_resource.network_vpc]
  }
}

resource "aws_secretsmanager_secret" "database" {
  name = "${local.name_prefix}/${var.environment}/database"

  tags = local.common_tags
}

resource "aws_secretsmanager_secret_version" "database" {
  secret_id = aws_secretsmanager_secret.database.id
  secret_string = jsonencode({
    engine   = "postgres"
    host     = aws_db_instance.postgres.address
    port     = 5432
    username = var.db_username
    password = random_password.db_password.result
    dbname   = var.db_name
  })
}
