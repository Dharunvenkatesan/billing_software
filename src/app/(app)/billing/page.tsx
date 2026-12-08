"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Plus,
  Minus,
  Trash2,
  Search,
  CheckCircle2,
  FileDown,
} from "lucide-react";
import { formatCurrency } from "@/lib/format";

interface Product {
  id: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  taxRate: number;
  stock: number;
}

interface Customer {
  id: string;
  name: string;
  phone: string;
}

interface CartItem {
  product: Product;
  quantity: number;
}

export default function BillingPage() {
  const { data: session } = useSession();
  const currency = session?.user?.currency ?? "INR";

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [discount, setDiscount] = useState("0");
  const [notes, setNotes] = useState("");
  const [collectPayment, setCollectPayment] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "UPI" | "CARD">(
    "CASH"
  );
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvoice, setCreatedInvoice] = useState<{
    id: string;
    invoiceNumber: string;
    grandTotal: number;
  } | null>(null);

  async function loadCatalog() {
    const [pRes, cRes] = await Promise.all([
      fetch("/api/products?activeOnly=true"),
      fetch("/api/customers"),
    ]);
    const pData = await pRes.json();
    const cData = await cRes.json();
    setProducts(pData.products ?? []);
    setCustomers(cData.customers ?? []);
  }

  useEffect(() => {
    loadCatalog();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    for (const item of cart) {
      const lineSub = item.product.price * item.quantity;
      const lineTax = (lineSub * item.product.taxRate) / 100;
      subtotal += lineSub;
      taxTotal += lineTax;
    }
    const disc = Math.max(0, Number(discount) || 0);
    const grandTotal = Math.max(0, subtotal + taxTotal - disc);
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      taxTotal: Math.round(taxTotal * 100) / 100,
      discount: Math.round(disc * 100) / 100,
      grandTotal: Math.round(grandTotal * 100) / 100,
    };
  }, [cart, discount]);

  function addToCart(product: Product) {
    setCreatedInvoice(null);
    setError(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((c) =>
          c.product.id === product.id
            ? { ...c, quantity: c.quantity + 1 }
            : c
        );
      }
      if (product.stock < 1) return prev;
      return [...prev, { product, quantity: 1 }];
    });
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c;
          const next = c.quantity + delta;
          if (next <= 0) return null;
          if (next > c.product.stock) return c;
          return { ...c, quantity: next };
        })
        .filter(Boolean) as CartItem[]
    );
  }

  function removeItem(productId: string) {
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) {
      setError("Please add at least one product to the bill.");
      return;
    }

    setError(null);
    setSubmitting(true);

    const amt = paymentAmount.trim()
      ? Number(paymentAmount)
      : totals.grandTotal;

    const payload = {
      customerId: customerId || null,
      discountTotal: totals.discount,
      notes: notes || null,
      items: cart.map((c) => ({
        productId: c.product.id,
        quantity: c.quantity,
      })),
      initialPayment:
        collectPayment && amt > 0
          ? {
              amount: amt,
              method: paymentMethod,
              reference: paymentReference || null,
            }
          : null,
    };

    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to create invoice");
      } else {
        setCreatedInvoice({
          id: data.invoice.id,
          invoiceNumber: data.invoice.invoiceNumber,
          grandTotal: data.invoice.grandTotal,
        });
        setCart([]);
        setDiscount("0");
        setNotes("");
        setPaymentAmount("");
        setPaymentReference("");
        await loadCatalog();
      }
    } catch {
      setError("Network error while creating invoice");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Create Bill</h1>
        <p className="text-sm text-slate-500">
          Select products, apply customer & payment, and generate a PDF invoice
        </p>
      </div>

      {createdInvoice && (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            <div>
              <div className="font-semibold text-emerald-900">
                Invoice {createdInvoice.invoiceNumber} created!
              </div>
              <div className="text-sm text-emerald-700">
                Grand Total:{" "}
                {formatCurrency(createdInvoice.grandTotal, currency)}
              </div>
            </div>
          </div>
          <a
            href={`/api/invoices/${createdInvoice.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <FileDown className="h-4 w-4" />
            <span>Download / Print PDF</span>
          </a>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Product Picker */}
        <div className="space-y-4 lg:col-span-7">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Search products by name or SKU..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm shadow-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={p.stock < 1}
                onClick={() => addToCart(p)}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-brand-500 hover:shadow disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {p.name}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                      {p.sku}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Tax: {p.taxRate}% • Stock: {p.stock} {p.unit}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-base font-bold text-brand-700">
                    {formatCurrency(p.price, currency)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-700">
                    <Plus className="h-3.5 w-3.5" /> Add
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Bill Summary & Checkout */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5"
        >
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Customer
            </label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Walk-in Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
          </div>

          {/* Cart Items */}
          <div className="border-t border-slate-200 pt-3">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Bill Items ({cart.length})
            </div>
            {cart.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                Click a product on the left to add it to this bill.
              </div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {cart.map(({ product, quantity }) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900">
                        {product.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatCurrency(product.price, currency)} × {quantity}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, -1)}
                        className="rounded border border-slate-300 bg-white p-1 hover:bg-slate-100"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-semibold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, 1)}
                        className="rounded border border-slate-300 bg-white p-1 hover:bg-slate-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(product.id)}
                        className="ml-1 rounded p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Discount & Notes */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Discount ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          {/* Totals */}
          <div className="space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(totals.subtotal, currency)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tax Total</span>
              <span>{formatCurrency(totals.taxTotal, currency)}</span>
            </div>
            {totals.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span>-{formatCurrency(totals.discount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Grand Total</span>
              <span>{formatCurrency(totals.grandTotal, currency)}</span>
            </div>
          </div>

          {/* Payment Collection */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={collectPayment}
                onChange={(e) => setCollectPayment(e.target.checked)}
              />
              <span>Record payment now</span>
            </label>

            {collectPayment && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  {(["CASH", "UPI", "CARD"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`rounded-lg border py-1.5 text-xs font-semibold transition ${
                        paymentMethod === m
                          ? "border-brand-600 bg-brand-50 text-brand-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder={`Full (${totals.grandTotal.toFixed(2)})`}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="UPI Ref / Card Last 4"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || cart.length === 0}
            className="w-full rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50"
          >
            {submitting ? "Generating Invoice..." : "Generate Invoice"}
          </button>
        </form>
      </div>
    </div>
  );
}
