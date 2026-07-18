# Concepts Demonstrated

## Service Layer
Where to look: `src/services/dealService.ts` — `createDeal()` and `moveDealToStage()` apply pipeline, stage, parent-record, transition, and audit rules.  
Also see: `src/services/leadService.ts` for a smaller service.  
Risk if wrong: Business rules drift between UI, API, imports, and background jobs.

## Repository Pattern
Where to look: `src/repositories/leadRepository.ts` — `listLeads()` builds a tenant-scoped Prisma query.  
Also see: `src/repositories/dealRepository.ts` for update guards.  
Risk if wrong: Queries get scattered across services and tenant filters become inconsistent.

## Zod Validation Boundary
Where to look: `src/lib/validation/dealSchemas.ts` — `moveDealStageSchema` validates transition input.  
Also see: `src/lib/validation/filterSchemas.ts` for dynamic query validation.  
Risk if wrong: Services receive malformed data and start mixing parsing with business logic.

## Auth Session Flow
Where to look: `src/lib/auth/session.ts` — `getSessionContext()` hashes the bearer token and loads session plus tenant membership.  
Also see: `src/lib/middleware/withAuth.ts` for route integration.  
Risk if wrong: A valid user can access a tenant where they are not a member.

## Role-Based Access Control
Where to look: `src/lib/auth/permissions.ts` — `assertPermission()` checks `rolePermissions`.  
Also see: `tests/auth.permissions.test.ts` for the read-only export rejection.  
Risk if wrong: Sensitive actions such as export and stage transitions become reachable by the wrong role.

## Multi-Tenancy
Where to look: `src/lib/tenant/scope.ts` — `tenantScope()` returns the tenant filter used by repositories.  
Also see: `src/repositories/exportRepository.ts` for tenant-scoped export job lookup and updates.  
Risk if wrong: One customer's leads, deals, reports, or CSV exports leak to another customer.

## Dynamic Query Compilation
Where to look: `src/lib/filtering/filterCompiler.ts` — `compileFilterGroup()` converts validated filter trees into Prisma where clauses.  
Also see: `src/lib/validation/filterSchemas.ts` for the allowlist that must run first.  
Risk if wrong: A user can send arbitrary database field names or build very expensive filters.

## Role-Based Visibility
Where to look: `src/lib/tenant/scope.ts` — `ownerVisibilityScope()` adds owner filtering for `SALES_REP`.  
Also see: `src/repositories/dealRepository.ts` `buildDealWhere()` for combined tenant and owner visibility.  
Risk if wrong: Sales reps can read or update each other's records.

## Status Or State Transitions
Where to look: `src/services/dealService.ts` — `assertValidStageTransition()` rejects closed deal moves and cross-pipeline stages.  
Also see: `tests/deal.transition.test.ts`.  
Risk if wrong: Revenue reporting becomes unreliable because closed deals can silently move.

## Audit Logging
Where to look: `src/repositories/auditLogRepository.ts` — `writeAuditLog()` injects tenant and actor IDs.  
Also see: `src/services/leadService.ts` and `src/services/dealService.ts` for post-write audit calls.  
Risk if wrong: Compliance trails either leak across tenants or record actions that never succeeded.

## Background Job Design
Where to look: `src/lib/jobs/exportQueue.ts` — `enqueueDealExportJob()` separates request acceptance from CSV generation.  
Also see: `src/lib/jobs/importQueue.ts` for row-level import processing and `src/services/importService.ts` for job creation.  
Risk if wrong: Long exports block HTTP requests or run without tenant-scoped authorization.

## Lead Conversion Transaction
Where to look: `src/services/leadConversionService.ts` — `convertLead()` creates contact/deal records, marks the lead converted, writes conversion history, and audits inside one Prisma transaction.
Also see: `src/app/api/leads/[leadId]/convert/route.ts` for the route boundary.
Risk if wrong: A partial conversion can create a contact without marking the lead converted, or double-submit can create duplicate contacts and deals.

## CSV Import Pipeline
Where to look: `src/services/importService.ts` — `createLeadImport()` parses CSV, creates an import job, and enqueues worker processing.
Also see: `src/lib/import/csv.ts` for quoted CSV parsing and `src/repositories/importRepository.ts` for row status writes.
Risk if wrong: Bad rows become invisible, tenants can poll another tenant's job, or malformed CSV shifts values into the wrong fields.

