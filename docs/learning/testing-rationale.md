# Testing Rationale

## `tests/auth.permissions.test.ts` - rejects a read-only user calling an export-protected endpoint
This guards `src/lib/middleware/withAuth.ts` and `src/lib/auth/permissions.ts`. The important failure mode is a route that returns `403` but still lets the handler run, so the test also asserts the handler is not called. A fuller suite would add route-level integration tests with real `AuthSession` rows.

## `tests/auth.permissions.test.ts` - keeps sales reps in owned-record visibility
This guards `src/lib/auth/permissions.ts` `visibilityForRole()`. If `SALES_REP` accidentally becomes tenant-wide, repository scoping in `src/lib/tenant/scope.ts` would stop adding `ownerId`. A fuller suite would test every `OrgRole` against expected visibility.

## `tests/auth.permissions.test.ts` - rejects read-only users from mutating deals at the central permission helper
This guards the permission map before new routes are added. The production bug is a future endpoint correctly calling `assertPermission()` but inheriting a bad role mapping. A fuller suite would table-test every permission in `rolePermissions`.

## `tests/filter.validation.test.ts` - rejects fields that are not allowlisted for the entity
This protects `src/lib/validation/filterSchemas.ts`, where dynamic CRM filters are approved before Prisma sees them. The failure mode is a client sending arbitrary fields, which can create slow queries or expose private model structure. A fuller suite would test each entity's allowed fields, operator compatibility, nested filter depth, and malformed JSON.

## `tests/filter.compiler.test.ts` - preserves nested AND/OR filter groups
This guards `src/lib/filtering/filterCompiler.ts` `compileFilterGroup()`. The production bug is two filters on related fields overwriting each other and returning the wrong CRM records. A fuller suite would add tests for every operator and deeper nesting limits from `src/lib/validation/filterSchemas.ts`.

## `tests/filter.compiler.test.ts` - omits empty search strings instead of creating broad OR queries
This guards `src/lib/filtering/filterCompiler.ts` `compileSearch()`. Empty search terms can become expensive table scans if compiled into broad `contains: ""` filters. A fuller suite would test search behavior for leads, contacts, and deals.

## `tests/filter.compiler.test.ts` - combines tenant and feature clauses without flattening them
This guards `src/lib/filtering/filterCompiler.ts` `combineWhere()`. The production bug is a feature filter replacing tenant scope during object composition. A fuller suite would test three or more clauses and nested compiled filters.

## `tests/deal.transition.test.ts` - rejects moving a closed deal back into an open pipeline stage
This guards `src/services/dealService.ts` `assertValidStageTransition()`. Closed deals affect revenue reporting, so a generic stage update must not reopen or mutate them silently. A fuller suite would test full route behavior, audit log writes, and transaction rollback.

## `tests/deal.transition.test.ts` - marks a deal won when it moves into a closed-won stage
This guards the positive side of `assertValidStageTransition()`. If a deal reaches a closed-won stage but remains `OPEN`, `src/repositories/reportRepository.ts` will continue counting it in open pipeline totals. A fuller suite would assert persisted `wonAt` after `moveDealToStage()`.

## `tests/deal.transition.test.ts` - rejects moving a deal into a stage from a different pipeline
This guards the pipeline integrity rule in `src/services/dealService.ts`. The production bug is a deal showing in one pipeline while pointing to another pipeline's stage. A fuller suite would create real pipeline/stage rows and test the API route.

## `tests/ownership.test.ts` - defaults new records to the current user when no owner is requested
This guards `src/services/ownershipService.ts` `resolveAssignableOwner()`. Records without owners are hard to permission and hard to audit. A fuller suite would verify lead, contact, deal, and activity services all call this helper.

## `tests/ownership.test.ts` - rejects sales reps assigning records to another user
This guards owned-visibility roles from bypassing assignment rules. The production bug is a rep assigning records across users and changing who can later view or update them. A fuller suite would test manager/admin assignment only succeeds when `src/repositories/membershipRepository.ts` finds tenant membership.

## `tests/saved-view.test.ts` - rejects shared saved views created by sales reps
This guards `src/services/savedViewService.ts` `createSavedView()`. Shared saved views are tenant-level collaboration artifacts and can embed costly filters. A fuller suite would test managers can create shared views and that invalid saved filters are rejected by `src/lib/validation/savedViewSchemas.ts`.

## `tests/saved-view.repository.test.ts` - lists only current user's private views plus tenant-shared views
This guards `src/repositories/savedViewRepository.ts` `listSavedViews()`. The production bug is leaking another user's private saved filters or treating shared views as global across tenants. A fuller suite would add create/update/delete repository guard tests.

