-- Add premium usage tracking table
-- Tracks premium feature usage for analytics

CREATE TABLE IF NOT EXISTS premium_usage_logs (
  id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id VARCHAR NOT NULL REFERENCES merchants(id),
  feature_type TEXT NOT NULL, -- "qr_branding", "upi_access", "analytics", "fee_savings"
  usage_count INTEGER DEFAULT 1 NOT NULL,
  metadata TEXT, -- JSON string for additional context
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Add index for analytics queries
CREATE INDEX IF NOT EXISTS idx_premium_usage_logs_merchant_created 
ON premium_usage_logs(merchant_id, created_at);

CREATE INDEX IF NOT EXISTS idx_premium_usage_logs_feature_type 
ON premium_usage_logs(feature_type, created_at);
