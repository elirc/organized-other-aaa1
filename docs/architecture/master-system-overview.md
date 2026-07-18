# Master System Overview

This codebase is a multi-tenant CRM built as a layered Next.js + TypeScript application with explicit service, repository, auth, validation, and worker boundaries. The easiest way to understand it is to follow a request from the edge inward, then follow asynchronous work back out.

## The top-level shape

- API routes live under [src/app/api](C:/Users/Owner/Desktop/aaa1/src/app/api)
- auth, validation, filtering, tenant scoping, and observability helpers live under [src/lib](C:/Users/Owner/Desktop/aaa1/src/lib)
- business rules live under [src/services](C:/Users/Owner/Desktop/aaa1/src/services)
- database access lives under [src/repositories](C:/Users/Owner/Desktop/aaa1/src/repositories)
- the relational model lives in [prisma/schema.prisma](C:/Users/Owner/Desktop/aaa1/prisma/schema.prisma)
- async processors start from [src/worker.ts](C:/Users/Owner/Desktop/aaa1/src/worker.ts)

## How an HTTP request moves

For most protected endpoints, the request path looks like this:

1. `src/app/api/.../route.ts`  
   The route validates transport concerns and chooses the permission it needs.

2. [src/lib/middleware/withAuth.ts](C:/Users/Owner/Desktop/aaa1/src/lib/middleware/withAuth.ts)  
   `withAuth()` resolves the session, checks permissions, logs the request, records metrics, and normalizes errors.

3. [src/lib/auth/session.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/session.ts)  
   `getSessionContext()` resolves either a browser session or an API token into `AuthContext`.

4. `src/lib/validation/...Schemas.ts`  
   Zod schemas parse body or query inputs before business logic runs.

5. `src/services/...Service.ts`  
   Services own business rules, transaction boundaries, and audit/outbox/search side effects.

6. `src/repositories/...Repository.ts`  
   Repositories own Prisma query shapes and tenant scoping.

That division is the main architectural spine of the project.

## The main business layers

### Core CRM entities
- Leads: [src/services/leadService.ts](C:/Users/Owner/Desktop/aaa1/src/services/leadService.ts), [src/repositories/leadRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/leadRepository.ts)
- Contacts: [src/services/contactService.ts](C:/Users/Owner/Desktop/aaa1/src/services/contactService.ts), [src/repositories/contactRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/contactRepository.ts)
- Deals: [src/services/dealService.ts](C:/Users/Owner/Desktop/aaa1/src/services/dealService.ts), [src/repositories/dealRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/dealRepository.ts)
- Activities and notes: [src/services/activityService.ts](C:/Users/Owner/Desktop/aaa1/src/services/activityService.ts), [src/services/noteService.ts](C:/Users/Owner/Desktop/aaa1/src/services/noteService.ts)

### Advanced CRM workflows
- Lead conversion: [src/services/leadConversionService.ts](C:/Users/Owner/Desktop/aaa1/src/services/leadConversionService.ts)
- CSV import: [src/services/importService.ts](C:/Users/Owner/Desktop/aaa1/src/services/importService.ts), [src/lib/jobs/importQueue.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/importQueue.ts)
- Forecasting: [src/services/forecastService.ts](C:/Users/Owner/Desktop/aaa1/src/services/forecastService.ts)
- Record sharing: [src/services/recordShareService.ts](C:/Users/Owner/Desktop/aaa1/src/services/recordShareService.ts)
- Deal line items: [src/services/dealLineItemService.ts](C:/Users/Owner/Desktop/aaa1/src/services/dealLineItemService.ts)
- Approval gates: [src/services/approvalService.ts](C:/Users/Owner/Desktop/aaa1/src/services/approvalService.ts)
- Duplicate merge: [src/services/duplicateService.ts](C:/Users/Owner/Desktop/aaa1/src/services/duplicateService.ts)

## How authorization works

Authorization has three layers:

1. Role and token permissions in [src/lib/auth/permissions.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/permissions.ts)
2. Visibility resolution in [src/lib/auth/session.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/session.ts)
3. Query-level tenant and record scoping in repository files, often via [src/lib/tenant/scope.ts](C:/Users/Owner/Desktop/aaa1/src/lib/tenant/scope.ts)

