-- Add premium subscription fields to merchants table
-- Non-destructive migration: all fields are nullable with defaults

ALTER TABLE merchants
ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT false NOT NULL,
ADD COLUMN IF NOT EXISTS premium_status TEXT DEFAULT 'inactive' NOT NULL,
ADD COLUMN IF NOT EXISTS premium_plan TEXT DEFAULT 'free' NOT NULL,
ADD COLUMN IF NOT EXISTS premium_currency TEXT,
ADD COLUMN IF NOT EXISTS premium_started_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS premium_expires_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS premium_subscription_id TEXT,
ADD COLUMN IF NOT EXISTS premium_payment_link_id TEXT,
ADD COLUMN IF NOT EXISTS premium_last_verified_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS premium_customer_email TEXT,
ADD COLUMN IF NOT EXISTS premium_tx_hash_last TEXT;

-- Add check constraint for premium_status
ALTER TABLE merchants
DROP CONSTRAINT IF EXISTS merchants_premium_status_check;

ALTER TABLE merchants
ADD CONSTRAINT merchants_premium_status_check 
CHECK (premium_status IN ('inactive', 'active', 'past_due', 'canceled', 'expired'));

-- Add check constraint for premium_plan
ALTER TABLE merchants
DROP CONSTRAINT IF EXISTS merchants_premium_plan_check;

ALTER TABLE merchants
ADD CONSTRAINT merchants_premium_plan_check 
CHECK (premium_plan IN ('free', 'premium', 'enterprise'));

-- Backfill existing merchants as free
UPDATE merchants
SET 
  is_premium = false,
  premium_status = 'inactive',
  premium_plan = 'free'
WHERE is_premium IS NULL OR premium_status IS NULL OR premium_plan IS NULL;

-- Add index for premium expiry checks (used by cron job)
CREATE INDEX IF NOT EXISTS idx_merchants_premium_expires_at 
ON merchants(premium_expires_at) 
WHERE is_premium = true;

-- Add index for premium subscription lookup
CREATE INDEX IF NOT EXISTS idx_merchants_premium_subscription_id 
ON merchants(premium_subscription_id) 
WHERE premium_subscription_id IS NOT NULL;