## Team Hierarchy Visibility
Where to look: `src/lib/auth/session.ts` — `resolveVisibilityScope()` computes manager-visible users and teams from `Team` and `TeamMembership`.
Also see: `src/lib/tenant/scope.ts` where `ownerVisibilityScope()` converts owner visibility into `ownerId in [...]`, and `src/repositories/forecastRepository.ts` where `visibleTeamIds` scopes team quotas.
Risk if wrong: Sales managers either see too little to manage their team or too much tenant data.

## Forecasting
Where to look: `src/repositories/forecastRepository.ts` — `forecastSummary()` groups open deals by `ForecastCategory` and reads matching quotas.
Also see: `src/app/api/reports/forecast/route.ts` for date-window validation and `src/lib/auth/session.ts` for `visibleTeamIds`.
Risk if wrong: Executive forecast totals include omitted, deleted, unauthorized deals, or quotas from unrelated teams.

## Soft Delete
Where to look: `src/lib/tenant/scope.ts` — `notDeletedScope()` is applied by `src/repositories/leadRepository.ts`, `src/repositories/contactRepository.ts`, and `src/repositories/dealRepository.ts`.
Also see: `src/services/dealService.ts` `deleteDeal()` and `src/services/leadService.ts` `deleteLead()` for audited soft-delete workflows.
Risk if wrong: Deleted customer records still appear in lists/reports, or hard deletes destroy auditability.

## Transaction Boundary
Where to look: `src/services/dealService.ts` — `moveDealToStage()` wraps deal lookup, stage lookup, update, and audit in `prisma.$transaction()`.  
Also see: `src/repositories/dealRepository.ts` for update guards inside the transaction.  
Risk if wrong: A deal move can succeed without its audit log, or a stale stage can be applied.

## Data Export Boundary
Where to look: `src/app/api/exports/deals/route.ts` — `POST()` requires `export:create` and returns `202`.  
Also see: `src/app/api/exports/deals/[jobId]/download/route.ts` for tenant-scoped download checks.  
Risk if wrong: Export endpoints become the easiest path to bulk data exfiltration.

## Record-Level Sharing
Where to look: `src/lib/tenant/scope.ts` - `recordAccessScope()` expands owner/team visibility with active `RecordShare` rows.
Also see: `src/services/recordShareService.ts` for recipient membership checks and `src/repositories/recordShareRepository.ts` for tenant-scoped share writes.
Risk if wrong: A share can accidentally become tenant-wide access, or a user can share records with another tenant.

## Derived Aggregate Field
Where to look: `src/services/dealLineItemService.ts` - `addDealLineItem()` writes a line item and recalculates `Deal.amount` in one transaction.
Also see: `src/repositories/dealLineItemRepository.ts` - `recalculateDealAmount()` sums stored line totals rather than trusting client totals.
Risk if wrong: Forecasting and approvals use stale or tampered revenue amounts.

## Approval Workflow
Where to look: `src/services/approvalService.ts` - `assertDealCanCloseWon()` enforces approval thresholds at the close-won transition.
Also see: `src/services/dealService.ts` where `moveDealToStage()` calls the approval gate only for `DealStatus.WON`.
Risk if wrong: Reps can close high-discount or large deals without review, or old approvals authorize later changes.

## Duplicate Detection And Merge
Where to look: `src/services/duplicateService.ts` - `searchDuplicates()` scores candidates and `mergeRecords()` orchestrates contact merge.
Also see: `src/repositories/recordMergeRepository.ts` for child-record movement and source soft delete.
Risk if wrong: Merge can destroy or orphan customer history, or move another tenant's records.

## Transactional Outbox
Where to look: `src/services/domainEventService.ts` - `emitDomainEvent()` writes durable domain events.
Also see: `src/lib/jobs/outboxWorker.ts` and `src/lib/jobs/webhookDeliveryWorker.ts` for delivery creation and retry.
Risk if wrong: External webhook failures can break internal CRM writes, or events can disappear on process restart.

## Standalone Worker Process
Where to look: `src/worker.ts` - `runOnce()` processes imports, exports, outbox events, and webhook deliveries.
Also see: `src/lib/jobs/workerContext.ts` for rebuilding `AuthContext` from tenant membership.
Risk if wrong: Workers run with stale or missing authorization and process another tenant's data.

## Atomic Worker Claim
Where to look: `src/repositories/importRepository.ts` - `claimImportJobForWorker()` and `src/repositories/exportRepository.ts` - `claimExportJobForWorker()` guard work on previous status.
Also see: `src/repositories/domainEventRepository.ts` - `claimDomainEvent()` and `src/repositories/webhookRepository.ts` - `claimWebhookDelivery()` for outbox and webhook flows.
Risk if wrong: Two workers can process the same job, emit duplicate webhooks, or overwrite one another's state transitions.

