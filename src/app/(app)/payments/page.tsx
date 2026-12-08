"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Plus, X, Banknote, Smartphone, CreditCard } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/format";

interface PaymentRow {
  id: string;
  amount: number;
  method: "CASH" | "UPI" | "CARD";
  reference: string | null;
  notes: string | null;
  paidAt: string;
  invoice: {
    id: string;
    invoiceNumber: string;
    grandTotal: number;
    customer: { name: string; phone: string } | null;
  };
  receivedBy: { name: string };
}

interface UnpaidInvoice {
  id: string;
  invoiceNumber: string;
  grandTotal: number;
  paidTotal: number;
  customer: { name: string } | null;
}

const methodIcon = {
  CASH: Banknote,
  UPI: Smartphone,
  CARD: CreditCard,
};

export default function PaymentsPage() {
  const { data: session } = useSession();
  const currency = session?.user?.currency ?? "INR";

  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [unpaidInvoices, setUnpaidInvoices] = useState<UnpaidInvoice[]>([]);
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"CASH" | "UPI" | "CARD">("CASH");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function loadData(filter = methodFilter) {
    setLoading(true);
    const [pRes, invRes] = await Promise.all([
      fetch(
        `/api/payments${filter !== "ALL" ? `?method=${filter}` : ""}`
      ),
      fetch("/api/invoices"),
    ]);
    const pData = await pRes.json();
    const invData = await invRes.json();

    setPayments(pData.payments ?? []);
    const openInvoices = (invData.invoices ?? []).filter(
      (i: UnpaidInvoice & { status: string }) =>
        i.status === "UNPAID" || i.status === "PARTIAL"
    );
    setUnpaidInvoices(openInvoices);
    setLoading(false);
  }

  useEffect(() => {
    loadData("ALL");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openModal() {
    setError(null);
    setInvoiceId(unpaidInvoices[0]?.id ?? "");
    if (unpaidInvoices[0]) {
      const rem = unpaidInvoices[0].grandTotal - unpaidInvoices[0].paidTotal;
      setAmount(rem.toFixed(2));
    } else {
      setAmount("");
    }
    setMethod("CASH");
    setReference("");
    setNotes("");
    setModalOpen(true);
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId,
          amount: Number(amount),
          method,
          reference: reference || null,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to record payment");
      } else {
        setModalOpen(false);
        await loadData();
      }
    } catch {
      setError("Network error while recording payment");
    } finally {
      setSaving(false);
    }
  }

  const totalShown = payments.reduce((acc, p) => acc + p.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
          <p className="text-sm text-slate-500">
            Track Cash, UPI, and Card collections and settle open invoices
          </p>
        </div>
        <button
          onClick={openModal}
          disabled={unpaidInvoices.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          <span>Record Payment</span>
        </button>
      </div>

      {/* Filter & Summary */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5">
          {["ALL", "CASH", "UPI", "CARD"].map((m) => (
            <button
              key={m}
              onClick={() => {
                setMethodFilter(m);
                loadData(m);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                methodFilter === m
                  ? "bg-brand-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm">
          <span className="text-slate-500">Total Collected: </span>
          <span className="font-bold text-slate-900">
            {formatCurrency(totalShown, currency)}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Received By</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading payments...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No payment records found.
                  </td>
                </tr>
              ) : (
                payments.map((p) => {
                  const Icon = methodIcon[p.method];
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(p.paidAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {p.invoice.invoiceNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {p.invoice.customer?.name ?? "Walk-in Customer"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          <Icon className="h-3.5 w-3.5" />
                          {p.method}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {p.reference ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {p.receivedBy.name}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">
                        {formatCurrency(p.amount, currency)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Record Payment
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleRecordPayment} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Open Invoice *
                </label>
                <select
                  required
                  value={invoiceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setInvoiceId(id);
                    const inv = unpaidInvoices.find((i) => i.id === id);
                    if (inv) {
                      setAmount((inv.grandTotal - inv.paidTotal).toFixed(2));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {unpaidInvoices.map((inv) => {
                    const rem = inv.grandTotal - inv.paidTotal;
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} —{" "}
                        {inv.customer?.name ?? "Walk-in"} (Due:{" "}
                        {formatCurrency(rem, currency)})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Payment Method *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["CASH", "UPI", "CARD"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`rounded-lg border py-2 text-xs font-semibold ${
                        method === m
                          ? "border-brand-600 bg-brand-50 text-brand-700"
                          : "border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Amount ({currency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Reference (UPI ID / Card Ref)
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
