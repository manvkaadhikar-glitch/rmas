-- ============================================
-- RMAS Hierarchical Membership Approval System
-- Database Schema for Supabase
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- USERS TABLE - Stores approved members with roles
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    
    -- Team (5 teams as per requirement)
    team VARCHAR(50) NOT NULL CHECK (team IN ('core', 'mahila', 'yuva', 'alpsankhyak', 'scst')),
    
    -- Hierarchical Level
    level VARCHAR(50) NOT NULL CHECK (level IN ('state', 'division', 'district', 'block', 'panchayat', 'ward')),
    
    -- 16 Roles as per RMAS hierarchy
    role VARCHAR(100) NOT NULL,
    role_code VARCHAR(100) NOT NULL,
    
    -- Area information for hierarchical visibility
    state VARCHAR(100),
    division VARCHAR(100),
    district VARCHAR(100),
    block VARCHAR(100),
    panchayat VARCHAR(100),
    ward VARCHAR(100),
    
    -- Personal details from application
    mobile VARCHAR(20),
    aadhaar VARCHAR(20),
    photo_url TEXT,
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT true
);

-- ============================================
-- APPLICATIONS TABLE - Stores membership applications
-- ============================================
CREATE TABLE IF NOT EXISTS applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Personal Information
    full_name VARCHAR(255) NOT NULL,
    father_husband_name VARCHAR(255),
    dob DATE,
    gender VARCHAR(20),
    blood_group VARCHAR(10),
    education VARCHAR(100),
    occupation VARCHAR(100),
    
    -- Contact Information
    mobile VARCHAR(20) NOT NULL,
    email VARCHAR(255) NOT NULL,
    
    -- Identity Documents
    aadhaar VARCHAR(20),
    photo_url TEXT,
    docs_url TEXT,
    
    -- Address Information
    address_details TEXT,
    pincode VARCHAR(10),
    state VARCHAR(100) DEFAULT 'Bihar',
    parmandal VARCHAR(100),      -- Division
    district VARCHAR(100),
    block VARCHAR(100),
    panchayat VARCHAR(100),
    ward VARCHAR(100),
    
    -- Application Status
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'under_review')),
    
    -- Approval Details (filled when approved)
    approved_team VARCHAR(50),
    approved_level VARCHAR(50),
    approved_role VARCHAR(100),
    approved_role_code VARCHAR(100),
    approved_state VARCHAR(100),
    approved_division VARCHAR(100),
    approved_district VARCHAR(100),
    approved_block VARCHAR(100),
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMPTZ,
    rejection_reason TEXT,
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Indexes for efficient querying
    CONSTRAINT unique_aadhaar UNIQUE (aadhaar)
);

-- ============================================
-- AUDIT LOG TABLE - Track all approval actions
-- ============================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    target_id UUID,  -- Could be application_id or user_id
    target_type VARCHAR(50),
    details JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- INDEXES for efficient queries
-- ============================================
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_district ON applications(district);
CREATE INDEX IF NOT EXISTS idx_applications_block ON applications(block);
CREATE INDEX IF NOT EXISTS idx_applications_created_at ON applications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_team ON users(team);
CREATE INDEX IF NOT EXISTS idx_users_level ON users(level);
CREATE INDEX IF NOT EXISTS idx_users_district ON users(district);
CREATE INDEX IF NOT EXISTS idx_users_block ON users(block);

-- ============================================
-- ROW LEVEL SECURITY POLICIES (RLS)
-- ============================================
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Policies for applications view based on hierarchical level
-- Admins can only see applications in their jurisdiction

-- State level admin sees all applications
CREATE POLICY "State admins see all applications" ON applications
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM users
            WHERE users.id = current_setting('app.current_user_id', true)::UUID
            AND users.level = 'state'
        )
        OR 
        -- Or applications are in their area
        (applications.state IN (
            SELECT state FROM users WHERE users.id = current_setting('app.current_user_id', true)::UUID
        ))
    );

-- Division level admin sees applications in their division
CREATE POLICY "Division admins see division applications" ON applications
    FOR SELECT USING (
        applications.parmandal IN (
            SELECT division FROM users WHERE users.id = current_setting('app.current_user_id', true)::UUID
        )
        OR EXISTS (
            SELECT 1 FROM users
            WHERE users.id = current_setting('app.current_user_id', true)::UUID
            AND users.level IN ('state', 'super')
        )
    );

-- District level admin sees applications in their district
CREATE POLICY "District admins see district applications" ON applications
    FOR SELECT USING (
        applications.district IN (
            SELECT district FROM users WHERE users.id = current_setting('app.current_user_id', true)::UUID
        )
        OR EXISTS (
            SELECT 1 FROM users
            WHERE users.id = current_setting('app.current_user_id', true)::UUID
            AND users.level IN ('state', 'division', 'super')
        )
    );

-- Block level admin sees applications in their block
CREATE POLICY "Block admins see block applications" ON applications
    FOR SELECT USING (
        applications.block IN (
            SELECT block FROM users WHERE users.id = current_setting('app.current_user_id', true)::UUID
        )
        OR EXISTS (
            SELECT 1 FROM users
            WHERE users.id = current_setting('app.current_user_id', true)::UUID
            AND users.level IN ('state', 'division', 'district', 'super')
        )
    );

