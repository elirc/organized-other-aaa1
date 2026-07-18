# Guided Reading Path

## Step 1 — `prisma/schema.prisma`
**Why read this:** It defines the tenant-owned CRM domain and the indexes that support filters and reports.  
**What to look for:** `tenantId` on tenant-owned models and enums such as `OrgRole`, `LeadStatus`, and `DealStatus`.  
**What to trace:** Repositories in `src/repositories/*` call Prisma models defined here.  
**What a junior would likely miss:** Adding `tenantId` to the schema does not enforce tenant isolation by itself.

## Step 2 — `src/types/auth.ts`
**Why read this:** `AuthContext` is the required identity object passed through backend code.  
**What to look for:** `userId`, `tenantId`, `orgRole`, `platformRole`, `visibility`, `visibleOwnerIds`, and `visibleTeamIds`.  
**What to trace:** `src/lib/auth/session.ts` creates it; services and repositories consume it.  
**What a junior would likely miss:** A user can belong to multiple tenants, so `userId` alone is not enough.

## Step 3 — `src/lib/auth/session.ts`
**Why read this:** This is where bearer tokens become tenant-aware session context.  
**What to look for:** `getSessionContext()` filters memberships by `requestedTenantId` and `resolveVisibilityScope()` computes manager-visible owners and teams.  
**What to trace:** Called by `src/lib/middleware/withAuth.ts`; calls `src/lib/db/prisma.ts`.  
**What a junior would likely miss:** Trusting `x-tenant-id` without verifying membership is a tenant leak.

## Step 4 — `src/lib/auth/permissions.ts`
**Why read this:** All RBAC decisions are centralized here.  
**What to look for:** `rolePermissions`, `assertPermission()`, and `visibilityForRole()`.  
**What to trace:** Called by `src/lib/middleware/withAuth.ts`; visibility is used by `src/lib/tenant/scope.ts`.  
**What a junior would likely miss:** UI role checks do not protect API endpoints.

## Step 5 — `src/lib/middleware/withAuth.ts`
**Why read this:** Every protected route passes through this small wrapper.  
**What to look for:** Permission check happens before request body parsing.  
**What to trace:** Route files in `src/app/api/**/route.ts` call it; it calls auth and response helpers.  
**What a junior would likely miss:** Thin middleware is valuable because it is easy to audit.

## Step 6 — `src/lib/validation/filterSchemas.ts`
**Why read this:** Dynamic query validation lives here.  
**What to look for:** `entityFilterFields`, compatible operators, and `validateFiltersForEntity()`.  
**What to trace:** Called by lead/deal/contact schemas, saved views, exports, and reports.  
**What a junior would likely miss:** Dynamic filters must be allowlisted before they become Prisma queries.

## Step 7 — `src/lib/filtering/filterCompiler.ts`
**Why read this:** Validated filters become Prisma `where` clauses here.  
**What to look for:** `compileFilterGroup()`, `compileFilterRule()`, and `combineWhere()`.  
**What to trace:** Repositories call this after validation files approve the input.  
**What a junior would likely miss:** Compiling raw client filters would expose database internals.

## Step 8 — `src/repositories/leadRepository.ts`
**Why read this:** It shows the repository pattern and tenant scoping in a simple entity.  
**What to look for:** `tenantScope(context)` inside `listLeads()`, `findLeadById()`, and `updateLead()`.  
**What to trace:** Called by `src/services/leadService.ts`; calls Prisma `lead`.  
**What a junior would likely miss:** `count()` must use the same `where` as `findMany()`.

## Step 9 — `src/services/ownershipService.ts`
**Why read this:** It explains assignment rules without mixing them into routes.  
**What to look for:** `resolveAssignableOwner()` and its membership check.  
**What to trace:** Called by lead, contact, deal, and activity services; calls `src/repositories/membershipRepository.ts`.  
**What a junior would likely miss:** Checking that a user exists is weaker than checking tenant membership.

## Step 10 — `src/services/dealService.ts`
**Why read this:** This is the densest business logic file.  
**What to look for:** `createDeal()`, `assertValidStageTransition()`, and `moveDealToStage()`.  
**What to trace:** Route handlers call it; it calls deal, pipeline, contact, lead, and audit repositories.  
**What a junior would likely miss:** Stage transition validation is a workflow rule, not just a database update.

## Step 11 — `src/services/leadConversionService.ts`
**Why read this:** Lead conversion is the first cross-entity transaction in the app.  
**What to look for:** `convertLead()` checks visibility, duplicate conversion, pipeline/stage validity, and audit logging before the transaction returns.  
**What to trace:** Called by `src/app/api/leads/[leadId]/convert/route.ts`; calls lead, contact, deal, pipeline, conversion, and audit repositories.  
**What a junior would likely miss:** Creating the contact and deal in separate requests would make retries and partial failures messy.

