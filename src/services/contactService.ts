/*
 * What this file does:
 * Owns contact business operations and lead-to-contact linking rules.
 * What calls it:
 * `src/app/api/contacts/route.ts` and docs flow traces.
 * What it calls:
 * Contact repository, lead repository, ownership service, search index service, and audit repository.
 * Junior gotcha:
 * A `leadId` in the body must be checked for tenant and visibility before creating a contact.
 */

import { EntityType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { createContactSchema } from "@/lib/validation/contactSchemas";
import { badRequest, notFound } from "@/lib/http/errors";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as contactRepository from "@/repositories/contactRepository";
import { findLeadById } from "@/repositories/leadRepository";
import { resolveAssignableOwner } from "@/services/ownershipService";
import { syncContactSearchDocument } from "@/services/searchIndexService";
import type { AuthContext } from "@/types/auth";
import type { ListQueryInput } from "@/types/domain";
import type { z } from "zod";

export type CreateContactInput = z.infer<typeof createContactSchema>;

export async function listContacts(context: AuthContext, query: ListQueryInput) {
  return contactRepository.listContacts(context, query);
}

export async function createContact(context: AuthContext, input: CreateContactInput) {
  if (input.leadId) {
    const lead = await findLeadById(context, input.leadId);
    if (!lead) {
      throw notFound("Lead not found for contact conversion");
    }

    if (input.email && lead.email && input.email !== lead.email) {
      throw badRequest("Contact email must match the linked lead email when both are present");
    }
  }

  const ownerId = await resolveAssignableOwner(context, input.ownerId);
  return prisma.$transaction(async (tx) => {
    const contact = await contactRepository.createContact(
      context,
      {
        leadId: input.leadId,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: input.phone,
        companyName: input.companyName,
        title: input.title,
        ownerId
      },
      tx
    );

    await writeAuditLog(
      context,
      {
        action: "contact.created",
        entityType: EntityType.CONTACT,
        entityId: contact.id,
        metadata: { ownerId, leadId: input.leadId }
      },
      tx
    );

    await syncContactSearchDocument(context, contact, tx);

    // ⚠️ SENIOR NOTE: The lead existence check above uses visibility filters. A sales rep cannot convert
    // another rep's lead into their own contact.
    return contact;
  });
}