-- ============================================
-- FUNCTION TO UPDATE TIMESTAMP
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_applications_updated_at BEFORE UPDATE ON applications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================
-- SAMPLE DATA - Teams
-- ============================================
-- INSERT INTO teams (name, name_hi, code) VALUES
--     ('Core', 'कोर', 'core'),
--     ('Mahila', 'महिला', 'mahila'),
--     ('Yuva', 'युवा', 'yuva'),
--     ('Alpsankhyak', 'अल्पसंख्यक', 'alpsankhyak'),
--     ('SC/ST', 'SC/ST', 'scst');

-- ============================================
-- SAMPLE DATA - Roles with hierarchy
-- ============================================
-- INSERT INTO roles (name, name_hi, code, team, level_requirement, max_per_level) VALUES
--     -- Karyakarini (Executive Body)
--     ('Adhiyaksh', 'अध्यक्ष', 'adhiyaksh', 'core', 'state', 1),
--     ('Up-Adhiyaksh', 'उपाध्यक्ष', 'upadhyaksh', 'core', 'state', 4),
--     ('Sachiv', 'सचिव', 'sachiv', 'core', 'state', 1),
--     ('Sanyukt Sachiv', 'संयुक्त सचिव', 'sanyukt_sachiv', 'core', 'state', 4),
--     ('Koshadhyaksh', 'कोषाध्यक्ष', 'koshadhyaksh', 'core', 'state', 1),
--     ('Sangathan Mantri', 'संगठन मंत्री', 'sangathan_mantri', 'core', 'state', 1),
--     ('Pracharak', 'प्रचारक', 'pracharak', 'core', 'district', 1),
--     ('Media Prabhari', 'मीडिया प्रभारी', 'media_prabhari', 'core', 'district', 1),
--     ('Executive Member', 'कार्यकारिणी सदस्य', 'executive_member', 'core', 'district', 30),
--     -- Mahila Team
--     ('Mahila Adhiyaksh', 'महिला अध्यक्ष', 'mahila_adhiyaksh', 'mahila', 'district', 1),
--     ('Mahila Sachiv', 'महिला सचिव', 'mahila_sachiv', 'mahila', 'district', 1),
--     ('Mahila Sangathan Mantri', 'महिला संगठन मंत्री', 'mahila_sangathan', 'mahila', 'district', 1),
--     -- Yuva Team
--     ('Yuva Adhiyaksh', 'युवा अध्यक्ष', 'yuva_adhiyaksh', 'yuva', 'district', 1),
--     ('Yuva Sachiv', 'युवा सचिव', 'yuva_sachiv', 'yuva', 'district', 1),
--     ('Yuva Sangathan Mantri', 'युवा संगठन मंत्री', 'yuva_sangathan', 'yuva', 'district', 1),
--     -- Alpsankhyak Team
--     ('Alpsankhyak Adhiyaksh', 'अल्पसंख्यक अध्यक्ष', 'alpsankhyak_adhiyaksh', 'alpsankhyak', 'district', 1),
--     ('Alpsankhyak Sachiv', 'अल्पसंख्यक सचिव', 'alpsankhyak_sachiv', 'alpsankhyak', 'district', 1),
--     -- SC/ST Team
--     ('SC/ST Adhiyaksh', 'SC/ST अध्यक्ष', 'scst_adhiyaksh', 'scst', 'district', 1),
--     ('SC/ST Sachiv', 'SC/ST सचिव', 'scst_sachiv', 'scst', 'district', 1);

-- ============================================
-- VIEWS for admin dashboards
-- ============================================
-- View for pending applications count by district
CREATE OR REPLACE VIEW pending_applications_by_district AS
SELECT 
    district,
    block,
    COUNT(*) as pending_count
FROM applications
WHERE status = 'pending'
GROUP BY district, block;

-- View for approved members count by role
CREATE OR REPLACE VIEW members_by_role AS
SELECT 
    team,
    level,
    role,
    role_code,
    COUNT(*) as member_count
FROM users
WHERE is_active = true
GROUP BY team, level, role, role_code;

-- ============================================
-- FUNCTION TO GET ASSIGNABLE LEVELS
-- ============================================
CREATE OR REPLACE FUNCTION get_assignable_levels(admin_level VARCHAR)
RETURNS TABLE (level VARCHAR, level_order INT) AS $$
BEGIN
    RETURN QUERY
    SELECT * FROM (
        VALUES 
            ('block', 4),
            ('district', 3),
            ('division', 2),
            ('state', 1)
    ) AS levels(level, level_order)
    WHERE level_order >= (
        SELECT level_order FROM (VALUES 
            ('super', 0),
            ('state', 1),
            ('division', 2),
            ('district', 3),
            ('block', 4)
        ) AS hl(level, level_order)
        WHERE level = admin_level
    );
END;
$$ LANGUAGE plpgsql;

PRINT '✓ RMAS Database Schema created successfully!';
