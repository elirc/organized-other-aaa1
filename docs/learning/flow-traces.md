# Flow Traces

## Flow: Lead List With Dynamic Filter
1. `src/components/crm/LeadTable.tsx` — user selects status, component calls `useLeads({ search, status })`.
2. `src/hooks/useLeads.ts` — `useLeads()` serializes a filter group and fires `GET /api/leads`.
3. `src/app/api/leads/route.ts` — `GET()` calls `withAuth(request, "lead:read", ...)`.
4. `src/lib/middleware/withAuth.ts` — `withAuth()` verifies session and role.
5. `src/lib/validation/leadSchemas.ts` — `parseLeadListQuery()` parses pagination, sort, search, and filters.
6. `src/lib/validation/filterSchemas.ts` — `parseFiltersForEntity()` and `validateFiltersForEntity()` enforce the lead allowlist.
7. `src/services/leadService.ts` — `listLeads()` delegates list behavior.
8. `src/repositories/leadRepository.ts` — `listLeads()` combines `tenantScope()`, owner visibility, search, and compiled filters.
9. Returns `200` with `{ items, total, page, pageSize }`.

## Flow: Create Lead
1. `src/components/crm/CreateLeadForm.tsx` — submit calls `useCreateLead().mutate()`.
2. `src/hooks/useLeads.ts` — `useCreateLead()` fires `POST /api/leads`.
3. `src/app/api/leads/route.ts` — `POST()` calls `withAuth(request, "lead:create", ...)`.
4. `src/lib/middleware/withAuth.ts` — `withAuth()` checks auth and role.
5. `src/lib/validation/leadSchemas.ts` — `createLeadSchema.parse()` validates the body.
6. `src/services/leadService.ts` — `createLead()` calls `resolveAssignableOwner()`.
7. `src/services/ownershipService.ts` — `resolveAssignableOwner()` verifies owner assignment rules.
8. `src/repositories/leadRepository.ts` — `createLead()` injects `tenantId`.
9. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` records `lead.created`.
10. Returns `201` with created lead.

## Flow: Permission Rejection On Export
1. External client — sends `POST /api/exports/deals` with a read-only user's token.
2. `src/app/api/exports/deals/route.ts` — `POST()` calls `withAuth(request, "export:create", ...)`.
3. `src/lib/middleware/withAuth.ts` — `withAuth()` calls `getSessionContext()`.
4. `src/lib/auth/session.ts` — `getSessionContext()` returns `AuthContext` for `READ_ONLY`.
5. `src/lib/auth/permissions.ts` — `assertPermission()` rejects missing `export:create`.
6. `src/lib/http/responses.ts` — `handleRouteError()` converts the `AppError`.
7. Returns `403`.

## Flow: Deal Stage Transition
1. `src/components/crm/DealBoard.tsx` — user clicks the arrow button, calling `useMoveDealStage()`.
2. `src/hooks/useDeals.ts` — `useMoveDealStage()` fires `PATCH /api/deals/[dealId]/stage`.
3. `src/app/api/deals/[dealId]/stage/route.ts` — `PATCH()` calls `withAuth(request, "deal:transition", ...)`.
4. `src/lib/middleware/withAuth.ts` — verifies session and role.
5. `src/lib/validation/dealSchemas.ts` — `moveDealStageSchema.parse()` validates `stageId`.
6. `src/services/dealService.ts` — `moveDealToStage()` starts a transaction.
7. `src/repositories/dealRepository.ts` — `findDealForUpdate()` loads the tenant-scoped deal.
8. `src/repositories/pipelineRepository.ts` — `findStageInTenant()` loads tenant-scoped target stage.
9. `src/services/dealService.ts` — `assertValidStageTransition()` applies workflow rules.
10. `src/repositories/dealRepository.ts` — `updateDealStage()` writes status and stage with tenant guard.
11. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` records `deal.stage_moved`.
12. Returns `200`.

## Flow: Invalid Closed Deal Transition
1. External client — sends `PATCH /api/deals/[dealId]/stage` for a won deal.
2. `src/app/api/deals/[dealId]/stage/route.ts` — route passes auth and parses body.
3. `src/services/dealService.ts` — `moveDealToStage()` loads the deal and target stage.
4. `src/services/dealService.ts` — `assertValidStageTransition()` sees `DealStatus.WON`.
5. `src/lib/http/errors.ts` — `conflict()` creates an `AppError` with status `409`.
6. `src/lib/http/responses.ts` — `handleRouteError()` serializes the error.
7. Returns `409`.

