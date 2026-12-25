/**
 * Authentication, JWT Token, RBAC, Store Tenant Isolation, Validation & ErrorHandler Tests
 */

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-minimum-32-chars-long';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-jwt-refresh-secret-min-32-chars-long';

const bcrypt = require('bcrypt');
const { z } = require('zod');
const Joi = require('joi');

jest.mock('../../src/db/prisma', () => ({
    role: { findFirst: jest.fn() },
    userRoleAssignment: { create: jest.fn() },
    $transaction: jest.fn(),
    $disconnect: jest.fn(),
}));

jest.mock('../../src/repositories/userRepository', () => ({
    existsByEmailOrPhone: jest.fn(),
    countActive: jest.fn(),
    generateNextEmployeeId: jest.fn(),
    create: jest.fn(),
    findByEmail: jest.fn(),
    findById: jest.fn(),
    getUserWithStores: jest.fn(),
}));

jest.mock('../../src/services/auth/magicLinkService', () => ({
    sendMagicLink: jest.fn(),
}));

jest.mock('../../src/services/audit/accessLogService', () => ({
    logAccess: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/services/permissionService', () => ({
    hasPermission: jest.fn(),
    getUserPermissions: jest.fn().mockResolvedValue([]),
}));

jest.mock('../../src/events/eventBus', () => ({
    emitEvent: jest.fn(),
}));

const tokenService = require('../../src/services/auth/tokenService');
const authService = require('../../src/services/auth/authService');
const { deriveEffectiveRole } = require('../../src/utils/rbac-utils');
const { authenticate, optionalAuth } = require('../../src/middlewares/auth');
const {
    requireRole,
    requireAdmin,
    requirePharmacist,
    requireStoreAccess,
    requirePermission,
    requireAnyPermission,
} = require('../../src/middlewares/rbac');
const validate = require('../../src/middlewares/validate');
const { errorHandler, notFoundHandler, AppError } = require('../../src/middlewares/errorHandler');
const ApiError = require('../../src/utils/ApiError');

const userRepository = require('../../src/repositories/userRepository');
const magicLinkService = require('../../src/services/auth/magicLinkService');
const accessLogService = require('../../src/services/audit/accessLogService');
const permissionService = require('../../src/services/permissionService');
const prisma = require('../../src/db/prisma');

function createMockRes() {
    const res = {
        statusCode: 200,
        body: undefined,
        status: jest.fn(function status(code) {
            res.statusCode = code;
            return res;
        }),
        json: jest.fn(function json(payload) {
            res.body = payload;
            return res;
        }),
    };
    return res;
}

describe('TokenService', () => {
    test('signs and verifies access and refresh tokens with distinct secrets and unique jti', () => {
        const pair1 = tokenService.generateTokens('user-1', 'PHARMACIST');
        const pair2 = tokenService.generateTokens('user-1', 'PHARMACIST');

        const decodedAccess = tokenService.verifyAccessToken(pair1.accessToken);
        const decodedRefresh1 = tokenService.verifyRefreshToken(pair1.refreshToken);
        const decodedRefresh2 = tokenService.verifyRefreshToken(pair2.refreshToken);

        expect(decodedAccess.userId).toBe('user-1');
        expect(decodedAccess.role).toBe('PHARMACIST');
        expect(decodedRefresh1.jti).toBeTruthy();
        expect(decodedRefresh1.jti).not.toBe(decodedRefresh2.jti);

        expect(() => tokenService.verifyAccessToken(pair1.refreshToken)).toThrow();
        expect(() => tokenService.verifyRefreshToken(pair1.accessToken)).toThrow();
    });
});

describe('RBAC Utils - deriveEffectiveRole', () => {
    test('prioritizes specific store assignment over primary and global assignments', () => {
        const user = {
            role: 'CASHIER',
            storeUsers: [
                { storeId: 'store-primary', isPrimary: true },
                { storeId: 'store-secondary', isPrimary: false },
            ],
            userRoles: [
                { storeId: null, role: { name: 'ADMIN' } },
                { storeId: 'store-primary', role: { name: 'PHARMACIST' } },
                { storeId: 'store-secondary', role: { name: 'TECHNICIAN' } },
            ],
        };

        expect(deriveEffectiveRole(user, 'store-secondary')).toBe('TECHNICIAN');
        expect(deriveEffectiveRole(user)).toBe('PHARMACIST');
    });

    test('escalates onboarding user without stores to ADMIN', () => {
        expect(deriveEffectiveRole({ email: 'owner@test.com', role: 'USER', storeUsers: [] })).toBe('ADMIN');
    });
});

