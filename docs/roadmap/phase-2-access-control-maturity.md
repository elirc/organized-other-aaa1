# Phase 2 - Access Control Maturity

## Goal
Evolve the current role-based permissions into the kind of access model enterprise SaaS products actually need: field-level visibility, durable machine auth, and more explicit sharing semantics.

## Why This Phase Follows Phase 1
This repo already has strong route-level auth in `src/lib/middleware/withAuth.ts`, `src/lib/auth/session.ts`, and `src/lib/auth/permissions.ts`. The next maturity step is not "more roles"; it is making access decisions more granular and easier to audit.

## Existing Anchors
- `src/lib/auth/permissions.ts` centralizes role capabilities.
- `src/services/entityAccessService.ts` and `src/lib/tenant/scope.ts` already separate route permission from record visibility.
- `src/services/recordShareService.ts` and `src/repositories/recordShareRepository.ts` already model explicit record access grants.
- `src/app/api/**/route.ts` already uses `withAuth()`, which is the right place to keep external auth wiring.

## Phase Outcomes
- sensitive fields have explicit visibility rules
- record shares can expire or be revoked cleanly
- external integrations can use API tokens instead of user sessions
- public API routes have a versioned boundary
- permission tests cover not just action access but response shape

## Major Decision: Where Field-Level Security Lives
Why it matters: field-level security is easy to fake in the UI and hard to implement well.

Options:
1. Hide fields only in React components.
   - Pros: fast.
   - Cons: insecure because API callers still receive the data.
2. Scatter field checks inside repositories.
   - Pros: can reduce selected columns early.
   - Cons: hard to reason about when many services reuse the same repository.
3. Add a response-shaping layer that knows the caller context and entity type, while repositories still own tenant-scoped reads.
   - Pros: reviewable separation between "can load record" and "can see field".
   - Cons: requires discipline so routes always serialize through the shaper.

Choice:
Use serializers/field-access helpers above the repository layer and below the route response boundary.

## Planned Files
Likely new files:
- `src/lib/auth/fieldAccess.ts`
- `src/lib/serializers/dealSerializer.ts`
- `src/lib/serializers/contactSerializer.ts`
- `src/lib/serializers/leadSerializer.ts`
- `src/services/apiTokenService.ts`
- `src/repositories/apiTokenRepository.ts`
- `src/app/api/v1/**/route.ts`

Likely touched existing files:
- `src/lib/auth/permissions.ts`
- `src/lib/middleware/withAuth.ts`
- `src/lib/auth/session.ts`
- `src/services/recordShareService.ts`
- `src/repositories/recordShareRepository.ts`

## Planned PR Slices

### Slice 1 - Share Lifecycle Expansion
- Add revoked/expired share support in `src/repositories/recordShareRepository.ts`.
- Update `src/lib/tenant/scope.ts` `recordAccessScope()` to honor only active shares.
- Extend `src/services/recordShareService.ts` with revoke/list lifecycle endpoints.

### Slice 2 - Field-Level Security
- Add field-access policy helpers in `src/lib/auth/fieldAccess.ts`.
- Add serializers that omit or mask restricted fields before returning from routes.
- Apply serializers first to deals and forecasts, where amount-related data is most sensitive.

### Slice 3 - API Tokens
- Add token models to `prisma/schema.prisma`.
- Add service/repository boundaries for creation, rotation, revocation, hashing, and scope checks.
- Extend `withAuth()` so it can authenticate either user sessions or API tokens without hiding which mode was used.

### Slice 4 - Versioned External API Surface
- Add `/api/v1/...` routes that call the same services as internal routes.
- Document external auth and response shape separately from internal UI-oriented routes.

## Testing Plan
- permission matrix expansion in `tests/permission-matrix.test.ts`
- field serialization tests that prove restricted fields are omitted, not merely null in the UI
- revoked/expired share tests
- API token scope tests
- cross-tenant token misuse tests

## Reviewer Checklist
- Can a caller retrieve a restricted field through any alternate route?
- Are token scopes additive or overly broad?
- Do serializers run for all responses, or only selected routes?
- Can an expired share still leak data through a cached query path?

## Senior Risks To Watch
- field access logic drifting between entities
- background jobs using machine auth without scoped access
- token storage accidentally keeping plaintext secrets
- route sprawl between internal and external APIs
