import { MemberRole, Tenant } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "./auth";
import { withTenantDb } from "./tenant-db";

export interface TenantContext {
  userId: string;
  userName: string;
  userEmail: string;
  tenantId: string;
  role: MemberRole;
  tenant: Tenant;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/**
 * Verifies the authenticated Auth.js session and confirms live TenantMembership
 * in PostgreSQL. Never accepts tenantId from request headers, query params, or body.
 */
export async function requireTenantContext(
  allowedRoles?: MemberRole[]
): Promise<TenantContext> {
  const session = await auth();

  if (!session?.user?.id || !session.user.tenantId) {
    throw new AuthError("Unauthorized: Please sign in.", 401);
  }

  const { id: userId, tenantId } = session.user;

  const membership = await withTenantDb(tenantId, async (tx) => {
    return tx.tenantMembership.findUnique({
      where: {
        userId_tenantId: {
          userId,
          tenantId,
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
        tenant: true,
      },
    });
  });

  if (!membership || !membership.user.isActive) {
    throw new AuthError("Forbidden: Active tenant membership not found.", 403);
  }

  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    throw new AuthError(
      `Forbidden: Requires one of [${allowedRoles.join(", ")}] roles.`,
      403
    );
  }

  return {
    userId: membership.user.id,
    userName: membership.user.name,
    userEmail: membership.user.email,
    tenantId: membership.tenantId,
    role: membership.role,
    tenant: membership.tenant,
  };
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof Error && err.message.startsWith("VALIDATION:")) {
    return NextResponse.json(
      { error: err.message.replace("VALIDATION:", "").trim() },
      { status: 400 }
    );
  }
  console.error("[API_ERROR]", err);
  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 }
  );
}
