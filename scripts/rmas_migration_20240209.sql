-- ============================================================================
-- RMAS MIGRATION - Add Missing Columns
-- Run this in Supabase SQL Editor to fix schema issues
-- ============================================================================

-- 1. APPLICATIONS Table - Add all missing columns
ALTER TABLE applications 
ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id),
ADD COLUMN IF NOT EXISTS approved_team VARCHAR(50),
ADD COLUMN IF NOT EXISTS approved_level VARCHAR(50),
ADD COLUMN IF NOT EXISTS approved_role VARCHAR(100),
ADD COLUMN IF NOT EXISTS approved_role_code VARCHAR(100),
ADD COLUMN IF NOT EXISTS approved_state VARCHAR(100),
ADD COLUMN IF NOT EXISTS approved_division VARCHAR(100),
ADD COLUMN IF NOT EXISTS approved_district VARCHAR(100),
ADD COLUMN IF NOT EXISTS approved_block VARCHAR(100),
ADD COLUMN IF NOT EXISTS parmandal VARCHAR(100),
ADD COLUMN IF NOT EXISTS panchayat VARCHAR(100),
ADD COLUMN IF NOT EXISTS ward VARCHAR(100);

-- 2. USERS Table - Add all missing columns
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS role_code VARCHAR(100),
ADD COLUMN IF NOT EXISTS panchayat VARCHAR(100),
ADD COLUMN IF NOT EXISTS ward VARCHAR(100),
ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id),
ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

-- 3. AUDIT_LOGS Table - Create if not exists
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    action VARCHAR(100),
    target_id UUID,
    target_type VARCHAR(50),
    details JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. MEDIA Table - Create if not exists
CREATE TABLE IF NOT EXISTS media (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    title VARCHAR(255),
    description TEXT,
    media_type VARCHAR(50),
    url TEXT,
    uploaded_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Indexes for applications
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_district ON applications(district);
CREATE INDEX IF NOT EXISTS idx_applications_block ON applications(block);
CREATE INDEX IF NOT EXISTS idx_applications_created_at ON applications(created_at DESC);

-- 6. Indexes for users
CREATE INDEX IF NOT EXISTS idx_users_team ON users(team);
CREATE INDEX IF NOT EXISTS idx_users_level ON users(level);
CREATE INDEX IF NOT EXISTS idx_users_district ON users(district);
CREATE INDEX IF NOT EXISTS idx_users_block ON users(block);

-- 7. Refresh PostgREST Schema Cache (for Supabase API)
NOTIFY pgrst, 'reload schema';

PRINT 'Migration completed successfully!';
