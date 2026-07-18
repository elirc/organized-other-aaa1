/*
 * What this file does:
 * Exposes contact list and create endpoints.
 * What calls it:
 * REST clients and future contact UI hooks.
 * What it calls:
 * `withAuth`, contact Zod schemas, and `src/services/contactService.ts`.
 * Junior gotcha:
 * The route should not trust `leadId`; the contact service verifies that parent link.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { serializeContact, serializeContactListResult } from "@/lib/serializers/contactSerializer";
import { createContactSchema, parseContactListQuery } from "@/lib/validation/contactSchemas";
import * as contactService from "@/services/contactService";

export async function GET(request: NextRequest) {
  return withAuth(request, "contact:read", async (context) => {
    const query = parseContactListQuery(request.nextUrl.searchParams);
    const result = await contactService.listContacts(context, query);
    return ok(serializeContactListResult(context, result as never));
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "contact:create", async (context) => {
    const input = createContactSchema.parse(await readJson(request));
    const contact = await contactService.createContact(context, input);

    // ⚠️ SENIOR NOTE: Lead conversion rules live in the service so API, background imports, and future UI
    // paths all share the same behavior.
    return created(serializeContact(context, contact as never));
  });
}
