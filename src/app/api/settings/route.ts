import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";
import { updateSettingsSchema } from "@/lib/validators";

export async function GET() {
  try {
    const ctx = await requireTenantContext();

    const members = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.tenantMembership.findMany({
        where: { tenantId: ctx.tenantId },
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true } },
        },
        orderBy: { createdAt: "asc" },
      });
    });

    return NextResponse.json({
      tenant: {
        ...ctx.tenant,
        taxRate: Number(ctx.tenant.taxRate),
      },
      currentUserRole: ctx.role,
      members: members.map((m) => ({
        id: m.id,
        role: m.role,
        user: m.user,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireTenantContext(["OWNER", "ADMIN"]);
    const body = await req.json();
    const parsed = updateSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const updated = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.tenant.update({
        where: { id: ctx.tenantId },
        data: {
          name: data.name,
          currency: data.currency.toUpperCase(),
          taxRate: data.taxRate,
          address: data.address || null,
          phone: data.phone || null,
          email: data.email || null,
          taxId: data.taxId || null,
          invoicePrefix: data.invoicePrefix.toUpperCase(),
        },
      });
    });

    return NextResponse.json({
      tenant: {
        ...updated,
        taxRate: Number(updated.taxRate),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
