const bcrypt = require('bcrypt');
const prisma = require('../db/prisma');
const ApiError = require('../utils/ApiError');

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 30;

class AdminPinService {
    /**
     * Setup or update admin PIN for a user
     * Uses User model fields (pinHash, pinSalt, pinAttempts, pinLockedUntil, pinLastUsedAt)
     * @param {string} userId
     * @param {string} pin - 6 digit PIN
     * @returns {Promise<object>}
     */
    async setupPin(userId, pin) {
        // Validate PIN (6 digits)
        if (!/^\d{6}$/.test(pin)) {
            throw ApiError.badRequest('PIN must be exactly 6 digits');
        }

        // Hash PIN using bcrypt (salt is included in the hash)
        const pinHash = await bcrypt.hash(pin, 10);

        await prisma.user.update({
            where: { id: userId },
            data: {
                pinHash,
                pinSalt: 'bcrypt',
                pinAttempts: 0,
                pinLockedUntil: null,
            },
        });

        return { success: true, message: 'Admin PIN set up successfully' };
    }

    /**
     * Verify admin PIN
     * @param {string} userId
     * @param {string} pin
     * @returns {Promise<boolean>}
     */
    async verifyPin(userId, pin) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                pinHash: true,
                pinAttempts: true,
                pinLockedUntil: true,
            },
        });

        if (!user || !user.pinHash) {
            throw ApiError.notFound('Admin PIN not set up. Please set up your PIN first.');
        }

        // Check if locked
        if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
            const minutesRemaining = Math.ceil((user.pinLockedUntil - new Date()) / 60000);
            throw ApiError.forbidden(
                `PIN locked due to too many failed attempts. Try again in ${minutesRemaining} minutes.`
            );
        }

        // Verify PIN
        const isValid = await bcrypt.compare(pin, user.pinHash);

        if (!isValid) {
            // Increment failed attempts
            const failedAttempts = (user.pinAttempts || 0) + 1;
            const lockedUntil = failedAttempts >= MAX_FAILED_ATTEMPTS
                ? new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000)
                : null;

            await prisma.user.update({
                where: { id: userId },
                data: { pinAttempts: failedAttempts, pinLockedUntil: lockedUntil },
            });

            const attemptsRemaining = MAX_FAILED_ATTEMPTS - failedAttempts;
            if (attemptsRemaining > 0) {
                throw ApiError.unauthorized(
                    `Invalid PIN. ${attemptsRemaining} attempts remaining before lockout.`
                );
            } else {
                throw ApiError.forbidden(
                    `Invalid PIN. Account locked for ${LOCKOUT_DURATION_MINUTES} minutes.`
                );
            }
        }

        // Reset failed attempts and update last used
        await prisma.user.update({
            where: { id: userId },
            data: {
                pinAttempts: 0,
                pinLockedUntil: null,
                pinLastUsedAt: new Date(),
            },
        });

        return true;
    }

    /**
     * Change admin PIN
     * @param {string} userId
     * @param {string} oldPin
     * @param {string} newPin
     * @returns {Promise<object>}
     */
    async changePin(userId, oldPin, newPin) {
        // Verify old PIN first
        await this.verifyPin(userId, oldPin);

        // Set new PIN
        await this.setupPin(userId, newPin);

        return { success: true, message: 'Admin PIN changed successfully' };
    }

    /**
     * Check if user has PIN set up
     * @param {string} userId
     * @returns {Promise<boolean>}
     */
    async hasPinSetup(userId) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { pinHash: true },
        });
        return !!(user && user.pinHash);
    }
}

module.exports = new AdminPinService();
