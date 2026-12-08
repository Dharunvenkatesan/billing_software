import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";
import { customerUpdateSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireTenantContext(["OWNER", "ADMIN", "CASHIER", "STAFF"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = customerUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid customer update" },
        { status: 400 }
      );
    }

    const updated = await withTenantDb(ctx.tenantId, async (tx) => {
      const existing = await tx.customer.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!existing) return null;

      return tx.customer.update({
        where: { id },
        data: {
          ...parsed.data,
          ...(parsed.data.email === "" ? { email: null } : {}),
        },
      });
    });

    if (!updated) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    return NextResponse.json({ customer: updated });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A customer with this phone number already exists." },
        { status: 409 }
      );
    }
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireTenantContext(["OWNER", "ADMIN"]);
    const { id } = await context.params;

    const deleted = await withTenantDb(ctx.tenantId, async (tx) => {
      const existing = await tx.customer.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!existing) return null;

      await tx.customer.delete({ where: { id } });
      return existing;
    });

    if (!deleted) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
