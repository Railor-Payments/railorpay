-- Add referral tracking columns to merchants table
ALTER TABLE merchants
ADD COLUMN IF NOT EXISTS referral_count INTEGER DEFAULT 0 NOT NULL,
ADD COLUMN IF NOT EXISTS referral_tier TEXT DEFAULT 'none' NOT NULL;

-- Backfill existing data (count used invite codes for each merchant)
UPDATE merchants m
SET referral_count = (
  SELECT COUNT(*)
  FROM invite_codes ic
  WHERE ic.created_by = m.id
  AND ic.used_by IS NOT NULL
);

-- Update tiers based on referral counts
UPDATE merchants
SET referral_tier = CASE
  WHEN referral_count >= 50 THEN 'titan'
  WHEN referral_count >= 20 THEN 'professor'
  WHEN referral_count >= 10 THEN 'master'
  WHEN referral_count >= 5 THEN 'leader'
  ELSE 'none'
END;
