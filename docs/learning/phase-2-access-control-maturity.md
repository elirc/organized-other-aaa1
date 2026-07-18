# Phase 2 - Access Control Maturity

This phase turns the CRM from "routes with roles" into a system with multiple auth surfaces and response-shaping rules. The core idea is that authorization is no longer just "can this user hit this endpoint?" It is also "what exact fields can they see?" and "how do machine clients authenticate without bypassing tenant or role boundaries?"

## What changed

1. Session auth grew a second credential type in [src/lib/auth/session.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/session.ts). `getSessionContext()` still resolves browser sessions, but now it also branches to `resolveApiTokenContext()` when `x-api-key` is present.
2. Permission checks became two-dimensional in [src/lib/auth/permissions.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/permissions.ts). `assertPermission()` first checks the caller's org role, then narrows again if `AuthContext.authMode === "api_token"`.
3. Field-level security moved to dedicated backend policy code in [src/lib/auth/fieldAccess.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/fieldAccess.ts), and routes now serialize through [src/lib/serializers/leadSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/leadSerializer.ts), [contactSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/contactSerializer.ts), and [dealSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/dealSerializer.ts).
4. Record sharing became revocable in [src/services/recordShareService.ts](C:/Users/Owner/Desktop/aaa1/src/services/recordShareService.ts) via `revokeRecordShare()`, with storage in [src/repositories/recordShareRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/recordShareRepository.ts).
5. A versioned external read surface now exists under [src/app/api/v1](C:/Users/Owner/Desktop/aaa1/src/app/api/v1).

## Read this flow first

Request: machine client lists deals through an API token
1. [src/app/api/v1/deals/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/v1/deals/route.ts) - calls `withAuth(request, "deal:read", ...)`.
2. [src/lib/middleware/withAuth.ts](C:/Users/Owner/Desktop/aaa1/src/lib/middleware/withAuth.ts) - wraps auth, permission checks, logging, metrics, and response headers.
3. [src/lib/auth/session.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/session.ts) - `getSessionContext()` sees `x-api-key` and calls `resolveApiTokenContext()`.
4. [src/repositories/apiTokenRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/apiTokenRepository.ts) - `findApiTokenByHash()` and `touchApiTokenLastUsed()` resolve the durable token row.
5. [src/lib/auth/permissions.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/permissions.ts) - `assertPermission()` checks both org-role capability and token scopes.
6. [src/services/dealService.ts](C:/Users/Owner/Desktop/aaa1/src/services/dealService.ts) - `listDeals()` delegates to the repository without embedding auth logic here.
7. [src/repositories/dealRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/dealRepository.ts) - `listDeals()` applies tenant scope, soft-delete scope, and record visibility scope.
8. [src/lib/serializers/dealSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/dealSerializer.ts) - `serializeDealListResult()` masks fields the caller should not see.

## Why stronger engineers care about this phase

### 1. Session and token auth now share one `AuthContext`
Look at [src/types/auth.ts](C:/Users/Owner/Desktop/aaa1/src/types/auth.ts). The important move is not just adding `authMode`; it is keeping the rest of the system on the same downstream contract. Services and repositories still receive `tenantId`, `userId`, `orgRole`, and visibility lists regardless of how the caller authenticated.

What a junior might do wrong:
- invent a separate `ApiTokenContext` type and fork all service signatures
- trust token-supplied role or tenant headers instead of durable DB state

What a mid-level engineer should notice:
- `resolveApiTokenContext()` in [src/lib/auth/session.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/session.ts) derives visibility from `issuedRole`, not from the HTTP request

What a senior engineer worries about:
- stale or over-broad machine credentials becoming a second hidden authorization system

### 2. Token scopes narrow role power instead of replacing it
Read `assertPermission()` in [src/lib/auth/permissions.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/permissions.ts). The key design choice is:
- role permissions establish the upper bound
- token scopes can only subtract

That is the safer direction. If token scopes could exceed creator role permissions, you would have to audit two unrelated privilege systems every time something breaks.

### 3. Field-level security is enforced at the serializer boundary
Look at:
- [src/lib/auth/fieldAccess.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/fieldAccess.ts)
- [src/lib/serializers/leadSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/leadSerializer.ts)
- [src/lib/serializers/dealSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/dealSerializer.ts)

This is the exact kind of thing juniors often miss. Hiding a field in React is not access control. The serializer is the right place because every client path goes through it: UI, API tokens, scripts, and future integrations.

### 4. Revocation is a first-class share lifecycle
Check `revokeRecordShare()` in [src/services/recordShareService.ts](C:/Users/Owner/Desktop/aaa1/src/services/recordShareService.ts). The service does not revoke blindly. It first loads the share, re-derives the target entity, and re-checks write access through [src/services/entityAccessService.ts](C:/Users/Owner/Desktop/aaa1/src/services/entityAccessService.ts).

That is a very real pattern: lifecycle actions on child objects should often re-validate the parent capability instead of trusting the child ID alone.

## Files that matter most in this phase

### [src/lib/auth/session.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/session.ts)
Why read it:
- It is where browser auth and machine auth collapse into one request context.

Trace from here:
- called by [src/lib/middleware/withAuth.ts](C:/Users/Owner/Desktop/aaa1/src/lib/middleware/withAuth.ts)
- calls [src/repositories/apiTokenRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/apiTokenRepository.ts)

Junior miss:
- forgetting that visibility must be recomputed for token auth too

### [src/lib/auth/permissions.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/permissions.ts)
Why read it:
- This is the single most reviewable place to understand capability boundaries.

Junior miss:
- adding a permission to one route and forgetting to update the central map

### [src/lib/serializers/dealSerializer.ts](C:/Users/Owner/Desktop/aaa1/src/lib/serializers/dealSerializer.ts)
Why read it:
- It shows nested field masking, not just top-level masking.

Senior concern:
- nested objects are where field-level leaks usually reappear after an otherwise-correct rollout

### [src/services/apiTokenService.ts](C:/Users/Owner/Desktop/aaa1/src/services/apiTokenService.ts)
Why read it:
- `createTenantApiToken()` shows issuance-time validation, secure secret handling, and audit logging in one place.

Junior miss:
- returning or storing the raw token after creation

## Review checklist for this phase

1. In [src/lib/auth/session.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/session.ts), verify that token auth still depends on `x-tenant-id` and durable token metadata.
2. In [src/lib/auth/permissions.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/permissions.ts), verify token scopes only narrow access.
3. In the serializers under [src/lib/serializers](C:/Users/Owner/Desktop/aaa1/src/lib/serializers), verify every sensitive field is masked on the server.
4. In [src/services/recordShareService.ts](C:/Users/Owner/Desktop/aaa1/src/services/recordShareService.ts), verify revocation re-checks write access instead of trusting the share row alone.

## Good next trace after this doc

Read the flow from:
1. [src/app/api/api-tokens/route.ts](C:/Users/Owner/Desktop/aaa1/src/app/api/api-tokens/route.ts)
2. [src/services/apiTokenService.ts](C:/Users/Owner/Desktop/aaa1/src/services/apiTokenService.ts)
3. [src/repositories/apiTokenRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/apiTokenRepository.ts)
4. back to [src/lib/auth/session.ts](C:/Users/Owner/Desktop/aaa1/src/lib/auth/session.ts)

That round trip teaches a very senior habit: design both issuance-time safety and request-time safety, not just one.