## Internal Consistency Transaction
Where to look: `src/services/leadService.ts` - `createLead()` keeps the lead row, audit row, and outbox row inside one transaction.
Also see: `src/services/duplicateService.ts` where `mergeRecords()` keeps merge movement, audit, and outbox writes on the same transaction client.
Risk if wrong: A request can return success while the product's own audit and async state is only partially persisted.

## API Token Authentication
Where to look: `src/lib/auth/session.ts` - `getSessionContext()` can resolve either a browser session or a hashed API token into one `AuthContext`.
Also see: `src/services/apiTokenService.ts` for token issuance and revocation, and `src/repositories/apiTokenRepository.ts` for tenant-scoped token persistence.
Risk if wrong: machine credentials either bypass the normal permission system or stop respecting tenant boundaries.

## Field-Level Security
Where to look: `src/lib/auth/fieldAccess.ts` - `canViewLeadField()`, `canViewContactField()`, and `canViewDealField()` centralize sensitive-field visibility.
Also see: `src/lib/serializers/leadSerializer.ts`, `src/lib/serializers/contactSerializer.ts`, and `src/lib/serializers/dealSerializer.ts` where payload masking actually happens.
Risk if wrong: routes can be "authorized" while still leaking PII, revenue, or forecast fields in the response body.

## Workflow Automation
Where to look: `src/services/workflowRuleService.ts` - `applyWorkflowRulesForEvent()` matches durable domain events to tenant-owned automation rules.
Also see: `src/lib/jobs/outboxWorker.ts` where domain events are claimed and routed into workflow execution.
Risk if wrong: automation silently stops firing, fires twice on retries, or targets the wrong user/team.

## Notification System
Where to look: `src/services/notificationService.ts` - `createWorkflowNotification()`, `listUserNotifications()`, and `markUserNotificationRead()` define the durable notification lifecycle.
Also see: `src/lib/jobs/reminderWorker.ts` for scheduled approval/activity reminders and `src/app/api/notifications/route.ts` for the read boundary.
Risk if wrong: reminders vanish after refresh, duplicate endlessly, or become visible to the wrong user.

## Search Read Model
Where to look: `src/services/searchIndexService.ts` - `syncLeadSearchDocument()`, `syncContactSearchDocument()`, `syncDealSearchDocument()`, and `searchEntities()` separate search reads from transactional CRUD queries.
Also see: `src/repositories/searchRepository.ts` for tenant-scoped search document storage and `src/app/api/search/route.ts` for the API edge.
Risk if wrong: search becomes stale, slow, or leaks records that the caller no longer has access to.

## Ops Replay Surface
Where to look: `src/services/opsService.ts` - `retryOutboxOperation()` and `retryWebhookOperation()` expose controlled replay for failed async work.
Also see: `src/app/api/ops/outbox/[eventId]/retry/route.ts` and `src/app/api/ops/webhooks/[deliveryId]/retry/route.ts` for the operator-facing routes.
Risk if wrong: staff cannot recover failed async flows, or replay endpoints mutate another tenant's work.

## Structured Logging And Metrics
Where to look: `src/lib/middleware/withAuth.ts` - request handling records latency, auth mode, and failures through `src/lib/observability/logger.ts` and `src/lib/observability/metrics.ts`.
Also see: `src/worker.ts` for the worker-side equivalent instrumentation and `src/app/api/ops/metrics/route.ts` for metric inspection.
Risk if wrong: production debugging becomes guesswork, or logs accidentally capture secrets and sensitive payload data.

## Feature Flags
Where to look: `src/services/featureFlagService.ts` - `createTenantFeatureFlag()`, `updateTenantFeatureFlag()`, and `isFeatureEnabled()` keep flags tenant-scoped and normalized.
Also see: `src/repositories/featureFlagRepository.ts` for persistence and `src/app/api/feature-flags/route.ts` for management routes.
Risk if wrong: rollouts become inconsistent across tenants, or flags effectively act like hidden global config.

## Retention Holds And Purge Planning
Where to look: `src/services/retentionService.ts` - `createTenantRetentionHold()` and `runRetentionPurge()` separate legal hold management from purge execution.
Also see: `src/repositories/retentionRepository.ts` for hold-aware purge candidate queries and `src/app/api/ops/retention/run/route.ts` for the admin API.
Risk if wrong: held records can be deleted, destructive cleanup can run without preview, or purge logic drifts away from the actual soft-delete model.
