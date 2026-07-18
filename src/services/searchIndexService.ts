/*
 * What this file does:
 * Owns search-document synchronization and safe search result hydration.
 * What calls it:
 * Domain services, duplicate merge flows, and `src/app/api/search/route.ts`.
 * What it calls:
 * Search repository, entity repositories, and serializers.
 * Junior gotcha:
 * A search index is a read model, not a source of truth. Always hydrate from the real entity before returning data.
 */

import { EntityType } from "@prisma/client";
import { serializeContact } from "@/lib/serializers/contactSerializer";
import { serializeDeal } from "@/lib/serializers/dealSerializer";
import { serializeLead } from "@/lib/serializers/leadSerializer";
import { findContactForAccess } from "@/repositories/contactRepository";
import { findDealForAccess } from "@/repositories/dealRepository";
import { findLeadById } from "@/repositories/leadRepository";
import { markSearchDocumentDeleted, searchDocuments, upsertSearchDocument } from "@/repositories/searchRepository";
import type { AuthContext } from "@/types/auth";

type SearchDb = { searchDocument: any };

type LeadSearchSource = {
  id: string;
  ownerId: string;
  firstName: string;
  lastName: string;
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
  source?: string | null;
  status?: string | null;
  estimatedValue?: { toString(): string } | number | null;
  deletedAt?: Date | null;
};

type ContactSearchSource = {
  id: string;
  ownerId: string;
  firstName: string;
  lastName: string;
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
  title?: string | null;
  deletedAt?: Date | null;
};

type DealSearchSource = {
  id: string;
  ownerId: string;
  name: string;
  amount?: { toString(): string } | number | null;
  status?: string | null;
  forecastCategory?: string | null;
  expectedCloseDate?: Date | null;
  deletedAt?: Date | null;
};

export async function syncLeadSearchDocument(context: AuthContext, lead: LeadSearchSource, db?: SearchDb) {
  return upsertSearchDocument(
    context.tenantId,
    {
      entityType: EntityType.LEAD,
      entityId: lead.id,
      ownerId: lead.ownerId,
      title: `${lead.firstName} ${lead.lastName}`.trim(),
      subtitle: lead.companyName ?? undefined,
      body: compactSearchParts([lead.email, lead.phone, lead.source, numericText(lead.estimatedValue)]),
      status: lead.status ?? undefined,
      searchableText: compactSearchParts([
        lead.firstName,
        lead.lastName,
        lead.companyName,
        lead.email,
        lead.phone,
        lead.source,
        lead.status,
        numericText(lead.estimatedValue)
      ]),
      deletedAt: lead.deletedAt ?? undefined
    },
    db
  );
}

export async function syncContactSearchDocument(context: AuthContext, contact: ContactSearchSource, db?: SearchDb) {
  return upsertSearchDocument(
    context.tenantId,
    {
      entityType: EntityType.CONTACT,
      entityId: contact.id,
      ownerId: contact.ownerId,
      title: `${contact.firstName} ${contact.lastName}`.trim(),
      subtitle: contact.companyName ?? contact.title ?? undefined,
      body: compactSearchParts([contact.email, contact.phone, contact.title]),
      searchableText: compactSearchParts([
        contact.firstName,
        contact.lastName,
        contact.companyName,
        contact.email,
        contact.phone,
        contact.title
      ]),
      deletedAt: contact.deletedAt ?? undefined
    },
    db
  );
}

export async function syncDealSearchDocument(context: AuthContext, deal: DealSearchSource, db?: SearchDb) {
  return upsertSearchDocument(
    context.tenantId,
    {
      entityType: EntityType.DEAL,
      entityId: deal.id,
      ownerId: deal.ownerId,
      title: deal.name,
      subtitle: deal.forecastCategory ?? undefined,
      body: compactSearchParts([deal.status, numericText(deal.amount), deal.expectedCloseDate?.toISOString()]),
      status: deal.status ?? undefined,
      searchableText: compactSearchParts([
        deal.name,
        deal.status,
        deal.forecastCategory,
        numericText(deal.amount),
        deal.expectedCloseDate?.toISOString()
      ]),
      deletedAt: deal.deletedAt ?? undefined
    },
    db
  );
}

export async function markEntitySearchDocumentDeleted(
  tenantId: string,
  entityType: EntityType,
  entityId: string,
  db?: SearchDb
) {
  return markSearchDocumentDeleted(tenantId, entityType, entityId, db);
}

export async function searchEntities(
  context: AuthContext,
  input: { query: string; entityType?: EntityType; limit: number }
) {
  const documents = (await searchDocuments(context, input)) as Array<{
    entityType: EntityType;
    entityId: string;
    title: string;
    subtitle?: string | null;
    status?: string | null;
  }>;

  const hydrated = await Promise.all(
    documents.map(async (document: { entityType: EntityType; entityId: string; title: string; subtitle?: string | null; status?: string | null }) => {
      if (document.entityType === EntityType.LEAD) {
        const lead = await findLeadById(context, document.entityId);
        return lead
          ? {
              entityType: document.entityType,
              entityId: document.entityId,
              title: document.title,
              subtitle: document.subtitle,
              status: document.status,
              entity: serializeLead(context, lead as never)
            }
          : null;
      }

      if (document.entityType === EntityType.CONTACT) {
        const contact = await findContactForAccess(context, document.entityId);
        return contact
          ? {
              entityType: document.entityType,
              entityId: document.entityId,
              title: document.title,
              subtitle: document.subtitle,
              status: document.status,
              entity: serializeContact(context, contact as never)
            }
          : null;
      }

      const deal = await findDealForAccess(context, document.entityId);
      return deal
        ? {
            entityType: document.entityType,
            entityId: document.entityId,
            title: document.title,
            subtitle: document.subtitle,
            status: document.status,
            entity: serializeDeal(context, deal as never)
          }
        : null;
    })
  );

  // ⚠️ SENIOR NOTE: Hydration re-checks permissions against the live entity so stale search docs never bypass
  // current record sharing or ownership rules.
  return hydrated.filter(Boolean);
}

function compactSearchParts(values: Array<string | null | undefined>) {
  return values.filter((value): value is string => typeof value === "string" && value.trim().length > 0).join(" ");
}

function numericText(value: { toString(): string } | number | null | undefined) {
  if (value === null || value === undefined) {
    return undefined;
  }

  return typeof value === "number" ? String(value) : value.toString();
}
