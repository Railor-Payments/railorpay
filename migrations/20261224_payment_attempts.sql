-- Remembers a checkout the customer has started, so a paid order is confirmed even if their page closes.
-- Additive: the previous release keeps working while this is applied first.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
CREATE TABLE IF NOT EXISTS payment_attempts (
  payment_id varchar NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  payer_wallet text NOT NULL,
  payer_signature text,
  fee_tx_hash text,
  tx_hash text,
  start_block bigint,
  customer_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz,
  closed_at timestamptz,
  note text,
  PRIMARY KEY (payment_id, payer_wallet)
);
CREATE INDEX IF NOT EXISTS payment_attempts_open ON payment_attempts(updated_at) WHERE closed_at IS NULL;
REVOKE ALL ON payment_attempts FROM PUBLIC;
DO $acl$
DECLARE who text;
BEGIN
  FOREACH who IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = who) THEN EXECUTE format('REVOKE ALL ON payment_attempts FROM %I', who); END IF;
  END LOOP;
END $acl$;
COMMIT;
