# Integration Tests

The server integration tests use `TEST_DATABASE_URL` when set. Otherwise, they derive an isolated URL by appending `_test` to the database name in `DATABASE_URL`. They refuse to run if the resulting test URL matches the configured development database.

1. Create a separate database in the local PostgreSQL container:

   ```powershell
   docker compose -f infrastructure/docker-compose.yml exec postgres sh -c 'createdb -U "$POSTGRES_USER" supportpilot_test'
   ```

   Skip this step if `supportpilot_test` already exists.

2. If the test database name should not be the default `<DATABASE>_test`, add `TEST_DATABASE_URL` to the root `.env`. Use the same host, port, username, and password as `DATABASE_URL`, but point it to the dedicated test database. Do not reuse the development database URL.

3. Run the integration tests:

   ```powershell
   pnpm --filter server test:integration
   ```

The test suites apply migrations to the test database and create/delete only their own generated test records.

In GitHub Actions, CI must provide `TEST_DATABASE_URL=postgresql://supportpilot_ci@localhost:5432/supportpilot_ci_test`. The test helper rejects missing CI test URLs, non-`supportpilot_ci_test` database names, and URLs that match `DATABASE_URL`.

Ticket attachment integration tests use a unique temporary directory under `server/tmp` and remove it after the suite completes. Attachments are stored outside PostgreSQL in a private local directory; set `ATTACHMENT_STORAGE_PATH` to an absolute, writable persistent directory in deployment. Do not serve this directory as static content.

## Playwright end-to-end tests

The E2E suite starts the development API and client on the host and requires a
separate local database. It exercises organization signup through the
loopback-only development verification-link endpoint, so do not point it at a
containerized production API or a remote production environment.

```powershell
docker compose up -d postgres
docker compose exec postgres createdb -U supportpilot supportpilot_e2e
$env:E2E_DATABASE_URL = "postgresql://supportpilot:supportpilot_dev@127.0.0.1:5432/supportpilot_e2e"
$env:DATABASE_URL = $env:E2E_DATABASE_URL
pnpm --filter server db:migrate
pnpm exec playwright install chromium
pnpm e2e
pnpm e2e:type-check
```

The E2E tests create unique organizations, customers, tickets, articles, and
comments. They are intended for a disposable database and do not clean up
those generated records.