/*
 * What this file does:
 * Exposes note creation for leads, contacts, and deals.
 * What calls it:
 * Future timeline UI and REST clients.
 * What it calls:
 * `withAuth`, note Zod schema, and `src/services/noteService.ts`.
 * Junior gotcha:
 * Notes are not harmless free text; they must respect the parent record's access rules.
 */

import type { NextRequest } from "next/server";
import { created } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createNoteSchema } from "@/lib/validation/noteSchemas";
import { createNote } from "@/services/noteService";

export async function POST(request: NextRequest) {
  return withAuth(request, "note:manage", async (context) => {
    const input = createNoteSchema.parse(await readJson(request));
    const note = await createNote(context, input);

    // ⚠️ SENIOR NOTE: Parent access is checked before the body is written, preventing hidden data injection.
    return created(note);
  });
}
