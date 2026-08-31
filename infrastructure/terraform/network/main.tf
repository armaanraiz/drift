terraform {
  required_version = ">= 1.6.0"

  backend "s3" {}

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  name_prefix  = lower(replace(var.project_name, "_", "-"))
  selected_azs = slice(data.aws_availability_zones.available.names, 0, 2)
  common_tags = {
    Project   = var.project_name
    Layer     = "shared-network"
    ManagedBy = "terraform"
  }
}
