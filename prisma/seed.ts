/*
 * What this file does:
 * Seeds a demo tenant with users, sessions, pipeline stages, leads, contacts, and deals.
 * What calls it:
 * `npm run seed`.
 * What it calls:
 * Prisma Client and Node crypto.
 * Junior gotcha:
 * Demo auth tokens must map to real session rows so local UI exercises the same auth path as the API.
 */

import { createHash } from "node:crypto";
import {
  ActivityType,
  ApprovalStatus,
  DomainEventType,
  DealStatus,
  EntityType,
  ForecastCategory,
  LeadStatus,
  OrgRole,
  RecordShareAccess,
  PrismaClient
} from "@prisma/client";

const prisma = new PrismaClient();

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function main() {
  const tenant = await prisma.tenant.upsert({
    where: { slug: "acme" },
    update: {},
    create: {
      id: "tenant_acme",
      name: "Acme Manufacturing",
      slug: "acme"
    }
  });

  const owner = await prisma.user.upsert({
    where: { email: "owner@acme.example" },
    update: {},
    create: {
      id: "user_owner",
      email: "owner@acme.example",
      name: "Olivia Owner"
    }
  });

  const rep = await prisma.user.upsert({
    where: { email: "rep@acme.example" },
    update: {},
    create: {
      id: "user_rep",
      email: "rep@acme.example",
      name: "Riley Rep"
    }
  });

  await prisma.tenantMembership.upsert({
    where: { tenantId_userId: { tenantId: tenant.id, userId: owner.id } },
    update: { role: OrgRole.OWNER },
    create: { tenantId: tenant.id, userId: owner.id, role: OrgRole.OWNER }
  });

  await prisma.tenantMembership.upsert({
    where: { tenantId_userId: { tenantId: tenant.id, userId: rep.id } },
    update: { role: OrgRole.SALES_REP },
    create: { tenantId: tenant.id, userId: rep.id, role: OrgRole.SALES_REP }
  });

  await prisma.authSession.upsert({
    where: { tokenHash: hashToken("demo-owner-token") },
    update: { expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30) },
    create: {
      userId: owner.id,
      tenantId: tenant.id,
      tokenHash: hashToken("demo-owner-token"),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30)
    }
  });

  await prisma.apiToken.upsert({
    where: { tokenHash: hashToken("demo-owner-api-key") },
    update: {
      revokedAt: null,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30)
    },
    create: {
      tenantId: tenant.id,
      createdById: owner.id,
      name: "Demo Owner Integration",
      tokenHash: hashToken("demo-owner-api-key"),
      lastFour: "i-key",
      scopes: ["lead:read", "deal:read", "search:read", "notification:read"],
      issuedRole: OrgRole.OWNER,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30)
    }
  });

  const revenueTeam = await prisma.team.upsert({
    where: { id: "team_revenue" },
    update: { managerUserId: owner.id },
    create: {
      id: "team_revenue",
      tenantId: tenant.id,
      name: "Revenue Team",
      managerUserId: owner.id
    }
  });

  for (const userId of [owner.id, rep.id]) {
    await prisma.teamMembership.upsert({
      where: {
        tenantId_teamId_userId: {
          tenantId: tenant.id,
          teamId: revenueTeam.id,
          userId
        }
      },
      update: {},
      create: {
        tenantId: tenant.id,
        teamId: revenueTeam.id,
        userId
      }
    });
  }

  await prisma.authSession.upsert({
    where: { tokenHash: hashToken("demo-rep-token") },
    update: { expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30) },
    create: {
      userId: rep.id,
      tenantId: tenant.id,
      tokenHash: hashToken("demo-rep-token"),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30)
    }
  });

  const pipeline = await prisma.pipeline.upsert({
    where: { id: "pipeline_acme_default" },
    update: {},
    create: { id: "pipeline_acme_default", tenantId: tenant.id, name: "Default Sales", isDefault: true }
  });

  const stages = [
    { id: "stage_qualified", name: "Qualified", sortOrder: 1, probability: 20 },
    { id: "stage_demo", name: "Demo", sortOrder: 2, probability: 45 },
    { id: "stage_proposal", name: "Proposal", sortOrder: 3, probability: 70 },
    { id: "stage_won", name: "Won", sortOrder: 4, probability: 100, isClosedWon: true }
  ];

  for (const stage of stages) {
    await prisma.pipelineStage.upsert({
      where: { id: stage.id },
      update: stage,
      create: { ...stage, tenantId: tenant.id, pipelineId: pipeline.id }
    });
  }

  const lead = await prisma.lead.upsert({
    where: { id: "lead_nova" },
    update: {},
    create: {
      id: "lead_nova",
      tenantId: tenant.id,
      ownerId: owner.id,
      firstName: "Maya",
      lastName: "Chen",
      companyName: "Nova Industrial",
      email: "maya@nova.example",
      source: "Conference",
      status: LeadStatus.WORKING,
      estimatedValue: 85000
    }
  });

  const contact = await prisma.contact.upsert({
    where: { id: "contact_nova" },
    update: {},
    create: {
      id: "contact_nova",
      tenantId: tenant.id,
      ownerId: owner.id,
      leadId: lead.id,
      firstName: "Maya",
      lastName: "Chen",
      companyName: "Nova Industrial",
      email: "maya@nova.example",
      title: "VP Operations"
    }
  });

  await prisma.contact.upsert({
    where: { id: "contact_nova_duplicate" },
    update: {},
    create: {
      id: "contact_nova_duplicate",
      tenantId: tenant.id,
      ownerId: rep.id,
      firstName: "Maya",
      lastName: "Chan",
      companyName: "Nova Industrial West",
      email: "maya@nova.example",
      phone: "5550102000",
      title: "Operations Lead"
    }
  });

  const deal = await prisma.deal.upsert({
    where: { id: "deal_nova_upgrade" },
    update: {},
    create: {
      id: "deal_nova_upgrade",
      tenantId: tenant.id,
      ownerId: owner.id,
      pipelineId: pipeline.id,
      stageId: "stage_demo",
      contactId: contact.id,
      leadId: lead.id,
      name: "Nova plant upgrade",
      amount: 125000,
      status: DealStatus.OPEN,
      forecastCategory: ForecastCategory.COMMIT,
      expectedCloseDate: new Date("2026-06-15")
    }
  });

  const implementationProduct = await prisma.product.upsert({
    where: { id: "product_implementation" },
    update: { unitPrice: 75000 },
    create: {
      id: "product_implementation",
      tenantId: tenant.id,
      sku: "SERV-IMPL",
      name: "Implementation Package",
      unitPrice: 75000
    }
  });

  const supportProduct = await prisma.product.upsert({
    where: { id: "product_support" },
    update: { unitPrice: 50000 },
    create: {
      id: "product_support",
      tenantId: tenant.id,
      sku: "SERV-SUPPORT",
      name: "Premium Support",
      unitPrice: 50000
    }
  });

  await prisma.dealLineItem.upsert({
    where: { id: "line_item_implementation" },
    update: { lineTotal: 75000 },
    create: {
      id: "line_item_implementation",
      tenantId: tenant.id,
      dealId: deal.id,
      productId: implementationProduct.id,
      name: implementationProduct.name,
      quantity: 1,
      unitPrice: 75000,
      lineTotal: 75000
    }
  });

  await prisma.dealLineItem.upsert({
    where: { id: "line_item_support" },
    update: { lineTotal: 50000 },
    create: {
      id: "line_item_support",
      tenantId: tenant.id,
      dealId: deal.id,
      productId: supportProduct.id,
      name: supportProduct.name,
      quantity: 1,
      unitPrice: 50000,
      lineTotal: 50000
    }
  });

  await prisma.recordShare.upsert({
    where: { id: "share_deal_nova_rep" },
    update: { access: RecordShareAccess.READ, revokedAt: null },
    create: {
      id: "share_deal_nova_rep",
      tenantId: tenant.id,
      entityType: EntityType.DEAL,
      dealId: deal.id,
      sharedWithUserId: rep.id,
      access: RecordShareAccess.READ,
      createdById: owner.id
    }
  });

  await prisma.dealApprovalRequest.upsert({
    where: { id: "approval_nova_large_deal" },
    update: { status: ApprovalStatus.APPROVED },
    create: {
      id: "approval_nova_large_deal",
      tenantId: tenant.id,
      dealId: deal.id,
      requestedById: rep.id,
      reviewerId: owner.id,
      status: ApprovalStatus.APPROVED,
      policyReasons: ["LARGE_DEAL"],
      requestedAmount: 125000,
      requestedMaxDiscountPercent: 0,
      requestComment: "Demo approval for large deal threshold.",
      decisionComment: "Approved for demo data.",
      decidedAt: new Date()
    }
  });

  await prisma.webhookSubscription.upsert({
    where: { id: "webhook_lead_notifications" },
    update: {},
    create: {
      id: "webhook_lead_notifications",
      tenantId: tenant.id,
      createdById: owner.id,
      url: "https://example.com/webhooks/acme",
      secret: "demo-webhook-secret-should-be-replaced",
      eventTypes: [DomainEventType.LEAD_CREATED, DomainEventType.DEAL_WON, DomainEventType.RECORD_MERGED]
    }
  });

  await prisma.featureFlag.upsert({
    where: { tenantId_key: { tenantId: tenant.id, key: "workflow_automation" } },
    update: { enabled: true },
    create: {
      tenantId: tenant.id,
      createdById: owner.id,
      key: "workflow_automation",
      enabled: true,
      config: { source: "seed" }
    }
  });

  await prisma.featureFlag.upsert({
    where: { tenantId_key: { tenantId: tenant.id, key: "ops_console" } },
    update: { enabled: true },
    create: {
      tenantId: tenant.id,
      createdById: owner.id,
      key: "ops_console",
      enabled: true
    }
  });

  await prisma.featureFlag.upsert({
    where: { tenantId_key: { tenantId: tenant.id, key: "search_read_model" } },
    update: { enabled: true },
    create: {
      tenantId: tenant.id,
      createdById: owner.id,
      key: "search_read_model",
      enabled: true
    }
  });

  await prisma.salesQuota.upsert({
    where: { id: "quota_revenue_q2_2026" },
    update: { amount: 500000 },
    create: {
      id: "quota_revenue_q2_2026",
      tenantId: tenant.id,
      teamId: revenueTeam.id,
      periodStart: new Date("2026-04-01"),
      periodEnd: new Date("2026-06-30"),
      amount: 500000
    }
  });

  await prisma.activity.upsert({
    where: { id: "activity_discovery_followup" },
    update: {},
    create: {
      id: "activity_discovery_followup",
      tenantId: tenant.id,
      entityType: EntityType.DEAL,
      entityId: "deal_nova_upgrade",
      assignedToId: owner.id,
      type: ActivityType.MEETING,
      subject: "Discovery follow-up",
      dueAt: new Date("2026-05-01")
    }
  });

  await prisma.searchDocument.upsert({
    where: {
      tenantId_entityType_entityId: {
        tenantId: tenant.id,
        entityType: EntityType.LEAD,
        entityId: lead.id
      }
    },
    update: {
      ownerId: lead.ownerId,
      title: `${lead.firstName} ${lead.lastName}`,
      subtitle: lead.companyName ?? undefined,
      body: [lead.email, lead.phone, lead.source].filter(Boolean).join(" "),
      status: lead.status,
      searchableText: [lead.firstName, lead.lastName, lead.companyName, lead.email, lead.phone, lead.source, lead.status]
        .filter(Boolean)
        .join(" ")
    },
    create: {
      tenantId: tenant.id,
      entityType: EntityType.LEAD,
      entityId: lead.id,
      ownerId: lead.ownerId,
      title: `${lead.firstName} ${lead.lastName}`,
      subtitle: lead.companyName ?? undefined,
      body: [lead.email, lead.phone, lead.source].filter(Boolean).join(" "),
      status: lead.status,
      searchableText: [lead.firstName, lead.lastName, lead.companyName, lead.email, lead.phone, lead.source, lead.status]
        .filter(Boolean)
        .join(" ")
    }
  });

  await prisma.searchDocument.upsert({
    where: {
      tenantId_entityType_entityId: {
        tenantId: tenant.id,
        entityType: EntityType.CONTACT,
        entityId: contact.id
      }
    },
    update: {
      ownerId: contact.ownerId,
      title: `${contact.firstName} ${contact.lastName}`,
      subtitle: contact.companyName ?? contact.title ?? undefined,
      body: [contact.email, contact.phone, contact.title].filter(Boolean).join(" "),
      searchableText: [contact.firstName, contact.lastName, contact.companyName, contact.email, contact.phone, contact.title]
        .filter(Boolean)
        .join(" ")
    },
    create: {
      tenantId: tenant.id,
      entityType: EntityType.CONTACT,
      entityId: contact.id,
      ownerId: contact.ownerId,
      title: `${contact.firstName} ${contact.lastName}`,
      subtitle: contact.companyName ?? contact.title ?? undefined,
      body: [contact.email, contact.phone, contact.title].filter(Boolean).join(" "),
      searchableText: [contact.firstName, contact.lastName, contact.companyName, contact.email, contact.phone, contact.title]
        .filter(Boolean)
        .join(" ")
    }
  });

  await prisma.searchDocument.upsert({
    where: {
      tenantId_entityType_entityId: {
        tenantId: tenant.id,
        entityType: EntityType.DEAL,
        entityId: deal.id
      }
    },
    update: {
      ownerId: deal.ownerId,
      title: deal.name,
      subtitle: deal.forecastCategory,
      body: [deal.status, deal.expectedCloseDate?.toISOString(), String(deal.amount)].filter(Boolean).join(" "),
      status: deal.status,
      searchableText: [deal.name, deal.status, deal.forecastCategory, deal.expectedCloseDate?.toISOString(), String(deal.amount)]
        .filter(Boolean)
        .join(" ")
    },
    create: {
      tenantId: tenant.id,
      entityType: EntityType.DEAL,
      entityId: deal.id,
      ownerId: deal.ownerId,
      title: deal.name,
      subtitle: deal.forecastCategory,
      body: [deal.status, deal.expectedCloseDate?.toISOString(), String(deal.amount)].filter(Boolean).join(" "),
      status: deal.status,
      searchableText: [deal.name, deal.status, deal.forecastCategory, deal.expectedCloseDate?.toISOString(), String(deal.amount)]
        .filter(Boolean)
        .join(" ")
    }
  });

  // ⚠️ SENIOR NOTE: The seed creates sessions instead of bypassing auth in development. That keeps the demo
  // exercising tenant membership checks from `src/lib/auth/session.ts`.
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
