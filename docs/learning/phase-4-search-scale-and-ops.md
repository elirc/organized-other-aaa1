# Phase 4 - Search, Scale, And Ops

This phase adds the first real "operational surfaces" to the CRM. Before this, most flows were product-facing CRUD or background behavior. Now the codebase also contains read models, debug views, replay commands, and data-access patterns built for larger tenants.

## What changed

1. Search now uses a read model stored in [src/repositories/searchRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/searchRepository.ts).
2. Domain services keep that read model in sync through [src/services/searchIndexService.ts](C:/Users/Owner/Desktop/aaa1/src/services/searchIndexService.ts).
3. Search is exposed through [src/app/api/search/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/search/route.ts).
4. Ops endpoints now exist under [src/app/api/ops](C:/Users/Owner/Desktop/aaa1/src/app/api/ops), backed by [src/services/opsService.ts](C:/Users/Owner/Desktop/aaa1/src/services/opsService.ts).

## The important design choice

The search API does **not** trust the search document as the final access-control artifact.

Read `searchEntities()` in [src/services/searchIndexService.ts](C:/Users/Owner/Desktop/aaa1/src/services/searchIndexService.ts):
1. it fetches `SearchDocument` rows
2. it re-hydrates the real lead/contact/deal through the normal repositories
3. it drops stale or inaccessible results

That is the right tradeoff for a learning-heavy production-style system:
- search stays fast enough
- permissions stay correct
- stale read-model rows cannot become data leaks

## Read this flow first

Flow: search request
1. [src/app/api/search/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/search/route.ts) - validates query parameters.
2. [src/lib/validation/searchSchemas.ts](C:/Users/Owner/Desktop/aaa1/src/lib/validation/searchSchemas.ts) - bounds `q`, `entityType`, and `limit`.
3. [src/services/searchIndexService.ts](C:/Users/Owner/Desktop/aaa1/src/services/searchIndexService.ts) - `searchEntities()` coordinates the read model and live repositories.
4. [src/repositories/searchRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/searchRepository.ts) - `searchDocuments()` queries the tenant-scoped read model.
5. [src/repositories/leadRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/leadRepository.ts), [contactRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/contactRepository.ts), [dealRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/dealRepository.ts) - re-check current access.

## Why the write-side sync matters

Search sync now appears in real write paths:
- `createLead()` and `deleteLead()` in [src/services/leadService.ts](C:/Users/Owner/Desktop/aaa1/src/services/leadService.ts)
- `createContact()` in [src/services/contactService.ts](C:/Users/Owner/Desktop/aaa1/src/services/contactService.ts)
- `createDeal()`, `moveDealToStage()`, and `deleteDeal()` in [src/services/dealService.ts](C:/Users/Owner/Desktop/aaa1/src/services/dealService.ts)
- line-item amount changes in [src/services/dealLineItemService.ts](C:/Users/Owner/Desktop/aaa1/src/services/dealLineItemService.ts)
- conversion and merge flows in [src/services/leadConversionService.ts](C:/Users/Owner/Desktop/aaa1/src/services/leadConversionService.ts) and [src/services/duplicateService.ts](C:/Users/Owner/Desktop/aaa1/src/services/duplicateService.ts)

This is the real lesson of Phase 4: once you introduce a read model, every meaningful write path becomes part of its maintenance burden.

## Ops endpoints to study

### [src/services/opsService.ts](C:/Users/Owner/Desktop/aaa1/src/services/opsService.ts)
This is the service boundary for:
- `listImportOperations()`
- `listExportOperations()`
- `listOutboxOperations()`
- `retryOutboxOperation()`
- `listWebhookOperations()`
- `retryWebhookOperation()`

The key engineering pattern here is that "ops" is still just product logic with permissions and audit logging.

### Ops routes
- [src/app/api/ops/imports/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/ops/imports/route.ts)
- [src/app/api/ops/exports/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/ops/exports/route.ts)
- [src/app/api/ops/outbox/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/ops/outbox/route.ts)
- [src/app/api/ops/outbox/[eventId]/retry/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/ops/outbox/[eventId]/retry/route.ts)
- [src/app/api/ops/webhooks/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/ops/webhooks/route.ts)
- [src/app/api/ops/webhooks/[deliveryId]/retry/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/ops/webhooks/[deliveryId]/retry/route.ts)

## What juniors usually do wrong

1. They trust the search index as the source of truth.
2. They build ops routes without audit logging.
3. They forget that replay/retry is a write, not a read.

## What seniors worry about

1. read-model drift across obscure write paths
2. ops actions without attribution
3. replay commands that are easy to use but hard to understand afterward

## Review checklist

1. Verify [src/services/searchIndexService.ts](C:/Users/Owner/Desktop/aaa1/src/services/searchIndexService.ts) re-checks live entity access.
2. Verify search sync exists in all meaningful write paths, especially [src/services/dealLineItemService.ts](C:/Users/Owner/Desktop/aaa1/src/services/dealLineItemService.ts).
3. Verify [src/services/opsService.ts](C:/Users/Owner/Desktop/aaa1/src/services/opsService.ts) audits replay actions.
4. Verify search query limits in [src/lib/validation/searchSchemas.ts](C:/Users/Owner/Desktop/aaa1/src/lib/validation/searchSchemas.ts).
