# Build Journal

## Stage 1 — Project Summary
Built a Salesforce-lite multi-tenant CRM with leads, contacts, deals, pipelines, activities, notes, custom fields, saved views, reporting, and exports. The code is organized around backend product engineering boundaries rather than tutorial-style CRUD files.

## Stage 2 — Stack Choice
Chosen stack: Next.js App Router, React, TypeScript, PostgreSQL, Prisma, Tailwind, Zod, React Query, REST, and Vitest. Prisma was chosen over Drizzle because this project is relation-heavy and benefits from generated model types and readable query delegates in `src/repositories/*`. REST was chosen over tRPC because explicit HTTP boundaries make auth, validation, and request-lifecycle docs easier for junior-to-mid engineers to study.

## Stage 3 — Domain Model
Added `prisma/schema.prisma` with tenant-owned models, role enums, CRM workflow enums, indexes, export jobs, and audit logs. Tenant-owned records carry `tenantId` directly so repository queries can be reviewed without relying on hidden global middleware.

## Stage 4 — Auth And Data Boundaries
Added `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, `src/lib/middleware/withAuth.ts`, and `src/lib/tenant/scope.ts`. The important decision was to make `AuthContext` mandatory for services and repositories.

## Stage 5 — API And Validation Boundaries
Added route schemas in `src/lib/validation/*` and route handlers in `src/app/api/**/route.ts`. Dynamic filters are validated in `src/lib/validation/filterSchemas.ts` before compilation in `src/lib/filtering/filterCompiler.ts`.

## Stage 6 — Core CRM Workflows
Added repositories in `src/repositories/*` and services in `src/services/*`. Lead/contact/deal creation, stage transitions, parent checks, saved views, reports, exports, and audit logs now have explicit owners.

## Stage 7 — Reporting And Exports
Added `src/repositories/reportRepository.ts`, `src/services/reportService.ts`, `src/services/exportService.ts`, and `src/lib/jobs/exportQueue.ts`. The export worker is in-process for learning, with notes in code and docs explaining why a durable queue is needed in production.

## Stage 8 — UI
Added `src/components/crm/*`, `src/hooks/*`, and pages under `src/app`. React components call REST hooks and do not duplicate authorization or business rules.

## Stage 9 — Tests
Added focused tests under `tests`: auth rejection, filter validation, invalid transition, and tenant isolation. These target the highest-risk backend boundaries.

## Stage 10 — Feature Wave: Conversion, Imports, Custom Fields, Teams, Forecasts, Soft Delete
Added lead conversion in `src/services/leadConversionService.ts`, lead CSV imports in `src/services/importService.ts` and `src/lib/jobs/importQueue.ts`, custom field definition/value endpoints in `src/app/api/custom-fields/route.ts` and `src/app/api/custom-field-values/route.ts`, team hierarchy in `src/services/teamService.ts`, forecast aggregation in `src/repositories/forecastRepository.ts`, and audited soft delete in `src/services/leadService.ts` and `src/services/dealService.ts`.

### Decision: Team Visibility Shape
Why it matters: sales managers need team visibility without receiving full tenant visibility.

Options:
- Keep managers tenant-wide: simple, but too permissive for realistic sales orgs.
- Store only visible team IDs in session: fast for quota checks, but row ownership filters still need user IDs.
- Resolve visible owner IDs and team IDs in `src/lib/auth/session.ts`: reviewable and keeps record filters and quota filters explicit.

Choice: resolve `visibleOwnerIds` and `visibleTeamIds` from `Team` and `TeamMembership` in `src/lib/auth/session.ts`. Record repositories apply owners through `ownerVisibilityScope()` from `src/lib/tenant/scope.ts`; forecasting applies team IDs in `src/repositories/forecastRepository.ts`.

Junior/mid/senior lens: a junior sees one more role; a mid-level engineer notices repository reuse; a senior checks whether hierarchy changes invalidate long-lived sessions.

### Decision: CSV Import Boundary
Why it matters: imports are bulk writes with partial failure.

Options:
- Process rows synchronously in the route: simple, but timeouts and poor row feedback.
- Store raw job and rows, process in in-memory worker: good local learning boundary, not durable.
- Store uploaded files and process in a durable queue: production-grade, more infrastructure.

Choice: job + row tables with in-memory worker in `src/lib/jobs/importQueue.ts`. This mirrors a durable worker boundary while keeping the project runnable locally.

Junior/mid/senior lens: a junior sees background processing; a mid-level engineer checks row errors; a senior worries about idempotency and file storage.

## Stage 11 — Feature Wave: Sharing, Line Items, Approvals
Added record-level sharing in `src/services/recordShareService.ts` and `src/repositories/recordShareRepository.ts`, deal products and line items in `src/services/dealLineItemService.ts`, `src/services/productService.ts`, and `src/repositories/dealLineItemRepository.ts`, and approval gates in `src/services/approvalService.ts`.

### Decision: Record Sharing Scope
Why it matters: sharing should expand access to specific records without weakening tenant, owner, or team visibility.

Options:
- Add UI-only exceptions: fast, but API access still rejects or leaks unpredictably.
- Add ad hoc share checks in each service: flexible, but hard to audit.
- Add `RecordShare` plus `recordAccessScope()` in `src/lib/tenant/scope.ts`: centralized and reusable across lead/contact/deal repositories.

Choice: store `RecordShare` rows and have repositories opt into `recordAccessScope()` for reads and `recordAccessScope(...WRITE)` for mutable workflows.

Junior/mid/senior lens: a junior sees another join; a mid-level engineer checks where read and write scopes differ; a senior worries about expired shares and aggregate endpoints that may accidentally ignore shares.

### Decision: Deal Amount Source Of Truth
Why it matters: forecasts and approvals depend on accurate deal amounts.

Options:
- Let clients send deal amount directly: simple, but easy to tamper with and drift from line items.
- Compute amount in React: responsive, but not authoritative.
- Store line items and recalculate `Deal.amount` inside service transactions: more code, but auditable and consistent.

Choice: `src/services/dealLineItemService.ts` calls `recalculateDealAmount()` from `src/repositories/dealLineItemRepository.ts` in the same transaction as line item changes.

Junior/mid/senior lens: a junior checks the math; a mid-level engineer checks the transaction; a senior checks stale approvals and reporting correctness after updates.

### Decision: Approval Gate Placement
Why it matters: approval requests are useless if close-won can bypass them through the stage endpoint.

Options:
- Only warn in UI: convenient, but insecure.
- Require approval when request is created: incomplete, because deals can change afterward.
- Evaluate approval inside `moveDealToStage()` before `updateDealStage()`: closest to the state transition and easiest to test.

Choice: `src/services/dealService.ts` calls `assertDealCanCloseWon()` from `src/services/approvalService.ts` only when `assertValidStageTransition()` returns `DealStatus.WON`.

Junior/mid/senior lens: a junior notices the threshold; a mid-level engineer notices stale snapshot checks; a senior worries about concurrent amount changes and reviewer assignment policy.

## Stage 12 — Feature Wave: Duplicate Merge, Webhooks, Worker, Test Expansion
Added duplicate search and contact merge in `src/services/duplicateService.ts` and `src/repositories/recordMergeRepository.ts`, webhook subscriptions and transactional outbox in `src/services/webhookService.ts`, `src/services/domainEventService.ts`, `src/lib/jobs/outboxWorker.ts`, and `src/lib/jobs/webhookDeliveryWorker.ts`, a standalone worker in `src/worker.ts`, permission matrix tests in `tests/permission-matrix.test.ts`, and route integration tests in `tests/route.integration.test.ts`.

### Decision: Contact Merge First
Why it matters: merge is destructive and each CRM entity has different child records.

Options:
- Build generic merge for every entity: broad, but easy to lose child-specific invariants.
- Build duplicate search only: safe, but does not teach destructive workflow design.
- Build contact merge first: narrow enough to review, rich enough to move deals, activities, notes, custom fields, and shares.

Choice: support contact merge in `mergeRecordsSchema` and document unsupported entities explicitly.

Junior/mid/senior lens: a junior sees an enum restriction; a mid-level engineer checks child movement; a senior asks how merge rollback, audit, and idempotency behave.

### Decision: Database Outbox For Webhooks
Why it matters: customer webhook endpoints are external and unreliable.

Options:
- Send inline from services: simple, but external outages break CRM writes.
- Use in-memory retry: easy, but process restarts lose events.
- Store `DomainEvent` and `WebhookDelivery`: durable, inspectable, and worker-friendly.

Choice: `emitDomainEvent()` writes `DomainEvent`; `outboxWorker` creates delivery rows; `webhookDeliveryWorker` signs, sends, and retries.

Junior/mid/senior lens: a junior sees more tables; a mid-level engineer checks retry state; a senior checks idempotency, dead-letter policy, and SSRF protections.

### Decision: Separate Worker Entrypoint
Why it matters: imports, exports, and webhooks are slow or retryable work.

Options:
- Keep `setTimeout()` in API process: convenient but fragile.
- Add a worker script that polls durable rows: realistic and still local-friendly.
- Add a full queue stack: closer to production but more infrastructure.

Choice: `src/worker.ts` with `npm run worker` and `npm run worker:once`. Worker processors rebuild `AuthContext` with `src/lib/jobs/workerContext.ts`.

Junior/mid/senior lens: a junior sees a loop; a mid-level engineer checks job ownership; a senior checks graceful shutdown and concurrency controls.

## Major Decisions

### Decision: Tenant Isolation Strategy
Why it matters: CRM records are customer-owned data, and one missing filter can leak leads, contacts, deals, reports, or exports.

Options:
- Database per tenant: strongest physical isolation, but heavy operational cost and painful local development.
- Schema per tenant: good isolation, but migrations and cross-tenant operations become harder.
- Row-level `tenantId` in every tenant-owned table: simple to develop, reviewable, and common for SaaS apps, but relies on disciplined query scoping.
- Postgres RLS only: strong database enforcement, but harder for a learning project to make visible in code.

Choice: row-level `tenantId` enforced in repositories now, with schema design that could later support Postgres RLS. Chosen because files such as `src/repositories/dealRepository.ts` make tenant scoping explicit and teachable.

Junior/mid/senior lens: a junior notices the column; a mid-level engineer checks helper reuse; a senior inspects reports, exports, and direct ID lookups for missing tenant guards.

### Decision: REST Over tRPC
Why it matters: This project is meant to teach request boundaries, auth, validation, and HTTP status behavior.

Options:
- REST: explicit endpoints and status codes, easy for docs and external clients, but more route boilerplate.
- tRPC: excellent end-to-end typing, less boilerplate, but HTTP lifecycle and auth boundaries are less visible to learners.
- GraphQL: flexible client querying, but adds complexity and authorization challenges for dynamic data.

Choice: REST. Files such as `src/app/api/leads/route.ts` and `docs/architecture/request-lifecycle.md` make the request flow easy to trace.

Junior/mid/senior lens: a junior sees route handlers; a mid-level engineer checks validation per endpoint; a senior checks consistency and versioning pressure.

### Decision: Dynamic Filter Architecture
Why it matters: CRM products live or die on filtering, and dynamic filters can become performance and data access hazards.

Options:
- Accept raw Prisma where objects: fastest to build, unsafe and hard to constrain.
- Hard-code separate query params per field: safe but inflexible and grows poorly.
- Validated filter DSL: more code, but reviewable and extensible.

Choice: validated filter DSL in `src/lib/validation/filterSchemas.ts`, compiled by `src/lib/filtering/filterCompiler.ts`.

Junior/mid/senior lens: a junior sees a schema; a mid-level engineer checks operator compatibility; a senior worries about query depth, indexes, and export/report reuse.

### Decision: Export Processing Boundary
Why it matters: Exports are large reads and should not block request handlers.

Options:
- Generate CSV synchronously in the route: simple, but request timeouts and memory spikes.
- In-process queue: good for local learning, but not durable.
- Durable queue such as BullMQ or SQS: production-ready, but requires more infrastructure.

Choice: in-process queue in `src/lib/jobs/exportQueue.ts` with explicit senior notes and an `ExportJob` table. It teaches the boundary while keeping the project runnable locally.

Junior/mid/senior lens: a junior sees async code; a mid-level engineer notices job state; a senior flags durability, retries, and signed storage URLs.

## PR Slices

### Slice 1 — Domain And Project Skeleton
Purpose: Establish the app structure and relational model.
Novel logic files: `prisma/schema.prisma`, `src/types/auth.ts`, `src/types/domain.ts`.
Reviewer focus: verify `tenantId` on tenant-owned models in `prisma/schema.prisma`; verify `AuthContext` includes tenant and visibility in `src/types/auth.ts`.
Stronger-reviewer flag: approving the schema without checking indexes for list/report filters.

### Slice 2 — Auth, Permissions, Validation
Purpose: Add centralized session, RBAC, and input boundaries.
Novel logic files: `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, `src/lib/middleware/withAuth.ts`, `src/lib/validation/filterSchemas.ts`.
Reviewer focus: verify membership filtering in `getSessionContext()`; verify `assertPermission()` does not grant platform-admin bypass; verify field allowlists in `filterSchemas.ts`.
Stronger-reviewer flag: approving UI-only role checks instead of API guards.

### Slice 3 — Repositories And Tenant Scoping
Purpose: Add tenant-scoped database access.
Novel logic files: `src/repositories/leadRepository.ts`, `src/repositories/dealRepository.ts`, `src/repositories/reportRepository.ts`, `src/repositories/exportRepository.ts`.
Reviewer focus: verify `tenantScope(context)` appears in every tenant-owned query; verify `updateMany()` guards writes in `dealRepository.ts`.
Stronger-reviewer flag: approving `findUnique({ where: { id } })` on tenant-owned data.

### Slice 4 — Services And Workflows
Purpose: Add business logic for assignment, parent checks, stage transitions, audits, and exports.
Novel logic files: `src/services/ownershipService.ts`, `src/services/entityAccessService.ts`, `src/services/dealService.ts`, `src/services/exportService.ts`, `src/lib/jobs/exportQueue.ts`.
Reviewer focus: verify `resolveAssignableOwner()` checks membership; verify `assertValidStageTransition()` rejects closed deals; verify export queue uses tenant-scoped deal reads.
Stronger-reviewer flag: approving a stage move that updates `stageId` without checking pipeline ownership.

### Slice 5 — API Routes And UI
Purpose: Expose workflows through REST and build the CRM workspace.
Novel logic files: `src/app/api/leads/route.ts`, `src/app/api/deals/[dealId]/stage/route.ts`, `src/app/api/exports/deals/route.ts`, `src/components/crm/DealBoard.tsx`, `src/hooks/useDeals.ts`.
Reviewer focus: verify routes call `withAuth()` before service code; verify UI hooks do not duplicate backend rules.
Stronger-reviewer flag: approving business logic in React components because it appears to work locally.

### Slice 6 — Tests And Docs
Purpose: Add focused safety tests and code-anchored learning docs.
Novel logic files: `tests/auth.permissions.test.ts`, `tests/filter.validation.test.ts`, `tests/deal.transition.test.ts`, `tests/tenant-isolation.test.ts`, `docs/learning/flow-traces.md`.
Reviewer focus: verify each high-risk boundary has at least one regression test; verify docs name real files and functions.
Stronger-reviewer flag: approving tests that only check happy-path rendering while missing tenant isolation and authorization.

### Slice 7 — Advanced CRM Backend Features
Purpose: Add conversion, imports, custom fields, team hierarchy, forecasts, and soft delete.
Novel logic files: `src/services/leadConversionService.ts`, `src/services/importService.ts`, `src/lib/jobs/importQueue.ts`, `src/services/teamService.ts`, `src/repositories/forecastRepository.ts`, `src/services/customFieldService.ts`, `src/repositories/importRepository.ts`.
Reviewer focus: verify `convertLead()` is transactional; verify import jobs store tenant/requester and row errors; verify forecast queries apply `notDeletedScope()` and owner/team visibility; verify custom field values use persisted definitions for validation.
Stronger-reviewer flag: approving aggregate or worker code that does not apply tenant scope because it is not directly returning list rows.

### Slice 8 — Sharing, Pricing, Approval Controls
Purpose: Add record-level sharing, deal line item pricing, and approval workflow gates.
Novel logic files: `src/lib/tenant/scope.ts`, `src/services/recordShareService.ts`, `src/repositories/recordShareRepository.ts`, `src/services/dealLineItemService.ts`, `src/repositories/dealLineItemRepository.ts`, `src/services/approvalService.ts`, `src/repositories/approvalRepository.ts`.
Reviewer focus: verify `recordAccessScope()` does not remove tenant scope; verify `addDealLineItem()` recalculates amount in the same transaction; verify `assertDealCanCloseWon()` rejects missing or stale approvals.
Stronger-reviewer flag: approving line-item or approval code that updates a child table but leaves `Deal.amount`, forecasts, or close-won transitions inconsistent.

### Slice 9 — Complex SaaS Operations
Purpose: Add duplicate merge, webhook outbox/retry, standalone worker processing, and broader tests.
Novel logic files: `src/services/duplicateService.ts`, `src/repositories/recordMergeRepository.ts`, `src/services/domainEventService.ts`, `src/repositories/domainEventRepository.ts`, `src/services/webhookService.ts`, `src/repositories/webhookRepository.ts`, `src/lib/jobs/outboxWorker.ts`, `src/lib/jobs/webhookDeliveryWorker.ts`, `src/lib/jobs/workerContext.ts`, `src/worker.ts`.
Reviewer focus: verify merges move child records with tenant guards; verify domain events are durable before webhook delivery; verify worker context is rebuilt from membership; verify tests cover permission matrix and route wiring.
Stronger-reviewer flag: approving worker code that processes jobs with a serialized role snapshot instead of rebuilding authorization from persisted tenant membership.

## Stage 13 â€” Phase 1 Reliability Hardening
Added roadmap docs in `docs/roadmap/*.md`, repository claim helpers in `src/repositories/importRepository.ts`, `src/repositories/exportRepository.ts`, `src/repositories/domainEventRepository.ts`, and `src/repositories/webhookRepository.ts`, worker claim-first processing in `src/lib/jobs/importQueue.ts`, `src/lib/jobs/exportQueue.ts`, `src/lib/jobs/outboxWorker.ts`, and `src/lib/jobs/webhookDeliveryWorker.ts`, transactional lead creation in `src/services/leadService.ts`, transactional merge audit/outbox handling in `src/services/duplicateService.ts`, and lead-conversion movement during merge in `src/repositories/recordMergeRepository.ts`.

### Decision: Repository-Level Claim Functions
Why it matters: once `src/worker.ts` exists as a separate process, list-first processing is no longer good enough.

Options:
- Keep current list-first worker behavior: smallest diff, but allows duplicate processing.
- Add a full external queue now: strongest long-term option, but too much infrastructure for a reliability slice.
- Add repository claim helpers that only transition `QUEUED/PENDING -> RUNNING` when the previous state still matches.

Choice: add claim helpers in the repositories and make workers skip any listed row whose claim fails.

Junior/mid/senior lens: a junior sees another update query; a mid-level engineer notices the previous-status guard; a senior checks whether publish/success/failure writes also require the row to already be running.

### Decision: Internal DB Side Effects Share One Transaction
Why it matters: in `src/services/leadService.ts` and `src/services/duplicateService.ts`, audit rows and outbox rows are part of the product's internal state, not optional extras.

Options:
- Keep sequential writes outside a transaction: easy, but partial internal state leaks through.
- Swallow audit/outbox failures: requests appear healthy while internal bookkeeping is broken.
- Put DB-only side effects in one Prisma transaction and keep external delivery in the worker.

Choice: use one transaction for lead row + audit row + outbox row, and for merge child movement + merge metadata + audit row + outbox row.

Junior/mid/senior lens: a junior notices the shared `tx`; a mid-level engineer checks which repository/service helpers receive it; a senior checks whether the transaction stays narrow and whether all external I/O remains outside it.

### Slice 10 â€” Reliability Hardening
Purpose: Make the current async and merge workflows safe under retries and more than one worker.
Novel logic files: `src/repositories/importRepository.ts`, `src/repositories/exportRepository.ts`, `src/repositories/domainEventRepository.ts`, `src/repositories/webhookRepository.ts`, `src/lib/jobs/importQueue.ts`, `src/lib/jobs/exportQueue.ts`, `src/lib/jobs/outboxWorker.ts`, `src/lib/jobs/webhookDeliveryWorker.ts`, `src/services/leadService.ts`, `src/services/duplicateService.ts`, `src/repositories/recordMergeRepository.ts`.
Reviewer focus: verify claim helpers guard on previous status; verify worker loops skip rows they failed to claim; verify lead create and merge pass the same `tx` to domain, audit, and outbox writes; verify merge also updates `LeadConversion.contactId`.
Stronger-reviewer flag: approving a worker claim that only filters by `id`, or approving a transaction boundary that still leaves audit/outbox writes outside the commit.

## Stage 14 - Phase 2 Access Control Maturity
Added API-token auth in `src/services/apiTokenService.ts` and `src/app/api/api-tokens/route.ts`, field-level serializers in `src/lib/serializers/leadSerializer.ts`, `src/lib/serializers/contactSerializer.ts`, and `src/lib/serializers/dealSerializer.ts`, explicit field gates in `src/lib/auth/fieldAccess.ts`, share revocation in `src/services/recordShareService.ts`, and versioned read routes in `src/app/api/v1/leads/route.ts`, `src/app/api/v1/contacts/route.ts`, and `src/app/api/v1/deals/route.ts`.

### Decision: Add Machine Auth Without Forking The Whole Permission System
Why it matters: once the CRM has imports, exports, webhooks, and reporting, external systems need authenticated access too. Creating a second authorization universe for API tokens would make permission drift almost guaranteed.

Options:
- Reuse the existing `AuthContext` and permission checks for both browser sessions and API tokens.
- Add a separate integration auth path with its own permission map.
- Skip fine-grained scopes and make API tokens tenant-admin only.

Choice: keep one `AuthContext` model in `src/lib/auth/session.ts`, annotate it with `authMode`, `apiTokenId`, and token permissions, then let `withAuth()` and `assertPermission()` keep doing the same central check.

Junior/mid/senior lens: a junior often sees tokens as just another secret string; a mid-level engineer notices the value of normalizing both auth modes into one context; a senior worries most about permission drift between session and token callers over time.

### Decision: Enforce Field Visibility In Serializers, Not In React
Why it matters: route-level authorization answers "can this caller hit this endpoint?" but not "which fields should be visible in the payload?" If field masking only exists in UI components, API consumers still get the sensitive data.

Options:
- Hide sensitive fields in the React layer.
- Hand-build custom select shapes in every repository.
- Serialize response payloads through field-aware serializers after the repository returns tenant-scoped rows.

Choice: keep repository queries readable, then centralize field visibility in `src/lib/serializers/*.ts` backed by `src/lib/auth/fieldAccess.ts`.

Junior/mid/senior lens: a junior may assume "not rendered" means "not exposed"; a mid-level engineer checks every response path for serializer usage; a senior watches for places where internal rows leak around the serializers through ad hoc route responses.

### Slice 11 - Access Control Maturity
Purpose: Expand authorization from route-level RBAC into machine auth, field visibility, share lifecycle control, and a versioned read surface.
Novel logic files: `src/lib/auth/session.ts`, `src/services/apiTokenService.ts`, `src/repositories/apiTokenRepository.ts`, `src/lib/auth/fieldAccess.ts`, `src/lib/serializers/leadSerializer.ts`, `src/lib/serializers/contactSerializer.ts`, `src/lib/serializers/dealSerializer.ts`, `src/services/recordShareService.ts`, `src/app/api/api-tokens/route.ts`, `src/app/api/record-shares/[shareId]/route.ts`, `src/app/api/v1/leads/route.ts`, `src/app/api/v1/contacts/route.ts`, `src/app/api/v1/deals/route.ts`.
Reviewer focus: verify token scopes are checked through `withAuth()` instead of route-local conditionals; verify serialized payloads remove fields rather than setting them to null inconsistently; verify record-share revocation is tenant-scoped and audited; verify versioned routes still flow through the same auth and validation boundaries as the primary API.
Stronger-reviewer flag: approving API tokens that bypass the regular permission map, or approving a serializer path that only hides fields for one route family.

## Stage 15 - Phase 3 Workflow Automation And Notifications
Added workflow rules in `src/services/workflowRuleService.ts`, persisted notifications in `src/services/notificationService.ts`, reminder polling in `src/lib/jobs/reminderWorker.ts`, workflow-triggered outbox handling in `src/lib/jobs/outboxWorker.ts`, and new endpoints in `src/app/api/workflow-rules/route.ts` and `src/app/api/notifications/route.ts`.

### Decision: Drive Automation From Domain Events Instead Of Route Hooks
Why it matters: the CRM now has multiple ways to mutate the same entities - browser routes, API tokens, imports, merges, and background workers. If workflows only fire from one route, the behavior becomes inconsistent immediately.

Options:
- Attach automation to HTTP routes only.
- Fire automation from services directly on each write path.
- Reuse domain events so the worker can evaluate automation for any write path that already emits outbox events.

Choice: let `src/lib/jobs/outboxWorker.ts` call `applyWorkflowRulesForEvent()` after the domain event is claimed and before it is marked published. That keeps automation consistent across user-initiated and worker-initiated writes.

Junior/mid/senior lens: a junior sees one more callback; a mid-level engineer notices this removes duplication across routes; a senior watches for idempotency and asks what happens if an event is retried after partial rule side effects.

### Decision: Store Notifications Durably Instead Of Emitting Ephemeral Toast Events
Why it matters: reminders, approvals, webhook failures, and import completion matter after the original request is gone. In-app notifications need to survive refreshes and be queryable later.

Options:
- Only show client-side toasts.
- Send email only.
- Store notification rows and let routes/UI fetch unread or recent items on demand.

Choice: add `Notification` rows and keep `listUserNotifications()` / `markUserNotificationRead()` in `src/services/notificationService.ts` as the primary contract.

Junior/mid/senior lens: a junior may think a toast equals a notification system; a mid-level engineer notices the read/unread lifecycle; a senior worries about delivery duplication and whether workflow retries create repeated rows.

### Slice 12 - Workflow Automation And Notifications
Purpose: Add durable business automation triggered by domain events and surfaced through notification reads/reminders.
Novel logic files: `src/services/workflowRuleService.ts`, `src/repositories/workflowRuleRepository.ts`, `src/services/notificationService.ts`, `src/repositories/notificationRepository.ts`, `src/lib/jobs/reminderWorker.ts`, `src/lib/jobs/outboxWorker.ts`, `src/repositories/activityRepository.ts`, `src/repositories/approvalRepository.ts`, `src/app/api/workflow-rules/route.ts`, `src/app/api/notifications/route.ts`, `src/app/api/notifications/[notificationId]/read/route.ts`.
Reviewer focus: verify `applyWorkflowRulesForEvent()` validates action config before persisting the rule; verify outbox event processing cannot silently skip workflow evaluation; verify reminder workers only notify the right tenant/user; verify read/unread transitions are scoped to the current actor.
Stronger-reviewer flag: approving workflow code that duplicates entity business rules instead of consuming the domain-event payload and existing services.

## Stage 16 - Phase 4 Search, Scale, And Ops
Added a search read model in `src/services/searchIndexService.ts` and `src/repositories/searchRepository.ts`, synchronized search writes from `src/services/leadService.ts`, `src/services/contactService.ts`, `src/services/dealService.ts`, `src/services/leadConversionService.ts`, `src/services/duplicateService.ts`, and `src/services/dealLineItemService.ts`, plus operations endpoints through `src/services/opsService.ts` and `src/app/api/ops/*`.

### Decision: Use A Search Read Model Instead Of Expanding Every List Query
Why it matters: once custom fields, team visibility, sharing, approvals, and forecasting exist, bolting fuzzy search and broad text search onto the primary relational list queries becomes harder to reason about and harder to tune.

Options:
- Keep extending the main lead/contact/deal list queries.
- Push full text search entirely into PostgreSQL-specific custom SQL now.
- Add a simple tenant-scoped search document read model that can be rebuilt and updated alongside writes.

Choice: create `SearchDocument` plus `syncLeadSearchDocument()`, `syncContactSearchDocument()`, and `syncDealSearchDocument()` in `src/services/searchIndexService.ts`, then keep search reads separate from the operational CRUD repositories.

Junior/mid/senior lens: a junior often wants to add one more `contains` filter to every repository; a mid-level engineer notices the separation between write model and read model; a senior watches whether the sync points cover merges, deletes, conversions, and recalculated amounts.

### Decision: Build An Ops Surface Before Adding More Workers
Why it matters: async code without visibility becomes impossible to support. Once imports, exports, outbox events, reminders, and webhook retries exist, operators need a first-class way to inspect and replay them.

Options:
- Rely on direct database inspection.
- Only log async failures to the console.
- Add tenant-aware read/retry APIs for jobs, outbox events, and webhook deliveries.

Choice: add `src/services/opsService.ts` and expose list/retry operations through `src/app/api/ops/*`.

Junior/mid/senior lens: a junior may treat ops tooling as "nice to have"; a mid-level engineer notices that replay/retry paths need the same auth boundaries as normal writes; a senior asks whether the retry APIs can accidentally bypass invariants or replay another tenant's failed work.

### Slice 13 - Search, Scale, And Ops
Purpose: Add a separate search read model and operator-facing APIs for long-running async workflows.
Novel logic files: `src/services/searchIndexService.ts`, `src/repositories/searchRepository.ts`, `src/lib/validation/searchSchemas.ts`, `src/services/opsService.ts`, `src/app/api/search/route.ts`, `src/app/api/ops/imports/route.ts`, `src/app/api/ops/exports/route.ts`, `src/app/api/ops/outbox/route.ts`, `src/app/api/ops/outbox/[eventId]/retry/route.ts`, `src/app/api/ops/webhooks/route.ts`, `src/app/api/ops/webhooks/[deliveryId]/retry/route.ts`.
Reviewer focus: verify search documents always carry tenant and entity metadata; verify write paths update or tombstone search rows on create/update/delete/merge; verify retry endpoints use permission checks and tenant-scoped repository writes; verify ops list endpoints do not expose payloads beyond what operators should see.
Stronger-reviewer flag: approving a search sync path that handles create but forgets delete/merge, or approving retry APIs that mutate rows without first proving tenant ownership.

## Stage 17 - Phase 5 Platform, Compliance, And Production Realism
Added structured logging in `src/lib/observability/logger.ts`, in-memory metrics in `src/lib/observability/metrics.ts`, request instrumentation in `src/lib/middleware/withAuth.ts`, feature flags in `src/services/featureFlagService.ts`, audit-log reads in `src/services/auditLogService.ts`, retention holds and purge planning in `src/services/retentionService.ts`, and new endpoints under `src/app/api/feature-flags`, `src/app/api/audit-logs`, `src/app/api/retention-holds`, and `src/app/api/ops/retention`.

### Decision: Put Observability At The Shared Middleware Boundary
Why it matters: logging and metrics are only useful if they are consistent. If each route logs differently, request tracing becomes noisy and incomplete right when production debugging gets hard.

Options:
- Add ad hoc logs in each route.
- Only log inside repositories and workers.
- Capture request ids, latency, auth mode, and failures centrally in `withAuth()` and mirror the same patterns in `src/worker.ts`.

Choice: `src/lib/middleware/withAuth.ts` now owns request-level logging and metrics for protected APIs, while `src/worker.ts` emits the worker-side equivalents.

Junior/mid/senior lens: a junior may see logs as temporary print statements; a mid-level engineer notices the value of shared dimensions like `requestId` and `tenantId`; a senior checks whether the logging path itself is resilient and whether sensitive data is kept out of the logs.

### Decision: Model Retention As A Governed Workflow, Not A Delete Script
Why it matters: soft delete without retention policy eventually becomes a permanent junk drawer. Purge behavior, legal holds, and dry-run visibility need to be explicit if the codebase wants to look like a real enterprise system.

Options:
- Keep soft deletes forever.
- Hard delete records manually from the database.
- Add retention holds, a dry-run purge surface, and explicit service boundaries for future irreversible deletion.

Choice: create `RetentionHold` plus `createTenantRetentionHold()` and `runRetentionPurge()` in `src/services/retentionService.ts`, and expose admin-only APIs for policy inspection and execution.

Junior/mid/senior lens: a junior may see retention as "later cleanup"; a mid-level engineer notices the distinction between dry-run planning and destructive execution; a senior worries about legal-hold scope, auditability, and accidental purge of records still referenced by search, audits, or exports.

### Slice 14 - Platform, Compliance, And Production Realism
Purpose: Add production support layers - observability, feature flags, audit inspection, and retention controls - without tangling them into feature code.
Novel logic files: `src/lib/observability/logger.ts`, `src/lib/observability/metrics.ts`, `src/lib/middleware/withAuth.ts`, `src/worker.ts`, `src/services/featureFlagService.ts`, `src/repositories/featureFlagRepository.ts`, `src/services/auditLogService.ts`, `src/repositories/auditLogRepository.ts`, `src/services/retentionService.ts`, `src/repositories/retentionRepository.ts`, `src/app/api/feature-flags/route.ts`, `src/app/api/audit-logs/route.ts`, `src/app/api/retention-holds/route.ts`, `src/app/api/ops/retention/run/route.ts`, `src/app/api/ops/metrics/route.ts`.
Reviewer focus: verify observability does not log secrets or raw token material; verify feature flags are tenant-scoped and normalized consistently; verify audit-log listing still honors tenant boundaries and redacts where needed; verify retention dry runs and executions cannot touch held records.
Stronger-reviewer flag: approving operational tooling that assumes "admin" means platform-global access, or approving metrics/logging that expose sensitive payload fields.
