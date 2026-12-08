"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Store, UtensilsCrossed, Smartphone, Lock, Mail } from "lucide-react";

const DEMO_TENANTS = [
  {
    label: "Client A — Supermarket",
    email: "owner@freshmart.test",
    password: "Password123!",
    slug: "freshmart-supermarket",
    icon: Store,
    accent: "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
  },
  {
    label: "Client B — Restaurant",
    email: "owner@spicegarden.test",
    password: "Password123!",
    slug: "spice-garden-restaurant",
    icon: UtensilsCrossed,
    accent: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
  },
  {
    label: "Client C — Mobile Shop",
    email: "owner@techzone.test",
    password: "Password123!",
    slug: "techzone-mobiles",
    icon: Smartphone,
    accent: "border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tenantSlug, setTenantSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await signIn("credentials", {
        email,
        password,
        tenantSlug: tenantSlug.trim() || undefined,
        redirect: false,
      });

      if (res?.error) {
        setError("Invalid email, password, or business workspace.");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demo: (typeof DEMO_TENANTS)[number]) {
    setEmail(demo.email);
    setPassword(demo.password);
    setTenantSlug(demo.slug);
    setError(null);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/60 bg-white p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold text-white shadow">
            BF
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            BillFlow Multi-Tenant
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in to your isolated business billing workspace
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@business.com"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Workspace Slug{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              value={tenantSlug}
              onChange={(e) => setTenantSlug(e.target.value)}
              placeholder="e.g. freshmart-supermarket"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Demo Seeded Workspaces (Quick Fill)
          </p>
          <div className="space-y-2">
            {DEMO_TENANTS.map((demo) => {
              const Icon = demo.icon;
              return (
                <button
                  key={demo.slug}
                  type="button"
                  onClick={() => fillDemo(demo)}
                  className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${demo.accent}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1">{demo.label}</span>
                  <span className="text-[11px] opacity-75">Fill</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