## Flow: Pipeline Report
1. `src/components/crm/PipelineReportPanel.tsx` — component calls `usePipelineReport()`.
2. `src/hooks/useDeals.ts` — `usePipelineReport()` fires `GET /api/reports/pipeline`.
3. `src/app/api/reports/pipeline/route.ts` — `GET()` calls `withAuth(request, "report:read", ...)`.
4. `src/lib/validation/filterSchemas.ts` — optional filters are parsed for `EntityType.DEAL`.
5. `src/services/reportService.ts` — `pipelineReport()` delegates.
6. `src/repositories/reportRepository.ts` — `pipelineReport()` calls `buildDealWhere()` and Prisma `groupBy()`.
7. `src/repositories/dealRepository.ts` — `buildDealWhere()` adds tenant and owner visibility.
8. Returns `200` with report rows.

## Flow: Async Deal Export
1. `src/components/crm/DealBoard.tsx` — user clicks the download icon, calling `useCreateDealExport()`.
2. `src/hooks/useDeals.ts` — `useCreateDealExport()` fires `POST /api/exports/deals`.
3. `src/app/api/exports/deals/route.ts` — `POST()` calls `withAuth(request, "export:create", ...)`.
4. `src/lib/validation/exportSchemas.ts` — `createDealExportSchema.parse()` validates export filters.
5. `src/services/exportService.ts` — `createDealExport()` creates an `ExportJob` and writes audit log.
6. `src/lib/jobs/exportQueue.ts` — `enqueueDealExportJob()` schedules `processDealExport()`.
7. `src/lib/jobs/exportQueue.ts` — `processDealExport()` updates status, calls `listDeals()`, serializes CSV, and marks completed.
8. `src/repositories/exportRepository.ts` — `updateExportJobStatus()` writes status scoped by tenant.
9. Initial request returns `202` with queued job.

## Flow: Lead Conversion
1. Client — sends `POST /api/leads/[leadId]/convert`.
2. `src/app/api/leads/[leadId]/convert/route.ts` — route calls `withAuth(request, "lead:convert", ...)`.
3. `src/lib/middleware/withAuth.ts` — verifies session and conversion permission.
4. `src/lib/validation/leadConversionSchemas.ts` — `convertLeadSchema.parse()` validates optional deal fields.
5. `src/services/leadConversionService.ts` — `convertLead()` opens a Prisma transaction.
6. `src/repositories/leadRepository.ts` — `findLeadForWrite()` loads a tenant-scoped, not-deleted lead with WRITE access.
7. `src/repositories/contactRepository.ts` — `createContact()` creates the converted contact.
8. `src/repositories/dealRepository.ts` — `createDeal()` creates the optional conversion deal.
9. `src/repositories/leadConversionRepository.ts` — `createLeadConversion()` records conversion history.
10. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` stores before/after status details.
11. Returns `200` with conversion result.

## Flow: Lead CSV Import
1. Client — sends `POST /api/imports/leads` with CSV text and column mapping.
2. `src/app/api/imports/leads/route.ts` — route calls `withAuth(request, "import:create", ...)`.
3. `src/lib/validation/importSchemas.ts` — `createLeadImportSchema.parse()` validates input shape.
4. `src/services/importService.ts` — `createLeadImport()` calls `parseCsv()` and creates a job.
5. `src/lib/import/csv.ts` — `parseCsv()` handles quoted values and row objects.
6. `src/repositories/importRepository.ts` — `createImportJobWithRows()` injects tenant/requester and row records.
7. `src/lib/jobs/importQueue.ts` — `processImportJob()` validates each row with `createLeadSchema`.
8. `src/services/leadService.ts` — `createLead()` creates valid rows as leads.
9. `src/repositories/importRepository.ts` — `updateImportRowStatus()` records imported or failed row state.
10. Initial request returns `202`; polling uses `src/app/api/imports/[jobId]/route.ts`.

## Flow: Forecast Report
1. Client — sends `GET /api/reports/forecast?periodStart=...&periodEnd=...`.
2. `src/app/api/reports/forecast/route.ts` — route calls `withAuth(request, "forecast:read", ...)`.
3. `src/lib/validation/forecastSchemas.ts` — `forecastQuerySchema.parse()` validates the period window.
4. `src/services/forecastService.ts` — `forecastSummary()` delegates.
5. `src/repositories/forecastRepository.ts` — `forecastSummary()` applies tenant, not-deleted, and owner/team visibility before aggregating.
6. Returns `200` with quota amount and category totals.

## Flow: Soft Delete Deal
1. Client — sends `DELETE /api/deals/[dealId]`.
2. `src/app/api/deals/[dealId]/route.ts` — route calls `withAuth(request, "deal:delete", ...)`.
3. `src/services/dealService.ts` — `deleteDeal()` loads the existing deal via `findDealForAccess()`.
4. `src/repositories/dealRepository.ts` — `softDeleteDeal()` writes `deletedAt` and `deletedById` with tenant and owner guards.
5. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` stores before/after audit details.
6. Returns `200` with `{ id, deleted: true }`.