Field-level security is then applied at the response edge:
- [src/lib/serializers/leadSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/leadSerializer.ts)
- [src/lib/serializers/contactSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/contactSerializer.ts)
- [src/lib/serializers/dealSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/dealSerializer.ts)

That means:
- route-level permissions decide whether the action is allowed
- repository-level scoping decides which rows are reachable
- serializer-level masking decides which fields are visible

## How asynchronous work moves

There are four major async pipelines:

### 1. Imports
- queue creation in [src/services/importService.ts](C:/Users/Owner/Desktop/aaa1/src/services/importService.ts)
- worker execution in [src/lib/jobs/importQueue.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/importQueue.ts)

### 2. Exports
- job creation in [src/services/exportService.ts](C:/Users/Owner/Desktop/aaa1/src/services/exportService.ts)
- worker execution in [src/lib/jobs/exportQueue.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/exportQueue.ts)

### 3. Domain outbox and webhooks
- event creation in [src/services/domainEventService.ts](C:/Users/Owner/Desktop/aaa1/src/services/domainEventService.ts)
- event claiming and workflow fan-out in [src/lib/jobs/outboxWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/outboxWorker.ts)
- webhook delivery retries in [src/lib/jobs/webhookDeliveryWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/webhookDeliveryWorker.ts)

### 4. Reminders
- reminder scanning in [src/lib/jobs/reminderWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/reminderWorker.ts)

The worker entrypoint in [src/worker.ts](C:/Users/Owner/Desktop/aaa1/src/worker.ts) ties all four together.

## Where internal consistency is protected

The strongest internal-consistency files are:

- [src/services/leadService.ts](C:/Users/Owner/Desktop/aaa1/src/services/leadService.ts)  
  Lead row, audit row, outbox row, and search doc share one transaction.

- [src/services/leadConversionService.ts](C:/Users/Owner/Desktop/aaa1/src/services/leadConversionService.ts)  
  Contact creation, optional deal creation, conversion history, audit, and search sync share one transaction.

- [src/services/duplicateService.ts](C:/Users/Owner/Desktop/aaa1/src/services/duplicateService.ts)  
  Merge movement, audit, outbox emission, and search cleanup share one transaction.

- [src/services/dealLineItemService.ts](C:/Users/Owner/Desktop/aaa1/src/services/dealLineItemService.ts)  
  Line-item writes and parent `Deal.amount` recalculation share one transaction.

Those are the places to study if you want to see how the system avoids "partial write" bugs.

## How search works

Search is intentionally designed as a read model, not a source of truth.

- search documents are stored in [src/repositories/searchRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/searchRepository.ts)
- domain writes keep them in sync through [src/services/searchIndexService.ts](C:/Users/Owner/Desktop/aaa1/src/services/searchIndexService.ts)
- live entity repositories are still consulted before returning a result

That pattern is important. It lets the app get scale-oriented query behavior without letting stale search rows bypass current permissions.

## How operations and platform features fit in

Operations:
- [src/services/opsService.ts](C:/Users/Owner/Desktop/aaa1/src/services/opsService.ts)
- routes under [src/app/api/ops](C:/Users/Owner/Desktop/aaa1/src/app/api/ops)

Observability:
- [src/lib/observability/logger.ts](C:/Users/Owner/Desktop/aaa1/src/lib/observability/logger.ts)
- [src/lib/observability/metrics.ts](C:/Users/Owner/Desktop/aaa1/src/lib/observability/metrics.ts)

Compliance / admin:
- feature flags via [src/services/featureFlagService.ts](C:/Users/Owner/Desktop/aaa1/src/services/featureFlagService.ts)
- audit reads via [src/services/auditLogService.ts](C:/Users/Owner/Desktop/aaa1/src/services/auditLogService.ts)
- retention holds and purge logic via [src/services/retentionService.ts](C:/Users/Owner/Desktop/aaa1/src/services/retentionService.ts)

## The architectural idea to carry forward

The codebase is intentionally built around a few repeating moves:

1. normalize request identity into `AuthContext`
2. validate transport input with Zod
3. keep business rules in services
4. keep query shapes in repositories
5. make tenant scope explicit in every tenant-owned query
6. use transactions when one business action updates multiple internal artifacts
7. use workers for slow or unreliable side effects
8. add observability at boundaries instead of scattering it through every file

If you read the project through that lens, the codebase stops feeling like "a lot of folders" and starts feeling like one system with a consistent set of rules.
