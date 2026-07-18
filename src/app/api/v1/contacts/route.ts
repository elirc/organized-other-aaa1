/*
 * What this file does:
 * Exposes versioned contact reads for external API clients.
 * What calls it:
 * API token clients and future public API docs.
 * What it calls:
 * `withAuth`, contact parsing, and contact serializers.
 * Junior gotcha:
 * External API versioning should happen at the route boundary, not by cloning service logic.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { serializeContactListResult } from "@/lib/serializers/contactSerializer";
import { parseContactListQuery } from "@/lib/validation/contactSchemas";
import * as contactService from "@/services/contactService";

export async function GET(request: NextRequest) {
  return withAuth(request, "contact:read", async (context) => {
    const query = parseContactListQuery(request.nextUrl.searchParams);
    const result = await contactService.listContacts(context, query);
    return ok(serializeContactListResult(context, result as never));
  });
}
