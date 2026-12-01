# AWS deployment runbook

## Prerequisites

- An AWS account/role with permissions for VPC, ECS, ALB, RDS, ElastiCache,
  S3, IAM, CloudWatch, ECR, and Secrets Manager.
- A remote, encrypted Terraform state backend configured before production
  use. The workload configuration intentionally has no local-state backend.
- An ACM certificate in the target region covering the public application
  hostname.
- A private HTTPS malware-scanning endpoint reachable from the API tasks.
- ECR repositories for the API, migration, and client images.

## Build and publish images

Use immutable release tags. Build from the repository root so both Dockerfiles
can access the pnpm workspace:

```powershell
docker build -f server/Dockerfile --target runtime -t <server-image>:<release> .
docker build -f server/Dockerfile --target migrator -t <migration-image>:<release> .
docker build -f client/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://<hostname>/api/v1 -t <client-image>:<release> .
```

Authenticate to ECR using the approved AWS role, tag these images with their
full ECR URIs, and push them. The migration target contains the workspace and
Drizzle CLI; the runtime target remains production-only and minimal.

## Apply infrastructure and prepare secrets

1. Copy `infra/terraform/terraform.tfvars.example` to an ignored
   `terraform.tfvars`. Set the region, hostname, ACM certificate, immutable
   image URIs, and private scanner URL. Do not add any secret values.
2. Authenticate with the AWS CLI using an IAM role. Initialize against the
   separately bootstrapped, encrypted S3 state bucket with state locking, then
   validate and review:

   ```powershell
   terraform -chdir=infra/terraform init -backend-config="bucket=<state-bucket>" -backend-config="key=supportpilot/production/terraform.tfstate" -backend-config="region=<state-region>" -backend-config="encrypt=true" -backend-config="use_lockfile=true"
   terraform -chdir=infra/terraform fmt -check -recursive
   terraform -chdir=infra/terraform validate
   terraform -chdir=infra/terraform plan
   ```

3. Keep `service_desired_count = 0` for the first apply. Review the plan and
   apply it. Terraform creates Secrets Manager secret metadata, but never
   writes secret values.
4. Populate the output secret ARNs directly in Secrets Manager using an
   approved secret-entry workflow:
   - `DATABASE_URL`: URL-encoded credentials for the private RDS endpoint and
     application database, with `sslmode=require`.
   - `REDIS_URL`: `rediss://<private-primary-endpoint>:6379`.
   - `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`: independently generated
     random values of at least 32 characters.
   - `AI_API_KEY`: provider key used by the configured AI provider.

   RDS also creates a separate managed master-credential secret. Use approved
   database administration to provision an application database role and
   populate `DATABASE_URL`; do not print the master secret or place credentials
   in shell history, image layers, logs, or Terraform state.

## Run Drizzle migrations and deploy

1. Launch the one-off ECS migration task definition using the private subnets
   and `migration_security_group_id` Terraform output. Its command runs
   `pnpm --filter server db:migrate` against the `DATABASE_URL` secret.
2. Wait for the task to stop and confirm its container exit code is `0`.
   Inspect `/ecs/<project>-<environment>/migration` in CloudWatch if it fails.
   Do not scale application services until migrations succeed.
3. Set `service_desired_count` to the approved initial capacity, review the
   updated plan, and apply it. ECS services have deployment circuit breakers
   enabled; the API health check uses `/api/v1/health`.
4. Wait for the API and client services to stabilize. Verify HTTPS at the ALB
   hostname, then confirm `/api/v1/health` returns HTTP 200 and the client
   loads. Review API, worker, and client CloudWatch log groups.

## Rollback

1. Stop further deployments and capture the failing ECS service events and
   CloudWatch logs.
2. Restore the previous immutable image tags in Terraform inputs (or update
   the service to its previous task-definition revision), then apply/roll out
   the previous API, worker, and client definitions.
3. Confirm ALB health and queue processing before resuming traffic.
4. Drizzle migrations are not automatically reversible. Roll back application
   code only when it remains compatible with the new schema. For incompatible
   changes, use the approved database restore/PITR procedure from the latest
   RDS backup and record the recovery point before reopening traffic.

Never delete or replace the production RDS instance as an application rollback
step. Preserve Terraform state, RDS backups, S3 object versions, and the
previous image digests.