describe('AuthService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('signup normalizes email, sends verification, creates RBAC role, and never leaks passwordHash', async () => {
        userRepository.existsByEmailOrPhone.mockResolvedValue(false);
        userRepository.countActive.mockResolvedValue(0);
        userRepository.generateNextEmployeeId.mockResolvedValue('EMP-001');
        magicLinkService.sendMagicLink.mockResolvedValue(true);
        userRepository.create.mockResolvedValue({
            id: 'user-new-1',
            email: 'owner@hoperx.test',
            firstName: 'Asha',
            lastName: 'Rao',
            employeeId: 'EMP-001',
            passwordHash: '$2b$10$secret-hash-must-not-leak',
            pinHash: '$2b$10$secret-pin-must-not-leak',
        });
        prisma.role.findFirst.mockResolvedValue({ id: 'role-admin', name: 'ADMIN' });

        const result = await authService.signup({
            email: '  OWNER@HopeRx.Test ',
            password: 'StrongPassword1',
            firstName: 'Asha',
            lastName: 'Rao',
        });

        expect(magicLinkService.sendMagicLink).toHaveBeenCalledWith('owner@hoperx.test', 'signup');
        expect(result.user.role).toBe('ADMIN');
        expect(result.user.passwordHash).toBeUndefined();
        expect(result.user.pinHash).toBeUndefined();
        expect(result.accessToken).toBeTruthy();
        expect(result.refreshToken).toBeTruthy();
    });

    test('login rejects unverified accounts and logs failed wrong-password attempts', async () => {
        userRepository.findByEmail.mockResolvedValueOnce({
            id: 'u1',
            email: 'u1@test.com',
            isActive: true,
            isEmailVerified: false,
        });
        await expect(authService.login('u1@test.com', 'Secret123')).rejects.toMatchObject({ statusCode: 403 });

        const hash = await bcrypt.hash('CorrectPass1', 4);
        userRepository.findByEmail.mockResolvedValueOnce({
            id: 'u1',
            email: 'u1@test.com',
            isActive: true,
            isEmailVerified: true,
            passwordHash: hash,
        });

        await expect(authService.login('u1@test.com', 'WrongPass1', { ipAddress: '10.0.0.1' }))
            .rejects.toMatchObject({ statusCode: 401 });
        expect(accessLogService.logAccess).toHaveBeenCalledWith(
            expect.objectContaining({ userId: 'u1', eventType: 'login_failure' })
        );
    });

    test('refreshToken validates token, checks active user, and rotates tokens', async () => {
        const refresh = tokenService.generateRefreshToken('u-active');
        userRepository.findById.mockResolvedValue({
            id: 'u-active',
            email: 'active@test.com',
            role: 'PHARMACIST',
            isActive: true,
            storeUsers: [{ storeId: 's1', isPrimary: true }],
        });

        const rotated = await authService.refreshToken(refresh);
        expect(rotated.accessToken).toBeTruthy();
        expect(rotated.refreshToken).not.toBe(refresh);

        await expect(authService.refreshToken('bad.jwt.token')).rejects.toMatchObject({ statusCode: 401 });
    });
});

