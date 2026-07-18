# Phase 1 - Reliability Hardening

## Goal
Stabilize the code paths that already exist before adding more product surface area. In this repo, the main reliability risks live in background processing, merge correctness, and multi-step write workflows that currently span more than one database operation.

## Why This Phase Comes First
The current system already has enough complexity that correctness bugs are more dangerous than missing features.

Current code paths that justify this phase:
- `src/lib/jobs/importQueue.ts` currently finalizes the import job and then writes the outbox event in a separate step.
- `src/lib/jobs/exportQueue.ts`, `src/lib/jobs/outboxWorker.ts`, and `src/lib/jobs/webhookDeliveryWorker.ts` currently list work first and claim it second.
- `src/services/leadService.ts` creates a lead, then audits, then emits an outbox event without one transaction boundary.
- `src/services/duplicateService.ts` wraps child-record movement in a transaction, but the audit log and outbox event happen after the transaction commits.
- `src/repositories/recordMergeRepository.ts` moves contact children, but Phase 1 must make that movement exhaustive enough to preserve workflow history.

## Phase Outcomes
When Phase 1 is done:
- two workers can poll the same queue without double-processing the same row
- import/export/outbox/webhook workers claim records explicitly
- lead creation and contact merge either persist all internal side effects together or fail together
- import finalization does not accidentally rewrite a completed job to failed because a follow-up step threw
- merge moves lead conversion history along with the surviving contact

## Scope
In scope:
- import/export/outbox/webhook claim semantics
- worker idempotency protections based on current row state
- transaction boundaries for internal DB-only side effects
- merge child-reference completeness
- regression tests for the failure modes above

Out of scope:
- dead-letter queues
- worker heartbeats or lease expiry
- retry dashboards
- feature flags or operational UIs
- broader auth changes

## Major Decision: Claiming Strategy
Why it matters: the worker already exists in `src/worker.ts`, so the codebase now has concurrency risk even if local development usually runs one worker.

Options:
1. Add a full queue system now.
   - Pros: strongest long-term foundation.
   - Cons: too much infrastructure for this phase; it would blur whether reliability improved because of design or because the queue hid the problem.
2. Keep list-then-update and assume a single worker.
   - Pros: smallest code change.
   - Cons: the current design remains race-prone and teaches the wrong lesson.
3. Add explicit database claim functions that transition rows from a claimable state to a running state only if the previous status still matches.
   - Pros: fits the current architecture, is reviewable, and teaches queue-safe state transitions.
   - Cons: still not a full lease/heartbeat design.

Choice:
Use explicit claim functions in the repository layer. The worker keeps polling durable tables, but processing only continues after a claim update succeeds.

## Major Decision: Internal Consistency Boundary
Why it matters: writes such as `createLead()` and `mergeRecords()` already persist internal side effects like audit rows and outbox rows. Those side effects are not optional bookkeeping; they are part of the product's internal state.

Options:
1. Keep domain write, audit, and outbox as separate sequential calls.
   - Pros: simple.
   - Cons: easiest path to partial internal state.
2. Use best-effort logging/events and swallow failures.
   - Pros: requests succeed more often.
   - Cons: silently loses audit or event history.
3. Use one Prisma transaction for DB-only side effects, and keep external delivery outside that boundary.
   - Pros: matches the current outbox pattern and keeps request semantics honest.
   - Cons: request failure now correctly reflects internal write failure.

Choice:
Wrap database-only side effects in one transaction, but keep external delivery in the worker.

## Planned PR Slices

### Slice 1 - Queue Claim Primitives
Purpose: add repository-level claim helpers so work only starts after a guarded state transition.

Target files:
- `src/repositories/importRepository.ts`
- `src/repositories/exportRepository.ts`
- `src/repositories/domainEventRepository.ts`
- `src/repositories/webhookRepository.ts`
- `prisma/schema.prisma`

Implementation notes:
- Add `claimImportJobForWorker()` that only moves `QUEUED -> RUNNING`.
- Add `claimExportJobForWorker()` that only moves `QUEUED -> RUNNING`.
- Add a running state for outbox events in `prisma/schema.prisma`, then add `claimDomainEvent()`.
- Add `claimWebhookDelivery()` that only moves `PENDING/FAILED -> RUNNING` when `nextAttemptAt <= now` and attempts remain.
- Add write guards to publish/fail/succeed paths so stale workers cannot overwrite a newer state.

Reviewer focus:
- Look for previous-state guards in the `where` clause, not just `id`.
- Check whether the worker can still process a row after losing the claim.
- Check whether success/failure writes require the row to already be `RUNNING`.

