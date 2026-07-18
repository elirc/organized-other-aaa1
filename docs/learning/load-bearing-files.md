# Load-Bearing Files

## `prisma/schema.prisma`
- What it does: Defines tenant-owned CRM models, enums, indexes, and relations.
- What calls it: Prisma CLI and generated Prisma Client used by repositories.
- What it calls: PostgreSQL through Prisma.
- What would break or become insecure if wrong: Missing `tenantId` or weak indexes would make isolation and filtering unsafe.
- What a junior engineer would likely miswrite here: Put `tenantId` only on parent models and forget direct scoping fields on `PipelineStage`.

## `src/lib/auth/session.ts`
- What it does: Converts bearer token plus tenant header into `AuthContext`, including team hierarchy `visibleOwnerIds` and `visibleTeamIds` for sales managers.
- What calls it: `src/lib/middleware/withAuth.ts`.
- What it calls: `src/lib/db/prisma.ts` and `src/lib/auth/permissions.ts`.
- What would break or become insecure if wrong: A user could access a tenant they do not belong to, or managers could see the wrong users' records.
- What a junior engineer would likely miswrite here: Trust role or tenant headers from the client, or put team visibility in React filters instead of deriving it from persisted authorization data.

## `src/lib/auth/permissions.ts`
- What it does: Defines `rolePermissions`, `assertPermission()`, and role visibility.
- What calls it: `src/lib/middleware/withAuth.ts`, tests, and auth docs.
- What it calls: `src/lib/http/errors.ts`.
- What would break or become insecure if wrong: Export, report, and mutation endpoints could be reachable by the wrong roles.
- What a junior engineer would likely miswrite here: Duplicate permission arrays inside route handlers.

## `src/lib/validation/filterSchemas.ts`
- What it does: Validates dynamic filters by entity and operator.
- What calls it: List schemas, saved view schema, export schema, and report route.
- What it calls: Zod and `src/lib/http/errors.ts`.
- What would break or become insecure if wrong: Users could run unbounded or private-field queries.
- What a junior engineer would likely miswrite here: Accept raw Prisma JSON from the browser.

## `src/repositories/dealRepository.ts`
- What it does: Owns tenant-scoped deal reads and writes.
- What calls it: `src/services/dealService.ts`, `src/repositories/reportRepository.ts`, and `src/lib/jobs/exportQueue.ts`.
- What it calls: Prisma, `src/lib/tenant/scope.ts`, and `src/lib/filtering/filterCompiler.ts`.
- What would break or become insecure if wrong: Deal lists, exports, reports, and stage moves could leak revenue data.
- What a junior engineer would likely miswrite here: Use `update({ where: { id } })` for stage moves.

## `src/services/dealService.ts`
- What it does: Validates deal creation and stage transitions, then writes audit logs.
- What calls it: Deal API routes and tests.
- What it calls: Deal, pipeline, contact, lead, audit repositories, and Prisma transaction.
- What would break or become insecure if wrong: Closed deals could reopen silently or stages from another pipeline could be used.
- What a junior engineer would likely miswrite here: Put transition rules in `src/components/crm/DealBoard.tsx`.

## `src/services/entityAccessService.ts`
- What it does: Checks polymorphic note/activity/custom-field parent access.
- What calls it: `src/services/activityService.ts`, `src/services/noteService.ts`, and `src/services/customFieldService.ts`.
- What it calls: Lead, contact, and deal repositories.
- What would break or become insecure if wrong: Users could attach notes or activities to records they cannot read.
- What a junior engineer would likely miswrite here: Check only that `entityId` is non-empty.

## `src/repositories/reportRepository.ts`
- What it does: Runs tenant-scoped aggregate pipeline reports.
- What calls it: `src/services/reportService.ts`.
- What it calls: Prisma and `src/repositories/dealRepository.ts`.
- What would break or become insecure if wrong: Reports could reveal hidden deal counts or revenue totals.
- What a junior engineer would likely miswrite here: Load all deals into Node and aggregate in memory.

## `src/lib/jobs/exportQueue.ts`
- What it does: Demonstrates async export processing and status updates.
- What calls it: `src/services/exportService.ts`.
- What it calls: Deal and export repositories.
- What would break or become insecure if wrong: Export workers could generate CSVs outside tenant visibility rules.
- What a junior engineer would likely miswrite here: Run CSV creation directly in `src/app/api/exports/deals/route.ts`.

## `src/repositories/exportRepository.ts`
- What it does: Creates, finds, and updates tenant-scoped export jobs.
- What calls it: `src/services/exportService.ts`, `src/lib/jobs/exportQueue.ts`, and export download route.
- What it calls: Prisma and `src/lib/tenant/scope.ts`.
- What would break or become insecure if wrong: Users could poll or download another tenant's export job.
- What a junior engineer would likely miswrite here: Make `findExportJob()` a unique ID lookup without `tenantId`.

## `src/services/leadConversionService.ts`
- What it does: Converts a lead into a contact and optional deal inside one transaction.
- What calls it: `src/app/api/leads/[leadId]/convert/route.ts`.
- What it calls: Lead, contact, deal, pipeline, conversion, and audit repositories.
- What would break or become insecure if wrong: Duplicate conversions or partial contact/deal creation would corrupt CRM history.
- What a junior engineer would likely miswrite here: Mark the lead converted before creating the contact/deal and leave no retry-safe history.

