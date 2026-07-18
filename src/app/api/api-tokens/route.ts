/*
 * What this file does:
 * Exposes tenant-scoped API token issuance and listing.
 * What calls it:
 * Admin settings UI and machine-auth setup clients.
 * What it calls:
 * `withAuth`, API token validation, and `src/services/apiTokenService.ts`.
 * Junior gotcha:
 * Token creation should return the raw secret once, but listing should never return it again.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createApiTokenSchema } from "@/lib/validation/apiTokenSchemas";
import * as apiTokenService from "@/services/apiTokenService";

export async function GET(request: NextRequest) {
  return withAuth(request, "apiToken:manage", async (context) => {
    const tokens = await apiTokenService.listApiTokens(context);
    return ok(tokens);
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "apiToken:manage", async (context) => {
    const input = createApiTokenSchema.parse(await readJson(request));
    const token = await apiTokenService.createTenantApiToken(context, input);
    return created(token);
  });
}
