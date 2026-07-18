import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/import/csv";

describe("CSV import parsing", () => {
  it("parses quoted commas without shifting columns", () => {
    // Why this matters: CSV imports are high-volume writes. A naive comma split can put an email in the wrong
    // field and create bad CRM records at scale.
    const parsed = parseCsv('First,Last,Company\n"Maya","Chen","Nova, Inc."');

    expect(parsed.rows).toEqual([{ First: "Maya", Last: "Chen", Company: "Nova, Inc." }]);
  });
});
