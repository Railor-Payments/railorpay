-- Performance optimization for ledger_entries queries
-- Adds composite index for (merchant_id, entry_type) to speed up fee earnings queries

CREATE INDEX IF NOT EXISTS idx_ledger_entries_merchant_entry_type 
ON ledger_entries(merchant_id, entry_type);

-- This index significantly speeds up queries that filter by both merchant_id and entry_type
-- Used by /api/payouts/fee-earnings endpoint
