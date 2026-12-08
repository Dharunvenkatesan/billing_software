"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { FileDown, Eye, Search, Ban, X } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/format";

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  status: string;
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  grandTotal: number;
  paidTotal: number;
  issuedAt: string;
  customer: { id: string; name: string; phone: string } | null;
  createdBy: { name: string };
}

interface InvoiceDetail extends InvoiceRow {
  notes: string | null;
  items: {
    id: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    taxRate: number;
    lineTotal: number;
  }[];
  payments: {
    id: string;
    amount: number;
    method: string;
    reference: string | null;
    paidAt: string;
  }[];
}

const statusStyles: Record<string, string> = {
  PAID: "bg-emerald-100 text-emerald-800",
  PARTIAL: "bg-amber-100 text-amber-800",
  UNPAID: "bg-rose-100 text-rose-800",
  VOID: "bg-slate-200 text-slate-600",
};

export default function InvoicesPage() {
  const { data: session } = useSession();
  const currency = session?.user?.currency ?? "INR";
  const canVoid =
    session?.user?.role === "OWNER" || session?.user?.role === "ADMIN";

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<InvoiceDetail | null>(null);

  async function loadInvoices(q = search, st = status) {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (st !== "ALL") params.set("status", st);
    const res = await fetch(`/api/invoices?${params.toString()}`);
    const data = await res.json();
    setInvoices(data.invoices ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadInvoices("", "ALL");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openDetail(id: string) {
    const res = await fetch(`/api/invoices/${id}`);
    const data = await res.json();
    if (res.ok) {
      setSelected(data.invoice);
    }
  }

  async function handleVoid(id: string, invoiceNumber: string) {
    if (!confirm(`Void invoice ${invoiceNumber} and restore stock?`)) return;
    const res = await fetch(`/api/invoices/${id}`, { method: "PATCH" });
    if (res.ok) {
      await loadInvoices();
      if (selected?.id === id) setSelected(null);
    } else {
      const data = await res.json();
      alert(data.error ?? "Could not void invoice");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Invoice & Sales History
        </h1>
        <p className="text-sm text-slate-500">
          View previous invoices, payment status, totals, and download PDFs
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadInvoices(search, status);
          }}
          className="flex flex-1 gap-2 max-w-md"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice # or customer..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Filter
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {["ALL", "PAID", "PARTIAL", "UNPAID", "VOID"].map((st) => (
            <button
              key={st}
              onClick={() => {
                setStatus(st);
                loadInvoices(search, st);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                status === st
                  ? "bg-brand-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No invoices found.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(inv.issuedAt)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {inv.customer?.name ?? "Walk-in Customer"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                          statusStyles[inv.status] ?? ""
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(inv.grandTotal, currency)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {formatCurrency(inv.paidTotal, currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openDetail(inv.id)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-600"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <a
                          href={`/api/invoices/${inv.id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-600"
                          title="Download PDF"
                        >
                          <FileDown className="h-4 w-4" />
                        </a>
                        {canVoid && inv.status !== "VOID" && (
                          <button
                            onClick={() => handleVoid(inv.id, inv.invoiceNumber)}
                            className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            title="Void Invoice"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Invoice {selected.invoiceNumber}
                </h2>
                <p className="text-xs text-slate-500">
                  Issued {formatDateTime(selected.issuedAt)} by{" "}
                  {selected.createdBy.name}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <span className="text-slate-500">Customer: </span>
                <span className="font-semibold text-slate-900">
                  {selected.customer?.name ?? "Walk-in Customer"}
                </span>
                {selected.customer?.phone && (
                  <span className="text-slate-500">
                    {" "}
                    ({selected.customer.phone})
                  </span>
                )}
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  statusStyles[selected.status] ?? ""
                }`}
              >
                {selected.status}
              </span>
            </div>

            <table className="mb-4 w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Item</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Unit Price</th>
                  <th className="py-2 text-right">Tax</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selected.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 font-medium text-slate-900">
                      {item.productName}
                    </td>
                    <td className="py-2 text-right">{item.quantity}</td>
                    <td className="py-2 text-right">
                      {formatCurrency(item.unitPrice, currency)}
                    </td>
                    <td className="py-2 text-right">{item.taxRate}%</td>
                    <td className="py-2 text-right font-semibold">
                      {formatCurrency(item.lineTotal, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1 rounded-xl bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span>{formatCurrency(selected.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Tax</span>
                <span>{formatCurrency(selected.taxTotal, currency)}</span>
              </div>
              {selected.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{formatCurrency(selected.discountTotal, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
                <span>Grand Total</span>
                <span>{formatCurrency(selected.grandTotal, currency)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Paid</span>
                <span>{formatCurrency(selected.paidTotal, currency)}</span>
              </div>
            </div>

            {selected.payments.length > 0 && (
              <div className="mt-4">
                <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                  Payments Recorded
                </h3>
                <div className="space-y-1.5">
                  {selected.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                    >
                      <span>
                        <strong>{p.method}</strong>{" "}
                        {p.reference ? `(${p.reference})` : ""} •{" "}
                        {formatDateTime(p.paidAt)}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(p.amount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <a
                href={`/api/invoices/${selected.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                <FileDown className="h-4 w-4" />
                <span>Download PDF</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
