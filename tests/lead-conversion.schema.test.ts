import { describe, expect, it } from "vitest";
import { convertLeadSchema } from "@/lib/validation/leadConversionSchemas";

describe("lead conversion validation", () => {
  it("requires deal fields when conversion should create a deal", () => {
    // Why this matters: conversion is a multi-entity workflow. This catches requests that would create a
    // contact and a malformed zero-value deal in the same operation.
    expect(() =>
      convertLeadSchema.parse({
        createDeal: true,
        dealName: "Expansion"
      })
    ).toThrow();
  });
});
