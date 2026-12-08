import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { handleApiError, requireTenantContext } from "@/lib/tenant-context";
import { withTenantDb } from "@/lib/tenant-db";
import { productSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext();
    const search = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    const activeOnly = req.nextUrl.searchParams.get("activeOnly") === "true";

    const products = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.product.findMany({
        where: {
          tenantId: ctx.tenantId,
          ...(activeOnly ? { isActive: true } : {}),
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { sku: { contains: search, mode: "insensitive" } },
                  { category: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      });
    });

    return NextResponse.json({
      products: products.map((p) => ({
        ...p,
        price: Number(p.price),
        taxRate: Number(p.taxRate),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext(["OWNER", "ADMIN", "STAFF"]);
    const body = await req.json();
    const parsed = productSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid product data" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const product = await withTenantDb(ctx.tenantId, async (tx) => {
      return tx.product.create({
        data: {
          tenantId: ctx.tenantId,
          name: data.name,
          sku: data.sku.toUpperCase(),
          category: data.category || null,
          unit: data.unit,
          price: data.price,
          taxRate: data.taxRate,
          stock: data.stock,
          isActive: data.isActive,
        },
      });
    });

    return NextResponse.json(
      {
        product: {
          ...product,
          price: Number(product.price),
          taxRate: Number(product.taxRate),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A product with this SKU already exists in your business." },
        { status: 409 }
      );
    }
    return handleApiError(err);
  }
}
