import { PrismaClient, BusinessType, MemberRole, PaymentMethod } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("Password123!", 12);

  const tenants = [
    {
      name: "FreshMart Supermarket",
      slug: "freshmart-supermarket",
      businessType: BusinessType.SUPERMARKET,
      currency: "INR",
      taxRate: 5,
      invoicePrefix: "FM",
      phone: "+91-9876543210",
      email: "billing@freshmart.test",
      address: "14 Market Road, Bengaluru",
      taxId: "29ABCDE1234F1Z5",
      owner: { name: "Aarav Sharma", email: "owner@freshmart.test" },
      cashier: { name: "Priya Nair", email: "cashier@freshmart.test" },
      products: [
        { name: "Basmati Rice 5kg", sku: "FM-RICE-5K", category: "Staples", unit: "bag", price: 540, taxRate: 5, stock: 45 },
        { name: "Sunflower Oil 1L", sku: "FM-OIL-1L", category: "Cooking", unit: "btl", price: 165, taxRate: 5, stock: 80 },
        { name: "Organic Milk 1L", sku: "FM-MILK-1L", category: "Dairy", unit: "pkt", price: 72, taxRate: 0, stock: 30 },
        { name: "Whole Wheat Bread", sku: "FM-BREAD-01", category: "Bakery", unit: "loaf", price: 48, taxRate: 0, stock: 8 },
      ],
      customers: [
        { name: "Rohan Verma", phone: "+91-9000011111", email: "rohan@example.com", address: "Indiranagar, Bengaluru" },
        { name: "Meera Iyer", phone: "+91-9000011112", email: "meera@example.com", address: "Koramangala, Bengaluru" },
      ],
    },
    {
      name: "Spice Garden Restaurant",
      slug: "spice-garden-restaurant",
      businessType: BusinessType.RESTAURANT,
      currency: "INR",
      taxRate: 5,
      invoicePrefix: "SG",
      phone: "+91-9811122233",
      email: "desk@spicegarden.test",
      address: "88 Residency Avenue, Mumbai",
      taxId: "27FGHIJ5678K1Z2",
      owner: { name: "Vikram Patel", email: "owner@spicegarden.test" },
      cashier: { name: "Neha Desai", email: "cashier@spicegarden.test" },
      products: [
        { name: "Paneer Butter Masala", sku: "SG-CURRY-01", category: "Main Course", unit: "plate", price: 320, taxRate: 5, stock: 100 },
        { name: "Garlic Naan", sku: "SG-BREAD-02", category: "Breads", unit: "pcs", price: 65, taxRate: 5, stock: 200 },
        { name: "Hyderabadi Veg Biryani", sku: "SG-RICE-03", category: "Biryani", unit: "bowl", price: 360, taxRate: 5, stock: 60 },
        { name: "Mango Lassi", sku: "SG-DRINK-04", category: "Beverages", unit: "glass", price: 140, taxRate: 5, stock: 50 },
      ],
      customers: [
        { name: "Ananya Kapoor", phone: "+91-9000022221", email: "ananya@example.com", address: "Bandra West, Mumbai" },
        { name: "Siddharth Rao", phone: "+91-9000022222", email: "sid@example.com", address: "Juhu, Mumbai" },
      ],
    },
    {
      name: "TechZone Mobile Shop",
      slug: "techzone-mobiles",
      businessType: BusinessType.MOBILE_SHOP,
      currency: "INR",
      taxRate: 18,
      invoicePrefix: "TZ",
      phone: "+91-9988776655",
      email: "sales@techzone.test",
      address: "Shop 12, Cyber Plaza, Hyderabad",
      taxId: "36LMNOP9012Q1Z8",
      owner: { name: "Karthik Reddy", email: "owner@techzone.test" },
      cashier: { name: "Divya Menon", email: "cashier@techzone.test" },
      products: [
        { name: "Pixel 9a 128GB", sku: "TZ-PHN-P9A", category: "Smartphones", unit: "pcs", price: 42999, taxRate: 18, stock: 12 },
        { name: "65W GaN Fast Charger", sku: "TZ-CHG-65W", category: "Accessories", unit: "pcs", price: 1899, taxRate: 18, stock: 35 },
        { name: "Tempered Glass Guard", sku: "TZ-GLS-01", category: "Accessories", unit: "pcs", price: 399, taxRate: 18, stock: 90 },
        { name: "ANC Wireless Earbuds", sku: "TZ-AUD-ANC", category: "Audio", unit: "box", price: 3499, taxRate: 18, stock: 7 },
      ],
      customers: [
        { name: "Arjun Krishnan", phone: "+91-9000033331", email: "arjun@example.com", address: "Madhapur, Hyderabad" },
        { name: "Sneha Joshi", phone: "+91-9000033332", email: "sneha@example.com", address: "Gachibowli, Hyderabad" },
      ],
    },
  ];

  for (const t of tenants) {
    const tenant = await prisma.tenant.upsert({
      where: { slug: t.slug },
      update: {},
      create: {
        name: t.name,
        slug: t.slug,
        businessType: t.businessType,
        currency: t.currency,
        taxRate: t.taxRate,
        invoicePrefix: t.invoicePrefix,
        phone: t.phone,
        email: t.email,
        address: t.address,
        taxId: t.taxId,
      },
    });

    const ownerUser = await prisma.user.upsert({
      where: { email: t.owner.email },
      update: {},
      create: {
        name: t.owner.name,
        email: t.owner.email,
        passwordHash,
      },
    });

    const cashierUser = await prisma.user.upsert({
      where: { email: t.cashier.email },
      update: {},
      create: {
        name: t.cashier.name,
        email: t.cashier.email,
        passwordHash,
      },
    });

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenant.id}, true)`;

      await tx.tenantMembership.upsert({
        where: { userId_tenantId: { userId: ownerUser.id, tenantId: tenant.id } },
        update: {},
        create: { userId: ownerUser.id, tenantId: tenant.id, role: MemberRole.OWNER },
      });

      await tx.tenantMembership.upsert({
        where: { userId_tenantId: { userId: cashierUser.id, tenantId: tenant.id } },
        update: {},
        create: { userId: cashierUser.id, tenantId: tenant.id, role: MemberRole.CASHIER },
      });

      for (const p of t.products) {
        await tx.product.upsert({
          where: { tenantId_sku: { tenantId: tenant.id, sku: p.sku } },
          update: {},
          create: {
            tenantId: tenant.id,
            ...p,
          },
        });
      }

      for (const c of t.customers) {
        await tx.customer.upsert({
          where: { tenantId_phone: { tenantId: tenant.id, phone: c.phone } },
          update: {},
          create: {
            tenantId: tenant.id,
            ...c,
          },
        });
      }

      const existingInvoices = await tx.invoice.count({
        where: { tenantId: tenant.id },
      });

      if (existingInvoices === 0) {
        const firstProduct = await tx.product.findFirst({
          where: { tenantId: tenant.id },
          orderBy: { createdAt: "asc" },
        });
        const firstCustomer = await tx.customer.findFirst({
          where: { tenantId: tenant.id },
          orderBy: { createdAt: "asc" },
        });

        if (firstProduct) {
          const qty = 2;
          const unitPrice = Number(firstProduct.price);
          const taxRate = Number(firstProduct.taxRate);
          const lineSub = unitPrice * qty;
          const lineTax = (lineSub * taxRate) / 100;
          const grandTotal = lineSub + lineTax;

          await tx.invoice.create({
            data: {
              tenantId: tenant.id,
              customerId: firstCustomer?.id ?? null,
              createdById: ownerUser.id,
              invoiceNumber: `${t.invoicePrefix}-00001`,
              status: "PAID",
              subtotal: lineSub,
              taxTotal: lineTax,
              discountTotal: 0,
              grandTotal,
              paidTotal: grandTotal,
              notes: "Sample seeded invoice",
              items: {
                create: {
                  tenantId: tenant.id,
                  productId: firstProduct.id,
                  productName: firstProduct.name,
                  sku: firstProduct.sku,
                  quantity: qty,
                  unitPrice,
                  taxRate,
                  lineSubtotal: lineSub,
                  lineTax,
                  lineTotal: grandTotal,
                },
              },
              payments: {
                create: {
                  tenantId: tenant.id,
                  receivedById: ownerUser.id,
                  amount: grandTotal,
                  method: PaymentMethod.UPI,
                  reference: `UPI-${t.invoicePrefix}-1001`,
                },
              },
            },
          });
        }
      }
    });
  }

  console.log("Seeded 3 isolated tenants successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
