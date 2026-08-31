variable "project_name" {
  description = "Project name used for resource naming."
  type        = string
  default     = "drift"
}

variable "aws_region" {
  description = "AWS region for the deployment."
  type        = string
  default     = "ap-southeast-2"
}

variable "vpc_cidr" {
  description = "CIDR block for the shared VPC (all environments use this network)."
  type        = string
  default     = "10.42.0.0/16"
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks for public subnets."
  type        = list(string)
  default     = ["10.42.0.0/24", "10.42.1.0/24"]
}

variable "private_app_subnet_cidrs" {
  description = "CIDR blocks for application private subnets."
  type        = list(string)
  default     = ["10.42.10.0/24", "10.42.11.0/24"]
}

variable "private_db_subnet_cidrs" {
  description = "CIDR blocks for database private subnets."
  type        = list(string)
  default     = ["10.42.20.0/24", "10.42.21.0/24"]
}

variable "enable_nat_gateway" {
  description = "Whether to provision the shared NAT gateway for private subnet egress."
  type        = bool
  default     = true
}

variable "enable_interface_vpc_endpoints" {
  description = "Whether to provision paid interface VPC endpoints (Secrets Manager, Logs, ECR, X-Ray). Keep disabled for lowest baseline cost."
  type        = bool
  default     = false
}
