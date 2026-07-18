# Architecture README

This is a multi-tenant CRM built with Next.js App Router, TypeScript, Prisma, PostgreSQL, Tailwind, Zod, React Query, and REST APIs. The application is intentionally split into route, validation, service, repository, and UI layers so a reviewer can see where input is checked, where authorization happens, where business rules live, and where tenant scoping reaches the database.

Top-level folders:

- `src/app` contains Next.js pages and REST route handlers. Example: `src/app/api/leads/route.ts` receives lead requests and delegates to `src/services/leadService.ts`.
- `src/components/crm` contains client UI components. Example: `src/components/crm/LeadTable.tsx` calls `src/hooks/useLeads.ts` and does not own backend rules.
- `src/hooks` contains React Query hooks and browser API calls. Example: `src/hooks/useDeals.ts` calls `/api/deals` and `/api/deals/[dealId]/stage`.
- `src/lib` contains shared backend boundaries: auth in `src/lib/auth/session.ts`, permissions in `src/lib/auth/permissions.ts`, validation in `src/lib/validation/*`, filtering in `src/lib/filtering/filterCompiler.ts`, CSV parsing in `src/lib/import/csv.ts`, record access scoping in `src/lib/tenant/scope.ts`, and async processors in `src/lib/jobs/exportQueue.ts`, `src/lib/jobs/importQueue.ts`, `src/lib/jobs/outboxWorker.ts`, and `src/lib/jobs/webhookDeliveryWorker.ts`.
- `src/services` contains business logic. Example: `src/services/leadConversionService.ts` owns the multi-entity lead conversion transaction, `src/services/dealLineItemService.ts` owns deal amount recalculation, and `src/services/approvalService.ts` gates close-won approvals.
- `src/repositories` contains tenant-scoped Prisma access. Example: `src/repositories/leadRepository.ts` builds the `tenantId`, soft-delete, share, and visibility filters before calling Prisma.
- `src/worker.ts` runs import, export, outbox, and webhook delivery processors outside the web request lifecycle.
- `prisma/schema.prisma` defines the tenant-owned data model, indexes, relations, enums, soft-delete fields, team hierarchy, import jobs, quotas, record shares, record merges, product catalog, line items, approvals, webhooks, outbox events, and audit/export tables.
- `tests` contains unit tests for auth, validation, state transitions, and tenant isolation.

The request shape is deliberately consistent: route handler -> `withAuth` -> Zod schema -> service -> repository -> Prisma. A junior engineer should notice the repeated structure. A mid-level engineer should notice the service/repository separation. A senior engineer should inspect whether every tenant-owned repository query includes `tenantId`, especially import, export, forecast, and report paths.
