/**
 * Unit Tests for RMAS Hierarchical Membership Approval System
 */

const assert = require('assert');
const User = require('../models/User');
const rolesHierarchy = require('../public/location/roles_hierarchy.json');

describe('User Model', function() {
    
    describe('getTeams()', function() {
        it('should return 5 teams', function() {
            const teams = User.getTeams();
            assert.strictEqual(teams.length, 5);
        });

        it('should have correct team codes', function() {
            const teams = User.getTeams();
            const codes = teams.map(t => t.code);
            assert(codes.includes('core'));
            assert(codes.includes('mahila'));
            assert(codes.includes('yuva'));
            assert(codes.includes('alpsankhyak'));
            assert(codes.includes('scst'));
        });
    });

    describe('getRolesByTeam()', function() {
        it('should return roles for core team', function() {
            const roles = User.getRolesByTeam('core');
            assert(roles.length > 0);
            assert(roles.some(r => r.code === 'adhiyaksh'));
        });

        it('should return roles for mahila team', function() {
            const roles = User.getRolesByTeam('mahila');
            assert(roles.length > 0);
            assert(roles.some(r => r.code === 'mahila_adhiyaksh'));
        });

        it('should return empty array for invalid team', function() {
            const roles = User.getRolesByTeam('invalid');
            assert.strictEqual(roles.length, 0);
        });
    });

    describe('getAllRoles()', function() {
        it('should return all roles from all teams', function() {
            const allRoles = User.getAllRoles();
            assert(allRoles.length > 10);
        });

        it('should include team information for each role', function() {
            const allRoles = User.getAllRoles();
            allRoles.forEach(role => {
                assert(role.team);
                assert(role.team_name);
                assert(role.team_name_hi);
            });
        });
    });

    describe('getAssignableLevels()', function() {
        it('should return levels from block and below for block level admin', function() {
            const levels = User.getAssignableLevels('block');
            // Block admin can assign block, panchayat, and ward levels
            assert(levels.length >= 1);
            assert(levels.some(l => l.code === 'block'));
        });

        it('should return district and below for district level admin', function() {
            const levels = User.getAssignableLevels('district');
            assert(levels.length >= 3);
            assert(levels.some(l => l.code === 'district'));
            assert(levels.some(l => l.code === 'block'));
        });

        it('should return all levels for state level admin', function() {
            const levels = User.getAssignableLevels('state');
            assert(levels.length >= 2);
            assert(levels.some(l => l.code === 'state'));
        });

        it('should return empty array for invalid level', function() {
            const levels = User.getAssignableLevels('invalid');
            assert.strictEqual(levels.length, 0);
        });
    });

    describe('canAccessApplications()', function() {
        it('should allow adhiyaksh role', function() {
            assert.strictEqual(User.canAccessApplications('adhiyaksh'), true);
        });

        it('should allow sachiv role', function() {
            assert.strictEqual(User.canAccessApplications('sachiv'), true);
        });

        it('should not allow media_prabhari role', function() {
            assert.strictEqual(User.canAccessApplications('media_prabhari'), false);
        });

        it('should not allow invalid role', function() {
            assert.strictEqual(User.canAccessApplications('invalid'), false);
        });
    });

    describe('isRoleBlocked()', function() {
        it('should return true for media_prabhari', function() {
            assert.strictEqual(User.isRoleBlocked('media_prabhari'), true);
        });

        it('should return false for adhiyaksh', function() {
            assert.strictEqual(User.isRoleBlocked('adhiyaksh'), false);
        });
    });

    describe('generateRandomPassword()', function() {
        it('should generate password of default length 12', function() {
            const password = User.generateRandomPassword();
            assert.strictEqual(password.length, 12);
        });

        it('should generate password of custom length', function() {
            const password = User.generateRandomPassword(16);
            assert.strictEqual(password.length, 16);
        });

        it('should generate non-empty password', function() {
            const password = User.generateRandomPassword();
            assert(password.length > 0);
        });
    });

    describe('formatRoleName()', function() {
        it('should prefix with Rajya for state level', function() {
            const formatted = User.formatRoleName('Adhiyaksh', 'state');
            assert(formatted.includes('Rajya'));
        });

        it('should prefix with Jila for district level', function() {
            const formatted = User.formatRoleName('Sachiv', 'district');
            assert(formatted.includes('Jila'));
        });

        it('should prefix with Block for block level', function() {
            const formatted = User.formatRoleName('Prabhari', 'block');
            assert(formatted.includes('Block'));
        });
    });

    describe('hashPassword()', function() {
        it('should hash password', async function() {
            const password = 'testpassword123';
            const hash = await User.hashPassword(password);
            assert(hash.length > 0);
            assert.notStrictEqual(hash, password);
        });

        it('should produce different hashes for same password', async function() {
            const password = 'testpassword123';
            const hash1 = await User.hashPassword(password);
            const hash2 = await User.hashPassword(password);
            assert.notStrictEqual(hash1, hash2);
        });
    });
});

