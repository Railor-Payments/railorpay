-- Create invite_code_type enum
CREATE TYPE invite_code_type AS ENUM ('ADMIN_BOOTSTRAP', 'ADMIN_GENERATED', 'USER_GENERATED');

-- Create invite_codes table
CREATE TABLE IF NOT EXISTS invite_codes (
  id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT NOT NULL UNIQUE,
  raw_code TEXT, -- Only stored temporarily at creation, never logged
  type invite_code_type NOT NULL,
  created_by_user_id VARCHAR REFERENCES users(id),
  created_by_admin_id VARCHAR REFERENCES admin_users(id),
  used_by_user_id VARCHAR REFERENCES users(id),
  wallet_address_used TEXT,
  expires_at TIMESTAMP,
  used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_invite_codes_code_hash ON invite_codes(code_hash);
CREATE INDEX IF NOT EXISTS idx_invite_codes_created_by_user_id ON invite_codes(created_by_user_id);
CREATE INDEX IF NOT EXISTS idx_invite_codes_created_by_admin_id ON invite_codes(created_by_admin_id);
CREATE INDEX IF NOT EXISTS idx_invite_codes_used_by_user_id ON invite_codes(used_by_user_id);
CREATE INDEX IF NOT EXISTS idx_invite_codes_wallet_address_used ON invite_codes(wallet_address_used);
CREATE INDEX IF NOT EXISTS idx_invite_codes_created_at ON invite_codes(created_at);
CREATE INDEX IF NOT EXISTS idx_invite_codes_type ON invite_codes(type);
