-- Add subscription authorization fields for merchant-collectable subscriptions
-- This enables customers to authorize recurring on-chain payments

-- Add customer wallet address (for authorized subscriptions)
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS customer_wallet TEXT;

-- Add mandate signature (proof of customer authorization)
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS mandate_signature TEXT;

-- Add authorized amount (locked amount from mandate, cannot be changed)
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS authorized_amount DECIMAL(18, 6);

-- Add last billed timestamp (track when subscription was last charged)
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS last_billed_at TIMESTAMP;

-- Add index for faster queries on active subscriptions with customer wallets
CREATE INDEX IF NOT EXISTS idx_subscriptions_customer_wallet_active 
ON subscriptions(customer_wallet, status) 
WHERE customer_wallet IS NOT NULL AND status = 'active';

-- Add index for billing scheduler queries
CREATE INDEX IF NOT EXISTS idx_subscriptions_next_billing_active 
ON subscriptions(next_billing_at, status) 
WHERE status = 'active' AND customer_wallet IS NOT NULL;
