variable "aws_region" {
  description = "AWS region for the SupportPilot environment."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Short project identifier used in resource names."
  type        = string
  default     = "supportpilot"
}

variable "environment" {
  description = "Deployment environment name."
  type        = string
  default     = "production"
}

variable "vpc_cidr" {
  description = "CIDR range for the application VPC."
  type        = string
  default     = "10.40.0.0/16"
}

variable "public_app_url" {
  description = "HTTPS origin used for verification links and CORS."
  type        = string
}

variable "client_api_base_url" {
  description = "Public API URL baked into the Next.js client image."
  type        = string
}

variable "acm_certificate_arn" {
  description = "ACM certificate ARN for the HTTPS ALB listener."
  type        = string
}

variable "server_image" {
  description = "Immutable ECR image URI for the API and worker containers."
  type        = string
}

variable "migration_image" {
  description = "Immutable ECR image URI built from the server Dockerfile migrator target."
  type        = string
}

variable "client_image" {
  description = "Immutable ECR image URI for the Next.js standalone container."
  type        = string
}

variable "service_desired_count" {
  description = "Initial desired task count; set to zero until required secrets are populated."
  type        = number
  default     = 0
}

variable "api_cpu" {
  type    = number
  default = 512
}

variable "api_memory" {
  type    = number
  default = 1024
}

variable "worker_cpu" {
  type    = number
  default = 512
}

variable "worker_memory" {
  type    = number
  default = 1024
}

variable "client_cpu" {
  type    = number
  default = 512
}

variable "client_memory" {
  type    = number
  default = 1024
}

variable "database_name" {
  description = "Application PostgreSQL database name."
  type        = string
  default     = "supportpilot"
}

variable "database_username" {
  description = "RDS master username. RDS manages its password in Secrets Manager."
  type        = string
  default     = "supportpilot_admin"
}

variable "database_instance_class" {
  type    = string
  default = "db.t4g.small"
}

variable "database_multi_az" {
  description = "Enable RDS Multi-AZ deployment."
  type        = bool
  default     = true
}

variable "database_backup_retention_days" {
  type    = number
  default = 7
}

variable "redis_node_type" {
  type    = string
  default = "cache.t4g.small"
}

variable "malware_scanner_url" {
  description = "Private HTTPS endpoint for the configured HTTP malware-scanning service."
  type        = string
}

variable "ai_provider" {
  description = "AI provider selected by the server runtime."
  type        = string
  default     = "openai"
}

variable "tags" {
  description = "Additional tags applied to resources."
  type        = map(string)
  default     = {}
}
