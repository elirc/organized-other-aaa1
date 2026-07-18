/*
 * What this file does:
 * Exposes tenant product catalog list and create endpoints.
 * What calls it:
 * Future deal pricing UI and REST clients.
 * What it calls:
 * `withAuth`, product validation, and `src/services/productService.ts`.
 * Junior gotcha:
 * Product creation is catalog administration, not a public deal mutation.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createProductSchema } from "@/lib/validation/dealLineItemSchemas";
import * as productService from "@/services/productService";

export async function GET(request: NextRequest) {
  return withAuth(request, "deal:read", async (context) => {
    const products = await productService.listProducts(context);
    return ok(products);
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "product:manage", async (context) => {
    const input = createProductSchema.parse(await readJson(request));
    const product = await productService.createProduct(context, input);

    // ⚠️ SENIOR NOTE: Catalog writes are separated from deal line item writes to keep pricing ownership clear.
    return created(product);
  });
}
