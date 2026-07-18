/*
 * What this file does:
 * Owns tenant-scoped database access for leads.
 * What calls it:
 * `src/services/leadService.ts`, `src/services/contactService.ts`, and tests.
 * What it calls:
 * Prisma Client, filter compiler helpers, and tenant scope helpers.
 * Junior gotcha:
 * Adding filters without preserving `tenantId` and owner visibility can leak another tenant's leads.
 */

import { LeadStatus, Prisma, RecordShareAccess } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { combineWhere, compileFilterGroup, compileSearch } from "@/lib/filtering/filterCompiler";
import { notDeletedScope, ownerVisibilityScope, recordAccessScope, tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";
import type { ListQueryInput } from "@/types/domain";

type LeadDb = Pick<typeof prisma, "lead">;

export async function listLeads(context: AuthContext, query: ListQueryInput, db: LeadDb = prisma) {
  const where = combineWhere(
    // Tenant scoping decision: every lead list starts with tenantId so saved filters cannot cross orgs.
    tenantScope(context),
    notDeletedScope(),
    recordAccessScope(context),
    compileSearch("LEAD", query.search),
    compileFilterGroup(query.filters)
  ) as Prisma.LeadWhereInput;

  const [items, total] = await Promise.all([
    db.lead.findMany({
      where,
      orderBy: { [query.sort?.field ?? "createdAt"]: query.sort?.direction ?? "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        owner: { select: { id: true, name: true, email: true } }
      }
    }),
    db.lead.count({ where })
  ]);

  // ⚠️ SENIOR NOTE: Count uses the exact same where object as findMany. If these diverge, pagination can
  // reveal that hidden records exist even when the user cannot read them.
  return { items, total, page: query.page, pageSize: query.pageSize };
}

export async function createLead(
  context: AuthContext,
  input: Omit<Prisma.LeadUncheckedCreateInput, "tenantId">,
  db: LeadDb = prisma
) {
  return db.lead.create({
    data: {
      ...input,
      // Tenant scoping decision: tenantId is injected from AuthContext, never trusted from the request body.
      tenantId: context.tenantId,
      ownerId: input.ownerId ?? context.userId
    }
  });
}

export async function findLeadById(context: AuthContext, leadId: string, db: LeadDb = prisma) {
  return db.lead.findFirst({
    where: {
      id: leadId,
      // Tenant scoping decision: direct ID lookup still requires tenantId because IDs are globally guessable.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context)
    }
  });
}

export async function findLeadForWrite(context: AuthContext, leadId: string, db: LeadDb = prisma) {
  return db.lead.findFirst({
    where: {
      id: leadId,
      // Tenant scoping decision: write access includes owner/team visibility plus explicit WRITE shares.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context, RecordShareAccess.WRITE)
    }
  });
}

export async function findLeadInTenant(context: AuthContext, leadId: string, db: LeadDb = prisma) {
  return db.lead.findFirst({
    where: {
      id: leadId,
      // Tenant scoping decision: parent validation checks tenant ownership even when owner visibility is not used.
      ...tenantScope(context),
      ...notDeletedScope()
    }
  });
}

export async function updateLead(
  context: AuthContext,
  leadId: string,
  data: Prisma.LeadUncheckedUpdateInput,
  db: LeadDb = prisma
) {
  return db.lead.updateMany({
    where: {
      id: leadId,
      // Tenant scoping decision: updateMany lets us include tenantId in the write guard.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context, RecordShareAccess.WRITE)
    },
    data
  });
}

export async function softDeleteLead(context: AuthContext, leadId: string, db: LeadDb = prisma) {
  return db.lead.updateMany({
    where: {
      id: leadId,
      // Tenant scoping decision: soft deletes are writes, so tenant and visibility both guard the update.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...ownerVisibilityScope(context)
    },
    data: {
      deletedAt: new Date(),
      deletedById: context.userId
    }
  });
}

export async function markLeadConverted(context: AuthContext, leadId: string, db: LeadDb = prisma) {
  return db.lead.updateMany({
    where: {
      id: leadId,
      // Tenant scoping decision: conversion is a lead write and must not cross tenant or owner visibility.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context, RecordShareAccess.WRITE)
    },
    data: { status: LeadStatus.CONVERTED }
  });
}
