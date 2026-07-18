/*
 * What this file does:
 * Persists lead conversion records with tenant-scoped lookup.
 * What calls it:
 * `src/services/leadConversionService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Checking only `Lead.status` is not enough; the conversion record prevents duplicate contact/deal creation.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type LeadConversionDb = Pick<typeof prisma, "leadConversion">;

export async function findConversionForLead(context: AuthContext, leadId: string, db: LeadConversionDb = prisma) {
  return db.leadConversion.findFirst({
    where: {
      leadId,
      // Tenant scoping decision: lead conversion rows are tenant-owned workflow history.
      ...tenantScope(context)
    }
  });
}

export async function createLeadConversion(
  context: AuthContext,
  input: Omit<Prisma.LeadConversionUncheckedCreateInput, "tenantId" | "convertedById">,
  db: LeadConversionDb = prisma
) {
  return db.leadConversion.create({
    data: {
      ...input,
      // Tenant scoping decision: conversion tenant and actor come from AuthContext, not request JSON.
      tenantId: context.tenantId,
      convertedById: context.userId
    }
  });
}

// ⚠️ SENIOR NOTE: `@@unique([tenantId, leadId])` in Prisma protects this repository from double-submit races.