## `src/lib/jobs/importQueue.ts`
- What it does: Processes queued lead import rows asynchronously.
- What calls it: `src/services/importService.ts`.
- What it calls: `src/repositories/importRepository.ts` and `src/services/leadService.ts`.
- What would break or become insecure if wrong: Failed rows could be hidden, or worker writes could run without tenant context.
- What a junior engineer would likely miswrite here: Process every row in the API route and return one all-or-nothing response.

## `src/repositories/forecastRepository.ts`
- What it does: Aggregates forecast categories and quotas with tenant, soft-delete, and visibility filters.
- What calls it: `src/services/forecastService.ts`.
- What it calls: Prisma, `src/lib/tenant/scope.ts`, and `src/lib/filtering/filterCompiler.ts`.
- What would break or become insecure if wrong: Forecast totals could include deleted, omitted, or unauthorized deals.
- What a junior engineer would likely miswrite here: Reuse pipeline report code without checking forecast category and quota window rules.

## `src/lib/tenant/scope.ts`
- What it does: Builds tenant, owner/team, record-share, and soft-delete Prisma scope fragments.
- What calls it: Lead, contact, deal, export, import, forecast, record-share, and line-item repositories.
- What it calls: `@prisma/client` enum values and `src/types/auth.ts`.
- What would break or become insecure if wrong: A READ share could become WRITE access, expired shares could remain active, or tenant scoping could be lost around a visibility OR.
- What a junior engineer would likely miswrite here: Put `OR` share checks beside tenant filters in a way that changes the whole query meaning.

## `src/services/recordShareService.ts`
- What it does: Validates share recipients and writes record-level share rows.
- What calls it: `src/app/api/record-shares/route.ts`.
- What it calls: `src/services/entityAccessService.ts`, `src/repositories/recordShareRepository.ts`, membership/team repositories, and audit logs.
- What would break or become insecure if wrong: Users could share inaccessible records or share records with users outside the tenant.
- What a junior engineer would likely miswrite here: Trust `sharedWithUserId` because the user exists globally.

## `src/services/dealLineItemService.ts`
- What it does: Adds, updates, and deletes deal line items while recalculating `Deal.amount`.
- What calls it: Deal line item API routes under `src/app/api/deals/[dealId]/line-items`.
- What it calls: Deal, product, line item, and audit repositories inside Prisma transactions.
- What would break or become insecure if wrong: Forecast and approval workflows would use stale or client-tampered amounts.
- What a junior engineer would likely miswrite here: Update the line item and trust the frontend to submit the new total.

## `src/services/approvalService.ts`
- What it does: Creates approval requests, records decisions, and blocks close-won transitions without current approval.
- What calls it: Approval API routes and `src/services/dealService.ts`.
- What it calls: Deal, approval, membership, and audit repositories.
- What would break or become insecure if wrong: Large or high-discount deals could close without review, or stale approvals could authorize larger deals.
- What a junior engineer would likely miswrite here: Check approval only when creating the request, not during the close-won transition.

## `src/services/duplicateService.ts`
- What it does: Scores duplicate candidates and orchestrates contact merge commands.
- What calls it: `src/app/api/duplicates/route.ts` and `src/app/api/record-merges/route.ts`.
- What it calls: Duplicate, merge, audit, entity access, and domain event services/repositories.
- What would break or become insecure if wrong: Merge could move or delete records the user cannot write.
- What a junior engineer would likely miswrite here: Treat candidate search as permission to merge automatically.

## `src/repositories/recordMergeRepository.ts`
- What it does: Moves contact child records, transfers custom fields, soft-deletes source contact, and records merge metadata.
- What calls it: `src/services/duplicateService.ts`.
- What it calls: Prisma delegates for contacts, deals, activities, notes, shares, custom field values, and record merges.
- What would break or become insecure if wrong: Customer history could be orphaned or moved across tenants.
- What a junior engineer would likely miswrite here: Soft-delete the source first and forget to move polymorphic notes/activities.

## `src/lib/jobs/webhookDeliveryWorker.ts`
- What it does: Sends signed webhook deliveries and persists retry results.
- What calls it: `src/worker.ts` and tests.
- What it calls: `src/repositories/webhookRepository.ts` and `fetch`.
- What would break or become insecure if wrong: Subscribers could not verify payloads, or failed deliveries could disappear.
- What a junior engineer would likely miswrite here: Retry failed webhooks from memory instead of updating `WebhookDelivery`.

## `src/worker.ts`
- What it does: Runs background processors for imports, exports, outbox events, and webhook deliveries.
- What calls it: `npm run worker` and `npm run worker:once`.
- What it calls: Job processors under `src/lib/jobs/*`.
- What would break or become insecure if wrong: Slow work would drift back into routes or run without rebuilt tenant context.
- What a junior engineer would likely miswrite here: Process jobs with stale role data serialized at enqueue time.

## `src/repositories/domainEventRepository.ts`
- What it does: Persists outbox rows and guards claim-to-publish transitions for the worker.
- What calls it: `src/services/domainEventService.ts` and `src/lib/jobs/outboxWorker.ts`.
- What it calls: Prisma and `src/lib/tenant/scope.ts`.
- What would break or become insecure if wrong: Two workers could fan out the same event, or a stale worker could overwrite a newer event state.
- What a junior engineer would likely miswrite here: Treat `findMany(status: PENDING)` as enough to own the event.