## Flow: Record-Level Deal Share
1. Client - sends `POST /api/record-shares` with `entityType: DEAL`, `entityId`, and recipient fields.
2. `src/app/api/record-shares/route.ts` - `POST()` calls `withAuth(request, "record:share", ...)`.
3. `src/lib/middleware/withAuth.ts` - verifies session and share permission.
4. `src/lib/validation/recordShareSchemas.ts` - `createRecordShareSchema.parse()` enforces exactly one user or team recipient.
5. `src/services/recordShareService.ts` - `shareRecord()` calls `assertEntityWriteAccess()` and verifies recipient membership.
6. `src/services/entityAccessService.ts` - `assertEntityWriteAccess()` calls `findDealForWrite()`.
7. `src/repositories/dealRepository.ts` - `findDealForWrite()` applies `tenantScope()`, `notDeletedScope()`, and `recordAccessScope(...WRITE)`.
8. `src/repositories/recordShareRepository.ts` - `createRecordShare()` stores tenant, creator, entity, recipient, and access.
9. `src/repositories/auditLogRepository.ts` - `writeAuditLog()` records `record.shared`.
10. Returns `201` with the share.

## Flow: Add Deal Line Item
1. Client - sends `POST /api/deals/[dealId]/line-items`.
2. `src/app/api/deals/[dealId]/line-items/route.ts` - `POST()` calls `withAuth(request, "deal:update", ...)`.
3. `src/lib/validation/dealLineItemSchemas.ts` - `createDealLineItemSchema.parse()` validates product, quantity, price, and discount.
4. `src/services/dealLineItemService.ts` - `addDealLineItem()` starts a Prisma transaction.
5. `src/repositories/dealRepository.ts` - `findDealForUpdate()` verifies tenant and WRITE access.
6. `src/repositories/productRepository.ts` - `findProductInTenant()` verifies optional product catalog access.
7. `src/services/dealLineItemService.ts` - `calculateLineTotal()` applies discount math.
8. `src/repositories/dealLineItemRepository.ts` - `createDealLineItem()` inserts the row.
9. `src/repositories/dealLineItemRepository.ts` - `recalculateDealAmount()` sums stored line totals and updates `Deal.amount`.
10. `src/repositories/auditLogRepository.ts` - `writeAuditLog()` records `deal.line_item_added`.
11. Returns `201` with `{ item, dealAmount }`.

## Flow: Close-Won Approval Gate
1. Client - sends `PATCH /api/deals/[dealId]/stage` targeting a closed-won stage.
2. `src/app/api/deals/[dealId]/stage/route.ts` - route calls `withAuth(request, "deal:transition", ...)`.
3. `src/services/dealService.ts` - `moveDealToStage()` loads deal and stage inside a transaction.
4. `src/services/dealService.ts` - `assertValidStageTransition()` returns a `DealStatus.WON` transition.
5. `src/services/approvalService.ts` - `assertDealCanCloseWon()` loads amount and line-item discounts through `findDealApprovalSubject()`.
6. `src/services/approvalService.ts` - `evaluateDealApprovalRequirement()` checks large-deal and high-discount thresholds.
7. `src/repositories/approvalRepository.ts` - `findLatestApprovedApproval()` loads an approved snapshot.
8. `src/services/approvalService.ts` - rejects stale or missing approval with `conflict()`.
9. Returns `409`, or continues to `updateDealStage()` when approval covers the current deal.

