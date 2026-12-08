import { z } from "zod";

export const productSchema = z.object({
  name: z.string().trim().min(1, "Product name is required").max(120),
  sku: z.string().trim().min(1, "SKU is required").max(60),
  category: z.string().trim().max(80).optional().nullable(),
  unit: z.string().trim().min(1).max(30).default("pcs"),
  price: z.coerce.number().min(0, "Price must be >= 0").max(9999999),
  taxRate: z.coerce.number().min(0, "Tax rate must be >= 0").max(100).default(0),
  stock: z.coerce.number().int().min(0, "Stock must be >= 0").default(0),
  isActive: z.boolean().optional().default(true),
});

export const productUpdateSchema = productSchema.partial();

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(120),
  phone: z.string().trim().min(5, "Valid phone number is required").max(30),
  email: z
    .string()
    .trim()
    .email("Invalid email")
    .optional()
    .nullable()
    .or(z.literal("")),
  address: z.string().trim().max(300).optional().nullable(),
});

export const customerUpdateSchema = customerSchema.partial();

export const createInvoiceSchema = z.object({
  customerId: z.string().trim().optional().nullable(),
  discountTotal: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
      })
    )
    .min(1, "At least one product item is required"),
  initialPayment: z
    .object({
      amount: z.coerce.number().positive(),
      method: z.enum(["CASH", "UPI", "CARD"]),
      reference: z.string().trim().max(120).optional().nullable(),
    })
    .optional()
    .nullable(),
});

export const createPaymentSchema = z.object({
  invoiceId: z.string().min(1, "Invoice is required"),
  amount: z.coerce.number().positive("Payment amount must be positive"),
  method: z.enum(["CASH", "UPI", "CARD"]),
  reference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const updateSettingsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  currency: z.string().trim().min(1).max(10),
  taxRate: z.coerce.number().min(0).max(100),
  address: z.string().trim().max(300).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .string()
    .trim()
    .email()
    .optional()
    .nullable()
    .or(z.literal("")),
  taxId: z.string().trim().max(60).optional().nullable(),
  invoicePrefix: z.string().trim().min(1).max(12),
});
