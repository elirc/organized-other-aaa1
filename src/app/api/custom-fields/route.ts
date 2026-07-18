/*
 * What this file does:
 * Exposes custom field definition list/create endpoints.
 * What calls it:
 * Future admin configuration UI and REST clients.
 * What it calls:
 * `withAuth`, custom-field schemas, and `src/services/customFieldService.ts`.
 * Junior gotcha:
 * Custom fields are schema-like configuration and need admin-style permission checks.
 */

import { EntityType } from "@prisma/client";
import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import {
  createCustomFieldDefinitionSchema,
  customFieldListQuerySchema
} from "@/lib/validation/customFieldSchemas";
import * as customFieldService from "@/services/customFieldService";

export async function GET(request: NextRequest) {
  return withAuth(request, "customField:manage", async (context) => {
    const query = customFieldListQuerySchema.parse({
      entityType: request.nextUrl.searchParams.get("entityType") ?? EntityType.LEAD
    });
    const definitions = await customFieldService.listCustomFieldDefinitions(context, query.entityType);

    // ⚠️ SENIOR NOTE: Definitions are tenant-scoped in the repository, not filtered in the browser.
    return ok(definitions);
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "customField:manage", async (context) => {
    const input = createCustomFieldDefinitionSchema.parse(await readJson(request));
    const definition = await customFieldService.createCustomFieldDefinition(context, input);
    return created(definition);
  });
}
