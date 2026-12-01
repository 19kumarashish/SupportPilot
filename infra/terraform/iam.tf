data "aws_iam_policy_document" "ecs_tasks_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_secretsmanager_secret" "database_url" {
  name        = "${local.name}/DATABASE_URL"
  description = "SupportPilot application PostgreSQL connection URL."
}

resource "aws_secretsmanager_secret" "redis_url" {
  name        = "${local.name}/REDIS_URL"
  description = "SupportPilot TLS Redis connection URL."
}

resource "aws_secretsmanager_secret" "jwt_access_secret" {
  name        = "${local.name}/JWT_ACCESS_SECRET"
  description = "SupportPilot JWT access signing secret."
}

resource "aws_secretsmanager_secret" "jwt_refresh_secret" {
  name        = "${local.name}/JWT_REFRESH_SECRET"
  description = "SupportPilot JWT refresh signing secret."
}

resource "aws_secretsmanager_secret" "ai_api_key" {
  name        = "${local.name}/AI_API_KEY"
  description = "SupportPilot AI provider API key."
}

resource "aws_iam_role" "execution" {
  name               = "${local.name}-ecs-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume_role.json
}

resource "aws_iam_role_policy_attachment" "execution" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role_policy" "execution_secrets" {
  name = "${local.name}-read-app-secrets"
  role = aws_iam_role.execution.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = ["secretsmanager:GetSecretValue"]
      Resource = [
        aws_secretsmanager_secret.database_url.arn,
        aws_secretsmanager_secret.redis_url.arn,
        aws_secretsmanager_secret.jwt_access_secret.arn,
        aws_secretsmanager_secret.jwt_refresh_secret.arn,
        aws_secretsmanager_secret.ai_api_key.arn,
      ]
    }]
  })
}

resource "aws_iam_role" "application_task" {
  name               = "${local.name}-application-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume_role.json
}

resource "aws_iam_role_policy" "attachment_storage" {
  name = "${local.name}-attachment-storage"
  role = aws_iam_role.application_task.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:ListBucket"]
        Resource = aws_s3_bucket.attachments.arn
      },
      {
        Effect = "Allow"
        Action = [
          "s3:AbortMultipartUpload",
          "s3:DeleteObject",
          "s3:GetObject",
          "s3:PutObject",
        ]
        Resource = "${aws_s3_bucket.attachments.arn}/*"
      },
    ]
  })
}

resource "aws_iam_role" "client_execution" {
  name               = "${local.name}-client-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume_role.json
}

resource "aws_iam_role_policy_attachment" "client_execution" {
  role       = aws_iam_role.client_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role" "client_task" {
  name               = "${local.name}-client-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume_role.json
}
