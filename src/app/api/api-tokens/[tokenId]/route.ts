/*
 * What this file does:
 * Exposes API token revocation.
 * What calls it:
 * Admin settings UI and token rotation workflows.
 * What it calls:
 * `withAuth` and `src/services/apiTokenService.ts`.
 * Junior gotcha:
 * Revocation should be durable server-side state, not a client-side "please stop using this" convention.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { revokeTenantApiToken } from "@/services/apiTokenService";

type RouteParams = { params: Promise<{ tokenId: string }> };

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const { tokenId } = await params;

  return withAuth(request, "apiToken:manage", async (context) => {
    const result = await revokeTenantApiToken(context, tokenId);
    return ok(result);
  });
}