## Flow: Duplicate Contact Merge
1. Client - sends `POST /api/record-merges`.
2. `src/app/api/record-merges/route.ts` - route calls `withAuth(request, "record:merge", ...)`.
3. `src/lib/validation/duplicateSchemas.ts` - `mergeRecordsSchema.parse()` validates source, target, and field strategy.
4. `src/services/duplicateService.ts` - `mergeRecords()` rejects same-record merges and unsupported entity types.
5. `src/services/entityAccessService.ts` - `assertEntityWriteAccess()` verifies both contacts are writable.
6. `src/repositories/recordMergeRepository.ts` - `mergeContacts()` moves child deals, activities, notes, custom fields, and shares.
7. `src/repositories/recordMergeRepository.ts` - source contact is soft-deleted and `RecordMerge` is created.
8. `src/repositories/auditLogRepository.ts` - `writeAuditLog()` records `record.merged`.
9. `src/services/domainEventService.ts` - `emitDomainEvent()` writes `RECORD_MERGED`.
10. Returns `201` with merge metadata.

## Flow: Webhook Outbox Delivery
1. `src/services/leadService.ts` - `createLead()` calls `emitDomainEvent()` with `LEAD_CREATED`.
2. `src/repositories/domainEventRepository.ts` - `createDomainEvent()` stores the outbox row.
3. `src/worker.ts` - `runOnce()` calls `processPendingDomainEvents()`.
4. `src/lib/jobs/outboxWorker.ts` - creates `WebhookDelivery` rows for matching subscriptions.
5. `src/worker.ts` - `runOnce()` calls `processPendingWebhookDeliveries()`.
6. `src/lib/jobs/webhookDeliveryWorker.ts` - `buildWebhookSignature()` signs the payload.
7. `src/lib/jobs/webhookDeliveryWorker.ts` - sends POST and calls success or failure repository functions.
8. `src/repositories/webhookRepository.ts` - persists delivery state for retry or audit.
9. Worker logs processed counts.

## Flow: Lead Create Transaction Boundary
1. `src/app/api/leads/route.ts` - `POST()` calls `withAuth(request, "lead:create", ...)`.
2. `src/lib/validation/leadSchemas.ts` - `createLeadSchema.parse()` validates the body.
3. `src/services/leadService.ts` - `createLead()` resolves owner assignment and opens `prisma.$transaction()`.
4. `src/services/ownershipService.ts` - `resolveAssignableOwner()` verifies the target owner is assignable in the tenant.
5. `src/repositories/leadRepository.ts` - `createLead()` creates the tenant-scoped lead row on the transaction client.
6. `src/repositories/auditLogRepository.ts` - `writeAuditLog()` records `lead.created` on the same transaction client.
7. `src/services/domainEventService.ts` - `emitDomainEvent()` writes `LEAD_CREATED` on the same transaction client.
8. Returns `201` with the created lead.

## Flow: Worker Claim Skips Duplicate Delivery
1. `src/worker.ts` - `runOnce()` calls `processPendingWebhookDeliveries()`.
2. `src/repositories/webhookRepository.ts` - `listPendingWebhookDeliveries()` returns retryable rows.
3. `src/repositories/webhookRepository.ts` - `claimWebhookDelivery()` attempts `PENDING/FAILED -> RUNNING`.
4. `src/lib/jobs/webhookDeliveryWorker.ts` - skips the row if the claim returned `false`.
5. `src/lib/jobs/webhookDeliveryWorker.ts` - otherwise signs and sends the payload.
6. `src/repositories/webhookRepository.ts` - `markWebhookDeliverySucceeded()` or `markWebhookDeliveryFailed()` persists the result from the claimed `RUNNING` row.

