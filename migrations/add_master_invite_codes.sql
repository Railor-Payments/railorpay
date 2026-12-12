-- Migration: Add MASTER invite code type and usage tracking
-- This adds support for reusable invite codes that can onboard multiple users

-- Step 1: Add MASTER to the invite_code_type enum
ALTER TYPE invite_code_type ADD VALUE IF NOT EXISTS 'MASTER';

-- Step 2: Add usage tracking columns to invite_codes table
ALTER TABLE invite_codes 
ADD COLUMN IF NOT EXISTS usage_count INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS max_usages INTEGER; -- NULL means unlimited for MASTER codes
