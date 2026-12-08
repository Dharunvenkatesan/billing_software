import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/**
 * Executes database operations inside a transaction with PostgreSQL's
 * `app.current_tenant_id` session setting scoped to the transaction (`is_local = true`).
 * When PostgreSQL RLS is enabled, this guarantees database-level tenant isolation
 * in addition to application-level `tenantId` filtering.
 */
export async function withTenantDb<T>(
  tenantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (!tenantId) {
    throw new Error("Tenant ID is required for tenant-scoped database access.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
    return fn(tx);
  });
}
