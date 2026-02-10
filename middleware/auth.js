/**
 * Authentication middleware for Supabase
 * Protects admin routes by checking if user session exists
 */

const User = require('../models/User');

/**
 * Check if user is authenticated (session-based)
 * Middleware to protect admin routes
 * Redirects to /login if no user session exists
 */
const isAuthenticated = (req, res, next) => {
    // Check if user session exists
    if (!req.session || !req.session.user) {
        return res.redirect('/login');
    }
    next();
};

/**
 * Check if user has required role
 * @param {string|array} requiredRoles - Role(s) required to access the route
 */
const authorize = (requiredRoles) => {
    return (req, res, next) => {
        // First check if user is authenticated
        if (!req.session || !req.session.user) {
            return res.redirect('/login');
        }

        // Normalize requiredRoles to array
        const rolesArray = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];

        // Superadmin bypasses all role checks
        if (req.session.user.role === 'superadmin') {
            return next();
        }

        // Check if user role is in required roles
        if (!rolesArray.includes(req.session.user.role)) {
            return res.status(403).json({
                success: false,
                message: 'You do not have permission to access this page'
            });
        }

        next();
    };
};

/**
 * Check if user has a specific role level or higher
 * @param {string} minLevel - Minimum level required (super, state, division, district, block)
 */
const authorizeLevel = (minLevel) => {
    const levelHierarchy = {
        'super': 0,
        'state': 1,
        'division': 2,
        'district': 3,
        'block': 4,
        'panchayat': 5,
        'ward': 6
    };

    return (req, res, next) => {
        // First check if user is authenticated
        if (!req.session || !req.session.user) {
            return res.redirect('/login');
        }

        // Superadmin bypasses all level checks
        if (req.session.user.role === 'superadmin') {
            return next();
        }

        const userLevel = req.session.user.level;
        const minLevelValue = levelHierarchy[minLevel];
        const userLevelValue = levelHierarchy[userLevel];

        // Check if user level is equal or higher than required level
        if (userLevelValue === undefined || userLevelValue > minLevelValue) {
            return res.status(403).json({
                success: false,
                message: 'You do not have permission to access this level'
            });
        }

        next();
    };
};

/**
 * Check if user can access admin applications
 * Only 'Adhiyaksh' and 'Sachiv' roles can access
 * 'Media Prabhari' and other roles are blocked
 * SUPERADMIN can access ALL features
 */
const authorizeForApplications = async (req, res, next) => {
    if (!req.session || !req.session.user) {
        return res.redirect('/login');
    }

    const userRole = req.session.user.role;

    // Superadmin can access everything
    if (userRole === 'superadmin') {
        return next();
    }

    // Check if role is blocked
    if (User.isRoleBlocked(userRole)) {
        return res.status(403).render('error', {
            title: 'Access Denied',
            message: 'You do not have permission to access the applications management system.',
            error: { status: 403 }
        });
    }

    // Check if role is allowed
    if (!User.canAccessApplications(userRole)) {
        return res.status(403).render('error', {
            title: 'Access Denied',
            message: 'Only Adhiyaksh and Sachiv roles can access the applications management system.',
            error: { status: 403 }
        });
    }

    next();
};

/**
 * Load user data including area information from database
 * Call this middleware after isAuthenticated to enrich session data
 */
const loadUserArea = async (req, res, next) => {
    if (!req.session || !req.session.user || !req.session.user.id) {
        return next();
    }

    try {
        const user = await User.findById(req.session.user.id);
        
        if (user) {
            // Enrich session with additional user data
            req.session.user = {
                ...req.session.user,
                district: user.district,
                block: user.block,
                division: user.division,
                state: user.state,
                team: user.team,
                area: {
                    district: user.district,
                    block: user.block,
                    division: user.division,
                    state: user.state
                }
            };
        }
    } catch (error) {
        console.error('Error loading user area:', error);
    }

    next();
};

/**
 * Guest only middleware - redirect authenticated users to dashboard
 */
const isGuest = (req, res, next) => {
    if (req.session && req.session.user) {
        return res.redirect('/admin/dashboard');
    }
    next();
};

/**
 * Admin only middleware - check if user is superadmin
 */
const isSuperadmin = (req, res, next) => {
    if (!req.session || !req.session.user) {
        return res.redirect('/login');
    }

    if (req.session.user.role !== 'superadmin') {
        return res.status(403).json({
            success: false,
            message: 'Only superadmin can perform this action'
        });
    }

    next();
};

/**
 * Check if user can assign roles at a specific level
 * Based on hierarchical rules
 * SUPERADMIN can assign any level
 */
const canAssignLevel = (req, res, next) => {
    if (!req.session || !req.session.user) {
        return res.redirect('/login');
    }

    const adminRole = req.session.user.role;
    const targetLevel = req.body.level;

    // Superadmin can assign any level
    if (adminRole === 'superadmin') {
        return next();
    }

    const adminLevel = req.session.user.level;
    const levelHierarchy = {
        'super': 0,
        'state': 1,
        'division': 2,
        'district': 3,
        'block': 4,
        'panchayat': 5,
        'ward': 6
    };

    const adminLevelValue = levelHierarchy[adminLevel];
    const targetLevelValue = levelHierarchy[targetLevel];

    // Admin can only assign levels equal to or below their own level
    if (targetLevelValue === undefined || targetLevelValue < adminLevelValue) {
        return res.status(403).json({
            success: false,
            message: `You cannot assign ${targetLevel} level. Your maximum level is ${adminLevel}.`
        });
    }

    next();
};

module.exports = {
    isAuthenticated,
    authorize,
    authorizeLevel,
    authorizeForApplications,
    loadUserArea,
    isGuest,
    isSuperadmin,
    canAssignLevel
};