describe('Roles Hierarchy', function() {
    
    describe('teams structure', function() {
        it('should have 5 teams', function() {
            assert.strictEqual(rolesHierarchy.teams.length, 5);
        });

        it('should have unique team codes', function() {
            const codes = rolesHierarchy.teams.map(t => t.code);
            const uniqueCodes = [...new Set(codes)];
            assert.strictEqual(codes.length, uniqueCodes.length);
        });
    });

    describe('levels structure', function() {
        it('should have hierarchical levels', function() {
            assert(rolesHierarchy.levels.length > 0);
        });

        it('should have levelOrder property', function() {
            assert(rolesHierarchy.levelHierarchy);
            assert(typeof rolesHierarchy.levelHierarchy.super === 'number');
            assert(typeof rolesHierarchy.levelHierarchy.state === 'number');
        });
    });

    describe('accessControl', function() {
        it('should define allowed roles', function() {
            assert(Array.isArray(rolesHierarchy.accessControl.allowedRoles));
            assert(rolesHierarchy.accessControl.allowedRoles.includes('adhiyaksh'));
            assert(rolesHierarchy.accessControl.allowedRoles.includes('sachiv'));
        });

        it('should define blocked roles', function() {
            assert(Array.isArray(rolesHierarchy.accessControl.blockedRoles));
            assert(rolesHierarchy.accessControl.blockedRoles.includes('media_prabhari'));
        });

        it('should define view permissions', function() {
            assert(rolesHierarchy.accessControl.viewPermissions);
            assert(rolesHierarchy.accessControl.viewPermissions.super);
            assert(rolesHierarchy.accessControl.viewPermissions.state);
            assert(rolesHierarchy.accessControl.viewPermissions.district);
            assert(rolesHierarchy.accessControl.viewPermissions.block);
        });
    });
});

describe('Hierarchical Visibility', function() {
    
    describe('level hierarchy order', function() {
        it('super should have lowest order value', function() {
            const superOrder = rolesHierarchy.levelHierarchy.super;
            const stateOrder = rolesHierarchy.levelHierarchy.state;
            const districtOrder = rolesHierarchy.levelHierarchy.district;
            const blockOrder = rolesHierarchy.levelHierarchy.block;
            
            assert(superOrder < stateOrder);
            assert(stateOrder < districtOrder);
            assert(districtOrder < blockOrder);
        });
    });

    describe('view permissions scope', function() {
        it('super admin should see all', function() {
            const perms = rolesHierarchy.accessControl.viewPermissions.super;
            assert.strictEqual(perms.areaScope, 'all');
        });

        it('district admin should see district scope', function() {
            const perms = rolesHierarchy.accessControl.viewPermissions.district;
            assert.strictEqual(perms.areaScope, 'district');
        });

        it('block admin should see block scope', function() {
            const perms = rolesHierarchy.accessControl.viewPermissions.block;
            assert.strictEqual(perms.areaScope, 'block');
        });
    });
});
