/*
 * What this file does:
 * Wraps route handlers with session resolution, permission checks, structured logging, and request metrics.
 * What calls it:
 * Every protected API route handler under `src/app/api`.
 * What it calls:
 * `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, observability helpers, and route error handling.
 * Junior gotcha:
 * Checking auth in the UI is not authorization; API handlers must reject unauthorized requests directly.
 */

import type { NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { assertPermission, type Permission } from "@/lib/auth/permissions";
import { handleRouteError } from "@/lib/http/responses";
import { logError, logInfo } from "@/lib/observability/logger";
import { incrementCounter, recordDuration } from "@/lib/observability/metrics";
import type { AuthContext } from "@/types/auth";

export async function withAuth(
  request: NextRequest,
  permission: Permission,
  handler: (context: AuthContext) => Promise<Response>,
  resolveSession: (request: NextRequest) => Promise<AuthContext> = getSessionContext
) {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const startedAt = Date.now();
  const path = resolveRequestPath(request);

  try {
    const context = await resolveSession(request);
    assertPermission(context, permission);

    // ⚠️ SENIOR NOTE: Permission checks happen before body parsing. That avoids doing expensive validation work
    // for callers who should not reach the operation at all.
    const response = await handler(context);
    response.headers.set("x-request-id", requestId);

    const durationMs = Date.now() - startedAt;
    incrementCounter("http.requests.total", {
      method: request.method,
      path,
      status: response.status
    });
    recordDuration("http.requests.duration", durationMs, {
      method: request.method,
      path
    });
    logInfo("http.request.completed", {
      requestId,
      method: request.method,
      path,
      permission,
      tenantId: context.tenantId,
      userId: context.userId,
      status: response.status,
      durationMs
    });

    return response;
  } catch (error) {
    const response = handleRouteError(error);
    response.headers.set("x-request-id", requestId);

    const durationMs = Date.now() - startedAt;
    incrementCounter("http.requests.total", {
      method: request.method,
      path,
      status: response.status
    });
    incrementCounter("http.requests.errors", {
      method: request.method,
      path,
      status: response.status
    });
    recordDuration("http.requests.duration", durationMs, {
      method: request.method,
      path
    });
    logError("http.request.failed", error, {
      requestId,
      method: request.method,
      path,
      permission,
      status: response.status,
      durationMs
    });

    return response;
  }
}

function resolveRequestPath(request: NextRequest) {
  const nextUrl = (request as unknown as { nextUrl?: { pathname?: string } }).nextUrl;
  if (nextUrl?.pathname) {
    return nextUrl.pathname;
  }

  return new URL(request.url).pathname;
}
