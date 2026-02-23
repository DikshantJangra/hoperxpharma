const magicLinkService = require('./magicLinkService');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');
const prisma = require('../../db/prisma');

const MAX_DAILY_ATTEMPTS = 3;
const RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

// In-memory cache: { "email:ip": [timestamp1, timestamp2, ...] }
const attemptCache = new Map();

class EmailVerificationService {
    checkResendEligibility(email, ipAddress) {
        const normalizedEmail = email.toLowerCase().trim();
        const key = `${normalizedEmail}:${ipAddress}`;
        const now = Date.now();
        const windowStart = now - RATE_LIMIT_WINDOW_MS;

        let attempts = attemptCache.get(key) || [];
        attempts = attempts.filter(timestamp => timestamp > windowStart);
        attemptCache.set(key, attempts);

        const attemptsUsed = attempts.length;
        const attemptsLeft = Math.max(0, MAX_DAILY_ATTEMPTS - attemptsUsed);
        const canResend = attemptsLeft > 0;

        let nextAvailableAt = null;
        if (!canResend && attempts.length > 0) {
            nextAvailableAt = new Date(attempts[0] + RATE_LIMIT_WINDOW_MS);
        }

        return {
            canResend,
            attemptsLeft,
            attemptsUsed,
            maxAttempts: MAX_DAILY_ATTEMPTS,
            nextAvailableAt
        };
    }

    async resendVerificationEmail(email, ipAddress = '0.0.0.0') {
        const normalizedEmail = email.toLowerCase().trim();

        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true, isEmailVerified: true, email: true }
        });

        if (!user) {
            throw ApiError.notFound('Account not found. Please sign up first.');
        }

        if (user.isEmailVerified) {
            throw ApiError.badRequest('Email is already verified. You can log in now.');
        }

        const eligibility = this.checkResendEligibility(normalizedEmail, ipAddress);

        if (!eligibility.canResend) {
            const hoursLeft = Math.ceil((eligibility.nextAvailableAt - Date.now()) / (60 * 60 * 1000));
            throw ApiError.tooManyRequests(
                `You've reached the maximum of ${MAX_DAILY_ATTEMPTS} verification emails per day. Please try again in ${hoursLeft} hour(s).`
            );
        }

        const key = `${normalizedEmail}:${ipAddress}`;
        const attempts = attemptCache.get(key) || [];
        attempts.push(Date.now());
        attemptCache.set(key, attempts);

        try {
            await magicLinkService.sendMagicLink(normalizedEmail, 'signup');
            logger.info(`Verification email resent to ${normalizedEmail}. Attempts left: ${eligibility.attemptsLeft - 1}`);

            return {
                success: true,
                message: 'Verification email sent successfully',
                attemptsLeft: eligibility.attemptsLeft - 1
            };
        } catch (error) {
            logger.error('Failed to resend verification email:', error);
            throw ApiError.internal('Failed to send verification email. Please try again later.');
        }
    }
}

module.exports = new EmailVerificationService();
