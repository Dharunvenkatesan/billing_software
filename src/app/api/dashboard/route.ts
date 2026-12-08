import { NextResponse } from "next/server";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";

export async function GET() {
  try {
    const ctx = await requireTenantContext();

    const data = await withTenantDb(ctx.tenantId, async (tx) => {
      const [
        invoiceStats,
        unpaidStats,
        productCount,
        customerCount,
        paymentByMethod,
        recentInvoices,
        lowStockProducts,
      ] = await Promise.all([
        tx.invoice.aggregate({
          where: { tenantId: ctx.tenantId, status: { not: "VOID" } },
          _sum: { grandTotal: true, paidTotal: true },
          _count: { id: true },
        }),
        tx.invoice.aggregate({
          where: {
            tenantId: ctx.tenantId,
            status: { in: ["UNPAID", "PARTIAL"] },
          },
          _sum: { grandTotal: true, paidTotal: true },
          _count: { id: true },
        }),
        tx.product.count({
          where: { tenantId: ctx.tenantId, isActive: true },
        }),
        tx.customer.count({
          where: { tenantId: ctx.tenantId },
        }),
        tx.payment.groupBy({
          by: ["method"],
          where: { tenantId: ctx.tenantId },
          _sum: { amount: true },
          _count: { id: true },
        }),
        tx.invoice.findMany({
          where: { tenantId: ctx.tenantId },
          include: {
            customer: { select: { name: true, phone: true } },
          },
          orderBy: { issuedAt: "desc" },
          take: 6,
        }),
        tx.product.findMany({
          where: {
            tenantId: ctx.tenantId,
            isActive: true,
            stock: { lte: 10 },
          },
          orderBy: { stock: "asc" },
          take: 6,
        }),
      ]);

      const totalBilled = Number(invoiceStats._sum.grandTotal ?? 0);
      const totalCollected = Number(invoiceStats._sum.paidTotal ?? 0);
      const unpaidBilled = Number(unpaidStats._sum.grandTotal ?? 0);
      const unpaidPaid = Number(unpaidStats._sum.paidTotal ?? 0);

      return {
        tenant: {
          name: ctx.tenant.name,
          businessType: ctx.tenant.businessType,
          currency: ctx.tenant.currency,
        },
        kpis: {
          totalBilled,
          totalCollected,
          outstandingBalance: Math.max(0, unpaidBilled - unpaidPaid),
          totalInvoices: invoiceStats._count.id,
          unpaidInvoicesCount: unpaidStats._count.id,
          productCount,
          customerCount,
        },
        paymentBreakdown: paymentByMethod.map((p) => ({
          method: p.method,
          total: Number(p._sum.amount ?? 0),
          count: p._count.id,
        })),
        recentInvoices: recentInvoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customer?.name ?? "Walk-in Customer",
          status: inv.status,
          grandTotal: Number(inv.grandTotal),
          paidTotal: Number(inv.paidTotal),
          issuedAt: inv.issuedAt,
        })),
        lowStockProducts: lowStockProducts.map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          stock: p.stock,
          unit: p.unit,
        })),
      };
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
