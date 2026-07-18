/*
 * What this file does:
 * Owns custom field definition and value business rules.
 * What calls it:
 * Custom field API routes and services that enrich CRM records.
 * What it calls:
 * Custom field repository, custom field schemas, and entity access service.
 * Junior gotcha:
 * Writing custom field values without checking the target entity tenant creates a quiet data leak.
 */

import { CustomFieldType, Prisma } from "@prisma/client";
import { badRequest, notFound } from "@/lib/http/errors";
import {
  createCustomFieldDefinitionSchema,
  upsertCustomFieldValueSchema
} from "@/lib/validation/customFieldSchemas";
import * as customFieldRepository from "@/repositories/customFieldRepository";
import { assertEntityAccess } from "@/services/entityAccessService";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateCustomFieldDefinitionInput = z.infer<typeof createCustomFieldDefinitionSchema>;
export type UpsertCustomFieldValueInput = z.infer<typeof upsertCustomFieldValueSchema>;

export async function listCustomFieldDefinitions(
  context: AuthContext,
  entityType: Parameters<typeof customFieldRepository.listCustomFieldDefinitions>[1]
) {
  return customFieldRepository.listCustomFieldDefinitions(context, entityType);
}

export async function createCustomFieldDefinition(context: AuthContext, input: CreateCustomFieldDefinitionInput) {
  return customFieldRepository.createCustomFieldDefinition(context, {
    entityType: input.entityType,
    key: input.key,
    label: input.label,
    type: input.type,
    options: input.options as Prisma.InputJsonValue | undefined,
    isRequired: input.isRequired
  });
}

export async function upsertCustomFieldValue(context: AuthContext, input: UpsertCustomFieldValueInput) {
  const definition = await customFieldRepository.findCustomFieldDefinition(context, input.definitionId);
  if (!definition) {
    throw notFound("Custom field definition not found");
  }

  if (definition.entityType !== input.entityType) {
    throw badRequest("Custom field definition does not match entity type");
  }

  await assertEntityAccess(context, input.entityType, input.entityId);
  const value = validateValueForDefinition(definition.type, definition.options, input.value);

  // ⚠️ SENIOR NOTE: The definition and entity are checked before upsert because the database cannot enforce
  // a foreign key from one polymorphic value table to three different entity tables.
  return customFieldRepository.upsertCustomFieldValue(context, {
    definitionId: input.definitionId,
    entityType: input.entityType,
    entityId: input.entityId,
    value
  });
}

function validateValueForDefinition(type: CustomFieldType, options: Prisma.JsonValue, value: unknown) {
  if (type === CustomFieldType.TEXT) {
    if (typeof value !== "string") {
      throw badRequest("Custom field value must be text");
    }
    return value;
  }

  if (type === CustomFieldType.NUMBER) {
    const parsed = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(parsed)) {
      throw badRequest("Custom field value must be a number");
    }
    return parsed;
  }

  if (type === CustomFieldType.BOOLEAN) {
    if (typeof value !== "boolean") {
      throw badRequest("Custom field value must be boolean");
    }
    return value;
  }

  if (type === CustomFieldType.DATE) {
    const parsed = new Date(String(value));
    if (Number.isNaN(parsed.getTime())) {
      throw badRequest("Custom field value must be a valid date");
    }
    return parsed.toISOString();
  }

  const optionValues = Array.isArray(options) ? options.map(String) : [];
  if (typeof value !== "string" || !optionValues.includes(value)) {
    throw badRequest("Custom field value must be one of the configured options");
  }

  // ⚠️ SENIOR NOTE: Select validation uses persisted options, not caller-provided options, to prevent clients
  // from inventing values that reports and filters do not understand.
  return value;
}
