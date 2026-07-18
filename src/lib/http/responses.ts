/*
 * What this file does:
 * Converts successful results and known errors into Next.js JSON responses.
 * What calls it:
 * Every protected API route file under `src/app/api`.
 * What it calls:
 * `src/lib/http/errors.ts` and Next.js `NextResponse`.
 * Junior gotcha:
 * Handling errors separately in every route slowly creates inconsistent API contracts.
 */

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./errors";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function created<T>(data: T) {
  return NextResponse.json({ data }, { status: 201 });
}

export function accepted<T>(data: T) {
  return NextResponse.json({ data }, { status: 202 });
}

export function handleRouteError(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid request input", details: error.issues } },
      { status: 400 }
    );
  }

  console.error(error);
  return NextResponse.json(
    { error: { code: "INTERNAL_SERVER_ERROR", message: "Unexpected server error" } },
    { status: 500 }
  );
}

// ⚠️ SENIOR NOTE: Unknown errors are intentionally not exposed. Accidentally returning raw stack traces
// can leak secrets, SQL snippets, or customer data.