## `tests/tenant-isolation.test.ts` - adds tenantId to lead list queries even when filters are present
This guards `src/repositories/leadRepository.ts` `listLeads()`, where user filters and tenant filters are merged. The production bug caught here is a new filter path overwriting or bypassing the tenant guard. A fuller suite would add direct ID lookup and update guard tests for leads.

## `tests/tenant-isolation.test.ts` - adds owner visibility to sales rep deal list queries
This guards `src/repositories/dealRepository.ts` `listDeals()` and `buildDealWhere()`. The production bug is a sales rep listing every deal in the tenant because only `tenantId` was applied. A fuller suite would test sales-manager tenant visibility separately from sales-rep owned visibility.

## `tests/export.repository.test.ts` - scopes export job polling by tenantId
This guards `src/repositories/exportRepository.ts` `findExportJob()`. Export job IDs can be guessed or logged, so polling must not reveal another tenant's job state. A fuller suite would include the download route in `src/app/api/exports/deals/[jobId]/download/route.ts`.

## `tests/export.repository.test.ts` - scopes background export status updates by tenantId
This guards `src/repositories/exportRepository.ts` `updateExportJobStatus()`. Background workers run outside the original request, so they must carry tenant scope into writes. A fuller suite would add retry and idempotency tests for `src/lib/jobs/exportQueue.ts`.

## `tests/report.repository.test.ts` - scopes both stage lookup and deal aggregation by tenant
This guards `src/repositories/reportRepository.ts` `pipelineReport()`. Reports can leak revenue through aggregates even when row-level screens are secure. A fuller suite would test sales-rep owner visibility, filters, multiple stages, and empty-stage report rows.

## `tests/lead-conversion.schema.test.ts` - requires deal fields when conversion should create a deal
This guards `src/lib/validation/leadConversionSchemas.ts`. The production bug is a lead conversion creating a valid contact plus a malformed opportunity because the route accepted partial deal data. A fuller suite would add transaction tests around `src/services/leadConversionService.ts` with a real test database.

## `tests/csv-import.test.ts` - parses quoted commas without shifting columns
This guards `src/lib/import/csv.ts`. CSV imports are bulk writes, so a parsing bug can corrupt many CRM records in one request. A fuller suite would cover escaped quotes, blank lines, missing headers, and large files.

## `tests/import.repository.test.ts` - injects tenant and requester when creating import jobs and rows
This guards `src/repositories/importRepository.ts` `createImportJobWithRows()`. Worker jobs run later, so the job and row records must carry trusted tenant/requester identity from the original request. A fuller suite would test row status updates and tenant-scoped job polling.

## `tests/custom-field.validation.test.ts` - rejects select definitions without configured options
This guards `src/lib/validation/customFieldSchemas.ts`. Select fields without options later make value validation, filtering, and reporting ambiguous. A fuller suite would test value validation in `src/services/customFieldService.ts` for every `CustomFieldType`.

## `tests/team.visibility.test.ts` - filters ownerId to the manager's visible owner ids
This guards `src/lib/tenant/scope.ts` team visibility behavior. The production bug is a manager seeing the whole tenant or none of their team because team hierarchy was not translated into owner filters. A fuller suite would test `src/lib/auth/session.ts` hierarchy expansion with parent and child teams.

## `tests/forecast.repository.test.ts` - aggregates open forecast deals and quotas inside tenant visibility
This guards `src/repositories/forecastRepository.ts`. Forecasts are aggregate revenue reads, so they must exclude deleted, omitted, and unauthorized deals. A fuller suite would test team-manager visibility, quota overlap edge cases, and category totals for every `ForecastCategory`.

## `tests/forecast.repository.test.ts` - limits team forecast quotas to visible team ids
This guards `src/repositories/forecastRepository.ts` where quota reads use `AuthContext.visibleTeamIds`. The production bug is a manager seeing another team's quota in an executive forecast even though their deal rows are scoped correctly. A fuller suite would test nested child teams from `src/lib/auth/session.ts` and mixed user/team quota rows.

## `tests/soft-delete.repository.test.ts` - soft deletes deals with tenant, owner, and not-deleted guards
This guards `src/repositories/dealRepository.ts` `softDeleteDeal()`. Soft delete is still a write path and must not cross tenant or owner boundaries. A fuller suite would test lead/contact soft delete, restore semantics if added, and reports excluding deleted rows.

## `tests/record-sharing.scope.test.ts` - expands owned visibility with active user and team shares
This guards `src/lib/tenant/scope.ts` `recordAccessScope()`. The production bug is either ignoring explicit shares or accidentally making a shared record visible tenant-wide. A fuller suite would use a test database to verify lead, contact, and deal list queries with expired, revoked, READ, and WRITE shares.

