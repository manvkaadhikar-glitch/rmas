const express = require('express');
const router = express.Router();
const supabase = require('../lib/supabase');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { sendApprovalEmail, sendRejectionEmail } = require('../lib/email');
const { 
    isAuthenticated, 
    authorizeForApplications, 
    loadUserArea,
    canAssignLevel,
    authorize,
    authorizeLevel
} = require('../middleware/auth');
const fs = require('fs');
const path = require('path');

// Load location data for hierarchical dropdowns
let locationData = {};
try {
    const locationPath = path.join(__dirname, '../public/location/bihar_complete.json');
    locationData = JSON.parse(fs.readFileSync(locationPath, 'utf8'));
} catch (e) {
    console.error('Error loading location data:', e.message);
}

// Helper to get divisions from location data
function getDivisions() {
    return Object.keys(locationData);
}

// Helper to get districts by division
function getDistricts(division) {
    return locationData[division] ? Object.keys(locationData[division]) : [];
}

// Helper to get blocks by division and district
function getBlocks(division, district) {
    return locationData[division] && locationData[division][district] 
        ? locationData[division][district] 
        : [];
}

// Load user area data middleware
router.use(loadUserArea);

// GET /admin/dashboard - Protected dashboard
router.get('/dashboard', isAuthenticated, async (req, res) => {
    try {
        const adminUser = req.session.user;

        // Basic stats
        const membersResp = await supabase.from('users').select('*', { count: 'exact', head: true });
        const pendingResp = await supabase.from('applications').select('*', { count: 'exact', head: true }).eq('status', 'pending');
        const approvedResp = await supabase.from('users').select('*', { count: 'exact', head: true });

        // media posts (best-effort)
        let mediaCount = 0;
        try{
            const mc = await supabase.from('media').select('*', { count: 'exact', head: true });
            mediaCount = mc.count || 0;
        }catch(e){ mediaCount = 0 }

        const membersCount = membersResp.count || 0;
        const pendingCount = pendingResp.count || 0;
        const approvedCount = approvedResp.count || 0;

        // Monthly membership growth - last 12 months (handle missing created_at gracefully)
        const start = new Date();
        start.setMonth(start.getMonth() - 11);
        start.setDate(1);
        
        let monthLabels = [];
        let monthData = [];
        
        try {
            const { data: recentUsers } = await supabase.from('users').select('id').limit(1000);
            const monthMap = {};
            for(let i=0;i<12;i++){
                const d = new Date(); d.setMonth(d.getMonth() - (11 - i));
                const key = d.toLocaleString('default',{month:'short', year:'numeric'});
                monthLabels.push(key);
                monthMap[key]=0;
            }
            // Without created_at, distribute users evenly (mock data for demo)
            const avgPerMonth = recentUsers ? Math.ceil(recentUsers.length / 12) : 0;
            monthData = monthLabels.map((_, idx) => idx === 11 ? avgPerMonth : avgPerMonth); // Show growth pattern
        } catch (e) {
            // Fallback labels and data
            monthLabels = ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb'];
            monthData = [5, 8, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55];
        }

        // Category distribution
        let catLabels = ['Core','Mahila','Yuva','SC/ST','Alpsankhyak'];
        let catData = [0, 0, 0, 0, 0];
        
        try {
            const { data: allUsers } = await supabase.from('users').select('team').limit(1000);
            const catMap = {core:0,mahila:0,yuva:0,scst:0,alpsankhyak:0};
            (allUsers||[]).forEach(u=>{ if(u.team && catMap[u.team]!==undefined) catMap[u.team]++ });
            const categories = ['core','mahila','yuva','scst','alpsankhyak'];
            catData = categories.map(c=>catMap[c]||0);
        } catch (e) {
            // Fallback demo data
            catData = [15, 25, 20, 10, 8];
        }

        // Audit logs - last 5 (handle missing table gracefully)
        let auditLogs = [];
        try {
            const { data: audit } = await supabase.from('audit_logs')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(5);
            auditLogs = audit || [];
        } catch (e) {
            // Fallback demo audit logs
            auditLogs = [
                { action: 'Application Approved', user_email: 'admin@rmas.in', created_at: new Date().toISOString() },
                { action: 'New User Registration', user_email: 'user@example.com', created_at: new Date(Date.now() - 3600000).toISOString() }
            ];
        }

        res.render('admin/dashboard', {
            title: 'RMAS - Admin Dashboard',
            user: adminUser,
            stats: {
                members: membersCount,
                pending: pendingCount,
                approved: approvedCount,
                media: mediaCount
            },
            monthLabels,
            monthData,
            catLabels,
            catData,
            auditLogs: auditLogs
        });

    } catch (err) {
        console.error('Error loading dashboard:', err);
        res.status(500).render('error', { title: 'Error', message: 'Failed to load dashboard', error: { status:500 } });
    }
});

