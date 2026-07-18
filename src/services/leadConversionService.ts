/*
 * What this file does:
 * Owns the lead conversion transaction that creates a contact and optional deal.
 * What calls it:
 * `src/app/api/leads/[leadId]/convert/route.ts`.
 * What it calls:
 * Lead, contact, deal, pipeline, conversion, audit repositories, and the search index service.
 * Junior gotcha:
 * Lead conversion must be one transaction; otherwise a contact can be created while the lead stays unconverted.
 */

import { EntityType, LeadStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { badRequest, conflict, notFound } from "@/lib/http/errors";
import { convertLeadSchema } from "@/lib/validation/leadConversionSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import { createContact } from "@/repositories/contactRepository";
import { createDeal } from "@/repositories/dealRepository";
import { createLeadConversion, findConversionForLead } from "@/repositories/leadConversionRepository";
import { findLeadForWrite, markLeadConverted } from "@/repositories/leadRepository";
import { findPipelineInTenant } from "@/repositories/pipelineRepository";
import { syncContactSearchDocument, syncDealSearchDocument, syncLeadSearchDocument } from "@/services/searchIndexService";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type ConvertLeadInput = z.infer<typeof convertLeadSchema>;

export async function convertLead(context: AuthContext, leadId: string, input: ConvertLeadInput) {
  return prisma.$transaction(async (tx) => {
    const lead = await findLeadForWrite(context, leadId, tx);
    if (!lead) {
      throw notFound("Lead not found");
    }

    if (lead.status === LeadStatus.CONVERTED || (await findConversionForLead(context, leadId, tx))) {
      throw conflict("Lead has already been converted");
    }

    const contact = await createContact(
      context,
      {
        leadId: lead.id,
        ownerId: lead.ownerId,
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        phone: lead.phone,
        companyName: lead.companyName
      },
      tx
    );

    let createdDeal:
      | {
          id: string;
          ownerId: string;
          name: string;
          amount: { toString(): string } | number | null;
          forecastCategory?: string | null;
          status?: string | null;
          expectedCloseDate?: Date | null;
        }
      | undefined;

    if (input.createDeal) {
      const pipeline = await findPipelineInTenant(context, input.pipelineId!, tx);
      if (!pipeline) {
        throw notFound("Pipeline not found");
      }

      if (!pipeline.stages.some((stage) => stage.id === input.stageId)) {
        throw badRequest("Stage must belong to the selected pipeline");
      }

      const deal = await createDeal(
        context,
        {
          ownerId: lead.ownerId,
          name: input.dealName!,
          amount: input.dealAmount!,
          pipelineId: input.pipelineId!,
          stageId: input.stageId!,
          contactId: contact.id,
          leadId: lead.id,
          expectedCloseDate: input.expectedCloseDate
        },
        tx
      );

      createdDeal = {
        id: deal.id,
        ownerId: lead.ownerId,
        name: deal.name,
        amount: deal.amount,
        forecastCategory: deal.forecastCategory,
        status: deal.status,
        expectedCloseDate: deal.expectedCloseDate
      };
    }

    await markLeadConverted(context, lead.id, tx);
    const conversion = await createLeadConversion(
      context,
      {
        leadId: lead.id,
        contactId: contact.id,
        dealId: createdDeal?.id
      },
      tx
    );

    await writeAuditLog(
      context,
      {
        action: "lead.converted",
        entityType: EntityType.LEAD,
        entityId: lead.id,
        metadata: { contactId: contact.id, dealId: createdDeal?.id },
        before: { status: lead.status },
        after: { status: LeadStatus.CONVERTED, contactId: contact.id, dealId: createdDeal?.id }
      },
      tx
    );

    await syncContactSearchDocument(context, contact, tx);
    if (createdDeal) {
      await syncDealSearchDocument(context, createdDeal, tx);
    }
    await syncLeadSearchDocument(
      context,
      {
        ...lead,
        status: LeadStatus.CONVERTED
      },
      tx
    );

    // ⚠️ SENIOR NOTE: Conversion creates contact/deal, marks the lead, writes conversion history, audits, and
    // updates search documents inside one transaction so read models stay consistent under retries.
    return { conversion, contact, dealId: createdDeal?.id };
  });
}
