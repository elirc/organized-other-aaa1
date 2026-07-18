/*
 * What this file does:
 * Owns retention-hold management and conservative purge planning/execution for soft-deleted CRM data.
 * What calls it:
 * Retention API routes and future scheduled retention workers.
 * What it calls:
 * Retention repository, audit repository, and observability helpers.
 * Junior gotcha:
 * “Delete old soft-deleted rows” sounds simple until legal holds and polymorphic child records show up.
 */

import { EntityType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import {
  createRetentionHold,
  listActiveRetentionHolds,
  listPurgeableContacts,
  listPurgeableDeals,
  listPurgeableLeads,
  listRetentionHolds,
  purgeContacts,
  purgeDeals,
  purgeEntityArtifacts,
  purgeLeads
} from "@/repositories/retentionRepository";
import { logInfo } from "@/lib/observability/logger";
import type { AuthContext } from "@/types/auth";

export async function listTenantRetentionHolds(context: AuthContext) {
  return listRetentionHolds(context);
}

export async function createTenantRetentionHold(
  context: AuthContext,
  input: { entityType: EntityType; entityId: string; reason: string; expiresAt?: Date }
) {
  const hold = await createRetentionHold(context, input);
  await writeAuditLog(context, {
    action: "retention_hold.upserted",
    entityType: input.entityType,
    entityId: input.entityId,
    metadata: { retentionHoldId: hold.id, reason: hold.reason, expiresAt: hold.expiresAt?.toISOString() }
  });
  return hold;
}

export async function runRetentionPurge(
  context: AuthContext,
  input: { olderThanDays: number; limitPerEntity: number; dryRun?: boolean }
) {
  const cutoff = new Date(Date.now() - input.olderThanDays * 24 * 60 * 60 * 1000);
  const [heldDealIds, heldContactIds, heldLeadIds] = await Promise.all([
    listActiveRetentionHolds(context.tenantId, EntityType.DEAL),
    listActiveRetentionHolds(context.tenantId, EntityType.CONTACT),
    listActiveRetentionHolds(context.tenantId, EntityType.LEAD)
  ]);

  const [purgeableDeals, purgeableContacts, purgeableLeads] = await Promise.all([
    listPurgeableDeals(
      context.tenantId,
      cutoff,
      heldDealIds.map((hold: { entityId: string }) => hold.entityId),
      input.limitPerEntity
    ),
    listPurgeableContacts(
      context.tenantId,
      cutoff,
      heldContactIds.map((hold: { entityId: string }) => hold.entityId),
      input.limitPerEntity
    ),
    listPurgeableLeads(
      context.tenantId,
      cutoff,
      heldLeadIds.map((hold: { entityId: string }) => hold.entityId),
      input.limitPerEntity
    )
  ]);

  const plan = {
    cutoff: cutoff.toISOString(),
    dryRun: input.dryRun ?? true,
    deals: purgeableDeals.map((item: { id: string }) => item.id),
    contacts: purgeableContacts.map((item: { id: string }) => item.id),
    leads: purgeableLeads.map((item: { id: string }) => item.id)
  };

  if (input.dryRun ?? true) {
    return plan;
  }

  const result = await prisma.$transaction(async (tx) => {
    await purgeEntityArtifacts(context.tenantId, EntityType.DEAL, plan.deals, tx);
    await purgeEntityArtifacts(context.tenantId, EntityType.CONTACT, plan.contacts, tx);
    await purgeEntityArtifacts(context.tenantId, EntityType.LEAD, plan.leads, tx);

    const deletedDeals = await purgeDeals(context.tenantId, plan.deals, tx);
    const deletedContacts = await purgeContacts(context.tenantId, plan.contacts, tx);
    const deletedLeads = await purgeLeads(context.tenantId, plan.leads, tx);

    return {
      cutoff: plan.cutoff,
      dryRun: false,
      deletedDeals,
      deletedContacts,
      deletedLeads
    };
  });

  await writeAuditLog(context, {
    action: "retention.purge_run",
    metadata: result
  });
  logInfo("retention.purge.completed", {
    tenantId: context.tenantId,
    userId: context.userId,
    ...result
  });

  // ⚠️ SENIOR NOTE: Purge planning happens before the transaction, but deletion stays conservative and scoped.
  // Real systems often persist a purge job record here for approval and replay.
  return result;
}
