"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  IndianRupee,
  FileText,
  AlertCircle,
  Package,
  Users,
  PlusCircle,
} from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/format";

interface DashboardData {
  tenant: { name: string; businessType: string; currency: string };
  kpis: {
    totalBilled: number;
    totalCollected: number;
    outstandingBalance: number;
    totalInvoices: number;
    unpaidInvoicesCount: number;
    productCount: number;
    customerCount: number;
  };
  paymentBreakdown: { method: string; total: number; count: number }[];
  recentInvoices: {
    id: string;
    invoiceNumber: string;
    customerName: string;
    status: string;
    grandTotal: number;
    paidTotal: number;
    issuedAt: string;
  }[];
  lowStockProducts: {
    id: string;
    name: string;
    sku: string;
    stock: number;
    unit: string;
  }[];
}

const statusStyles: Record<string, string> = {
  PAID: "bg-emerald-100 text-emerald-800",
  PARTIAL: "bg-amber-100 text-amber-800",
  UNPAID: "bg-rose-100 text-rose-800",
  VOID: "bg-slate-200 text-slate-600",
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Failed to load dashboard metrics.
      </div>
    );
  }

  const cur = data.tenant.currency;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {data.tenant.name}
          </h1>
          <p className="text-sm text-slate-500">
            Real-time billing overview for your business workspace
          </p>
        </div>
        <Link
          href="/billing"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Create New Bill</span>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Billed
            </span>
            <IndianRupee className="h-4 w-4 text-brand-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrency(data.kpis.totalBilled, cur)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Collected: {formatCurrency(data.kpis.totalCollected, cur)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Outstanding Due
            </span>
            <AlertCircle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-600">
            {formatCurrency(data.kpis.outstandingBalance, cur)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {data.kpis.unpaidInvoicesCount} unpaid/partial invoices
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Invoices
            </span>
            <FileText className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {data.kpis.totalInvoices}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Active billing records
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Catalog & Customers
            </span>
            <Package className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {data.kpis.productCount}{" "}
            <span className="text-sm font-normal text-slate-500">items</span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <Users className="h-3.5 w-3.5" />
            <span>{data.kpis.customerCount} registered customers</span>
          </div>
        </div>
      </div>

      {/* Payment Breakdown & Low Stock */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">
            Payments by Method
          </h2>
          <div className="mt-4 space-y-3">
            {["CASH", "UPI", "CARD"].map((method) => {
              const found = data.paymentBreakdown.find(
                (p) => p.method === method
              );
              return (
                <div
                  key={method}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      {method}
                    </div>
                    <div className="text-xs text-slate-500">
                      {found?.count ?? 0} transactions
                    </div>
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {formatCurrency(found?.total ?? 0, cur)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Invoices
            </h2>
            <Link
              href="/invoices"
              className="text-xs font-medium text-brand-600 hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Total</th>
                  <th className="py-2 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentInvoices.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-6 text-center text-xs text-slate-400"
                    >
                      No invoices yet. Create your first bill!
                    </td>
                  </tr>
                ) : (
                  data.recentInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {inv.customerName}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            statusStyles[inv.status] ?? ""
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-slate-900">
                        {formatCurrency(inv.grandTotal, cur)}
                      </td>
                      <td className="py-2.5 text-right text-xs text-slate-500">
                        {formatDateTime(inv.issuedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Low Stock Alert */}
      {data.lowStockProducts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5">
          <h2 className="text-sm font-semibold text-amber-900">
            Low Stock Products (10 or fewer remaining)
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.lowStockProducts.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-900">
                    {p.name}
                  </div>
                  <div className="text-xs text-slate-500">{p.sku}</div>
                </div>
                <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  {p.stock} {p.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
