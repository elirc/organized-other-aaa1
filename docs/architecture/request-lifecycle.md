# Request Lifecycle

Request: Create a lead
1. `src/app/api/leads/route.ts` — `POST()` receives the request and calls `withAuth(request, "lead:create", ...)`.
2. `src/lib/middleware/withAuth.ts` — `withAuth()` resolves session context and calls `assertPermission()`.
3. `src/lib/auth/session.ts` — `getSessionContext()` verifies bearer token, tenant header, session row, and tenant membership.
4. `src/lib/validation/leadSchemas.ts` — `createLeadSchema.parse()` validates lead body fields.
5. `src/services/leadService.ts` — `createLead()` resolves owner assignment, then opens a Prisma transaction for the lead row, audit row, and outbox row.
6. `src/services/ownershipService.ts` — `resolveAssignableOwner()` rejects invalid cross-tenant owner assignment.
7. `src/repositories/leadRepository.ts` — `createLead()` injects `tenantId` from `AuthContext` and calls Prisma.
8. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` records `lead.created` on the same transaction client.
9. `src/services/domainEventService.ts` — `emitDomainEvent()` writes `LEAD_CREATED` to the transactional outbox on the same transaction client.
10. Returns `201` with the created lead.

Request: Move a deal to another stage
1. `src/app/api/deals/[dealId]/stage/route.ts` — `PATCH()` extracts `dealId` and calls `withAuth(request, "deal:transition", ...)`.
2. `src/lib/middleware/withAuth.ts` — verifies session and permission.
3. `src/lib/validation/dealSchemas.ts` — `moveDealStageSchema.parse()` validates `stageId`.
4. `src/services/dealService.ts` — `moveDealToStage()` opens a Prisma transaction.
5. `src/repositories/dealRepository.ts` — `findDealForUpdate()` loads the deal with tenant and owner visibility.
6. `src/repositories/pipelineRepository.ts` — `findStageInTenant()` loads the target stage with tenant scope.
7. `src/services/dealService.ts` — `assertValidStageTransition()` rejects closed deals and cross-pipeline stages.
8. `src/repositories/dealRepository.ts` — `updateDealStage()` writes with `tenantId` in the update guard.
9. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` records `deal.stage_moved`.
10. Returns `200` with the updated deal.

Request: Run pipeline report
1. `src/app/api/reports/pipeline/route.ts` — `GET()` calls `withAuth(request, "report:read", ...)`.
2. `src/lib/middleware/withAuth.ts` — verifies session and report permission.
3. `src/lib/validation/filterSchemas.ts` — `parseFiltersForEntity(EntityType.DEAL, ...)` validates dynamic report filters.
4. `src/services/reportService.ts` — `pipelineReport()` delegates report calculation.
5. `src/repositories/reportRepository.ts` — `pipelineReport()` builds tenant-scoped deal aggregates and tenant-scoped stage rows.
6. `src/repositories/dealRepository.ts` — `buildDealWhere()` supplies the same tenant and owner visibility used by deal lists.
7. Returns `200` with stage rows containing `openDealCount`, `openDealAmount`, and `weightedAmount`.

Request: Rejection path, read-only user queues export
1. `src/app/api/exports/deals/route.ts` — `POST()` calls `withAuth(request, "export:create", ...)`.
2. `src/lib/middleware/withAuth.ts` — `withAuth()` resolves the session context.
3. `src/lib/auth/permissions.ts` — `assertPermission()` checks `rolePermissions.READ_ONLY` and does not find `export:create`.
4. `src/lib/http/responses.ts` — `handleRouteError()` converts the `FORBIDDEN` `AppError` to JSON.
5. Returns `403` with `{ error: { code: "FORBIDDEN" } }`.

Request: Rejection path, invalid lead filter
1. `src/app/api/leads/route.ts` — `GET()` calls `parseLeadListQuery(request.nextUrl.searchParams)`.
2. `src/lib/validation/leadSchemas.ts` — `parseLeadListQuery()` delegates filter parsing to `parseFiltersForEntity(EntityType.LEAD, ...)`.
3. `src/lib/validation/filterSchemas.ts` — `validateFiltersForEntity()` rejects fields not allowlisted for leads.
4. `src/lib/http/responses.ts` — `handleRouteError()` returns the validation failure.
5. Returns `400` with an error explaining the invalid filter field.

