import { NextRequest, NextResponse } from "next/server";
import { InvoiceStatus, PaymentMethod } from "@prisma/client";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";
import { createPaymentSchema } from "@/lib/validators";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext();
    const method = req.nextUrl.searchParams.get("method")?.trim() ?? "";

    const payments = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.payment.findMany({
        where: {
          tenantId: ctx.tenantId,
          ...(method && method !== "ALL"
            ? { method: method as PaymentMethod }
            : {}),
        },
        include: {
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              grandTotal: true,
              customer: { select: { name: true, phone: true } },
            },
          },
          receivedBy: { select: { name: true } },
        },
        orderBy: { paidAt: "desc" },
      });
    });

    return NextResponse.json({
      payments: payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        invoice: {
          ...p.invoice,
          grandTotal: Number(p.invoice.grandTotal),
        },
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
    const parsed = createPaymentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payment data" },
        { status: 400 }
      );
    }

    const { invoiceId, amount, method, reference, notes } = parsed.data;

    const result = await withTenantDb(ctx.tenantId, async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id: invoiceId, tenantId: ctx.tenantId },
      });

      if (!invoice) {
        throw new Error("VALIDATION: Invoice not found.");
      }

      if (invoice.status === "VOID") {
        throw new Error("VALIDATION: Cannot record payment on a voided invoice.");
      }

      const grandTotal = Number(invoice.grandTotal);
      const currentPaid = Number(invoice.paidTotal);
      const remaining = round2(grandTotal - currentPaid);

      if (remaining <= 0) {
        throw new Error("VALIDATION: This invoice is already fully paid.");
      }

      if (amount > remaining) {
        throw new Error(
          `VALIDATION: Payment amount (${amount.toFixed(2)}) exceeds remaining balance (${remaining.toFixed(2)}).`
        );
      }

      const newPaidTotal = round2(currentPaid + amount);
      const newStatus: InvoiceStatus =
        newPaidTotal >= grandTotal ? "PAID" : "PARTIAL";

      const payment = await tx.payment.create({
        data: {
          tenantId: ctx.tenantId,
          invoiceId: invoice.id,
          receivedById: ctx.userId,
          amount: round2(amount),
          method,
          reference: reference || null,
          notes: notes || null,
        },
      });

      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidTotal: newPaidTotal,
          status: newStatus,
        },
      });

      return payment;
    });

    return NextResponse.json(
      {
        payment: {
          ...result,
          amount: Number(result.amount),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