## `tests/record-sharing.scope.test.ts` - rejects share payloads that target both a user and a team
This guards `src/lib/validation/recordShareSchemas.ts`. Ambiguous share recipients make authorization hard to reason about and can create records that repositories interpret differently. A fuller suite would test service-level tenant membership checks in `src/services/recordShareService.ts`.

## `tests/deal-line-items.test.ts` - calculates line totals with discount before updating deal amount
This guards `src/services/dealLineItemService.ts` `calculateLineTotal()`. Approval thresholds and forecasts depend on accurate revenue math. A fuller suite would cover rounding policy, negative input rejection, product default pricing, and closed-deal mutation rejection.

## `tests/deal-line-items.test.ts` - recalculates parent deal amount from tenant-scoped database totals
This guards `src/repositories/dealLineItemRepository.ts` `recalculateDealAmount()`. The failure mode is trusting a client-submitted total or updating a parent deal without tenant scope. A fuller suite would run real create/update/delete line item transactions.

## `tests/approval.workflow.test.ts` - requires approval for large deals or high-discount line items
This guards `src/services/approvalService.ts` `evaluateDealApprovalRequirement()`. The production bug is duplicated threshold logic across routes or UI. A fuller suite would table-test every threshold boundary and policy reason.

## `tests/approval.workflow.test.ts` - rejects closing won when the latest approval does not cover the current amount
This guards `src/services/approvalService.ts` `assertDealCanCloseWon()`. The failure mode is a stale approval becoming a blank check after the deal amount increases. A fuller suite would test approved, rejected, pending, stale-discount, and no-approval cases through `src/services/dealService.ts`.

## `tests/auth.permissions.test.ts` - rejects sales reps from deciding approval requests
This guards `src/lib/auth/permissions.ts` for the new approval workflow. Reps can request approval but must not approve their own exceptions. A fuller suite would table-test `approval:request` and `approval:decide` across every `OrgRole`.

## `tests/permission-matrix.test.ts` - documents allowed capabilities by role
This guards `src/lib/auth/permissions.ts` at the whole-map level. The production bug is adding a new permission for one feature and accidentally granting it to the wrong role. A fuller suite would generate a complete role-by-permission approval table and require explicit expected values for every cell.

## `tests/route.integration.test.ts` - runs auth, validation, and service delegation for record share POST
This guards the actual route boundary in `src/app/api/record-shares/route.ts`. The failure mode is a route that has a correct service but forgets `withAuth()`, parses the wrong shape, or returns the wrong status. A fuller suite would add route integration tests for imports, exports, webhooks, and record merges.

## `tests/duplicate.merge.test.ts` - scores exact email and normalized phone matches higher than soft matches
This guards `src/services/duplicateService.ts` candidate scoring. Duplicate detection needs explainable reasons so reviewers do not merge records from a mystery score. A fuller suite would add fuzzy matching, source-record exclusion, and database-backed candidate tests.

## `tests/duplicate.merge.test.ts` - keeps the destructive merge command scoped to supported entity types
This guards `src/lib/validation/duplicateSchemas.ts`. The production bug is accidentally accepting lead or deal merge commands before their child-record movement rules exist. A fuller suite would test `src/repositories/recordMergeRepository.ts` against a real database.

## `tests/webhook.worker.test.ts` - signs webhook payloads deterministically
This guards `src/lib/jobs/webhookDeliveryWorker.ts` `buildWebhookSignature()`. Subscriber verification breaks if the signing contract changes silently. A fuller suite would add timestamp replay checks and signature verification helpers for consumers.

## `tests/webhook.worker.test.ts` - marks a delivery succeeded after a 2xx subscriber response
This guards the worker path in `src/lib/jobs/webhookDeliveryWorker.ts`. Route tests do not execute background delivery, so this catches stuck webhook attempts and missing status writes. A fuller suite would add failure retry, max attempts, and dead-letter behavior.

## `tests/import.repository.test.ts` - claims queued import jobs with tenant and previous-status guards
This guards `src/repositories/importRepository.ts` `claimImportJobForWorker()`. The production bug is two workers both turning the same queued job into a running import and creating duplicate leads. A fuller suite would use a real Postgres test database and run two concurrent claims.

## `tests/export.repository.test.ts` - claims queued export jobs before generating CSV
This guards `src/repositories/exportRepository.ts` `claimExportJobForWorker()`. The failure mode is duplicate large exports or a stale worker overwriting a newer status transition. A fuller suite would test replay and download semantics after concurrent claims.