### Slice 2 - Worker Flow Refactor
Purpose: make the workers consume claim functions instead of mutating rows optimistically after loading them.

Target files:
- `src/lib/jobs/importQueue.ts`
- `src/lib/jobs/exportQueue.ts`
- `src/lib/jobs/outboxWorker.ts`
- `src/lib/jobs/webhookDeliveryWorker.ts`
- `src/worker.ts`

Implementation notes:
- `processPendingImportJobs()` and `processPendingExportJobs()` should attempt claims before rebuilding auth context and doing work.
- `processPendingDomainEvents()` and `processPendingWebhookDeliveries()` should skip any row whose claim fails.
- Keep worker return values useful for logs and tests.
- Add comments explaining why a listed row may still be skipped.

Reviewer focus:
- Check for any code path that still uses a listed row without a successful claim.
- Make sure the worker still counts processed items accurately enough for operations and tests.

### Slice 3 - Transactional Internal Writes
Purpose: make lead creation and record merge commit their internal DB side effects together.

Target files:
- `src/services/leadService.ts`
- `src/services/duplicateService.ts`
- `src/repositories/auditLogRepository.ts`
- `src/services/domainEventService.ts`
- `src/repositories/leadRepository.ts`
- `src/repositories/recordMergeRepository.ts`

Implementation notes:
- Move lead creation, audit write, and outbox write under `prisma.$transaction()`.
- Move merge child movement, merge record creation, audit write, and outbox write under `prisma.$transaction()`.
- Keep `assertEntityWriteAccess()` outside the transaction unless a later phase needs stricter lock behavior.

Reviewer focus:
- Verify all DB writes receive the same `tx`.
- Verify the returned value still matches the committed state.
- Verify transaction scope stays narrow enough to avoid dragging unrelated reads inside.

### Slice 4 - Merge Completeness
Purpose: make contact merge move the workflow references that still point at the source contact.

Target files:
- `src/repositories/recordMergeRepository.ts`
- `src/repositories/leadConversionRepository.ts`
- `tests/*` covering merge movement

Implementation notes:
- Move `LeadConversion.contactId` from source to target inside the merge transaction.
- Add the moved count to the merge summary so later reviewers can tell that conversion history moved too.
- Keep source contact soft-deleted rather than hard-deleted.

Reviewer focus:
- Check all child tables for `contactId` and `entityId` references, not just the obvious CRM objects.
- Verify the move count reflects real movement rather than inferred movement.

### Slice 5 - Phase 1 Regression Tests
Purpose: capture the exact bugs this phase is meant to prevent.

Target files:
- `tests/import.worker.test.ts`
- `tests/outbox.worker.test.ts`
- `tests/webhook.worker.test.ts`
- `tests/record-merge.repository.test.ts`
- `tests/transaction-boundaries.test.ts`
- existing repository tests updated as needed

Tests to add:
- import completion is not rewritten to failed when outbox event persistence throws
- worker skips a job/event/delivery when the claim fails
- merge updates `LeadConversion.contactId`
- lead creation uses one transaction for lead row, audit row, and outbox row
- contact merge uses one transaction for merge movement, audit, and outbox

## Suggested Implementation Order
1. Add outbox running status and repository claim helpers.
2. Refactor workers to use claims.
3. Fix import finalization semantics.
4. Make lead create transactional.
5. Make duplicate merge transactional.
6. Move lead conversions during merge.
7. Add tests.
8. Update docs that trace worker and request flows.

## Testing Plan
- `tests/import.repository.test.ts` and `tests/export.repository.test.ts`: verify claim helpers include status guards.
- `tests/import.worker.test.ts`: verify event-enqueue failure does not rewrite a completed import to failed.
- `tests/outbox.worker.test.ts`: verify the worker only publishes after a successful claim.
- `tests/webhook.worker.test.ts`: verify delivery is sent only after a successful claim.
- `tests/record-merge.repository.test.ts`: verify lead conversion rows move to the target contact.
- `tests/transaction-boundaries.test.ts`: verify lead and merge services use transaction boundaries for internal DB side effects.

## Rollout Notes
- This phase changes worker semantics but not public API contracts.
- The `DomainEventStatus` enum will change, so `prisma generate` and a schema push are required locally.
- Existing import/export rows in dev databases should remain readable because the new claim logic still treats `QUEUED` as the claimable starting state.

## What A Strong Reviewer Should Ask
- What happens if two workers pick the same row?
- What happens if the audit write fails after the domain row write?
- What internal state is allowed to be missing after a successful request?
- Are all child references moved during contact merge, or only the ones visible in the UI?
- Can a stale worker still overwrite a newer status transition?
