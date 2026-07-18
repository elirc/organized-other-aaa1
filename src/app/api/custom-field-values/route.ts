/*
 * What this file does:
 * Exposes custom field value upsert endpoint.
 * What calls it:
 * Future CRM record detail UI and REST clients.
 * What it calls:
 * `withAuth`, custom-field value schema, and `src/services/customFieldService.ts`.
 * Junior gotcha:
 * Custom field values need parent entity access checks before writes.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { upsertCustomFieldValueSchema } from "@/lib/validation/customFieldSchemas";
import { upsertCustomFieldValue } from "@/services/customFieldService";

export async function PUT(request: NextRequest) {
  return withAuth(request, "customField:manage", async (context) => {
    const input = upsertCustomFieldValueSchema.parse(await readJson(request));
    const value = await upsertCustomFieldValue(context, input);

    // ⚠️ SENIOR NOTE: Service validation uses the persisted field type and options before upsert.
    return ok(value);
  });
}
