BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '8s';
CREATE TABLE IF NOT EXISTS pay_access (
  merchant_id varchar PRIMARY KEY REFERENCES merchants(id) ON DELETE CASCADE,
  digest text NOT NULL UNIQUE,
  display text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('test','live')),
  permissions text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pay_products (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid()::text,
  merchant_id varchar NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('test','live')),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  image text,
  price numeric(18,6) NOT NULL CHECK (price>0),
  destination text NOT NULL CHECK (destination IN ('USDC','USDC_BASE','USDC_SOLANA','EURC')),
  solana_wallet text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pay_products_catalog ON pay_products(merchant_id, mode, created_at DESC);
REVOKE ALL ON pay_access, pay_products FROM PUBLIC;
DO $acl$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON pay_access, pay_products FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON pay_access, pay_products FROM authenticated;
  END IF;
END $acl$;
COMMIT;
