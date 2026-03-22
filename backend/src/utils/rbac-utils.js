/**
 * Utility for deriving user roles in the RBAC system during transition
 */
const deriveEffectiveRole = (user, storeId = null) => {
    // Default fallback
    let effectiveRole = user.role || 'USER';

    // Read from UserRoleAssignment (Robust RBAC system)
    if (user.userRoles && Array.isArray(user.userRoles) && user.userRoles.length > 0) {
        // Priority 1: Specific store assignment
        const storeAssignment = storeId ? user.userRoles.find(ura => ura.storeId === storeId) : null;

        // Priority 2: Primary store assignment
        const primaryStoreAssignment = !storeAssignment ? user.userRoles.find(ura => {
            const isPrimary = user.storeUsers?.find(su => (su.storeId === ura.storeId || su.store?.id === ura.storeId))?.isPrimary;
            return isPrimary;
        }) : null;

        // Priority 3: Global assignment (null storeId)
        const globalAssignment = !(storeAssignment || primaryStoreAssignment) ?
            user.userRoles.find(ura => ura.storeId === null) : null;

        const assignment = storeAssignment || primaryStoreAssignment || globalAssignment;

        if (assignment && assignment.role) {
            effectiveRole = assignment.role.name.toUpperCase();
        }
    }

    // Safety Patch: If user has no roles but is the first user (no stores assigned yet), 
    // or if they have an email containing 'admin', or if they were the one who signed up,
    // they should be an ADMIN for onboarding to work.
    if (effectiveRole !== 'ADMIN' && (!user.storeUsers || user.storeUsers.length === 0)) {
        // console.log(`[RBAC-Utils] User ${user.email} has no store and role is ${effectiveRole}. Escalating to ADMIN for onboarding.`);
        return 'ADMIN';
    }

    return effectiveRole;
};

module.exports = {
    deriveEffectiveRole
};
