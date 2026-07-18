# Phase 5 - Platform, Compliance, And Production Realism

This phase adds the parts of a codebase that usually only show up after a product has already been in the wild: logging, metrics, feature controls, audit access, and retention policy enforcement. These are not glamour features, but they are exactly what makes a codebase feel like real software maintained by a team.

## What changed

1. Structured logging lives in [src/lib/observability/logger.ts](C:/Users/Owner/Desktop/aaa1/src/lib/observability/logger.ts).
2. In-memory metrics live in [src/lib/observability/metrics.ts](C:/Users/Owner/Desktop/aaa1/src/lib/observability/metrics.ts).
3. HTTP requests now emit logs and metrics from [src/lib/middleware/withAuth.ts](C:/Users/Owner/Desktop/aaa1/src/lib/middleware/withAuth.ts).
4. Worker runs now emit logs and metrics from [src/worker.ts](C:/Users/Owner/Desktop/aaa1/src/worker.ts).
5. Feature flags are stored through [src/repositories/featureFlagRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/featureFlagRepository.ts) and managed through [src/services/featureFlagService.ts](C:/Users/Owner/Desktop/aaa1/src/services/featureFlagService.ts).
6. Audit log reads are now exposed through [src/services/auditLogService.ts](C:/Users/Owner/Desktop/aaa1/src/services/auditLogService.ts) and [src/app/api/audit-logs/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/audit-logs/route.ts).
7. Retention holds and purge planning live in [src/services/retentionService.ts](C:/Users/Owner/Desktop/aaa1/src/services/retentionService.ts) and [src/repositories/retentionRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/retentionRepository.ts).

## Read this flow first

Flow: privileged retention dry run
1. [src/app/api/ops/retention/run/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/ops/retention/run/route.ts) - validates purge input and requires `retention:manage`.
2. [src/lib/middleware/withAuth.ts](C:/Users/Owner/Desktop/aaa1/src/lib/middleware/withAuth.ts) - authenticates, authorizes, logs, records metrics, and sets `x-request-id`.
3. [src/lib/validation/retentionSchemas.ts](C:/Users/Owner/Desktop/aaa1/src/lib/validation/retentionSchemas.ts) - defaults `dryRun` to true.
4. [src/services/retentionService.ts](C:/Users/Owner/Desktop/aaa1/src/services/retentionService.ts) - computes the purge plan and only executes deletes when `dryRun === false`.
5. [src/repositories/retentionRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/retentionRepository.ts) - finds active holds and conservative purge candidates.

## Why this phase matters

### Logging belongs at the boundary
Read [src/lib/middleware/withAuth.ts](C:/Users/Owner/Desktop/aaa1/src/lib/middleware/withAuth.ts). The logging and metrics are not scattered inside every route. They are centralized at the API boundary. That keeps route files boring and guarantees consistent observability.

### Metrics are intentionally simple but still useful
[src/lib/observability/metrics.ts](C:/Users/Owner/Desktop/aaa1/src/lib/observability/metrics.ts) is only process-local memory. That is not production-grade telemetry, but it is a very good teaching artifact because it shows:
- counters vs timings
- low-cardinality label discipline
- one place to snapshot current state

### Feature flags are config with audit trails
Look at `createTenantFeatureFlag()` and `updateTenantFeatureFlag()` in [src/services/featureFlagService.ts](C:/Users/Owner/Desktop/aaa1/src/services/featureFlagService.ts). The important part is not the table. It is the fact that changes are audited.

### Retention logic is intentionally conservative
Read the candidate selection in [src/repositories/retentionRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/retentionRepository.ts). The code would rather skip a candidate than force-delete a record still tied to conversions or dependent rows.

That is a very senior instinct. Deleting too little is a cleanup problem. Deleting too much is a compliance incident.

## Files to study

### [src/lib/observability/logger.ts](C:/Users/Owner/Desktop/aaa1/src/lib/observability/logger.ts)
Study:
- stable event names
- structured field payloads
- deliberate omission of stack traces from normal structured logs

### [src/lib/observability/metrics.ts](C:/Users/Owner/Desktop/aaa1/src/lib/observability/metrics.ts)
Study:
- `incrementCounter()`
- `recordDuration()`
- `snapshotMetrics()`

### [src/services/retentionService.ts](C:/Users/Owner/Desktop/aaa1/src/services/retentionService.ts)
Study:
- `runRetentionPurge()`
- dry-run default behavior
- separation between candidate discovery and destructive execution

### [src/repositories/retentionRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/retentionRepository.ts)
Study:
- active hold lookups
- conservative candidate queries
- artifact cleanup for polymorphic tables like `Activity`, `Note`, and `CustomFieldValue`

## What juniors usually miss

1. They add logs everywhere but make them impossible to query.
2. They expose audit or metrics endpoints without separate permissions.
3. They implement destructive retention features without a dry-run mode.

## What seniors worry about

1. missing request correlation when debugging distributed behavior
2. feature flags that change behavior but leave no audit trail
3. retention code that silently purges data still referenced by other workflows

## Review checklist

1. Verify [src/lib/middleware/withAuth.ts](C:/Users/Owner/Desktop/aaa1/src/lib/middleware/withAuth.ts) logs both success and failure paths.
2. Verify [src/worker.ts](C:/Users/Owner/Desktop/aaa1/src/worker.ts) emits metrics and structured logs, not ad hoc console strings.
3. Verify [src/services/featureFlagService.ts](C:/Users/Owner/Desktop/aaa1/src/services/featureFlagService.ts) audits changes.
4. Verify [src/services/retentionService.ts](C:/Users/Owner/Desktop/aaa1/src/services/retentionService.ts) defaults to dry-run behavior.
