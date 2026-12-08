import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireTenantContext();
    const { id } = await context.params;

    const invoice = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.invoice.findFirst({
        where: { id, tenantId: ctx.tenantId },
        include: {
          customer: true,
          createdBy: { select: { name: true, email: true } },
          items: { orderBy: { createdAt: "asc" } },
          payments: {
            include: { receivedBy: { select: { name: true } } },
            orderBy: { paidAt: "desc" },
          },
        },
      });
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    return NextResponse.json({
      invoice: {
        ...invoice,
        subtotal: Number(invoice.subtotal),
        taxTotal: Number(invoice.taxTotal),
        discountTotal: Number(invoice.discountTotal),
        grandTotal: Number(invoice.grandTotal),
        paidTotal: Number(invoice.paidTotal),
        items: invoice.items.map((item) => ({
          ...item,
          unitPrice: Number(item.unitPrice),
          taxRate: Number(item.taxRate),
          lineSubtotal: Number(item.lineSubtotal),
          lineTax: Number(item.lineTax),
          lineTotal: Number(item.lineTotal),
        })),
        payments: invoice.payments.map((p) => ({
          ...p,
          amount: Number(p.amount),
        })),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireTenantContext(["OWNER", "ADMIN"]);
    const { id } = await context.params;

    const voided = await withTenantDb(ctx.tenantId, async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id, tenantId: ctx.tenantId },
        include: { items: true },
      });

      if (!invoice) return null;
      if (invoice.status === "VOID") {
        throw new Error("VALIDATION: Invoice is already voided.");
      }

      // Restore stock for active products
      for (const item of invoice.items) {
        if (item.productId) {
          await tx.product.updateMany({
            where: { id: item.productId, tenantId: ctx.tenantId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }

      return tx.invoice.update({
        where: { id },
        data: { status: "VOID" },
      });
    });

    if (!voided) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
