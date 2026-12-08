# BillFlow — Multi-Tenant Billing Software

A production-ready, responsive multi-tenant billing, inventory, customer, and payment management SaaS application serving three independent businesses (**Client A: Supermarket**, **Client B: Restaurant**, **Client C: Mobile Shop**) from a single Next.js application and single PostgreSQL database.

---

## 1. Architecture Overview

- **Single Application & Single Server**: Next.js 15 App Router (TypeScript + Tailwind CSS) serves both the UI and REST Route Handlers (`/api/*`) on a single Node.js server.
- **Authentication**: Auth.js v5 (`next-auth`) with Credentials provider, `bcryptjs` password hashing (cost 12), and HTTP-only signed JWT sessions.
- **Defense-in-Depth Multi-Tenant Isolation**:
  1. **Never trust client `tenantId`**: Every API Route Handler calls `requireTenantContext()`, which reads the server-side Auth.js session, verifies the user's live `TenantMembership` in PostgreSQL, and enforces RBAC (`OWNER`, `ADMIN`, `CASHIER`, `STAFF`).
  2. **Application-level scoping**: Every Prisma query filters by `tenantId: ctx.tenantId`.
  3. **PostgreSQL Row-Level Security (RLS)**: `withTenantDb(tenantId, fn)` wraps every query in a transaction and executes `SELECT set_config('app.current_tenant_id', tenantId, true)`. PostgreSQL RLS policies (`prisma/rls.sql`) enforce `tenantId` isolation at the database engine level.
- **Server-side Financial Integrity**: Invoice subtotals, line taxes, grand totals, stock decrements, and payment balances are calculated and persisted atomically inside PostgreSQL transactions. PDF invoices are generated server-side via `pdf-lib`.

---

## 2. Folder Structure

```text
├── prisma/
│   ├── schema.prisma          # 8 core tables + enums + constraints
│   ├── rls.sql                # PostgreSQL Row-Level Security & check constraints
│   └── seed.ts                # Seeds Client A, B, and C with isolated data
├── src/
│   ├── app/
│   │   ├── (app)/             # Authenticated routes wrapped in AppShell
│   │   │   ├── dashboard/     # KPIs, payment breakdown, recent invoices, low stock
│   │   │   ├── products/      # Product CRUD + search + stock status
│   │   │   ├── customers/     # Customer CRUD + phone & address
│   │   │   ├── billing/       # POS bill builder + live totals + PDF link
│   │   │   ├── invoices/      # Sales/Invoice history + detail modal + PDF + void
│   │   │   ├── payments/      # Cash/UPI/Card ledger + settle open invoices
│   │   │   └── settings/      # Business settings & team members
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   ├── dashboard/route.ts
│   │   │   ├── products/route.ts & [id]/route.ts
│   │   │   ├── customers/route.ts & [id]/route.ts
│   │   │   ├── invoices/route.ts, [id]/route.ts, [id]/pdf/route.ts
│   │   │   ├── payments/route.ts
│   │   │   ├── settings/route.ts
│   │   │   └── health/route.ts
│   │   └── login/page.tsx
│   ├── components/
│   │   ├── AppShell.tsx
│   │   └── Providers.tsx
│   ├── lib/
│   │   ├── auth.config.ts     # Edge-safe Auth.js config
│   │   ├── auth.ts            # Credentials + Prisma + bcryptjs
│   │   ├── prisma.ts          # Singleton PrismaClient
│   │   ├── tenant-db.ts       # withTenantDb() RLS transaction wrapper
│   │   ├── tenant-context.ts  # requireTenantContext() + RBAC guard
│   │   ├── validators.ts      # Zod schemas
│   │   └── format.ts          # Currency & date formatters
│   └── middleware.ts          # Protects all app routes
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

---

## 3. Database Relationships

- `tenants` **1 ──< N** `tenant_memberships` **N >── 1** `users` (unique `[userId, tenantId]`, stores `role`)
- `tenants` **1 ──< N** `products` (unique `[tenantId, sku]`)
- `tenants` **1 ──< N** `customers` (unique `[tenantId, phone]`)
- `tenants` **1 ──< N** `invoices` (unique `[tenantId, invoiceNumber]`)
- `customers` **1 ──< N** `invoices` (`onDelete: SetNull`, supports walk-in bills)
- `users` **1 ──< N** `invoices` (`createdById`)
- `invoices` **1 ──< N** `invoice_items` (snapshots `productName`, `unitPrice`, `taxRate` at billing time)
- `invoices` **1 ──< N** `payments` (`CASH`, `UPI`, `CARD`, `receivedById`)

---

## 4. Setup & Migration Instructions

1. **Install dependencies** (requires Node.js 20+ and PostgreSQL 15+):
   ```bash
   npm install
   cp .env.example .env
   ```
   Update `.env` with a strong `AUTH_SECRET` (`openssl rand -base64 32`) and your PostgreSQL `DATABASE_URL`.

2. **Create a non-superuser PostgreSQL role** (so RLS is strictly enforced):
   ```sql
   CREATE USER billing_app WITH PASSWORD 'change_me_strong_password';
   CREATE DATABASE billing_saas OWNER billing_app;
   GRANT ALL PRIVILEGES ON DATABASE billing_saas TO billing_app;
   ```

3. **Run Prisma migrations & apply RLS policies**:
   ```bash
   npx prisma generate
   npx prisma migrate dev --name init
   psql "$DATABASE_URL" -f prisma/rls.sql
   ```

4. **Seed the 3 businesses (Client A, Client B, Client C)**:
   ```bash
   npx tsx prisma/seed.ts
   ```

5. **Run locally**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000/login` and use the quick-fill demo buttons (password: `Password123!`).

---

## 5. VPS Deployment Instructions (Ubuntu + Docker + Nginx/Caddy)

1. Provision a single Ubuntu 24.04 VPS with Docker and Docker Compose installed.
2. Clone the repository and configure production environment variables in `docker-compose.yml` (or `.env`).
3. Build and start the containers:
   ```bash
   docker compose up -d --build
   ```
4. Run initial migration, RLS SQL, and seed inside the running container:
   ```bash
   docker compose exec app npx prisma migrate deploy
   docker compose exec -T postgres psql -U billing_app -d billing_saas < prisma/rls.sql
   docker compose exec app npx tsx prisma/seed.ts
   ```
5. Put **Caddy** or **Nginx + Certbot** in front of `localhost:3000` for automatic HTTPS TLS termination:
   ```caddyfile
   billing.yourdomain.com {
       reverse_proxy localhost:3000
   }
   ```
