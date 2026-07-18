# Domain Model

```mermaid
erDiagram
  Tenant ||--o{ TenantMembership : has
  User ||--o{ TenantMembership : joins
  Tenant ||--o{ AuthSession : owns
  User ||--o{ AuthSession : starts
  Tenant ||--o{ Team : owns
  Team ||--o{ TeamMembership : has
  User ||--o{ TeamMembership : joins
  Team ||--o{ Territory : owns
  Team ||--o{ SalesQuota : has
  Tenant ||--o{ Lead : owns
  Lead ||--o| LeadConversion : converted_by
  Tenant ||--o{ Contact : owns
  Tenant ||--o{ Pipeline : owns
  Pipeline ||--o{ PipelineStage : has
  PipelineStage ||--o{ Deal : contains
  Tenant ||--o{ Deal : owns
  Lead ||--o{ Contact : converts_to
  Lead ||--o{ Deal : sources
  Contact ||--o{ Deal : buys
  Tenant ||--o{ Activity : owns
  Tenant ||--o{ Note : owns
  Tenant ||--o{ CustomFieldDefinition : defines
  CustomFieldDefinition ||--o{ CustomFieldValue : stores
  Tenant ||--o{ SavedView : owns
  Tenant ||--o{ ExportJob : owns
  Tenant ||--o{ ImportJob : owns
  ImportJob ||--o{ ImportJobRow : has
  Tenant ||--o{ SalesQuota : owns
  Tenant ||--o{ RecordShare : owns
  User ||--o{ RecordShare : creates
  Team ||--o{ RecordShare : receives
  Lead ||--o{ RecordShare : shared_as
  Contact ||--o{ RecordShare : shared_as
  Deal ||--o{ RecordShare : shared_as
  Tenant ||--o{ Product : owns
  Product ||--o{ DealLineItem : prices
  Deal ||--o{ DealLineItem : contains
  Deal ||--o{ DealApprovalRequest : requires
  User ||--o{ DealApprovalRequest : requests
  Tenant ||--o{ RecordMerge : records
  Tenant ||--o{ DomainEvent : emits
  DomainEvent ||--o{ WebhookDelivery : schedules
  Tenant ||--o{ WebhookSubscription : owns
  WebhookSubscription ||--o{ WebhookDelivery : receives
  Tenant ||--o{ AuditLog : records
```

Entities:

- `Tenant`: schema model in `prisma/schema.prisma`, auth/service ownership through `src/lib/auth/session.ts`.
- `User`: schema model in `prisma/schema.prisma`, membership checks in `src/repositories/membershipRepository.ts`.
- `TenantMembership`: schema model in `prisma/schema.prisma`, assignment validation in `src/services/ownershipService.ts`.
- `AuthSession`: schema model in `prisma/schema.prisma`, session resolution in `src/lib/auth/session.ts`.
- `Team`, `TeamMembership`, and `Territory`: schema models in `prisma/schema.prisma`, hierarchy logic in `src/services/teamService.ts`, data access in `src/repositories/teamRepository.ts`.
- `Lead`: schema model in `prisma/schema.prisma`, business logic in `src/services/leadService.ts`, data access in `src/repositories/leadRepository.ts`.
- `LeadConversion`: schema model in `prisma/schema.prisma`, transaction logic in `src/services/leadConversionService.ts`, data access in `src/repositories/leadConversionRepository.ts`.
- `Contact`: schema model in `prisma/schema.prisma`, business logic in `src/services/contactService.ts`, data access in `src/repositories/contactRepository.ts`.
- `Pipeline` and `PipelineStage`: schema models in `prisma/schema.prisma`, read logic in `src/services/pipelineService.ts`, data access in `src/repositories/pipelineRepository.ts`.
- `Deal`: schema model in `prisma/schema.prisma`, creation and transition logic in `src/services/dealService.ts`, data access in `src/repositories/dealRepository.ts`.
- `Activity`: schema model in `prisma/schema.prisma`, parent access logic in `src/services/activityService.ts`, data access in `src/repositories/activityRepository.ts`.
- `Note`: schema model in `prisma/schema.prisma`, parent access logic in `src/services/noteService.ts`, data access in `src/repositories/noteRepository.ts`.
- `CustomFieldDefinition` and `CustomFieldValue`: schema models in `prisma/schema.prisma`, extension logic in `src/services/customFieldService.ts`, data access in `src/repositories/customFieldRepository.ts`.
- `SavedView`: schema model in `prisma/schema.prisma`, validation and sharing rules in `src/services/savedViewService.ts`, data access in `src/repositories/savedViewRepository.ts`.
- `ExportJob`: schema model in `prisma/schema.prisma`, queue dispatch in `src/services/exportService.ts`, state writes in `src/repositories/exportRepository.ts`.
- `ImportJob` and `ImportJobRow`: schema models in `prisma/schema.prisma`, CSV parsing and queue dispatch in `src/services/importService.ts`, worker logic in `src/lib/jobs/importQueue.ts`.
- `SalesQuota`: schema model in `prisma/schema.prisma`, forecast aggregation in `src/services/forecastService.ts`, data access in `src/repositories/forecastRepository.ts`.
- `RecordShare`: schema model in `prisma/schema.prisma`, sharing logic in `src/services/recordShareService.ts`, data access in `src/repositories/recordShareRepository.ts`.
- `Product`: schema model in `prisma/schema.prisma`, catalog logic in `src/services/productService.ts`, data access in `src/repositories/productRepository.ts`.
- `DealLineItem`: schema model in `prisma/schema.prisma`, pricing logic in `src/services/dealLineItemService.ts`, data access in `src/repositories/dealLineItemRepository.ts`.
- `DealApprovalRequest`: schema model in `prisma/schema.prisma`, workflow logic in `src/services/approvalService.ts`, data access in `src/repositories/approvalRepository.ts`.
- `RecordMerge`: schema model in `prisma/schema.prisma`, merge workflow in `src/services/duplicateService.ts`, child movement in `src/repositories/recordMergeRepository.ts`.
- `DomainEvent`, `WebhookSubscription`, and `WebhookDelivery`: schema models in `prisma/schema.prisma`, outbox writes in `src/services/domainEventService.ts`, subscription logic in `src/services/webhookService.ts`, processing in `src/lib/jobs/outboxWorker.ts` and `src/lib/jobs/webhookDeliveryWorker.ts`.
- `AuditLog`: schema model in `prisma/schema.prisma`, writes through `src/repositories/auditLogRepository.ts`.

The important design choice is that tenant-owned models carry `tenantId` directly. That makes repository scoping explicit in files such as `src/repositories/dealRepository.ts`, `src/repositories/importRepository.ts`, and `src/repositories/forecastRepository.ts`. Core customer records also carry `deletedAt`, and repositories add `notDeletedScope()` from `src/lib/tenant/scope.ts` so soft-deleted rows disappear from normal reads. `RecordShare` extends visibility through `recordAccessScope()` in `src/lib/tenant/scope.ts`, while `DealLineItem` and `DealApprovalRequest` make pricing and approval workflows explicit instead of hiding them inside a generic deal update.
