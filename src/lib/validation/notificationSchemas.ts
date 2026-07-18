/*
 * What this file does:
 * Validates notification list queries.
 * What calls it:
 * Notification API routes.
 * What it calls:
 * Zod.
 * Junior gotcha:
 * Even personal list endpoints should validate pagination and filter inputs.
 */

import { z } from "zod";

export const notificationListQuerySchema = z.object({
  unreadOnly: z.coerce.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional()
});
