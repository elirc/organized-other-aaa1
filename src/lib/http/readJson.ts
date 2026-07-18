/*
 * What this file does:
 * Parses request JSON and turns malformed bodies into a typed AppError.
 * What calls it:
 * POST/PATCH API route handlers.
 * What it calls:
 * `src/lib/http/errors.ts`.
 * Junior gotcha:
 * Letting JSON parse errors fall through as 500s makes client mistakes look like server outages.
 */

import type { NextRequest } from "next/server";
import { badRequest } from "@/lib/http/errors";

export async function readJson(request: NextRequest) {
  try {
    return await request.json();
  } catch {
    throw badRequest("Request body must be valid JSON");
  }
}

// ⚠️ SENIOR NOTE: Validation still belongs in Zod schemas. This helper only handles the transport-level
// boundary where bytes become JSON.