Request: Convert a lead into a contact and deal
1. `src/app/api/leads/[leadId]/convert/route.ts` — `POST()` extracts `leadId` and calls `withAuth(request, "lead:convert", ...)`.
2. `src/lib/middleware/withAuth.ts` — verifies the session and conversion permission.
3. `src/lib/validation/leadConversionSchemas.ts` — `convertLeadSchema.parse()` validates optional deal creation fields.
4. `src/services/leadConversionService.ts` — `convertLead()` opens a Prisma transaction.
5. `src/repositories/leadRepository.ts` — `findLeadForWrite()` loads the tenant-scoped, not-deleted lead with WRITE access.
6. `src/repositories/contactRepository.ts` — `createContact()` creates the converted contact with tenant injected from context.
7. `src/repositories/dealRepository.ts` — `createDeal()` creates an optional deal when requested.
8. `src/repositories/leadConversionRepository.ts` — `createLeadConversion()` writes conversion history.
9. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` records before/after status metadata.
10. Returns `200` with `{ conversion, contact, dealId }`.

Request: Queue a lead CSV import
1. `src/app/api/imports/leads/route.ts` — `POST()` calls `withAuth(request, "import:create", ...)`.
2. `src/lib/middleware/withAuth.ts` — verifies session and import permission.
3. `src/lib/validation/importSchemas.ts` — `createLeadImportSchema.parse()` validates CSV text and column mapping.
4. `src/services/importService.ts` — `createLeadImport()` parses CSV with `parseCsv()`, creates an import job, writes audit, and enqueues work.
5. `src/repositories/importRepository.ts` — `createImportJobWithRows()` injects tenant/requester and row records.
6. `src/lib/jobs/importQueue.ts` — `processPendingImportJobs()` or `processImportJob()` attempts `claimImportJobForWorker()` before any row work begins.
7. `src/lib/jobs/importQueue.ts` — `runImportJob()` maps rows, validates with `createLeadSchema`, and creates leads.
8. Returns `202` with the queued import job.

Request: Forecast report
1. `src/app/api/reports/forecast/route.ts` — `GET()` calls `withAuth(request, "forecast:read", ...)`.
2. `src/lib/middleware/withAuth.ts` — verifies session and report permission.
3. `src/lib/validation/forecastSchemas.ts` — `forecastQuerySchema.parse()` validates date window.
4. `src/services/forecastService.ts` — `forecastSummary()` delegates report logic.
5. `src/repositories/forecastRepository.ts` — `forecastSummary()` applies tenant, soft-delete, and owner/team visibility before grouping deals and reading quotas.
6. Returns `200` with quota amount and category totals.

Request: Share a deal with another user
1. `src/app/api/record-shares/route.ts` — `POST()` calls `withAuth(request, "record:share", ...)`.
2. `src/lib/middleware/withAuth.ts` — verifies session and share permission.
3. `src/lib/validation/recordShareSchemas.ts` — `createRecordShareSchema.parse()` validates one record and exactly one recipient.
4. `src/services/recordShareService.ts` — `shareRecord()` calls `assertEntityWriteAccess()` and verifies recipient tenant membership.
5. `src/services/entityAccessService.ts` — `assertEntityWriteAccess()` dispatches to `findDealForWrite()` for deal records.
6. `src/repositories/dealRepository.ts` — `findDealForWrite()` applies tenant, not-deleted, and WRITE record access scope.
7. `src/repositories/recordShareRepository.ts` — `createRecordShare()` injects tenant and creator IDs.
8. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` records `record.shared`.
9. Returns `201` with the share.

