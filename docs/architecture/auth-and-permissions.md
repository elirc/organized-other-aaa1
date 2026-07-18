# Auth And Permissions

Session verification starts in `src/lib/middleware/withAuth.ts`. The route passes a required permission, `withAuth()` calls `getSessionContext()` from `src/lib/auth/session.ts`, and then `assertPermission()` from `src/lib/auth/permissions.ts` runs before the request body is parsed.

Session lookup happens in `src/lib/auth/session.ts` inside `getSessionContext()`. It reads the bearer token and `x-tenant-id` header, hashes the token, loads `AuthSession` with the user's membership filtered by the requested tenant, and returns `AuthContext`. The important tenant check is the membership filter in the Prisma include: only the membership for the active tenant is loaded.

Roles are defined in `prisma/schema.prisma` as `PlatformRole` and `OrgRole`. Platform role is separate from org role so a platform admin does not automatically bypass tenant permissions. The actual CRM permissions are centralized in `src/lib/auth/permissions.ts` in `rolePermissions`.

Visibility is assigned by `visibilityForRole()` in `src/lib/auth/permissions.ts`. `SALES_REP` gets `owned`; `SALES_MANAGER` gets `team`; `OWNER`, `ADMIN`, and `READ_ONLY` get `tenant`. `getSessionContext()` in `src/lib/auth/session.ts` computes `visibleOwnerIds` and `visibleTeamIds` from `Team` and `TeamMembership` rows. Repositories apply owner visibility with `ownerVisibilityScope()` from `src/lib/tenant/scope.ts`, and forecast quotas use `visibleTeamIds` in `src/repositories/forecastRepository.ts`.

Record-level sharing expands visibility in `recordAccessScope()` from `src/lib/tenant/scope.ts`. Lead, contact, and deal repositories use `recordAccessScope(context)` for reads and `recordAccessScope(context, RecordShareAccess.WRITE)` for mutable workflows such as `src/repositories/dealRepository.ts` `findDealForUpdate()`. Shares are created only through `src/services/recordShareService.ts`, which calls `assertEntityWriteAccess()` from `src/services/entityAccessService.ts` and verifies the recipient through `src/repositories/membershipRepository.ts` or `src/repositories/teamRepository.ts`.

Tenant isolation is enforced in repositories. Examples:

- `src/repositories/leadRepository.ts` uses `tenantScope(context)` in `listLeads()`, `findLeadById()`, `findLeadInTenant()`, and `updateLead()`.
- `src/repositories/dealRepository.ts` uses `tenantScope(context)` in `buildDealWhere()`, `findDealForUpdate()`, `updateDealStage()`, and `getDealAfterWrite()`.
- `src/repositories/reportRepository.ts` uses `buildDealWhere()` for deal aggregates and `tenantScope(context)` for stage lookup inside `pipelineReport()`.
- `src/repositories/exportRepository.ts` scopes `createExportJob()`, `findExportJob()`, and `updateExportJobStatus()` by tenant.
- `src/repositories/importRepository.ts` scopes import jobs and row status updates by tenant.
- `src/repositories/forecastRepository.ts` scopes forecast aggregates by tenant, soft-delete state, and owner/team visibility.
- `src/repositories/recordShareRepository.ts` scopes share creation and share listing by tenant.
- `src/repositories/dealLineItemRepository.ts` scopes line item writes and parent deal amount recalculation by tenant.
- `src/repositories/approvalRepository.ts` scopes approval requests and decisions by tenant and deal.
- `src/repositories/recordMergeRepository.ts` scopes merge child movement and source soft delete by tenant.
- `src/repositories/domainEventRepository.ts` and `src/repositories/webhookRepository.ts` scope outbox events, subscriptions, and delivery attempts by tenant.

Soft delete is enforced by repositories rather than UI code. `notDeletedScope()` in `src/lib/tenant/scope.ts` is applied in `src/repositories/leadRepository.ts`, `src/repositories/contactRepository.ts`, `src/repositories/dealRepository.ts`, and forecast/report paths that read deals.

Assignment checks live in `src/services/ownershipService.ts`. `resolveAssignableOwner()` rejects a sales rep assigning records to another user and verifies manager/admin assignments through `src/repositories/membershipRepository.ts`.

What a junior might do wrong: add `if (role === "ADMIN")` checks directly inside `src/components/crm/DealBoard.tsx`. That would hide buttons but would not protect `/api/deals/[dealId]/stage`.

What a mid-level engineer should notice: every route in `src/app/api/**/route.ts` calls `withAuth()` before parsing request JSON.

Workers rebuild authorization context in `src/lib/jobs/workerContext.ts` rather than trusting serialized roles. `src/lib/jobs/exportQueue.ts` and `src/lib/jobs/importQueue.ts` use that context when processing queued jobs.

What a senior worries about: exports, imports, forecasts, record sharing, record merges, line item totals, approvals, and webhooks bypass normal row-by-row screens, so `src/app/api/exports/deals/route.ts`, `src/lib/jobs/exportQueue.ts`, `src/app/api/imports/leads/route.ts`, `src/lib/jobs/importQueue.ts`, `src/repositories/forecastRepository.ts`, `src/services/recordShareService.ts`, `src/services/duplicateService.ts`, `src/services/dealLineItemService.ts`, `src/services/approvalService.ts`, and `src/lib/jobs/webhookDeliveryWorker.ts` need the same tenant and visibility discipline as normal list endpoints.
