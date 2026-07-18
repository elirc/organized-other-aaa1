# Complexity Slice Implementation Process

This document explains how the duplicate merge, webhook outbox, permission matrix, route integration tests, and standalone worker were designed and added without letting the codebase turn into a pile of unrelated features. It is intentionally process-heavy because the point is to teach how stronger engineers decide where code belongs.

## 1. Start By Finding Existing Boundaries

Before adding code, inspect the boundaries that already carry architectural responsibility:

- `src/lib/middleware/withAuth.ts` owns request authentication and permission checks.
- `src/lib/auth/permissions.ts` owns role-to-permission decisions.
- `src/lib/tenant/scope.ts` owns tenant, owner, team, share, and soft-delete query fragments.
- `src/services/*` owns business workflows.
- `src/repositories/*` owns Prisma access.
- `src/lib/jobs/exportQueue.ts` and `src/lib/jobs/importQueue.ts` were the existing async boundaries.

The senior move is to extend these files only when the new feature belongs to that responsibility. For example, record merge did not belong in `src/app/api/record-merges/route.ts`; the route should parse and delegate. The merge workflow belongs in `src/services/duplicateService.ts`, and the low-level movement of child rows belongs in `src/repositories/recordMergeRepository.ts`.

Junior mistake to watch for: adding a route that directly calls `prisma.contact.update()` because it feels faster. That bypasses permission checks, tenant scoping, audit logging, and future tests.

## 2. Duplicate Detection And Merge

### Why This Feature Is Tricky

Duplicate detection sounds like search, but merge is a destructive state transition. The design separates those two ideas:

- `src/services/duplicateService.ts` `searchDuplicates()` returns candidates and reasons.
- `src/services/duplicateService.ts` `mergeRecords()` performs the destructive command.
- `src/repositories/recordMergeRepository.ts` `mergeContacts()` moves child data and soft-deletes the source contact.

This separation matters because candidates can be fuzzy, but merges must be explicit and auditable.

### Options Considered

1. Search and merge in one endpoint.
   Pro: fewer files.
   Con: users can accidentally trigger destructive operations from search-like UI behavior.

2. Generic merge for all entity types immediately.
   Pro: impressive surface area.
   Con: leads, contacts, and deals have different child records and workflow invariants.

3. Candidate search for leads/contacts, but destructive merge for contacts first.
   Pro: realistic and reviewable.
   Con: narrower than a full CRM merge engine.

Chosen option: option 3. `src/lib/validation/duplicateSchemas.ts` allows duplicate search across entity types, but `mergeRecordsSchema` currently supports `EntityType.CONTACT` only. This is deliberate. Contact merge already touches deals, activities, notes, custom fields, shares, audit logs, and outbox events.

### Request Flow

Search:

1. `src/app/api/duplicates/route.ts` parses query params with `duplicateSearchQuerySchema`.
2. `src/services/duplicateService.ts` normalizes email, phone, company, and name.
3. `src/repositories/duplicateRepository.ts` runs tenant-scoped candidate queries.
4. `src/services/duplicateService.ts` scores candidates with explainable reasons.

Merge:

1. `src/app/api/record-merges/route.ts` requires `record:merge`.
2. `src/lib/validation/duplicateSchemas.ts` validates `sourceEntityId`, `targetEntityId`, and `fieldStrategy`.
3. `src/services/duplicateService.ts` calls `assertEntityWriteAccess()` for both records.
4. `src/repositories/recordMergeRepository.ts` moves child deals, activities, notes, custom field values, and shares.
5. `src/repositories/recordMergeRepository.ts` soft-deletes the source contact.
6. `src/repositories/auditLogRepository.ts` records `record.merged`.
7. `src/services/domainEventService.ts` emits `DomainEventType.RECORD_MERGED`.

### What To Review

In `src/repositories/recordMergeRepository.ts`, check every write has `tenantScope(context)`. The dangerous bug is moving records from another tenant because a child table update used only `entityId`.

In `src/services/duplicateService.ts`, check that merge calls `assertEntityWriteAccess()` before the transaction. A user who can read a shared contact should not necessarily be allowed to merge it unless they have WRITE access.

## 3. Webhooks With Outbox And Retry

### Why Not Send Webhooks Inline?

Sending a webhook directly from `src/services/leadService.ts` would make lead creation depend on an external customer endpoint. If the customer endpoint is down, the CRM write should still succeed. That is why this slice adds a transactional outbox.

Core files:

- `prisma/schema.prisma` models `DomainEvent`, `WebhookSubscription`, and `WebhookDelivery`.
- `src/services/domainEventService.ts` writes outbox events.
- `src/repositories/domainEventRepository.ts` persists event state.
- `src/repositories/webhookRepository.ts` persists subscriptions and delivery attempts.
- `src/lib/jobs/outboxWorker.ts` turns events into delivery rows.
- `src/lib/jobs/webhookDeliveryWorker.ts` sends signed HTTP requests and records retry state.

### Options Considered

1. Inline webhook delivery.
   Pro: simple.
   Con: external failures break internal writes.

2. In-memory queue only.
   Pro: easy local demo.
   Con: process restarts lose events and retries.

3. Database outbox plus delivery attempts.
   Pro: durable, inspectable, retryable, works in local development.
   Con: more tables and worker code.

Chosen option: option 3.

### Event Flow

Example: lead creation.

