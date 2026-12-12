-- Migration: Add address fields to merchant_profiles table
-- Date: 2024
-- Description: Adds optional business address fields (address_line1, address_line2, city, state, postal_code) to merchant profiles

ALTER TABLE merchant_profiles 
ADD COLUMN IF NOT EXISTS address_line1 TEXT,
ADD COLUMN IF NOT EXISTS address_line2 TEXT,
ADD COLUMN IF NOT EXISTS city TEXT,
ADD COLUMN IF NOT EXISTS state TEXT,
ADD COLUMN IF NOT EXISTS postal_code TEXT;

-- Note: This migration should be run if the columns don't exist
-- The schema change is defined in shared/schema.ts
-- After running this, you can also run `npm run db:push` to ensure schema sync