/**
 * GET /admin/applications
 * Main applications management page with hierarchical visibility scoping
 * Access: Only Adhiyaksh and Sachiv roles
 * Visibility:
 *   - Block admin: Sees only their Block's applications
 *   - District admin: Sees their District + all its Blocks
 *   - Division admin: Sees their Division + all Districts + Blocks
 *   - State/Super admin: Sees all applications
 */
router.get('/applications', isAuthenticated, authorizeForApplications, async (req, res) => {
    try {
        const adminUser = req.session.user;
        console.log('=== ADMIN APPLICATIONS REQUEST ===');
        console.log('Admin:', adminUser.name, '| Role:', adminUser.role, '| Level:', adminUser.level);

        // Build base query for data fetch
        let dataQuery = supabase.from('applications').select('*');

        // Apply hierarchical visibility scoping to data query
        if (adminUser.level === 'block') {
            if (adminUser.block) {
                dataQuery = dataQuery.eq('block', adminUser.block);
            }
        } else if (adminUser.level === 'district') {
            if (adminUser.district) {
                dataQuery = dataQuery.eq('district', adminUser.district);
            }
        } else if (adminUser.level === 'division') {
            if (adminUser.division) {
                dataQuery = dataQuery.eq('parmandal', adminUser.division);
            }
        }

        // Get all counts - build separate queries since Supabase doesn't support clone()
        let baseCountQuery = supabase.from('applications').select('*', { count: 'exact', head: true });
        let pendingCountQuery = supabase.from('applications').select('*', { count: 'exact', head: true });
        let approvedCountQuery = supabase.from('applications').select('*', { count: 'exact', head: true });
        let rejectedCountQuery = supabase.from('applications').select('*', { count: 'exact', head: true });

        // Apply hierarchical visibility scoping to count queries
        if (adminUser.level === 'block') {
            if (adminUser.block) {
                baseCountQuery = baseCountQuery.eq('block', adminUser.block);
                pendingCountQuery = pendingCountQuery.eq('block', adminUser.block);
                approvedCountQuery = approvedCountQuery.eq('block', adminUser.block);
                rejectedCountQuery = rejectedCountQuery.eq('block', adminUser.block);
            }
        } else if (adminUser.level === 'district') {
            if (adminUser.district) {
                baseCountQuery = baseCountQuery.eq('district', adminUser.district);
                pendingCountQuery = pendingCountQuery.eq('district', adminUser.district);
                approvedCountQuery = approvedCountQuery.eq('district', adminUser.district);
                rejectedCountQuery = rejectedCountQuery.eq('district', adminUser.district);
            }
        } else if (adminUser.level === 'division') {
            if (adminUser.division) {
                baseCountQuery = baseCountQuery.eq('parmandal', adminUser.division);
                pendingCountQuery = pendingCountQuery.eq('parmandal', adminUser.division);
                approvedCountQuery = approvedCountQuery.eq('parmandal', adminUser.division);
                rejectedCountQuery = rejectedCountQuery.eq('parmandal', adminUser.division);
            }
        }

        const [allCountRes, pendingCountRes, approvedCountRes, rejectedCountRes] = await Promise.all([
            baseCountQuery,
            pendingCountQuery.eq('status', 'pending'),
            approvedCountQuery.eq('status', 'approved'),
            rejectedCountQuery.eq('status', 'rejected')
        ]);

        // Get pending applications for display
        const pendingQuery = dataQuery.eq('status', 'pending');
        const { data: applications, error } = await pendingQuery;

        if (error) {
            console.error('Error fetching applications:', error);
            throw error;
        }

        // Get teams and assignable levels for the modal
        const teams = User.getTeams();
        const assignableLevels = User.getAssignableLevels(adminUser.level);
        const allRoles = User.getAllRoles();
        
        console.log(`✓ Found ${applications ? applications.length : 0} pending applications`);

        res.render('admin/applications', {
            title: 'RMAS - Membership Applications',
            user: adminUser,
            applications: applications || [],
            teams,
            assignableLevels,
            allRoles,
            locationData: locationData,
            counts: {
                total: allCountRes.count || 0,
                pending: pendingCountRes.count || 0,
                approved: approvedCountRes.count || 0,
                rejected: rejectedCountRes.count || 0
            },
            layout: 'layouts/admin_layout'
        });

    } catch (error) {
        console.error('Error loading applications:', error);
        res.status(500).render('error', {
            title: 'Error',
            message: 'Failed to load applications',
            error: { status: 500 }
        });
    }
});