1. `src/services/leadService.ts` creates the lead.
2. `src/repositories/auditLogRepository.ts` writes `lead.created`.
3. `src/services/domainEventService.ts` writes `LEAD_CREATED` to `DomainEvent`.
4. `src/worker.ts` calls `processPendingDomainEvents()` from `src/lib/jobs/outboxWorker.ts`.
5. `src/lib/jobs/outboxWorker.ts` finds active subscriptions through `src/repositories/webhookRepository.ts`.
6. `src/repositories/webhookRepository.ts` creates `WebhookDelivery` rows.
7. `src/worker.ts` calls `processPendingWebhookDeliveries()` from `src/lib/jobs/webhookDeliveryWorker.ts`.
8. `src/lib/jobs/webhookDeliveryWorker.ts` signs the payload with `buildWebhookSignature()` and sends it.
9. `src/repositories/webhookRepository.ts` marks the delivery succeeded or failed with retry metadata.

### What To Review

In `src/lib/jobs/webhookDeliveryWorker.ts`, review these details:

- `buildWebhookSignature()` signs `timestamp.body`, which prevents basic payload tampering.
- `processPendingWebhookDeliveries()` marks a delivery running before sending.
- Failed responses call `markWebhookDeliveryFailed()` with `nextRetryAt()`.
- Response bodies are sliced before storage so a giant downstream error page does not bloat the DB.

Junior mistake to watch for: storing retry count in memory. The retry count belongs in `WebhookDelivery.attemptCount` because the worker process can restart.

## 4. Standalone Worker Process

### Why Split The Worker?

The previous export/import code used `setTimeout()` inside the web process. That is useful for learning a boundary, but it is not how a real service should process slow jobs. This slice adds `src/worker.ts`.

New scripts in `package.json`:

- `npm run worker` runs a polling loop.
- `npm run worker:once` processes one batch and exits.

### Worker Responsibilities

`src/worker.ts` calls:

- `processPendingImportJobs()` from `src/lib/jobs/importQueue.ts`
- `processPendingExportJobs()` from `src/lib/jobs/exportQueue.ts`
- `processPendingDomainEvents()` from `src/lib/jobs/outboxWorker.ts`
- `processPendingWebhookDeliveries()` from `src/lib/jobs/webhookDeliveryWorker.ts`

The web process now creates durable jobs. The worker process executes them.

### Auth Context In Workers

Workers still need tenant-aware visibility. The important file is `src/lib/jobs/workerContext.ts`.

`buildWorkerAuthContext()` rebuilds `AuthContext` from persisted `TenantMembership` rows:

1. Loads membership by `tenantId` and `userId`.
2. Calls `visibilityForRole()` from `src/lib/auth/permissions.ts`.
3. Calls `resolveVisibilityScope()` from `src/lib/auth/session.ts`.
4. Returns a normal `AuthContext`.

This is better than serializing a role snapshot onto the job because queued jobs may run after a role changes.

Junior mistake to watch for: queueing `{ tenantId, userId, role: "OWNER" }` and trusting it forever.

## 5. Permission Matrix Tests

The old auth tests checked important individual cases. The new matrix test in `tests/permission-matrix.test.ts` makes permission drift easier to spot.

Why this matters:

- Adding a permission to `src/lib/auth/permissions.ts` is easy.
- Accidentally adding it to the wrong role is also easy.
- A matrix test makes the intended role shape explicit.

What the test covers:

- Owners and admins can manage webhooks, merge records, and decide approvals.
- Managers can merge records and decide approvals.
- Reps can request approval and share records, but cannot decide approvals.
- Read-only users keep read-only permissions.

Senior review point: matrix tests are not a substitute for route tests. They prove the map; route tests prove handlers actually call the map.

## 6. Route Integration Tests

`tests/route.integration.test.ts` exercises the real `POST /api/record-shares` route with mocked session and mocked service.

This test intentionally keeps:

- real `withAuth()` behavior,
- real Zod route validation,
- real response serialization,
- mocked service/database work.

Why this shape is useful:

- It catches route wiring mistakes without needing a database.
- It proves invalid input returns `400` before the service runs.
- It proves valid input delegates with the parsed shape.

Junior mistake to watch for: only testing service functions. Services matter, but route bugs are common in corporate CRUD APIs because every endpoint repeats auth, parse, delegate, respond.

## 7. How To Extend This Further

If a junior engineer takes the next slice, they should follow this order:

1. Read `prisma/schema.prisma` and identify whether the feature needs durable state.
2. Add validation in `src/lib/validation/*`.
3. Add repository functions that always accept `AuthContext` or explicit tenant ID for workers.
4. Add service functions that own business rules.
5. Add route files that only do auth, validation, service call, and response.
6. Add tests in this order: validation, permission, repository scope, workflow, route integration.
7. Update flow docs with real function names.

Do not start with UI. UI makes a feature visible; backend boundaries make it safe.

## 8. Senior-Level Risks Still Worth Discussing

This implementation is realistic but still intentionally lightweight for local learning.

Open production concerns:

- `src/repositories/recordMergeRepository.ts` handles contact merge but not lead/deal merge yet.
- `src/lib/jobs/webhookDeliveryWorker.ts` uses `fetch`; production systems often need egress controls, timeout settings, and SSRF protection.
- `src/lib/jobs/exportQueue.ts` stores CSV content in `ExportJob.resultData`; production should use object storage and signed URLs.
- `src/worker.ts` has a simple polling loop; production workers need graceful shutdown, heartbeats, concurrency controls, and dead-letter queues.
- Domain events are written after some domain writes rather than always inside the same transaction. A stricter production outbox would wrap the domain write, audit write, and event write in one transaction everywhere.

The point is not that the system is now "done." The point is that each shortcut is visible, documented, and placed behind a boundary that can be strengthened later.