Request: Add a deal line item
1. `src/app/api/deals/[dealId]/line-items/route.ts` — `POST()` calls `withAuth(request, "deal:update", ...)`.
2. `src/lib/middleware/withAuth.ts` — verifies session and deal update permission.
3. `src/lib/validation/dealLineItemSchemas.ts` — `createDealLineItemSchema.parse()` validates quantity, price, product, and discount input.
4. `src/services/dealLineItemService.ts` — `addDealLineItem()` opens a Prisma transaction.
5. `src/repositories/dealRepository.ts` — `findDealForUpdate()` verifies tenant and WRITE access.
6. `src/repositories/productRepository.ts` — `findProductInTenant()` verifies optional catalog product.
7. `src/repositories/dealLineItemRepository.ts` — `createDealLineItem()` inserts the child row and `recalculateDealAmount()` updates `Deal.amount`.
8. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` records `deal.line_item_added`.
9. Returns `201` with `{ item, dealAmount }`.

Request: Rejection path, close-won deal needs approval
1. `src/app/api/deals/[dealId]/stage/route.ts` — `PATCH()` calls `withAuth(request, "deal:transition", ...)`.
2. `src/lib/validation/dealSchemas.ts` — `moveDealStageSchema.parse()` validates the target stage.
3. `src/services/dealService.ts` — `moveDealToStage()` loads the deal and target stage in a transaction.
4. `src/services/dealService.ts` — `assertValidStageTransition()` identifies a `WON` transition.
5. `src/services/approvalService.ts` — `assertDealCanCloseWon()` evaluates amount and discount thresholds.
6. `src/repositories/approvalRepository.ts` — `findLatestApprovedApproval()` looks for a current approved snapshot.
7. `src/lib/http/errors.ts` — `conflict()` is thrown if the approval is missing or stale.
8. Returns `409` with approval requirement details.

Request: Merge duplicate contacts
1. `src/app/api/record-merges/route.ts` — `POST()` calls `withAuth(request, "record:merge", ...)`.
2. `src/lib/middleware/withAuth.ts` — verifies session and merge permission.
3. `src/lib/validation/duplicateSchemas.ts` — `mergeRecordsSchema.parse()` accepts only supported contact merges.
4. `src/services/duplicateService.ts` — `mergeRecords()` verifies source and target WRITE access, then opens one Prisma transaction for merge movement, merge metadata, audit, and outbox writes.
5. `src/services/entityAccessService.ts` — `assertEntityWriteAccess()` dispatches to `findContactForWrite()`.
6. `src/repositories/recordMergeRepository.ts` — `mergeContacts()` moves deals, activities, notes, lead conversions, custom fields, and shares, then soft-deletes the source.
7. `src/repositories/auditLogRepository.ts` — `writeAuditLog()` records `record.merged`.
8. `src/services/domainEventService.ts` — `emitDomainEvent()` writes `RECORD_MERGED` to the outbox.
9. Returns `201` with merge metadata and moved child counts.

Request: Deliver webhook from outbox worker
1. `src/services/leadService.ts` — `createLead()` writes a `LEAD_CREATED` event through `emitDomainEvent()`.
2. `src/repositories/domainEventRepository.ts` — `createDomainEvent()` persists a pending outbox row.
3. `src/worker.ts` — `runOnce()` calls `processPendingDomainEvents()`.
4. `src/repositories/domainEventRepository.ts` — `claimDomainEvent()` transitions `PENDING -> RUNNING`; unclaimed rows are skipped.
5. `src/lib/jobs/outboxWorker.ts` — creates `WebhookDelivery` rows for active subscriptions and marks the outbox event published.
6. `src/worker.ts` — `runOnce()` calls `processPendingWebhookDeliveries()`.
7. `src/repositories/webhookRepository.ts` — `claimWebhookDelivery()` transitions `PENDING/FAILED -> RUNNING`; unclaimed rows are skipped.
8. `src/lib/jobs/webhookDeliveryWorker.ts` — signs and POSTs the payload to the subscription URL.
9. `src/repositories/webhookRepository.ts` — marks the delivery succeeded or failed with retry metadata.
10. Returns worker counts in `npm run worker:once` output.
