# Phase 5 - Platform, Compliance, And Production Realism

## Goal
Add the horizontal capabilities that make the codebase feel like something a team could operate over time: observability, retention, feature rollout controls, audit exploration, and production-style safety rails.

## Why This Phase Is Last
These capabilities matter a lot, but they are most useful after the product and worker model are already substantial enough to observe and govern.

## Existing Anchors
- `src/repositories/auditLogRepository.ts` already stores tenant-scoped audit rows.
- `src/worker.ts` already provides long-running behavior worth instrumenting.
- `src/lib/auth/session.ts` and `src/lib/middleware/withAuth.ts` already identify actor and tenant context for logs.
- soft delete already exists in `src/services/leadService.ts` and `src/services/dealService.ts`.

## Phase Outcomes
- requests and jobs emit structured logs with actor and tenant context
- key workflows have metrics
- soft-deleted data has explicit retention behavior
- audit history is explorable, not just written
- risky features can be enabled tenant by tenant
- CI enforces more than typecheck and unit tests

## Major Decision: Observability Boundary
Why it matters: logging and metrics become noise if every file invents its own format.

Options:
1. Call `console.log()` directly everywhere.
   - Pros: easy.
   - Cons: impossible to search or aggregate meaningfully.
2. Add a thin local observability layer with structured helpers.
   - Pros: enough structure for this repo without overbuilding.
   - Cons: another shared boundary to maintain.
3. Integrate a full production telemetry stack now.
   - Pros: realistic for a company system.
   - Cons: too much setup for this stage.

Choice:
Add a thin local observability layer first and thread it through the highest-value code paths.

## Planned Files
Likely new files:
- `src/lib/observability/logger.ts`
- `src/lib/observability/metrics.ts`
- `src/services/featureFlagService.ts`
- `src/repositories/featureFlagRepository.ts`
- `src/services/retentionService.ts`
- `src/app/api/audit-logs/route.ts`
- `src/services/auditLogService.ts`

Likely touched existing files:
- `src/worker.ts`
- `src/lib/middleware/withAuth.ts`
- `src/repositories/auditLogRepository.ts`
- `src/services/leadService.ts`
- `src/services/dealService.ts`
- `src/lib/jobs/*`

## Planned PR Slices

### Slice 1 - Structured Logging
- add request/job log helpers
- include requestId, tenantId, userId, jobId, and action names

### Slice 2 - Metrics
- instrument imports, exports, webhook failures, and lead/deal workflow latency
- expose a simple metrics endpoint or debug surface

### Slice 3 - Audit Explorer
- add query APIs and UI hooks for browsing audit history
- add safe redaction rules for sensitive metadata

### Slice 4 - Retention And Purge
- define retention policies for soft-deleted records and failed async artifacts
- add purge jobs with audit logging

### Slice 5 - Feature Flags And CI Safety Rails
- add tenant-scoped feature flags
- gate incomplete features behind flags
- add CI tasks for `prisma validate`, `prisma generate`, `typecheck`, `test`, and a reliable build script

## Testing Plan
- log formatting/unit tests where helpful
- feature flag gating tests
- retention/purge tests
- audit redaction tests
- CI smoke test docs or scripts

## Reviewer Checklist
- Are logs structured enough to correlate request and worker activity?
- Can audit browsing leak data more broadly than the audited action itself?
- Can purge code remove rows that are still needed for compliance or debugging?
- Are feature flags enforced in backend code, not just the UI?

## Senior Risks To Watch
- logging secrets accidentally
- adding metrics without deciding what they are for
- purge jobs running without tenant or legal-hold controls
- feature flags creating permanent dead branches instead of intentional rollout strategy
