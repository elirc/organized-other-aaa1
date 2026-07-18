/*
 * What this file does:
 * Exposes activity creation for leads, contacts, and deals.
 * What calls it:
 * Future activity composer UI and REST clients.
 * What it calls:
 * `withAuth`, activity Zod schema, and `src/services/activityService.ts`.
 * Junior gotcha:
 * A polymorphic parent ID must be checked in the service before writing the activity.
 */

import type { NextRequest } from "next/server";
import { created } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createActivitySchema } from "@/lib/validation/activitySchemas";
import { createActivity } from "@/services/activityService";

export async function POST(request: NextRequest) {
  return withAuth(request, "activity:manage", async (context) => {
    const input = createActivitySchema.parse(await readJson(request));
    const activity = await createActivity(context, input);

    // ⚠️ SENIOR NOTE: Activity creation has the same assignment risk as records, so it goes through service rules.
    return created(activity);
  });
}
