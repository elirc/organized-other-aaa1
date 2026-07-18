import { describe, expect, it, vi } from "vitest";
import { mergeContacts } from "@/repositories/recordMergeRepository";
import type { AuthContext } from "@/types/auth";

describe("record merge repository", () => {
  it("moves lead conversion rows to the surviving contact", async () => {
    // Why this matters: lead conversion history is a workflow record, not optional decoration. If merge leaves
    // conversions on the soft-deleted source contact, history and future drill-down screens diverge.
    const leadConversionUpdateMany = vi.fn(async () => ({ count: 2 }));
    const contactFindFirst = vi
      .fn()
      .mockResolvedValueOnce({
        id: "contact_source",
        tenantId: "tenant_acme",
        email: "source@example.com",
        phone: "5550102000",
        companyName: "Nova",
        title: "Director"
      })
      .mockResolvedValueOnce({
        id: "contact_target",
        tenantId: "tenant_acme",
        email: "target@example.com",
        phone: "5550103000",
        companyName: "Nova",
        title: "VP"
      });
    const db = {
      contact: {
        findFirst: contactFindFirst,
        updateMany: vi.fn(async () => ({ count: 1 }))
      },
      deal: { updateMany: vi.fn(async () => ({ count: 0 })) },
      activity: { updateMany: vi.fn(async () => ({ count: 0 })) },
      note: { updateMany: vi.fn(async () => ({ count: 0 })) },
      leadConversion: { updateMany: leadConversionUpdateMany },
      customFieldValue: {
        findMany: vi.fn(async () => []),
        createMany: vi.fn(async () => ({ count: 0 })),
        deleteMany: vi.fn(async () => ({ count: 0 }))
      },
      recordShare: { updateMany: vi.fn(async () => ({ count: 0 })) },
      recordMerge: {
        create: vi.fn(async (args: { data: { strategy: { moved: { conversions: number } } } }) => ({
          id: "merge_1",
          strategy: args.data.strategy
        }))
      }
    };
    const context = {
      userId: "owner_1",
      tenantId: "tenant_acme",
      orgRole: "OWNER",
      platformRole: "USER",
      visibility: "tenant",
      visibleOwnerIds: [],
      visibleTeamIds: []
    } satisfies AuthContext;

    const result = await mergeContacts(
      context,
      {
        sourceEntityId: "contact_source",
        targetEntityId: "contact_target",
        preferSourceFields: ["email"]
      },
      db as never
    );

    expect(leadConversionUpdateMany).toHaveBeenCalledWith({
      where: { contactId: "contact_source", tenantId: "tenant_acme" },
      data: { contactId: "contact_target" }
    });
    expect(result?.moved.conversions).toBe(2);
  });
});
