-- Migration: Add platform fee fields to payments table
-- Date: 2024
-- Description: Adds platformFee, netMerchantAmount, and platformFeeWallet fields
--              to track platform fee collection on payments

ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS platform_fee DECIMAL(18, 6);

ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS net_merchant_amount DECIMAL(18, 6);

ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS platform_fee_wallet TEXT;

-- Note: This migration should be run if the columns don't exist
-- The schema change is defined in shared/schema.ts
-- After running this, you can also run `npm run db:push` to ensure schema sync
