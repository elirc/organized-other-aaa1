# Phase 4 - Search, Scale, And Ops

## Goal
Push the system from "feature-rich" to "operationally believable" by investing in read models, large-dataset behavior, and operator tooling.

## Why This Phase Matters
The current project already demonstrates filters, exports, reports, outbox processing, and imports. What it does not yet simulate deeply is the operational reality of supporting large tenants and debugging async workflows when they go wrong.

## Existing Anchors
- `src/repositories/reportRepository.ts` and `src/repositories/forecastRepository.ts` already hold aggregate read logic.
- `src/lib/filtering/filterCompiler.ts` already turns validated filters into query shapes.
- `src/lib/jobs/outboxWorker.ts`, `src/lib/jobs/webhookDeliveryWorker.ts`, `src/lib/jobs/importQueue.ts`, and `src/lib/jobs/exportQueue.ts` already create operational state worth surfacing.
- `src/services/savedViewService.ts` already models persisted query configuration.

## Phase Outcomes
- large list/report paths have clearer performance and indexing decisions
- async failures can be inspected and replayed
- search stops depending only on transactional tables
- operators can reason about worker state without opening the database manually

## Major Decision: Search Strategy
Why it matters: CRM systems become slow and messy when search and analytics are served entirely from transactional tables.

Options:
1. Keep all reads on normalized tables.
   - Pros: minimal infrastructure.
   - Cons: search/report complexity keeps leaking into operational writes.
2. Add one denormalized read model for search and ops-heavy queries.
   - Pros: teaches CQRS-lite thinking without requiring separate infrastructure.
   - Cons: introduces sync complexity.
3. Add an external search engine now.
   - Pros: realistic at larger scale.
   - Cons: too much infrastructure for this learning repo.

Choice:
Add an internal denormalized read model first, then revisit external indexing later if needed.

## Planned Files
Likely new files:
- `src/services/searchIndexService.ts`
- `src/repositories/searchRepository.ts`
- `src/app/api/ops/imports/route.ts`
- `src/app/api/ops/exports/route.ts`
- `src/app/api/ops/outbox/route.ts`
- `src/app/api/ops/webhooks/route.ts`
- `src/services/opsService.ts`

Likely touched existing files:
- `src/repositories/reportRepository.ts`
- `src/repositories/forecastRepository.ts`
- `src/services/reportService.ts`
- `src/lib/jobs/outboxWorker.ts`
- `src/lib/jobs/webhookDeliveryWorker.ts`

## Planned PR Slices

### Slice 1 - Ops Read APIs
- add list/detail/retry surfaces for imports, exports, outbox events, and webhook deliveries
- expose filters by tenant, status, createdAt, and actor

### Slice 2 - Dead-Letter And Replay Semantics
- define terminal failed states
- add replay commands that preserve auditability

### Slice 3 - Search Read Model
- define flattened search rows for leads, contacts, and deals
- sync them from domain events or explicit service updates

### Slice 4 - Query Tuning
- document and test pagination rules
- add targeted indexes driven by real filter/report paths

## Testing Plan
- search indexing tests
- replay tests for failed async work
- pagination consistency tests
- large-dataset repository tests
- route integration tests for ops APIs

## Reviewer Checklist
- Can replay create duplicate external effects?
- Are ops routes themselves tenant-scoped and role-scoped?
- Does the search index omit sensitive fields that the caller should not see?
- Are indexing updates resilient to retries and partial failures?

## Senior Risks To Watch
- denormalized read models drifting from source-of-truth tables
- ops tooling exposing secrets or raw payloads too broadly
- performance changes without documentation of the query shape being optimized
- unbounded pagination or replay endpoints causing new operational incidents
