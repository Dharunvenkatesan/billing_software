import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";
import { productUpdateSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireTenantContext(["OWNER", "ADMIN", "STAFF"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = productUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid product update" },
        { status: 400 }
      );
    }

    const updated = await withTenantDb(ctx.tenantId, async (tx) => {
      const existing = await tx.product.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!existing) return null;

      return tx.product.update({
        where: { id },
        data: {
          ...parsed.data,
          ...(parsed.data.sku ? { sku: parsed.data.sku.toUpperCase() } : {}),
        },
      });
    });

    if (!updated) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({
      product: {
        ...updated,
        price: Number(updated.price),
        taxRate: Number(updated.taxRate),
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A product with this SKU already exists." },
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
      const existing = await tx.product.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!existing) return null;

      await tx.product.delete({ where: { id } });
      return existing;
    });

    if (!deleted) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