## `tests/import.worker.test.ts` - keeps completed import status when completion event enqueue fails
This guards `src/lib/jobs/importQueue.ts` `runImportJob()`. The failure mode is an import that already created rows being rewritten to `FAILED` because the follow-up outbox write threw. A fuller suite would add a real database-backed test with partial row failures and import polling.

## `tests/outbox.worker.test.ts` - skips events another worker already claimed
This guards `src/lib/jobs/outboxWorker.ts` and `src/repositories/domainEventRepository.ts` `claimDomainEvent()`. The production bug is duplicate fan-out into `WebhookDelivery` rows when two workers poll the same outbox table. A fuller suite would test claim, publish, fail, and replay against a real database.

## `tests/webhook.worker.test.ts` - skips a delivery when another worker already claimed it
This guards `src/lib/jobs/webhookDeliveryWorker.ts` claim semantics. The failure mode is duplicate webhook sends to customer endpoints, which are especially painful because the external system sees both attempts as real. A fuller suite would add max-attempt and replay tests.

## `tests/record-merge.repository.test.ts` - moves lead conversion rows to the surviving contact
This guards `src/repositories/recordMergeRepository.ts` `mergeContacts()`. The production bug is a soft-deleted source contact keeping `LeadConversion` history while the surviving contact loses the relationship. A fuller suite would run the merge against real contact, deal, note, activity, share, and conversion rows in a test database.

## `tests/transaction-boundaries.test.ts` - creates leads inside one transaction with audit and outbox writes on the same tx
This guards `src/services/leadService.ts` `createLead()`. The failure mode is a lead row committed without the audit or outbox rows the rest of the system expects. A fuller suite would use a real database and force one of the internal writes to fail mid-transaction.

## `tests/transaction-boundaries.test.ts` - keeps merge movement, audit, and outbox writes inside one transaction
This guards `src/services/duplicateService.ts` `mergeRecords()`. The production bug is a destructive merge committing its data movement first and only later discovering that audit or outbox persistence failed. A fuller suite would add rollback tests with a real transaction client.

## `tests/api-token-scope.test.ts` - narrows machine access by token scopes even when the creator role is broader
This guards `src/lib/auth/permissions.ts` and the `AuthContext` shape coming out of `src/lib/auth/session.ts`. The production failure mode is subtle: an owner creates a token intended for read-only search access, but the request path only checks the creator's org role and quietly grants write capabilities too. A fuller suite would exercise real route handlers through `src/lib/middleware/withAuth.ts` and verify revoked tokens, expired tokens, and token-permission drift after role changes.

## `tests/field-access.serializer.test.ts` - removes sensitive fields from serialized lead and deal payloads for read-only users
This guards `src/lib/serializers/leadSerializer.ts`, `src/lib/serializers/dealSerializer.ts`, and `src/lib/auth/fieldAccess.ts`. The class of bug here is "route auth passed, but the payload still leaked PII or revenue fields." A fuller suite would add coverage for `src/lib/serializers/contactSerializer.ts`, list endpoints under `src/app/api/v1/*`, and snapshot tests for nested objects that can easily bypass top-level masking.

## `tests/workflow-rule.service.test.ts` - fires only matching durable workflow rules and rejects cross-tenant assignees
This guards `src/services/workflowRuleService.ts` `applyWorkflowRulesForEvent()` and `createWorkflowRule()`. Automation bugs are expensive because they repeat until someone notices, so this catches two high-value failures: rules that silently stop matching their event contract, and tenant policy that accidentally targets users outside the active tenant. A fuller suite would add table-driven cases for each `WorkflowActionType`, duplicate-event idempotency, and worker-level integration through `src/lib/jobs/outboxWorker.ts`.

## `tests/search.service.test.ts` - filters stale or inaccessible search hits during hydration
This guards `src/services/searchIndexService.ts` `searchEntities()`. Read models are allowed to be denormalized, but they are not allowed to return deleted or unauthorized data. This test catches the leak where a `SearchDocument` still exists even though the backing record is gone or no longer visible to the caller. A fuller suite would add database-backed sync tests for create/update/delete/merge and permission-specific hydration checks for leads, contacts, and deals.

## `tests/retention.service.test.ts` - keeps retention dry runs non-destructive
This guards `src/services/retentionService.ts` `runRetentionPurge()`. Maintenance features are exactly where "just this once" shortcuts turn into scary production incidents, so this test ensures preview mode only calculates candidates and never starts deleting rows or writing purge audits. A fuller suite would cover active retention holds, partial purge failures, audit expectations for real purges, and reconciliation with search documents, exports, and audit history.