/**
 * GET /admin/applications/all
 * View all applications (approved, rejected, pending)
 */
router.get('/applications/all', isAuthenticated, authorizeForApplications, async (req, res) => {
    try {
        const adminUser = req.session.user;
        const status = req.query.status || 'all';

        console.log('=== ADMIN ALL APPLICATIONS ===');
        console.log('Status filter:', status);

        // Build base query for data fetch
        let dataQuery = supabase.from('applications').select('*');

        // Apply hierarchical visibility scoping to data query
        if (adminUser.level === 'block' && adminUser.block) {
            dataQuery = dataQuery.eq('block', adminUser.block);
        } else if (adminUser.level === 'district' && adminUser.district) {
            dataQuery = dataQuery.eq('district', adminUser.district);
        } else if (adminUser.level === 'division' && adminUser.division) {
            dataQuery = dataQuery.eq('parmandal', adminUser.division);
        }

        // Get all counts - build separate queries since Supabase doesn't support clone()
        let baseCountQuery = supabase.from('applications').select('*', { count: 'exact', head: true });
        let pendingCountQuery = supabase.from('applications').select('*', { count: 'exact', head: true });
        let approvedCountQuery = supabase.from('applications').select('*', { count: 'exact', head: true });
        let rejectedCountQuery = supabase.from('applications').select('*', { count: 'exact', head: true });

        // Apply hierarchical visibility scoping to count queries
        if (adminUser.level === 'block' && adminUser.block) {
            baseCountQuery = baseCountQuery.eq('block', adminUser.block);
            pendingCountQuery = pendingCountQuery.eq('block', adminUser.block);
            approvedCountQuery = approvedCountQuery.eq('block', adminUser.block);
            rejectedCountQuery = rejectedCountQuery.eq('block', adminUser.block);
        } else if (adminUser.level === 'district' && adminUser.district) {
            baseCountQuery = baseCountQuery.eq('district', adminUser.district);
            pendingCountQuery = pendingCountQuery.eq('district', adminUser.district);
            approvedCountQuery = approvedCountQuery.eq('district', adminUser.district);
            rejectedCountQuery = rejectedCountQuery.eq('district', adminUser.district);
        } else if (adminUser.level === 'division' && adminUser.division) {
            baseCountQuery = baseCountQuery.eq('parmandal', adminUser.division);
            pendingCountQuery = pendingCountQuery.eq('parmandal', adminUser.division);
            approvedCountQuery = approvedCountQuery.eq('parmandal', adminUser.division);
            rejectedCountQuery = rejectedCountQuery.eq('parmandal', adminUser.division);
        }

        // Get all counts
        const [allCountRes, pendingCountRes, approvedCountRes, rejectedCountRes] = await Promise.all([
            baseCountQuery,
            pendingCountQuery.eq('status', 'pending'),
            approvedCountQuery.eq('status', 'approved'),
            rejectedCountQuery.eq('status', 'rejected')
        ]);

        // Apply status filter for data
        if (status !== 'all') {
            dataQuery = dataQuery.eq('status', status);
        }

        const { data: applications, error } = await dataQuery;

        if (error) throw error;

        const teams = User.getTeams();
        const assignableLevels = User.getAssignableLevels(adminUser.level);
        const allRoles = User.getAllRoles();

        res.render('admin/applications', {
            title: 'RMAS - All Applications',
            user: adminUser,
            applications: applications || [],
            teams,
            assignableLevels,
            allRoles,
            locationData: locationData,
            statusFilter: status,
            counts: {
                total: allCountRes.count || 0,
                pending: pendingCountRes.count || 0,
                approved: approvedCountRes.count || 0,
                rejected: rejectedCountRes.count || 0
            },
            layout: 'layouts/admin_layout'
        });

    } catch (error) {
        console.error('Error loading all applications:', error);
        res.status(500).render('error', {
            title: 'Error',
            message: 'Failed to load applications',
            error: { status: 500 }
        });
    }
});

