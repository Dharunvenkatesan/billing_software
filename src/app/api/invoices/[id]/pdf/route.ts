import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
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
          items: true,
          payments: true,
        },
      });
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]); // A4
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const { width, height } = page.getSize();
    const margin = 45;
    let y = height - 50;

    const drawText = (
      text: string,
      x: number,
      yPos: number,
      options?: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb> }
    ) => {
      page.drawText(text, {
        x,
        y: yPos,
        size: options?.size ?? 10,
        font: options?.bold ? fontBold : fontRegular,
        color: options?.color ?? rgb(0.1, 0.12, 0.16),
      });
    };

    const cur = ctx.tenant.currency || "INR";
    const fmt = (val: unknown) => `${cur} ${Number(val).toFixed(2)}`;

    // Header
    drawText(ctx.tenant.name, margin, y, { size: 20, bold: true, color: rgb(0.11, 0.25, 0.55) });
    drawText("TAX INVOICE", width - margin - 110, y, { size: 16, bold: true });
    y -= 18;

    if (ctx.tenant.address) {
      drawText(ctx.tenant.address, margin, y, { size: 9, color: rgb(0.35, 0.38, 0.44) });
      y -= 13;
    }
    const contactParts = [
      ctx.tenant.phone ? `Tel: ${ctx.tenant.phone}` : null,
      ctx.tenant.email ? `Email: ${ctx.tenant.email}` : null,
      ctx.tenant.taxId ? `Tax ID: ${ctx.tenant.taxId}` : null,
    ].filter(Boolean);
    if (contactParts.length > 0) {
      drawText(contactParts.join("  |  "), margin, y, {
        size: 9,
        color: rgb(0.35, 0.38, 0.44),
      });
      y -= 18;
    } else {
      y -= 10;
    }

    // Divider
    page.drawLine({
      start: { x: margin, y },
      end: { x: width - margin, y },
      thickness: 1,
      color: rgb(0.85, 0.87, 0.9),
    });
    y -= 20;

    // Invoice & Customer Info
    drawText(`Invoice #: ${invoice.invoiceNumber}`, margin, y, { size: 11, bold: true });
    drawText(
      `Bill To: ${invoice.customer?.name ?? "Walk-in Customer"}`,
      width / 2 + 10,
      y,
      { size: 11, bold: true }
    );
    y -= 15;

    drawText(
      `Issued: ${new Date(invoice.issuedAt).toLocaleString("en-IN")}`,
      margin,
      y,
      { size: 9.5 }
    );
    if (invoice.customer?.phone) {
      drawText(`Phone: ${invoice.customer.phone}`, width / 2 + 10, y, {
        size: 9.5,
      });
    }
    y -= 14;

    drawText(`Status: ${invoice.status}`, margin, y, { size: 9.5, bold: true });
    if (invoice.customer?.address) {
      drawText(`Address: ${invoice.customer.address}`, width / 2 + 10, y, {
        size: 9.5,
      });
    }
    y -= 24;

    // Table Header
    page.drawRectangle({
      x: margin,
      y: y - 5,
      width: width - margin * 2,
      height: 22,
      color: rgb(0.94, 0.96, 0.99),
    });

    drawText("Item", margin + 6, y + 2, { size: 9.5, bold: true });
    drawText("Qty", margin + 235, y + 2, { size: 9.5, bold: true });
    drawText("Price", margin + 285, y + 2, { size: 9.5, bold: true });
    drawText("Tax", margin + 365, y + 2, { size: 9.5, bold: true });
    drawText("Total", margin + 435, y + 2, { size: 9.5, bold: true });
    y -= 24;

    // Items
    for (const item of invoice.items) {
      if (y < 140) break; // keep single-page clean layout for standard bills
      drawText(item.productName.slice(0, 38), margin + 6, y, { size: 9.5 });
      drawText(String(item.quantity), margin + 235, y, { size: 9.5 });
      drawText(fmt(item.unitPrice), margin + 285, y, { size: 9.5 });
      drawText(`${Number(item.taxRate).toFixed(1)}%`, margin + 365, y, { size: 9.5 });
      drawText(fmt(item.lineTotal), margin + 435, y, { size: 9.5, bold: true });
      y -= 18;
    }

    y -= 10;
    page.drawLine({
      start: { x: margin, y },
      end: { x: width - margin, y },
      thickness: 1,
      color: rgb(0.85, 0.87, 0.9),
    });
    y -= 20;

    // Totals
    const totalsX = width - margin - 180;
    drawText("Subtotal:", totalsX, y, { size: 10 });
    drawText(fmt(invoice.subtotal), totalsX + 95, y, { size: 10 });
    y -= 16;

    drawText("Tax Total:", totalsX, y, { size: 10 });
    drawText(fmt(invoice.taxTotal), totalsX + 95, y, { size: 10 });
    y -= 16;

    if (Number(invoice.discountTotal) > 0) {
      drawText("Discount:", totalsX, y, { size: 10 });
      drawText(`-${fmt(invoice.discountTotal)}`, totalsX + 95, y, { size: 10 });
      y -= 16;
    }

    drawText("Grand Total:", totalsX, y, { size: 11.5, bold: true });
    drawText(fmt(invoice.grandTotal), totalsX + 95, y, { size: 11.5, bold: true });
    y -= 18;

    drawText("Paid:", totalsX, y, { size: 10, color: rgb(0.08, 0.5, 0.25) });
    drawText(fmt(invoice.paidTotal), totalsX + 95, y, {
      size: 10,
      bold: true,
      color: rgb(0.08, 0.5, 0.25),
    });
    y -= 16;

    const balance = Math.max(
      0,
      Number(invoice.grandTotal) - Number(invoice.paidTotal)
    );
    drawText("Balance Due:", totalsX, y, { size: 10, bold: true });
    drawText(fmt(balance), totalsX + 95, y, { size: 10, bold: true });

    if (invoice.notes) {
      y -= 30;
      drawText(`Notes: ${invoice.notes}`, margin, y, {
        size: 9,
        color: rgb(0.4, 0.43, 0.48),
      });
    }

    drawText(
      "Thank you for your business!",
      margin,
      50,
      { size: 9.5, color: rgb(0.45, 0.48, 0.54) }
    );

    const pdfBytes = await pdfDoc.save();

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${invoice.invoiceNumber}.pdf"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
