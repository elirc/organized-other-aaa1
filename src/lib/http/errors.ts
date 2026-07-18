/*
 * What this file does:
 * Defines typed application errors used by routes and services.
 * What calls it:
 * `src/lib/http/responses.ts`, auth guards, validation helpers, and services.
 * What it calls:
 * No application code.
 * Junior gotcha:
 * Throwing generic Error objects makes API behavior inconsistent and harder for clients to handle.
 */

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const unauthorized = (message = "Authentication required") =>
  new AppError(401, "UNAUTHORIZED", message);

export const forbidden = (message = "You do not have permission to perform this action") =>
  new AppError(403, "FORBIDDEN", message);

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, "BAD_REQUEST", message, details);

export const notFound = (message = "Resource not found") => new AppError(404, "NOT_FOUND", message);

export const conflict = (message: string, details?: unknown) =>
  new AppError(409, "CONFLICT", message, details);

// ⚠️ SENIOR NOTE: Service code throws domain-specific AppError instances so route handlers can remain thin
// and still return predictable status codes.