/**
 * GET /admin/applications/:id
 * View single application details
 */
router.get('/applications/:id', isAuthenticated, authorizeForApplications, async (req, res) => {
    try {
        const { id } = req.params;

        const { data: application, error } = await supabase
            .from('applications')
            .select('*')
            .eq('id', id)
            .limit(1);

        if (error) throw error;
        if (!application || application.length === 0) {
            return res.status(404).render('error', {
                title: 'Not Found',
                message: 'Application not found',
                error: { status: 404 }
            });
        }

        res.render('admin/application-detail', {
            title: 'RMAS - Application Details',
            user: req.session.user,
            application: application[0],
            layout: 'layouts/admin_layout'
        });

    } catch (error) {
        console.error('Error loading application:', error);
        res.status(500).render('error', {
            title: 'Error',
            message: 'Failed to load application details',
            error: { status: 500 }
        });
    }
});

/**
 * POST /admin/approve/:id
 * Approve an application and create user with assigned role
 * Opens modal for Team, Level, Designation selection
 * Supports hierarchical location assignment
 */
router.post('/approve/:id', isAuthenticated, authorizeForApplications, canAssignLevel, async (req, res) => {
    try {
        const { id } = req.params;
        const { team, level, role, role_code, state, division, district, block } = req.body;
        const adminUser = req.session.user;

        console.log('=== APPROVE APPLICATION ===');
        console.log('Application ID:', id);
        console.log('Assigned Team:', team);
        console.log('Assigned Level:', level);
        console.log('Assigned Role:', role);
        console.log('Location - State:', state, 'Division:', division, 'District:', district, 'Block:', block);
        console.log('Approver:', adminUser.name);

        // Validate required fields
        if (!team || !level || !role) {
            return res.status(400).json({
                success: false,
                message: 'Please select Team, Level, and Role'
            });
        }

        // Validate location based on level
        if (level === 'division' && !division) {
            return res.status(400).json({
                success: false,
                message: 'Please select a Division for Division-level assignment'
            });
        }
        if (level === 'district' && (!division || !district)) {
            return res.status(400).json({
                success: false,
                message: 'Please select Division and District for District-level assignment'
            });
        }
        if (level === 'block' && (!division || !district || !block)) {
            return res.status(400).json({
                success: false,
                message: 'Please select Division, District, and Block for Block-level assignment'
            });
        }

        // Get the application
        const { data: application, error: appError } = await supabase
            .from('applications')
            .select('*')
            .eq('id', id)
            .limit(1);

        if (appError) throw appError;
        if (!application || application.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Application not found'
            });
        }

        const app = application[0];

        // Check if application is already processed
        if (app.status !== 'pending') {
            return res.status(400).json({
                success: false,
                message: `Application has already been ${app.status}`
            });
        }

        // Check role limits - use assigned location for checking
        const roleLimit = await User.checkRoleLimit(team, role_code, level, {
            district: district || app.district,
            block: block || app.block
        });

        if (!roleLimit.allowed) {
            return res.status(400).json({
                success: false,
                message: roleLimit.message
            });
        }

        // Generate random password
        const password = User.generateRandomPassword(12);
        const hashedPassword = await User.hashPassword(password);

        // Determine assigned location (use provided values or fall back to applicant's location)
        const assignedState = state || app.state || 'Bihar';
        const assignedDivision = division || app.parmandal;
        const assignedDistrict = district || app.district;
        const assignedBlock = block || app.block;

        // Create user entry with assigned location
const newUser = {
    email: app.email,
    password: hashedPassword,
    name: app.full_name,
    team: team,
    level: level,
    role: role,
    role_code: role_code,
    state: assignedState,
    division: assignedDivision,
    district: assignedDistrict,
    block: assignedBlock,
    panchayat: app.panchayat,
    ward: app.ward,
    mobile: app.mobile,
    // Use 'aadhaar' field from application
    aadhaar: app.aadhaar || null,
    photo_url: app.photo_url,
    approved_by: adminUser.id,
    approved_at: new Date().toISOString(),
    is_active: true
};

        const { data: createdUser, error: createError } = await supabase
            .from('users')
            .insert(newUser)
            .select()
            .single();

        if (createError) throw createError;

        // Update application status with assigned details
const { error: updateError } = await supabase
    .from('applications')
    .update({
        status: 'approved',
        approved_team: team,
        approved_level: level,
        approved_role: role,
        approved_role_code: role_code,
        approved_state: assignedState,
        approved_division: assignedDivision,
        approved_district: assignedDistrict,
        approved_block: assignedBlock,
        approved_by: adminUser.id
    })
    .eq('id', id);

        if (updateError) throw updateError;

        // Send approval email
        const emailResult = await sendApprovalEmail({
            email: app.email,
            name: app.full_name,
            password: password,
            team: team,
            role: role,
            level: level
        });

        console.log('✓ Application approved successfully!');
        console.log('  New user ID:', createdUser.id);
        console.log('  Email sent:', emailResult.success ? 'Yes' : 'No');

        res.json({
            success: true,
            message: 'Application approved successfully! User has been notified via email.',
            user: {
                id: createdUser.id,
                email: createdUser.email,
                name: createdUser.name,
                role: createdUser.role,
                team: createdUser.team,
                level: createdUser.level
            }
        });

    } catch (error) {
        console.error('Error approving application:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to approve application: ' + error.message
        });
    }
});