describe('Auth & RBAC Middlewares', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('authenticate accepts Bearer header or cookie, rejects inactive users, and attaches store context', async () => {
        const token = tokenService.generateAccessToken('u-1', 'PHARMACIST');
        userRepository.getUserWithStores.mockResolvedValue({
            id: 'u-1',
            email: 'pharm@test.com',
            role: 'PHARMACIST',
            isActive: true,
            storeUsers: [{ isPrimary: true, store: { id: 'store-1', name: 'Main Store' } }],
            userRoles: [],
        });

        const req = { headers: {}, cookies: { accessToken: token } };
        const next = jest.fn();
        await authenticate(req, createMockRes(), next);

        expect(next).toHaveBeenCalledWith();
        expect(req.user.id).toBe('u-1');
        expect(req.storeId).toBe('store-1');

        const missingNext = jest.fn();
        await authenticate({ headers: {}, cookies: {} }, createMockRes(), missingNext);
        expect(missingNext.mock.calls[0][0]).toMatchObject({ statusCode: 401 });

        userRepository.getUserWithStores.mockResolvedValueOnce({ id: 'u-1', isActive: false });
        const inactiveNext = jest.fn();
        await authenticate({ headers: { authorization: `Bearer ${token}` } }, createMockRes(), inactiveNext);
        expect(inactiveNext.mock.calls[0][0]).toMatchObject({ statusCode: 401 });
    });

    test('optionalAuth silently continues on invalid tokens', async () => {
        const req = { headers: { authorization: 'Bearer invalid-token' } };
        const next = jest.fn();
        await optionalAuth(req, createMockRes(), next);
        expect(next).toHaveBeenCalledWith();
        expect(req.user).toBeUndefined();
    });

    test('requireStoreAccess isolates non-admin users to their assigned stores', async () => {
        const pharmReq = {
            user: {
                id: 'u-pharm',
                role: 'PHARMACIST',
                stores: [{ id: 'store-1', name: 'Store 1', isPrimary: true }],
            },
            query: { storeId: 'store-other' },
        };
        const deniedNext = jest.fn();
        await requireStoreAccess(pharmReq, createMockRes(), deniedNext);
        expect(deniedNext.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

        const allowedReq = {
            user: {
                id: 'u-pharm',
                role: 'PHARMACIST',
                stores: [{ id: 'store-1', name: 'Store 1', isPrimary: true }],
            },
            body: { storeId: 'store-1' },
        };
        const okNext = jest.fn();
        await requireStoreAccess(allowedReq, createMockRes(), okNext);
        expect(okNext).toHaveBeenCalledWith();
        expect(allowedReq.storeId).toBe('store-1');
    });

    test('requireRole, requireAdmin, requirePharmacist, requirePermission, and requireAnyPermission enforce access', async () => {
        const nextForbidden = jest.fn();
        requirePharmacist({ user: { id: 'u1', role: 'CASHIER' } }, createMockRes(), nextForbidden);
        expect(nextForbidden.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

        const nextAdminOk = jest.fn();
        requireAdmin({ user: { id: 'u1', role: 'ADMIN' } }, createMockRes(), nextAdminOk);
        expect(nextAdminOk).toHaveBeenCalledWith();

        const nextRoleOk = jest.fn();
        requireRole('PHARMACIST', 'ADMIN')({ user: { id: 'u2', role: 'PHARMACIST' } }, createMockRes(), nextRoleOk);
        expect(nextRoleOk).toHaveBeenCalledWith();

        permissionService.hasPermission.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
        const permDenied = jest.fn();
        await requirePermission('sale.create', 'sale.refund')(
            { user: { id: 'u2', role: 'PHARMACIST' }, storeId: 's1', path: '/', method: 'POST' },
            createMockRes(),
            permDenied
        );
        expect(permDenied.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

        permissionService.hasPermission.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const anyOk = jest.fn();
        await requireAnyPermission('sale.refund', 'sale.view')(
            { user: { id: 'u2', role: 'PHARMACIST' }, storeId: 's1', path: '/', method: 'GET' },
            createMockRes(),
            anyOk
        );
        expect(anyOk).toHaveBeenCalledWith();
    });
});

describe('Validate & ErrorHandler Middlewares', () => {
    test('validate supports both Zod and Joi schemas and rejects invalid payloads with 422', () => {
        const zodMw = validate(z.object({ count: z.number().int().positive() }));
        const req1 = { body: { count: '3' } };
        const next1 = jest.fn();
        zodMw(req1, createMockRes(), next1);
        expect(next1.mock.calls[0][0]).toMatchObject({ statusCode: 422 });

        const joiMw = validate(Joi.object({ count: Joi.number().integer().min(1).required() }));
        const req2 = { body: { count: '3' } };
        const next2 = jest.fn();
        joiMw(req2, createMockRes(), next2);
        expect(next2).toHaveBeenCalledWith();
        expect(req2.body.count).toBe(3);
    });

    test('errorHandler maps ApiError, AppError, Prisma P2002/P2025, and unknown errors', () => {
        const res1 = createMockRes();
        errorHandler(ApiError.conflict('Already exists', 'DUP_CODE'), { method: 'POST', path: '/' }, res1, jest.fn());
        expect(res1.statusCode).toBe(409);
        expect(res1.body.error.code).toBe('DUP_CODE');

        const p2002 = Object.assign(new Error('Unique violation'), {
            name: 'PrismaClientKnownRequestError',
            code: 'P2002',
            meta: { target: ['email'] },
        });
        const res2 = createMockRes();
        errorHandler(p2002, { method: 'POST', path: '/' }, res2, jest.fn());
        expect(res2.statusCode).toBe(409);
        expect(res2.body.error.code).toBe('DUPLICATE_ENTRY');

        const p2025 = Object.assign(new Error('Missing'), {
            name: 'PrismaClientKnownRequestError',
            code: 'P2025',
        });
        const res3 = createMockRes();
        errorHandler(p2025, { method: 'GET', path: '/' }, res3, jest.fn());
        expect(res3.statusCode).toBe(404);

        const res4 = createMockRes();
        errorHandler(new AppError('Denied', 403, 'FORBIDDEN'), { method: 'GET', path: '/' }, res4, jest.fn());
        expect(res4.statusCode).toBe(403);

        const res5 = createMockRes();
        notFoundHandler({ method: 'GET', path: '/missing' }, res5);
        expect(res5.statusCode).toBe(404);
    });
});
