-- Projects inside a business, several API keys per business, project webhooks,
-- and a webhook event log that points at the subscriptions it records.
-- Additive: the previous release keeps working while this is applied first.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE TABLE IF NOT EXISTS pay_projects (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid()::text,
  merchant_id varchar NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  name text NOT NULL,
  logo_url text,
  color text NOT NULL DEFAULT '#231e24' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  support_email text,
  domain text,
  domain_token text NOT NULL,
  domain_verified_at timestamptz,
  domain_method text CHECK (domain_method IN ('dns','file')),
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE INDEX IF NOT EXISTS pay_projects_merchant ON pay_projects(merchant_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS pay_projects_name ON pay_projects(merchant_id, lower(name)) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pay_projects_domain ON pay_projects(domain) WHERE domain_verified_at IS NOT NULL AND archived_at IS NULL;

-- One key per business becomes many. Existing keys keep working for the whole business.
ALTER TABLE pay_access ADD COLUMN IF NOT EXISTS id varchar NOT NULL DEFAULT gen_random_uuid()::text;
ALTER TABLE pay_access ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE pay_access ADD COLUMN IF NOT EXISTS last_used_at timestamptz;
-- CASCADE, never SET NULL: a project key must not turn into a key for the whole business.
ALTER TABLE pay_access ADD COLUMN IF NOT EXISTS project_id varchar REFERENCES pay_projects(id) ON DELETE CASCADE;
DO $keys$
DECLARE pk text; cols text[];
BEGIN
  SELECT c.conname, array_agg(a.attname::text) INTO pk, cols
  FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
  WHERE c.conrelid = 'pay_access'::regclass AND c.contype = 'p' GROUP BY c.conname;
  IF cols IS DISTINCT FROM ARRAY['id'] THEN
    IF pk IS NOT NULL THEN EXECUTE format('ALTER TABLE pay_access DROP CONSTRAINT %I', pk); END IF;
    ALTER TABLE pay_access ADD PRIMARY KEY (id);
  END IF;
END $keys$;
CREATE INDEX IF NOT EXISTS pay_access_merchant ON pay_access(merchant_id, created_at);

ALTER TABLE pay_products ADD COLUMN IF NOT EXISTS project_id varchar REFERENCES pay_projects(id) ON DELETE SET NULL;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS project_id varchar REFERENCES pay_projects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS payments_project ON payments(project_id, created_at DESC) WHERE project_id IS NOT NULL;
ALTER TABLE webhook_subscriptions ADD COLUMN IF NOT EXISTS project_id varchar REFERENCES pay_projects(id) ON DELETE CASCADE;

-- Deliveries are recorded against webhook_subscriptions, but the old key pointed at webhook_endpoints
-- and the event type list was missing events we send, so every insert was refused.
DO $hooks$
DECLARE fk record;
BEGIN
  FOR fk IN SELECT conname FROM pg_constraint
    WHERE conrelid = 'webhook_events'::regclass AND contype = 'f' AND confrelid = 'webhook_endpoints'::regclass
  LOOP EXECUTE format('ALTER TABLE webhook_events DROP CONSTRAINT %I', fk.conname); END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'webhook_events'::regclass AND contype = 'f' AND confrelid = 'webhook_subscriptions'::regclass) THEN
    -- NOT VALID keeps any older rows as they are.
    ALTER TABLE webhook_events ADD CONSTRAINT webhook_events_subscription_fk
      FOREIGN KEY (endpoint_id) REFERENCES webhook_subscriptions(id) ON DELETE CASCADE NOT VALID;
  END IF;
END $hooks$;
ALTER TABLE webhook_events ALTER COLUMN event_type TYPE text USING event_type::text;
CREATE INDEX IF NOT EXISTS webhook_events_endpoint ON webhook_events(endpoint_id, created_at DESC);

REVOKE ALL ON pay_projects FROM PUBLIC;
DO $acl$
DECLARE who text;
BEGIN
  FOREACH who IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = who) THEN EXECUTE format('REVOKE ALL ON pay_projects FROM %I', who); END IF;
  END LOOP;
END $acl$;
COMMIT;
