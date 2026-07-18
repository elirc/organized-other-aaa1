/*
 * What this file does:
 * Exposes saved filter/view list and create endpoints.
 * What calls it:
 * Lead/deal list UI and external REST clients.
 * What it calls:
 * `withAuth`, saved-view Zod schema, and `src/services/savedViewService.ts`.
 * Junior gotcha:
 * Saved filters need full validation when saved, not only when used later.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createSavedViewSchema } from "@/lib/validation/savedViewSchemas";
import * as savedViewService from "@/services/savedViewService";

export async function GET(request: NextRequest) {
  return withAuth(request, "savedView:manage", async (context) => {
    const views = await savedViewService.listSavedViews(context);
    return ok(views);
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "savedView:manage", async (context) => {
    const input = createSavedViewSchema.parse(await readJson(request));
    const view = await savedViewService.createSavedView(context, input);

    // ⚠️ SENIOR NOTE: Shared view restrictions live in the service so imports/admin tools reuse them.
    return created(view);
  });
}
