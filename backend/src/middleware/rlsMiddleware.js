/**
 * Prisma Middleware: Row-Level Security (RLS) integration
 * 
 * Sets `app.current_store_id` on every database query to enforce
 * store isolation at the PostgreSQL layer.
 *
 * Usage: Import and call setupRLS(prisma) on your PrismaClient instance.
 *
 * IMPORTANT: This only works AFTER RLS policies are enabled via
 * prisma/migrations/manual/20260221_add_rls_policies.sql
 */

/**
 * Sets up RLS middleware on a PrismaClient instance.
 * 
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {Function} getStoreId - Function that returns the current store ID from request context.
 *                                 Returns null if no store context (e.g., system operations).
 */
function setupRLS(prisma, getStoreId) {
    prisma.$use(async (params, next) => {
        const storeId = getStoreId();

        if (storeId) {
            // Set the session variable for RLS before the query executes
            await prisma.$executeRawUnsafe(
                `SET LOCAL app.current_store_id = '${storeId}'`
            );
        }

        return next(params);
    });
}

module.exports = { setupRLS };
