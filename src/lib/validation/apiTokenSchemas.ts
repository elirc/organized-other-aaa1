/*
 * What this file does:
 * Validates API token creation input.
 * What calls it:
 * API token routes and docs.
 * What it calls:
 * Zod and the central runtime permission list.
 * Junior gotcha:
 * Accepting arbitrary scope strings would create a hidden permission system outside the RBAC map.
 */

import { z } from "zod";
import { apiTokenPermissionOptions } from "@/services/apiTokenService";

export const createApiTokenSchema = z.object({
  name: z.string().min(2).max(120),
  scopes: z.array(z.enum(apiTokenPermissionOptions)).min(1),
  expiresAt: z.coerce.date().optional()
});

// ⚠️ SENIOR NOTE: Token scopes are runtime-validated against the same permission names used by `withAuth()`.