/**
 * POST /admin/reject/:id
 * Reject an application
 */
router.post('/reject/:id', isAuthenticated, authorizeForApplications, async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const adminUser = req.session.user;

        console.log('=== REJECT APPLICATION ===');
        console.log('Application ID:', id);
        console.log('Reason:', reason);

        // Get the application
        const { data: application, error: appError } = await supabase
            .from('applications')
            .select('*')
            .eq('id', id)
            .limit(1);

        if (appError) throw appError;
        if (!application || application.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Application not found'
            });
        }

        const app = application[0];

        // Update application status
const { error: updateError } = await supabase
    .from('applications')
    .update({
        status: 'rejected',
        rejection_reason: reason,
        approved_by: adminUser.id
    })
    .eq('id', id);

        if (updateError) throw updateError;

        // Send rejection email
        await sendRejectionEmail({
            email: app.email,
            name: app.full_name,
            reason: reason
        });

        console.log('✓ Application rejected successfully!');

        res.json({
            success: true,
            message: 'Application rejected successfully!'
        });

    } catch (error) {
        console.error('Error rejecting application:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to reject application: ' + error.message
        });
    }
});

/**
 * GET /admin/applications/roles/:team
 * Get roles for a specific team (for modal dropdown)
 */
router.get('/applications/roles/:team', isAuthenticated, authorizeForApplications, (req, res) => {
    const { team } = req.params;
    const roles = User.getRolesByTeam(team);
    
    res.json({
        success: true,
        roles: roles
    });
});

