/*
 * What this file does:
 * Validates custom field definitions and custom field value writes.
 * What calls it:
 * `src/app/api/custom-fields/route.ts`, `src/app/api/custom-field-values/route.ts`, and custom field services.
 * What it calls:
 * Zod and Prisma enums.
 * Junior gotcha:
 * Custom fields are dynamic, but they still need strict type validation at the API boundary.
 */

import { CustomFieldType, EntityType } from "@prisma/client";
import { z } from "zod";

export const createCustomFieldDefinitionSchema = z.object({
  entityType: z.nativeEnum(EntityType),
  key: z.string().regex(/^[a-z][a-z0-9_]{1,48}$/),
  label: z.string().min(1).max(120),
  type: z.nativeEnum(CustomFieldType),
  options: z.array(z.string().min(1).max(80)).max(50).optional(),
  isRequired: z.boolean().default(false)
}).superRefine((value, ctx) => {
  if (value.type === CustomFieldType.SELECT && (!value.options || value.options.length === 0)) {
    ctx.addIssue({ code: "custom", path: ["options"], message: "Select fields require options" });
  }
});

export const upsertCustomFieldValueSchema = z.object({
  definitionId: z.string(),
  entityType: z.nativeEnum(EntityType),
  entityId: z.string(),
  value: z.unknown()
});

export const customFieldListQuerySchema = z.object({
  entityType: z.nativeEnum(EntityType)
});

// ⚠️ SENIOR NOTE: `value` stays unknown here because validation needs the persisted field definition type,
// which is only available in `src/services/customFieldService.ts`.
