/*
 * What this file does:
 * Creates a singleton Prisma Client for route handlers and repositories.
 * What calls it:
 * `src/lib/auth/session.ts`, repositories, services, and seed scripts.
 * What it calls:
 * `@prisma/client`.
 * Junior gotcha:
 * Creating a new PrismaClient per request can exhaust database connections in dev and production.
 */

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"]
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

// ⚠️ SENIOR NOTE: This singleton only manages client lifecycle. Tenant isolation is not enforced here;
// repositories must still add `tenantId` to every tenant-owned query where clause.
