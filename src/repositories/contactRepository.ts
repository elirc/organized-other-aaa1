/*
 * What this file does:
 * Owns tenant-scoped database access for contacts.
 * What calls it:
 * `src/services/contactService.ts`, `src/services/dealService.ts`, and activity/note services.
 * What it calls:
 * Prisma Client, tenant scope helpers, and filter compiler helpers.
 * Junior gotcha:
 * Verifying a contact by ID without tenantId makes deal creation vulnerable to cross-tenant linking.
 */

import { Prisma, RecordShareAccess } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { combineWhere, compileFilterGroup, compileSearch } from "@/lib/filtering/filterCompiler";
import { notDeletedScope, ownerVisibilityScope, recordAccessScope, tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";
import type { ListQueryInput } from "@/types/domain";

type ContactDb = Pick<typeof prisma, "contact">;

export async function listContacts(context: AuthContext, query: ListQueryInput, db: ContactDb = prisma) {
  const where = combineWhere(
    // Tenant scoping decision: contacts are customer data and must never be listed outside the active tenant.
    tenantScope(context),
    notDeletedScope(),
    recordAccessScope(context),
    compileSearch("CONTACT", query.search),
    compileFilterGroup(query.filters)
  ) as Prisma.ContactWhereInput;

  const [items, total] = await Promise.all([
    db.contact.findMany({
      where,
      orderBy: { [query.sort?.field ?? "createdAt"]: query.sort?.direction ?? "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        owner: { select: { id: true, name: true, email: true } },
        lead: { select: { id: true, firstName: true, lastName: true, companyName: true } }
      }
    }),
    db.contact.count({ where })
  ]);

  // ⚠️ SENIOR NOTE: Search fields are limited in `filterCompiler.ts`; adding company-wide full text search
  // should be a separate indexed design, not a bigger OR clause here.
  return { items, total, page: query.page, pageSize: query.pageSize };
}

export async function createContact(
  context: AuthContext,
  input: Omit<Prisma.ContactUncheckedCreateInput, "tenantId">,
  db: ContactDb = prisma
) {
  return db.contact.create({
    data: {
      ...input,
      // Tenant scoping decision: tenantId is derived from AuthContext so clients cannot create contacts elsewhere.
      tenantId: context.tenantId,
      ownerId: input.ownerId ?? context.userId
    }
  });
}

export async function findContactInTenant(context: AuthContext, contactId: string, db: ContactDb = prisma) {
  return db.contact.findFirst({
    where: {
      id: contactId,
      // Tenant scoping decision: child resources such as deals verify contact ownership by tenant.
      ...tenantScope(context),
      ...notDeletedScope()
    }
  });
}

export async function findContactForAccess(context: AuthContext, contactId: string, db: ContactDb = prisma) {
  return db.contact.findFirst({
    where: {
      id: contactId,
      // Tenant scoping decision: direct contact access includes both tenant and owner visibility.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context)
    }
  });
}

export async function findContactForWrite(context: AuthContext, contactId: string, db: ContactDb = prisma) {
  return db.contact.findFirst({
    where: {
      id: contactId,
      // Tenant scoping decision: write access includes owner/team visibility plus explicit WRITE shares.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context, RecordShareAccess.WRITE)
    }
  });
}

export async function softDeleteContact(context: AuthContext, contactId: string, db: ContactDb = prisma) {
  return db.contact.updateMany({
    where: {
      id: contactId,
      // Tenant scoping decision: soft delete writes must be tenant and owner scoped.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...ownerVisibilityScope(context)
    },
    data: { deletedAt: new Date(), deletedById: context.userId }
  });
}
