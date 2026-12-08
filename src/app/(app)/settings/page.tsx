"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Shield } from "lucide-react";

interface Member {
  id: string;
  role: string;
  user: { id: string; name: string; email: string; isActive: boolean };
}

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    slug: "",
    businessType: "",
    currency: "INR",
    taxRate: "0",
    invoicePrefix: "INV",
    phone: "",
    email: "",
    taxId: "",
    address: "",
  });

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.tenant) {
          setForm({
            name: data.tenant.name ?? "",
            slug: data.tenant.slug ?? "",
            businessType: data.tenant.businessType ?? "",
            currency: data.tenant.currency ?? "INR",
            taxRate: String(data.tenant.taxRate ?? 0),
            invoicePrefix: data.tenant.invoicePrefix ?? "INV",
            phone: data.tenant.phone ?? "",
            email: data.tenant.email ?? "",
            taxId: data.tenant.taxId ?? "",
            address: data.tenant.address ?? "",
          });
          setMembers(data.members ?? []);
          setCanEdit(
            data.currentUserRole === "OWNER" ||
              data.currentUserRole === "ADMIN"
          );
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          currency: form.currency,
          taxRate: Number(form.taxRate),
          invoicePrefix: form.invoicePrefix,
          phone: form.phone || null,
          email: form.email || null,
          taxId: form.taxId || null,
          address: form.address || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update settings");
      } else {
        setSavedMsg("Business settings updated successfully.");
      }
    } catch {
      setError("Network error while saving settings");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="text-sm text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Business Settings</h1>
        <p className="text-sm text-slate-500">
          Configure invoice details, tax defaults, and review workspace members
        </p>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Business Name *
            </label>
            <input
              required
              disabled={!canEdit}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Workspace Slug (read-only)
            </label>
            <input
              disabled
              value={`${form.slug} (${form.businessType})`}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Currency *
            </label>
            <input
              required
              disabled={!canEdit}
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Default Tax Rate (%)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              disabled={!canEdit}
              value={form.taxRate}
              onChange={(e) => setForm({ ...form, taxRate: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Invoice Prefix *
            </label>
            <input
              required
              disabled={!canEdit}
              value={form.invoicePrefix}
              onChange={(e) =>
                setForm({ ...form, invoicePrefix: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Business Phone
            </label>
            <input
              disabled={!canEdit}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Business Email
            </label>
            <input
              type="email"
              disabled={!canEdit}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Tax / GST ID
            </label>
            <input
              disabled={!canEdit}
              value={form.taxId}
              onChange={(e) => setForm({ ...form, taxId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Business Address
          </label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>

        {canEdit ? (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Only OWNER or ADMIN roles can modify business settings.
          </p>
        )}
      </form>

      {/* Team Members */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Shield className="h-4 w-4 text-brand-600" />
          <h2 className="text-base font-bold text-slate-900">
            Authorized Workspace Members
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between py-2.5 text-sm"
            >
              <div>
                <div className="font-medium text-slate-900">{m.user.name}</div>
                <div className="text-xs text-slate-500">{m.user.email}</div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {m.role}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
