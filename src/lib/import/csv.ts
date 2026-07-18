/*
 * What this file does:
 * Parses small CSV payloads into row objects for the import workflow.
 * What calls it:
 * `src/services/importService.ts` and tests.
 * What it calls:
 * No external parser; this is a deliberately small parser for the learning app.
 * Junior gotcha:
 * Splitting CSV on commas breaks quoted commas and creates silent column shifts.
 */

import { badRequest } from "@/lib/http/errors";

export type ParsedCsv = {
  headers: string[];
  rows: Array<Record<string, string>>;
};

export function parseCsv(csvText: string): ParsedCsv {
  const records = parseRecords(csvText.trim());
  if (records.length < 2) {
    throw badRequest("CSV must contain a header row and at least one data row");
  }

  const headers = records[0].map((header) => header.trim());
  if (new Set(headers).size !== headers.length) {
    throw badRequest("CSV headers must be unique");
  }

  const rows = records.slice(1).map((record) => {
    const row: Record<string, string> = {};
    headers.forEach((header, index) => {
      row[header] = record[index]?.trim() ?? "";
    });
    return row;
  });

  // ⚠️ SENIOR NOTE: This parser is intentionally bounded by the request schema's size limit. Large production
  // imports should stream rows from object storage instead of holding all CSV text in memory.
  return { headers, rows };
}

function parseRecords(csvText: string) {
  const records: string[][] = [];
  let current = "";
  let row: string[] = [];
  let inQuotes = false;

  for (let index = 0; index < csvText.length; index += 1) {
    const char = csvText[index];
    const next = csvText[index + 1];

    if (char === '"' && next === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(current);
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      row.push(current);
      records.push(row);
      row = [];
      current = "";
      continue;
    }

    current += char;
  }

  if (inQuotes) {
    throw badRequest("CSV contains an unterminated quoted value");
  }

  row.push(current);
  records.push(row);
  return records.filter((record) => record.some((value) => value.trim() !== ""));
}
