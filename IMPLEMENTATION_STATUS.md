# Implementation Status

**Feature status: 100% of the current ticket-based product scope is implemented.**
Production rollout readiness remains environment-dependent and is tracked
separately: AWS resources must be applied, provider secrets configured,
migrations run, and recovery procedures validated in the target account.

This status reflects the current source tree, including `server/src/modules/`
and `client/app/`, rather than the older partial-status snapshot.

## Capability matrix

| Area | Status | Current implementation |
|---|---|---|
| Organization onboarding and staff authentication | Complete | Verified signup, refresh, logout, invitations, and staff session flows |
| Tenant isolation | Complete for current routes | Staff and customer contexts scope repository access; customer routes derive tenant/customer IDs from authenticated tokens |
| Ticketing and collaboration | Complete | Lifecycle, assignment, bulk operations, public replies, internal notes, attachments, and activity |
| SLA and analytics | Complete | Persisted deadlines, breach worker, tenant analytics overview, workload, and AI/KB metrics |
| Customer portal | Complete | Customer login, tickets, replies, attachments, KB browsing/search, AI Q&A, and handoff |
| Knowledge base and RAG | Complete | Visibility-aware article management/search, pgvector chunks, background reindex, citations, and feedback |
| AI assistance | Complete for current workflows | Staff draft replies and customer grounded Q&A with confidence-based ticket handoff |
| Attachment storage/scanning | Complete for supported adapters | Private local/S3 storage, upload validation, and noop/HTTP/ClamAV scanner adapters |
| Background processing | Complete for current jobs | BullMQ email, SLA, attachment cleanup, and KB indexing workers; email/SLA dead-letter queues |
| Container and AWS deployment assets | Implemented | Multi-stage Dockerfiles, local Compose, ECS Fargate, ALB, RDS, ElastiCache, S3, IAM, and Secrets Manager manifests |
| E2E and operations | Implemented | Playwright journeys, deployment instructions, and incident-response procedures |

## Production prerequisites

- Populate all application secret values in AWS Secrets Manager before scaling
  ECS services above zero. Do not put secret values in `terraform.tfvars`.
- Build and publish immutable API, migration, and client images. The client
  image must be built with its public `NEXT_PUBLIC_API_URL`.
- Configure the private HTTP malware-scanning endpoint, production email
  provider, and AI provider/key. Development defaults (mock AI and noop
  scanning) are not production controls.
- Run the ECS migration task before the first rollout and after each compatible
  schema change. Review migration compatibility before rolling back an image.
- Configure a remote, encrypted Terraform state backend outside this workload
  stack before production use.
- Perform a backup restore and incident-response exercise in the target AWS
  account before declaring operational readiness.

## Verification commands

Run the applicable checks from [AGENTS.md](AGENTS.md) and the E2E type-check
before release. CI runs server/client checks, unit and isolated integration
tests, E2E TypeScript validation, and Terraform formatting/validation. This
document intentionally does not claim a deployment has been exercised in a
specific AWS account.
