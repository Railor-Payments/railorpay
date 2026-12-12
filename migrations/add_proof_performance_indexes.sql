-- Migration: Add performance indexes for payment proofs and webhook subscriptions
-- These indexes significantly improve query performance for proof and subscription endpoints

-- Index for payment_proofs.payment_id (used in getPaymentProof)
CREATE INDEX IF NOT EXISTS idx_payment_proofs_payment_id ON payment_proofs(payment_id);

-- Index for webhook_subscriptions.merchant_id (used in getWebhookSubscriptions)
CREATE INDEX IF NOT EXISTS idx_webhook_subscriptions_merchant_id ON webhook_subscriptions(merchant_id);

-- Composite index for faster lookups with active status
CREATE INDEX IF NOT EXISTS idx_webhook_subscriptions_merchant_active ON webhook_subscriptions(merchant_id, active) WHERE active = true;
