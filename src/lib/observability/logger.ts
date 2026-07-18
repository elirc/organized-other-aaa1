/*
 * What this file does:
 * Emits lightweight structured logs for HTTP requests, workers, and operational commands.
 * What calls it:
 * `src/lib/middleware/withAuth.ts`, `src/worker.ts`, and ops/compliance services.
 * What it calls:
 * Console output only.
 * Junior gotcha:
 * Free-form log strings are hard to search later; stable event names and structured fields age much better.
 */

type LogLevel = "info" | "error";

export function logInfo(event: string, fields: Record<string, unknown> = {}) {
  writeLog("info", event, fields);
}

export function logError(event: string, error: unknown, fields: Record<string, unknown> = {}) {
  writeLog("error", event, {
    ...fields,
    error: normalizeError(error)
  });
}

function writeLog(level: LogLevel, event: string, fields: Record<string, unknown>) {
  const line = JSON.stringify({
    at: new Date().toISOString(),
    level,
    event,
    ...fields
  });

  if (level === "error") {
    console.error(line);
    return;
  }

  console.log(line);
}

function normalizeError(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message
    };
  }

  return { message: String(error) };
}

// ⚠️ SENIOR NOTE: This logger intentionally keeps stack traces out of structured fields by default so customer
// data and secrets are less likely to leak into log sinks in a learning project.
