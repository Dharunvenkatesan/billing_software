import { NextRequest, NextResponse } from "next/server";
import { InvoiceStatus } from "@prisma/client";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";
import { createInvoiceSchema } from "@/lib/validators";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext();
    const search = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    const status = req.nextUrl.searchParams.get("status")?.trim() ?? "";

    const invoices = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.invoice.findMany({
        where: {
          tenantId: ctx.tenantId,
          ...(status && status !== "ALL"
            ? { status: status as InvoiceStatus }
            : {}),
          ...(search
            ? {
                OR: [
                  { invoiceNumber: { contains: search, mode: "insensitive" } },
                  {
                    customer: {
                      name: { contains: search, mode: "insensitive" },
                    },
                  },
                  {
                    customer: {
                      phone: { contains: search, mode: "insensitive" },
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          customer: { select: { id: true, name: true, phone: true } },
          createdBy: { select: { name: true } },
          _count: { select: { items: true, payments: true } },
        },
        orderBy: { issuedAt: "desc" },
      });
    });

    return NextResponse.json({
      invoices: invoices.map((inv) => ({
        ...inv,
        subtotal: Number(inv.subtotal),
        taxTotal: Number(inv.taxTotal),
        discountTotal: Number(inv.discountTotal),
        grandTotal: Number(inv.grandTotal),
        paidTotal: Number(inv.paidTotal),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext([
      "OWNER",
      "ADMIN",
      "CASHIER",
      "STAFF",
    ]);
    const body = await req.json();
    const parsed = createInvoiceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid invoice payload" },
        { status: 400 }
      );
    }

    const { customerId, discountTotal, notes, items, initialPayment } =
      parsed.data;

    // Aggregate quantities per productId in case of duplicates
    const qtyByProduct = new Map<string, number>();
    for (const item of items) {
      qtyByProduct.set(
        item.productId,
        (qtyByProduct.get(item.productId) ?? 0) + item.quantity
      );
    }

    const created = await withTenantDb(ctx.tenantId, async (tx) => {
      if (customerId) {
        const customer = await tx.customer.findFirst({
          where: { id: customerId, tenantId: ctx.tenantId },
        });
        if (!customer) {
          throw new Error("VALIDATION: Selected customer not found.");
        }
      }

      const productIds = Array.from(qtyByProduct.keys());
      const products = await tx.product.findMany({
        where: {
          id: { in: productIds },
          tenantId: ctx.tenantId,
          isActive: true,
        },
      });

      if (products.length !== productIds.length) {
        throw new Error(
          "VALIDATION: One or more products are invalid or inactive."
        );
      }

      const productMap = new Map(products.map((p) => [p.id, p]));

      let subtotal = 0;
      let taxTotal = 0;

      const lineItemsData = Array.from(qtyByProduct.entries()).map(
        ([productId, quantity]) => {
          const product = productMap.get(productId)!;
          if (product.stock < quantity) {
            throw new Error(
              `VALIDATION: Insufficient stock for "${product.name}" (available: ${product.stock}, requested: ${quantity}).`
            );
          }

          const unitPrice = Number(product.price);
          const taxRate = Number(product.taxRate);
          const lineSubtotal = round2(unitPrice * quantity);
          const lineTax = round2((lineSubtotal * taxRate) / 100);
          const lineTotal = round2(lineSubtotal + lineTax);

          subtotal = round2(subtotal + lineSubtotal);
          taxTotal = round2(taxTotal + lineTax);

          return {
            tenantId: ctx.tenantId,
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            quantity,
            unitPrice,
            taxRate,
            lineSubtotal,
            lineTax,
            lineTotal,
          };
        }
      );

      const safeDiscount = round2(Math.min(discountTotal, subtotal + taxTotal));
      const grandTotal = round2(Math.max(0, subtotal + taxTotal - safeDiscount));

      let paidTotal = 0;
      if (initialPayment) {
        if (initialPayment.amount > grandTotal) {
          throw new Error(
            "VALIDATION: Payment amount cannot exceed invoice grand total."
          );
        }
        paidTotal = round2(initialPayment.amount);
      }

      let status: InvoiceStatus = "UNPAID";
      if (paidTotal >= grandTotal && grandTotal > 0) {
        status = "PAID";
      } else if (paidTotal > 0) {
        status = "PARTIAL";
      } else if (grandTotal === 0) {
        status = "PAID";
      }

      // Generate sequential invoice number for this tenant
      const invoiceCount = await tx.invoice.count({
        where: { tenantId: ctx.tenantId },
      });
      const prefix = ctx.tenant.invoicePrefix || "INV";
      const invoiceNumber = `${prefix}-${String(invoiceCount + 1).padStart(5, "0")}`;

      // Decrement product stock atomically
      for (const [productId, quantity] of qtyByProduct.entries()) {
        await tx.product.update({
          where: { id: productId },
          data: { stock: { decrement: quantity } },
        });
      }

      const invoice = await tx.invoice.create({
        data: {
          tenantId: ctx.tenantId,
          customerId: customerId || null,
          createdById: ctx.userId,
          invoiceNumber,
          status,
          subtotal,
          taxTotal,
          discountTotal: safeDiscount,
          grandTotal,
          paidTotal,
          notes: notes || null,
          items: {
            create: lineItemsData,
          },
          ...(initialPayment
            ? {
                payments: {
                  create: {
                    tenantId: ctx.tenantId,
                    receivedById: ctx.userId,
                    amount: paidTotal,
                    method: initialPayment.method,
                    reference: initialPayment.reference || null,
                    notes: "Initial payment at billing",
                  },
                },
              }
            : {}),
        },
        include: {
          customer: true,
          items: true,
          payments: true,
        },
      });

      return invoice;
    });

    return NextResponse.json(
      {
        invoice: {
          ...created,
          subtotal: Number(created.subtotal),
          taxTotal: Number(created.taxTotal),
          discountTotal: Number(created.discountTotal),
          grandTotal: Number(created.grandTotal),
          paidTotal: Number(created.paidTotal),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
