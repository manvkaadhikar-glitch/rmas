/**
 * RMAS User Model
 * Handles user operations with hierarchical roles and teams
 */

const supabase = require('../lib/supabase');
const bcrypt = require('bcryptjs');
const rolesHierarchy = require('../public/location/roles_hierarchy.json');

class User {
    /**
     * Find user by email
     */
    static async findByEmail(email) {
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('email', email)
            .limit(1);
        
        if (error) throw error;
        return data[0] || null;
    }

    /**
     * Find user by ID
     */
    static async findById(id) {
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', id)
            .limit(1);
        
        if (error) throw error;
        return data[0] || null;
    }

    /**
     * Create a new user
     */
    static async create(userData) {
        const { data, error } = await supabase
            .from('users')
            .insert(userData)
            .select();
        
        if (error) throw error;
        return data[0];
    }

    /**
     * Update user
     */
    static async update(id, userData) {
        const { data, error } = await supabase
            .from('users')
            .update(userData)
            .eq('id', id)
            .select();
        
        if (error) throw error;
        return data[0];
    }

    /**
     * Get all users by team
     */
    static async getByTeam(team) {
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('team', team)
            .eq('is_active', true);
        
        if (error) throw error;
        return data;
    }

    /**
     * Get users by level and area
     */
    static async getByLevelAndArea(level, area) {
        let query = supabase
            .from('users')
            .select('*')
            .eq('level', level)
            .eq('is_active', true);

        if (area.district) query = query.eq('district', area.district);
        if (area.block) query = query.eq('block', area.block);
        if (area.division) query = query.eq('division', area.division);

        const { data, error } = await query;
        if (error) throw error;
        return data;
    }

    /**
     * Check if role limit reached for a level
     */
    static async checkRoleLimit(teamParam, roleCode, level, area) {
        let query = supabase
            .from('users')
            .select('id', { count: 'exact' })
            .eq('team', teamParam)
            .eq('role_code', roleCode)
            .eq('level', level)
            .eq('is_active', true);

        if (area.district) query = query.eq('district', area.district);
        if (area.block) query = query.eq('block', area.block);

        const { count, error } = await query;
        if (error) throw error;

        // Get max allowed from hierarchy
        const teamObj = rolesHierarchy.teams.find(t => t.code === teamParam);
        if (!teamObj) return { allowed: false, message: 'Team not found' };

        const role = teamObj.roles.find(r => r.code === roleCode);
        if (!role) return { allowed: false, message: 'Role not found' };

        const maxAllowed = role.max_per_level[level] || 0;
        const allowed = count < maxAllowed;

        return {
            allowed,
            currentCount: count,
            maxAllowed,
            message: allowed ? 'Role available' : `Role limit reached (${count}/${maxAllowed})`
        };
    }

    /**
     * Get all teams
     */
    static getTeams() {
        return rolesHierarchy.teams.map(team => ({
            code: team.code,
            name: team.name,
            name_hi: team.name_hi
        }));
    }

    /**
     * Get roles by team
     */
    static getRolesByTeam(teamCode) {
        const teamObj = rolesHierarchy.teams.find(t => t.code === teamCode);
        return teamObj ? teamObj.roles : [];
    }

    /**
     * Get all roles across all teams
     */
    static getAllRoles() {
        const roles = [];
        rolesHierarchy.teams.forEach(team => {
            team.roles.forEach(role => {
                roles.push({
                    ...role,
                    team: team.code,
                    team_name: team.name,
                    team_name_hi: team.name_hi
                });
            });
        });
        return roles;
    }

    /**
     * Get assignable levels for an admin
     * Admin can only assign levels equal to or below their own level
     */
    static getAssignableLevels(adminLevel) {
        const levelOrder = rolesHierarchy.levelHierarchy;
        const adminLevelValue = levelOrder[adminLevel];
        
        if (adminLevelValue === undefined) {
            return [];
        }

        return rolesHierarchy.levels.filter(level => {
            return level.order >= adminLevelValue;
        });
    }

    /**
     * Check if user can access applications
     * Only Adhiyaksh and Sachiv roles can access
     */
    static canAccessApplications(role) {
        return rolesHierarchy.accessControl.allowedRoles.includes(role);
    }

    /**
     * Check if role is blocked from admin access
     */
    static isRoleBlocked(role) {
        return rolesHierarchy.accessControl.blockedRoles.includes(role);
    }

    /**
     * Get visible applications based on admin's level and area
     */
    static getVisibleArea(adminUser) {
        const permissions = rolesHierarchy.accessControl.viewPermissions[adminUser.level];
        
        if (!permissions) {
            return null;
        }

        const area = {};
        
        if (permissions.areaScope === 'all') {
            // Admin can see all areas
            return null;
        } else if (permissions.areaScope === 'division') {
            area.division = adminUser.division;
        } else if (permissions.areaScope === 'district') {
            area.district = adminUser.district;
            area.division = adminUser.division;
        } else if (permissions.areaScope === 'block') {
            area.block = adminUser.block;
            area.district = adminUser.district;
            area.division = adminUser.division;
        }

        return area;
    }

    /**
     * Hash password
     */
    static async hashPassword(password) {
        return bcrypt.hash(password, 10);
    }

    /**
     * Generate random password
     */
    static generateRandomPassword(length = 12) {
        const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
        let password = "";
        for (let i = 0; i < length; i++) {
            password += charset.charAt(Math.floor(Math.random() * charset.length));
        }
        return password;
    }

    /**
     * Format role name with level prefix
     */
    static formatRoleName(roleName, level) {
        const levelNames = {
            'state': 'Rajya',
            'division': 'Mandaliya',
            'district': 'Jila',
            'block': 'Block',
            'panchayat': 'Panchayat',
            'ward': 'Ward'
        };

        const prefix = levelNames[level] || level;
        return `${prefix} ${roleName}`;
    }
}

module.exports = User;