## Step 12 — `src/services/importService.ts`
**Why read this:** CSV import shows how file-shaped input is converted into a durable job boundary.  
**What to look for:** `createLeadImport()` validates the mapped headers before rows are persisted.  
**What to trace:** Called by `src/app/api/imports/leads/route.ts`; calls `src/lib/import/csv.ts`, `src/repositories/importRepository.ts`, and `src/lib/jobs/importQueue.ts`.  
**What a junior would likely miss:** Header mapping is validation, not UI convenience, because bad mappings can poison many rows at once.

## Step 13 — `src/lib/jobs/importQueue.ts`
**Why read this:** This file demonstrates async row processing without putting slow work in the API route.  
**What to look for:** `processImportJob()` validates each row with `createLeadSchema` before calling `createLead()`.  
**What to trace:** Called by `src/services/importService.ts`; calls `src/repositories/importRepository.ts` and `src/services/leadService.ts`.  
**What a junior would likely miss:** Workers still need the same tenant-aware context as request handlers.

## Step 14 — `src/services/customFieldService.ts`
**Why read this:** Custom fields are where flexible product requirements meet strict backend boundaries.  
**What to look for:** `validateCustomFieldValue()` enforces definition type and option constraints before `upsertCustomFieldValue()` writes.  
**What to trace:** Called by custom-field API routes; calls `src/services/entityAccessService.ts` and `src/repositories/customFieldRepository.ts`.  
**What a junior would likely miss:** A polymorphic custom field value must check both the definition and the target entity access.

## Step 15 — `src/repositories/forecastRepository.ts`
**Why read this:** Forecasting combines dynamic filters, visibility, soft-delete rules, and aggregate queries.  
**What to look for:** `forecastSummary()` applies `tenantScope(context)`, `notDeletedScope()`, and `ownerVisibilityScope(context)` before `groupBy()`.  
**What to trace:** Called by `src/services/forecastService.ts`; calls Prisma and filter compiler helpers.  
**What a junior would likely miss:** Aggregate endpoints leak sensitive data if they skip the same scoping rules as list endpoints.

## Step 16 — `src/lib/tenant/scope.ts`
**Why read this:** This is now where owner visibility, team visibility, explicit record shares, and soft-delete filters meet.  
**What to look for:** `recordAccessScope()` and the difference between READ and WRITE share access.  
**What to trace:** Called by `src/repositories/leadRepository.ts`, `src/repositories/contactRepository.ts`, and `src/repositories/dealRepository.ts`.  
**What a junior would likely miss:** An `OR` visibility clause still needs tenant scope outside it.

## Step 17 — `src/services/dealLineItemService.ts`
**Why read this:** It shows how child writes update parent aggregate state safely.  
**What to look for:** `addDealLineItem()` and `recalculateDealAmount()` staying inside the same transaction.  
**What to trace:** Called by line item API routes; calls deal, product, line item, and audit repositories.  
**What a junior would likely miss:** `Deal.amount` must be authoritative on the backend, not recomputed only in React.

## Step 18 — `src/services/approvalService.ts`
**Why read this:** It demonstrates a workflow gate tied to a state transition.  
**What to look for:** `assertDealCanCloseWon()` rejecting missing or stale approvals.  
**What to trace:** Called by `src/services/dealService.ts`; calls `src/repositories/approvalRepository.ts` and `src/repositories/dealRepository.ts`.  
**What a junior would likely miss:** Approval must be checked at close-won time because deal amount and discounts can change after request creation.

## Step 19 — `src/services/duplicateService.ts`
**Why read this:** It separates fuzzy duplicate search from destructive merge commands.  
**What to look for:** `searchDuplicates()` returning explainable reasons and `mergeRecords()` requiring WRITE access.  
**What to trace:** Called by duplicate and merge routes; calls `src/repositories/duplicateRepository.ts`, `src/repositories/recordMergeRepository.ts`, and `src/services/domainEventService.ts`.  
**What a junior would likely miss:** Candidate detection can be fuzzy, but merge must be explicit, scoped, audited, and reversible by history.

## Step 20 — `src/lib/jobs/webhookDeliveryWorker.ts`
**Why read this:** It shows durable retry-oriented integration code.  
**What to look for:** `processPendingWebhookDeliveries()`, `buildWebhookSignature()`, and `nextRetryAt()`.  
**What to trace:** Called by `src/worker.ts`; calls `src/repositories/webhookRepository.ts`.  
**What a junior would likely miss:** Webhook delivery state belongs in the database, not in process memory.

## Step 21 — `src/worker.ts`
**Why read this:** It is the entrypoint that separates background processing from the Next.js web process.  
**What to look for:** `runOnce()` calling import, export, outbox, and webhook processors.  
**What to trace:** Calls `src/lib/jobs/importQueue.ts`, `src/lib/jobs/exportQueue.ts`, `src/lib/jobs/outboxWorker.ts`, and `src/lib/jobs/webhookDeliveryWorker.ts`.  
**What a junior would likely miss:** Workers still need tenant-aware authorization, which is rebuilt in `src/lib/jobs/workerContext.ts`.
