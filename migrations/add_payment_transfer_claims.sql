CREATE TABLE IF NOT EXISTS payment_transfer_claims (
  tx_hash text PRIMARY KEY,
  payment_id varchar NOT NULL REFERENCES payments(id)
);
