const prisma = require('../db/prisma');

/**
 * User Repository - Data access layer for User operations
 */
class UserRepository {
    /**
     * Find user by email
     */
    async findByEmail(email) {
        return await prisma.user.findUnique({
            where: { email },
            include: {
                storeUsers: {
                    orderBy: { assignedAt: 'asc' },
                    include: {
                        store: true,
                    },
                },
            },
        });
    }

    /**
     * Find user by phone number
     */
    async findByPhoneNumber(phoneNumber) {
        return await prisma.user.findUnique({
            where: { phoneNumber },
        });
    }

    /**
     * Find user by ID
     */
    async findById(id) {
        return await prisma.user.findUnique({
            where: { id, deletedAt: null },
            include: {
                storeUsers: {
                    orderBy: { assignedAt: 'asc' },
                    include: {
                        store: true,
                    },
                },
            },
        });
    }

    /**
     * Create new user
     */
    async create(userData) {
        return await prisma.user.create({
            data: userData,
            select: {
                id: true,
                email: true,
                phoneNumber: true,
                firstName: true,
                lastName: true,
                role: true,
                isActive: true,
                isEmailVerified: true,
            },
        });
    }

    /**
     * Update user
     */
    async update(id, userData) {
        return await prisma.user.update({
            where: { id },
            data: userData,
            select: {
                id: true,
                email: true,
                phoneNumber: true,
                firstName: true,
                lastName: true,
                role: true,
                isActive: true,
                isEmailVerified: true,
                updatedAt: true,
                avatars: {
                    where: { isActive: true },
                    take: 1
                },
            },
        });
    }

    /**
     * Soft delete user
     */
    async softDelete(id) {
        return await prisma.user.update({
            where: { id },
            data: {
                deletedAt: new Date(),
                isActive: false,
            },
        });
    }

    /**
     * Check if user exists by email or phone
     */
    async existsByEmailOrPhone(email, phoneNumber) {
        const conditions = [{ email }];
        if (phoneNumber) {
            conditions.push({ phoneNumber });
        }
        const user = await prisma.user.findFirst({
            where: {
                OR: conditions,
                deletedAt: null,
            },
        });
        return !!user;
    }

    /**
     * Get user with stores
     */
    async getUserWithStores(userId) {
        return await prisma.user.findUnique({
            where: { id: userId },
            include: {
                onboarding: true,
                avatars: {
                    where: { isActive: true },
                    take: 1
                },
                storeUsers: {
                    orderBy: { assignedAt: 'asc' },
                    include: {
                        store: {
                            include: {
                                licenses: true,
                                operatingHours: true,
                                subscription: {
                                    include: {
                                        plan: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
    }
    /**
     * Find all users
     */
    async findAll() {
        return await prisma.user.findMany({
            where: { deletedAt: null },
            select: {
                id: true,
                email: true,
                phoneNumber: true,
                firstName: true,
                lastName: true,
                role: true,
                isActive: true,
                isEmailVerified: true,
                createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
        });
    }
}

module.exports = new UserRepository();