## Flow: API Token Deal Read
1. Client - sends `GET /api/v1/deals?limit=20` with `Authorization: Bearer ...`.
2. `src/app/api/v1/deals/route.ts` - `GET()` calls `withAuth(request, "deal:read", ...)`.
3. `src/lib/middleware/withAuth.ts` - resolves auth mode, records request metrics, and calls the handler with `AuthContext`.
4. `src/lib/auth/session.ts` - `getSessionContext()` hashes the presented credential, loads the token through `src/repositories/apiTokenRepository.ts`, and narrows the context to token scopes.
5. `src/lib/auth/permissions.ts` - `assertPermission()` requires both role permission and token permission for `deal:read`.
6. `src/lib/validation/dealSchemas.ts` - `parseDealListQuery()` validates the querystring.
7. `src/services/dealService.ts` - `listDeals()` delegates the read boundary to the deal repository.
8. `src/repositories/dealRepository.ts` - `listDeals()` applies tenant scope, soft-delete filtering, owner/share visibility, and query filters.
9. `src/lib/serializers/dealSerializer.ts` - `serializeDealListResult()` removes fields the current auth context should not see.
10. Returns `200` with a versioned, filtered deal list.

## Flow: Workflow Notification From Outbox Event
1. `src/services/leadService.ts` - `createLead()` persists the lead, writes audit, writes `LEAD_CREATED`, and syncs the search document.
2. `src/repositories/domainEventRepository.ts` - `createDomainEvent()` stores the durable event row.
3. `src/worker.ts` - `runOnce()` calls `processPendingDomainEvents()`.
4. `src/lib/jobs/outboxWorker.ts` - `claimDomainEvent()` moves the event into `RUNNING`.
5. `src/services/workflowRuleService.ts` - `applyWorkflowRulesForEvent()` loads matching rules from `src/repositories/workflowRuleRepository.ts`.
6. `src/services/workflowRuleService.ts` - `applyWorkflowRuleAction()` renders templates and chooses whether to create a notification or activity.
7. `src/services/notificationService.ts` - `createWorkflowNotification()` writes the notification row through `src/repositories/notificationRepository.ts`.
8. `src/repositories/domainEventRepository.ts` - `markDomainEventPublished()` marks the event complete after workflow and webhook fan-out succeed.
9. `src/app/api/notifications/route.ts` - later `GET()` uses `withAuth()` and `listUserNotifications()` so the targeted user can read the durable notification.
10. Returns `200` with unread notifications tied back to the original domain event.

## Flow: Search Read Model Query
1. Client - sends `GET /api/search?query=maya&limit=10`.
2. `src/app/api/search/route.ts` - `GET()` calls `withAuth(request, "search:read", ...)`.
3. `src/lib/validation/searchSchemas.ts` - `parseSearchQuery()` validates query text, limit, and entity filters.
4. `src/services/searchIndexService.ts` - `searchEntities()` calls `src/repositories/searchRepository.ts` `searchDocuments()` for tenant-scoped search hits.
5. `src/services/searchIndexService.ts` - hydrates each hit by reloading the underlying lead/contact/deal from the primary repositories.
6. `src/repositories/leadRepository.ts`, `src/repositories/contactRepository.ts`, and `src/repositories/dealRepository.ts` - access checks drop stale or newly unauthorized hits.
7. `src/lib/serializers/leadSerializer.ts`, `src/lib/serializers/contactSerializer.ts`, and `src/lib/serializers/dealSerializer.ts` - field-level masking runs again on hydrated entities.
8. Returns `200` with only live, visible, serialized search results.

## Flow: Retention Dry Run
1. Client - sends `POST /api/ops/retention/run` with `dryRun: true`.
2. `src/app/api/ops/retention/run/route.ts` - `POST()` calls `withAuth(request, "retention:manage", ...)`.
3. `src/lib/validation/retentionSchemas.ts` - `runRetentionSchema.parse()` validates age cutoff, limit, and dry-run mode.
4. `src/services/retentionService.ts` - `runRetentionPurge()` loads active holds through `src/repositories/retentionRepository.ts`.
5. `src/services/retentionService.ts` - calls `listPurgeableDeals()`, `listPurgeableContacts()`, and `listPurgeableLeads()` to build a candidate plan that excludes held records.
6. `src/services/retentionService.ts` - because `dryRun` is true, it returns the candidate ids without calling `purgeDeals()`, `purgeContacts()`, `purgeLeads()`, or `writeAuditLog()`.
7. Returns `200` with a non-destructive purge plan showing which soft-deleted records would be eligible for removal.
