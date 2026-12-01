output "load_balancer_dns_name" {
  description = "Public DNS name of the HTTPS application load balancer."
  value       = aws_lb.main.dns_name
}

output "ecs_cluster_name" {
  description = "ECS cluster name."
  value       = aws_ecs_cluster.main.name
}

output "private_subnet_ids" {
  description = "Private subnet IDs for ECS application and migration tasks."
  value       = aws_subnet.private[*].id
}

output "migration_security_group_id" {
  description = "Security group ID for one-off ECS migration tasks."
  value       = aws_security_group.migration.id
}

output "migration_task_definition_arn" {
  description = "One-off ECS task definition used to run Drizzle migrations."
  value       = aws_ecs_task_definition.migration.arn
}

output "database_endpoint" {
  description = "Private RDS endpoint; connect only from the VPC."
  value       = aws_db_instance.main.address
}

output "database_master_secret_arn" {
  description = "RDS-managed master credential secret ARN."
  value       = aws_db_instance.main.master_user_secret[0].secret_arn
}

output "redis_primary_endpoint" {
  description = "Private ElastiCache TLS endpoint."
  value       = aws_elasticache_replication_group.main.primary_endpoint_address
}

output "attachment_bucket_name" {
  description = "Private S3 bucket used for attachment objects."
  value       = aws_s3_bucket.attachments.bucket
}

output "application_secret_arns" {
  description = "Secret ARNs that must be populated before scaling ECS services above zero."
  value = {
    DATABASE_URL       = aws_secretsmanager_secret.database_url.arn
    REDIS_URL          = aws_secretsmanager_secret.redis_url.arn
    JWT_ACCESS_SECRET  = aws_secretsmanager_secret.jwt_access_secret.arn
    JWT_REFRESH_SECRET = aws_secretsmanager_secret.jwt_refresh_secret.arn
    AI_API_KEY         = aws_secretsmanager_secret.ai_api_key.arn
  }
}
