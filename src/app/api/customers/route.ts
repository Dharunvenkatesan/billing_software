import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";
import { customerSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext();
    const search = req.nextUrl.searchParams.get("q")?.trim() ?? "";

    const customers = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.customer.findMany({
        where: {
          tenantId: ctx.tenantId,
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { phone: { contains: search, mode: "insensitive" } },
                  { address: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          _count: { select: { invoices: true } },
        },
        orderBy: { name: "asc" },
      });
    });

    return NextResponse.json({ customers });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext(["OWNER", "ADMIN", "CASHIER", "STAFF"]);
    const body = await req.json();
    const parsed = customerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid customer data" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const customer = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.customer.create({
        data: {
          tenantId: ctx.tenantId,
          name: data.name,
          phone: data.phone,
          email: data.email || null,
          address: data.address || null,
        },
      });
    });

    return NextResponse.json({ customer }, { status: 201 });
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
