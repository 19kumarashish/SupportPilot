# Incident-response runbook

## Redis/BullMQ backlog or failed jobs

1. Check ECS worker health and recent worker logs, then inspect ElastiCache
   CPU, memory, evictions, connections, and failover events.
2. Use an approved network path into the VPC and inspect BullMQ counts for
   `email-notifications`, `sla-monitor`, `attachment-cleanup`, and
   `kb-indexing`. Do not expose Redis publicly or dump job payloads into
   tickets/logs; payloads can contain customer data.
3. Restore Redis/worker connectivity first. Scale workers only after checking
   the database connection budget and provider capacity.
4. Terminal email and SLA failures are copied to
   `email-notifications-dlq` and `sla-monitor-dlq`. Review a bounded batch,
   correct the root cause, and replay only approved jobs into their original
   queues with new job IDs. Remove the DLQ copy only after the replay enqueue
   succeeds. The cleanup and KB-indexing queues do not currently have separate
   DLQs; inspect their failed jobs before retrying.
5. Verify queue counts decline and confirm representative notifications,
   SLA scans, cleanup, and article indexing succeed. Do not clear queues as a
   recovery shortcut.

## RDS connection saturation

1. Check CloudWatch `DatabaseConnections`, CPU, freeable memory, latency, and
   Performance Insights. Correlate with ECS desired/running task counts and
   recent deployments.
2. Confirm Redis and upstream provider failures are not causing request
   retries or worker buildup. Review API logs for connection timeouts.
3. Scale API/worker tasks only within the configured PostgreSQL connection
   budget; each process maintains a connection pool. Avoid blindly increasing
   pool size or task count.
4. If saturation persists, reduce nonessential task concurrency, scale the
   RDS instance through the approved change process, and restore service
   gradually. Do not terminate database sessions indiscriminately.
5. Verify health checks, connection metrics, and representative ticket/API
   operations after recovery.

## S3 attachment or ClamAV/scanner failure

1. Check API logs for S3 authorization/storage errors versus scanner timeout,
   HTTP status, or invalid scan-result errors. Confirm the scanner is reachable
   from the private API subnets and that its security policy allows the API
   task.
2. Verify `STORAGE_DRIVER=s3`, bucket/region configuration, task-role access,
   bucket policy, and scanner driver/endpoint. The ECS task uses its IAM role;
   do not add static AWS keys to task definitions.
3. Check scanner health and CloudWatch/provider logs. Keep scanning fail-closed:
   do not switch to the noop scanner or permit downloads of pending/infected
   files to restore upload throughput.
4. After the scanner is healthy, retry failed uploads. The attachment cleanup
   worker removes orphaned storage objects and stale pending records; review
   its logs and confirm expected S3 objects remain versioned.
5. Validate a clean upload and blocked-download behavior for pending/infected
   files before closing the incident.

## AI quota or provider degradation

1. Review API errors and tenant-scoped AI usage/analytics. Check provider
   status, key validity, rate limits, configured model, and daily request/token
   limits.
2. Rotate `AI_API_KEY` in Secrets Manager when compromised or invalid, then
   force a new ECS deployment so tasks receive the new value. Never log the
   key or customer prompts.
3. If the provider is degraded or quota is exhausted, disable AI assistance
   for affected workspaces through organization settings. Ticket creation,
   customer replies, and staff workflows should remain available.
4. Restore the provider/key or adjust approved quota limits, then test grounded
   answers and low-confidence handoff against a known published article.
5. Confirm AI usage and handoff analytics resume; do not silently substitute
   the development mock provider in production.
