-- Add email system: global config, merchant email fields, and email logs
-- Non-destructive migration: all fields are nullable with defaults

-- 1. Add email fields to merchants table
ALTER TABLE merchants
ADD COLUMN IF NOT EXISTS email_enabled BOOLEAN DEFAULT false NOT NULL,
ADD COLUMN IF NOT EXISTS email_recipients_used INTEGER DEFAULT 0 NOT NULL,
ADD COLUMN IF NOT EXISTS email_recipients TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS email_plan_limit INTEGER;

-- 2. Create email_config table (platform-level settings)
CREATE TABLE IF NOT EXISTS email_config (
  id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
  email_globally_enabled BOOLEAN DEFAULT true NOT NULL,
  email_total_sent_count INTEGER DEFAULT 0 NOT NULL,
  email_daily_sent_count INTEGER DEFAULT 0 NOT NULL,
  email_monthly_sent_count INTEGER DEFAULT 0 NOT NULL,
  email_hard_limit_monthly INTEGER DEFAULT 3000 NOT NULL,
  last_daily_reset TIMESTAMP,
  last_monthly_reset TIMESTAMP,
  updated_at TIMESTAMP DEFAULT NOW() NOT NULL,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Ensure only one row exists in email_config (singleton pattern)
-- Insert default row if none exists
INSERT INTO email_config (id, email_globally_enabled, email_total_sent_count, email_daily_sent_count, email_monthly_sent_count, email_hard_limit_monthly)
SELECT 
  gen_random_uuid(),
  true,
  0,
  0,
  0,
  3000
WHERE NOT EXISTS (SELECT 1 FROM email_config);

-- 3. Create email_logs table
CREATE TABLE IF NOT EXISTS email_logs (
  id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id VARCHAR REFERENCES merchants(id),
  event_type TEXT NOT NULL,
  to_email TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  reason TEXT,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- 4. Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_email_logs_merchant_id ON email_logs(merchant_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_event_type ON email_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_email_logs_created_at ON email_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_email_logs_status ON email_logs(status);
CREATE INDEX IF NOT EXISTS idx_merchants_email_enabled ON merchants(email_enabled) WHERE email_enabled = true;

-- 5. Set email plan limits based on current premium plan
-- Premium plan: 5 recipients max
-- Enterprise plan: unlimited (NULL)
UPDATE merchants
SET 
  email_enabled = CASE 
    WHEN premium_plan = 'premium' OR premium_plan = 'enterprise' THEN true
    ELSE false
  END,
  email_plan_limit = CASE
    WHEN premium_plan = 'premium' THEN 5
    WHEN premium_plan = 'enterprise' THEN NULL
    ELSE NULL
  END
WHERE email_enabled IS NULL OR email_plan_limit IS NULL;
