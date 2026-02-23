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
                userRoles: {
                    include: {
                        role: true,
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
                userRoles: {
                    include: {
                        role: true,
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
        });
    }

    /**
     * Update user
     */
    async update(id, userData) {
        return await prisma.user.update({
            where: { id },
            data: userData,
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
                userRoles: {
                    include: {
                        role: true,
                    },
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
            orderBy: { createdAt: 'desc' },
        });
    }

    /**
     * Count active users
     */
    async countActive() {
        return await prisma.user.count({
            where: { deletedAt: null },
        });
    }

    /**
     * Generate robust sequential employee ID
     */
    async generateNextEmployeeId() {
        const lastUser = await prisma.user.findFirst({
            where: {
                employeeId: {
                    startsWith: 'EMP-',
                },
                deletedAt: null,
            },
            orderBy: {
                employeeId: 'desc',
            },
        });

        if (!lastUser || !lastUser.employeeId) {
            return 'EMP-00001';
        }

        const lastId = lastUser.employeeId;
        const parts = lastId.split('-');
        const numericPart = parseInt(parts[1]);

        if (isNaN(numericPart)) {
            const count = await this.countActive();
            return `EMP-${(count + 1).toString().padStart(5, '0')}`;
        }

        const nextNumber = numericPart + 1;
        return `EMP-${nextNumber.toString().padStart(5, '0')}`;
    }
}

module.exports = new UserRepository();