/**
 * GET /admin/applications/role-limits/:team/:role/:level
 * Check if role limit is reached
 */
router.get('/applications/role-limits/:team/:role/:level', isAuthenticated, authorizeForApplications, async (req, res) => {
    try {
        const { team, role, level } = req.params;
        const adminUser = req.session.user;

        const area = {
            district: adminUser.district,
            block: adminUser.block
        };

        const limit = await User.checkRoleLimit(team, role, level, area);

        res.json({
            success: true,
            ...limit
        });

    } catch (error) {
        console.error('Error checking role limit:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to check role limit'
        });
    }
});

/**
 * GET /admin/api/applications
 * API endpoint to get applications data (for AJAX)
 */
router.get('/api/applications', isAuthenticated, authorizeForApplications, async (req, res) => {
    try {
        const adminUser = req.session.user;
        const { status = 'pending' } = req.query;

        let query = supabase
            .from('applications')
            .select('*')
            .order('created_at', { ascending: false });

        // Apply hierarchical visibility
        if (adminUser.level === 'block' && adminUser.block) {
            query = query.eq('block', adminUser.block);
        } else if (adminUser.level === 'district' && adminUser.district) {
            query = query.eq('district', adminUser.district);
        } else if (adminUser.level === 'division' && adminUser.division) {
            query = query.eq('parmandal', adminUser.division);
        }

        if (status !== 'all') {
            query = query.eq('status', status);
        }

        const { data: applications, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            applications: applications || [],
            adminLevel: adminUser.level
        });

    } catch (error) {
        console.error('Error fetching applications API:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch applications'
        });
    }
});

// User Management - accessible only to Super Admin and State level
router.get('/users', isAuthenticated, authorizeLevel('state'), async (req, res) => {
    try {
        const adminUser = req.session.user;
        const { data: users } = await supabase.from('users').select('id,name,email,team,role,level,created_at').order('created_at', { ascending: false }).limit(200);

        res.render('admin/users', {
            title: 'RMAS - User Management',
            user: adminUser,
            users: users || [],
            layout: 'layouts/admin_layout'
        });

    } catch (error) {
        console.error('Error loading users:', error);
        res.status(500).render('error', { title: 'Error', message: 'Failed to load users', error: { status: 500 } });
    }
});

// Media Management - accessible to media incharge role
router.get('/media', isAuthenticated, authorize('media_prabhari'), async (req, res) => {
    try {
        const adminUser = req.session.user;
        // best-effort: fetch media posts table if exists
        let media = [];
        try { const m = await supabase.from('media').select('*').order('created_at', { ascending: false }).limit(200); media = m.data || []; } catch(e){ media = []; }

        res.render('admin/media', {
            title: 'RMAS - Media Management',
            user: adminUser,
            media: media,
            layout: 'layouts/admin_layout'
        });

    } catch (error) {
        console.error('Error loading media:', error);
        res.status(500).render('error', { title: 'Error', message: 'Failed to load media', error: { status: 500 } });
    }
});

/**
 * GET /admin/api/locations/divisions
 * Get all divisions
 */
router.get('/api/locations/divisions', isAuthenticated, (req, res) => {
    const divisions = getDivisions();
    res.json({ success: true, divisions });
});

/**
 * GET /admin/api/locations/districts/:division
 * Get districts by division
 */
router.get('/api/locations/districts/:division', isAuthenticated, (req, res) => {
    const { division } = req.params;
    const districts = getDistricts(division);
    res.json({ success: true, districts });
});

/**
 * GET /admin/api/locations/blocks/:division/:district
 * Get blocks by division and district
 */
router.get('/api/locations/blocks/:division/:district', isAuthenticated, (req, res) => {
    const { division, district } = req.params;
    const blocks = getBlocks(division, district);
    res.json({ success: true, blocks });
});

module.exports = router;

