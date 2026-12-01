# SupportPilot

AI-assisted, multi-tenant customer support for teams and their customers.

## Architecture

```mermaid
flowchart LR
  Browser -->|HTTPS| ALB
  ALB -->|default route| Client[Next.js client on ECS Fargate]
  ALB -->|/api/*| API[Express API on ECS Fargate]
  API --> RDS[(RDS PostgreSQL 16 + pgvector)]
  API --> Redis[(ElastiCache Redis 7)]
  API --> S3[(Private attachment bucket)]
  Worker[BullMQ workers on ECS Fargate] --> Redis
  Worker --> RDS
  Worker --> Redis
  Worker --> S3
  API --> Secrets[Secrets Manager]
  Worker --> Secrets
  API --> Logs[CloudWatch Logs]
  Worker --> Logs
```

The API and worker run in private subnets. The public ALB terminates TLS and
routes `/api/*` to the API health-checked at `/api/v1/health`; other paths go
to the client. RDS, Redis, and S3 are not publicly accessible. ECS task roles
provide S3 access without static AWS credentials.

## Local full-stack setup

Use Node.js 24 (`.nvmrc`) and pnpm 11.21.0:

```powershell
pnpm install --frozen-lockfile
docker compose up --build -d
docker compose ps
```

The root [docker-compose.yml](docker-compose.yml) starts pgvector/PostgreSQL 16,
Redis 7, a one-shot Drizzle migration, the API, worker, and client. Local-only
fallback credentials are provided for convenience; never reuse them outside
this development stack. To stop the stack without deleting data:

```powershell
docker compose down
```

For signup while using the containerized API, retrieve its in-memory
development verification link from inside the API container (the endpoint is
loopback-only):

```powershell
docker compose exec server node -e "fetch('http://127.0.0.1:5000/api/v1/auth/development/verification-link',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@example.test'})}).then(async(r)=>console.log(await r.text()))"
```

The link is one-time and expires. Configure a real email provider for any
non-development environment.

## End-to-end tests

Install the Playwright browser once:

```powershell
pnpm exec playwright install chromium
```

Create a separate local E2E database rather than using a production or shared
test database. Start only the PostgreSQL service, create the database once,
then migrate and run the suite:

```powershell
docker compose up -d postgres
docker compose exec postgres createdb -U supportpilot supportpilot_e2e
$env:E2E_DATABASE_URL = "postgresql://supportpilot:supportpilot_dev@127.0.0.1:5432/supportpilot_e2e"
$env:DATABASE_URL = $env:E2E_DATABASE_URL
pnpm --filter server db:migrate
pnpm e2e
pnpm e2e:type-check
```

Playwright starts the development API and client on the host so the local-only
verification-link endpoint remains loopback-restricted. The tests use isolated
organization slugs and should never target a production database.

## AWS deployment

See [deployment runbook](docs/runbooks/deployment.md) for image publishing,
Terraform setup, Secrets Manager population, migrations, rollout, and rollback.
The [incident-response runbook](docs/runbooks/incident-response.md) covers
operational recovery. Terraform inputs are documented in
`infra/terraform/terraform.tfvars.example`; secret values must be populated
directly in Secrets Manager and must not be committed to Terraform files.

## CI and local verification

GitHub Actions runs server and client type-checks, lint, production builds,
unit tests, isolated PostgreSQL integration tests, the Playwright TypeScript
check, and Terraform format/validation.

```powershell
pnpm --filter server type-check
pnpm --filter server lint
pnpm --filter server build
pnpm --filter server test:unit
pnpm --filter client exec tsc --noEmit
pnpm --filter client lint
pnpm --filter client test
pnpm e2e:type-check
```

## Product scope

The current implemented scope includes tenant-scoped staff and customer
workflows, ticketing and SLA management, attachments and scanner adapters,
knowledge-base search and pgvector-backed RAG, AI assistance/handoff, analytics,
and BullMQ workers. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for
the capability matrix and production prerequisites.
