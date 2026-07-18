import { DealStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/http/errors";
import { assertValidStageTransition } from "@/services/dealService";

describe("deal stage transitions", () => {
  it("rejects moving a closed deal back into an open pipeline stage", () => {
    // Why this matters: closed revenue should not silently reopen through a generic stage update.
    // This catches workflow bugs where a PATCH endpoint updates stageId without checking deal status.
    expect(() =>
      assertValidStageTransition(
        {
          status: DealStatus.WON,
          pipelineId: "pipeline_acme",
          stage: { sortOrder: 4 }
        },
        {
          id: "stage_demo",
          pipelineId: "pipeline_acme",
          isClosedWon: false,
          isClosedLost: false
        }
      )
    ).toThrow(AppError);
  });

  it("marks a deal won when it moves into a closed-won stage", () => {
    // Why this matters: stage movement is also a status transition. This catches bugs where a deal reaches a
    // closed-won stage but reporting still sees it as OPEN.
    const transition = assertValidStageTransition(
      {
        status: DealStatus.OPEN,
        pipelineId: "pipeline_acme",
        stage: { sortOrder: 3 }
      },
      {
        id: "stage_won",
        pipelineId: "pipeline_acme",
        isClosedWon: true,
        isClosedLost: false
      }
    );

    expect(transition.status).toBe(DealStatus.WON);
    expect(transition.wonAt).toBeInstanceOf(Date);
    expect(transition.lostAt).toBeNull();
  });

  it("rejects moving a deal into a stage from a different pipeline", () => {
    // Why this matters: pipeline stages are tenant-owned workflow configuration. This catches data corruption
    // where a stage ID from another pipeline is accepted just because it exists.
    expect(() =>
      assertValidStageTransition(
        {
          status: DealStatus.OPEN,
          pipelineId: "pipeline_acme",
          stage: { sortOrder: 2 }
        },
        {
          id: "stage_other_pipeline",
          pipelineId: "pipeline_other",
          isClosedWon: false,
          isClosedLost: false
        }
      )
    ).toThrow(AppError);
  });
});
