-- PostgreSQL Row-Level Security (RLS) for Multi-Tenant Isolation
-- Run after `prisma migrate deploy` or `prisma db push`.

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'products',
    'customers',
    'invoices',
    'invoice_items',
    'payments'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I
       USING ("tenantId" = current_setting(''app.current_tenant_id'', true))
       WITH CHECK ("tenantId" = current_setting(''app.current_tenant_id'', true));',
      tbl
    );
  END LOOP;
END $$;

-- Protect tenant_memberships by either active tenantId or authenticating userId
ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS membership_isolation_policy ON tenant_memberships;
CREATE POLICY membership_isolation_policy ON tenant_memberships
  USING (
    "tenantId" = current_setting('app.current_tenant_id', true)
    OR "userId" = current_setting('app.current_user_id', true)
  )
  WITH CHECK (
    "tenantId" = current_setting('app.current_tenant_id', true)
  );

-- Helpful non-negative and positive check constraints
ALTER TABLE products DROP CONSTRAINT IF EXISTS chk_products_price_nonneg;
ALTER TABLE products ADD CONSTRAINT chk_products_price_nonneg CHECK (price >= 0);

ALTER TABLE products DROP CONSTRAINT IF EXISTS chk_products_stock_nonneg;
ALTER TABLE products ADD CONSTRAINT chk_products_stock_nonneg CHECK (stock >= 0);

ALTER TABLE invoice_items DROP CONSTRAINT IF EXISTS chk_invoice_items_qty_pos;
ALTER TABLE invoice_items ADD CONSTRAINT chk_invoice_items_qty_pos CHECK (quantity > 0);

ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_amount_pos;
ALTER TABLE payments ADD CONSTRAINT chk_payments_amount_pos CHECK (amount > 0);
