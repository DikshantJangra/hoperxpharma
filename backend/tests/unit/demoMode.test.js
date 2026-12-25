const express = require('express');
const cookieParser = require('cookie-parser');

jest.mock('../../src/services/auth/authService', () => ({
    demoLogin: jest.fn(),
    signup: jest.fn(),
    login: jest.fn(),
    refreshToken: jest.fn(),
    getProfile: jest.fn(),
}));

jest.mock('../../src/middlewares/rateLimiter', () => ({
    authLimiter: (req, res, next) => next(),
    refreshLimiter: (req, res, next) => next(),
}));

const authService = require('../../src/services/auth/authService');
const authRoutes = require('../../src/routes/v1/auth.routes');
const { demoGuard, checkDemoAccess, normalizeApiPath } = require('../../src/middlewares/demoGuard');

describe('Demo Mode Guard & Instant Demo Login', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('normalizeApiPath & checkDemoAccess', () => {
        test('normalizes versioned paths and strips query strings', () => {
            expect(normalizeApiPath('/api/v1/purchase-orders?page=1&limit=20')).toBe('/purchase-orders');
            expect(normalizeApiPath('/api/v2/users/me')).toBe('/users/me');
            expect(normalizeApiPath('/api/v1')).toBe('/');
        });

        test.each([
            ['GET', '/api/v1/subscriptions/current'],
            ['POST', '/api/v1/payments/checkout'],
            ['GET', '/api/v1/consolidated-invoices'],
            ['POST', '/api/v1/email/send'],
            ['POST', '/api/v1/whatsapp/messages'],
            ['GET', '/api/v1/rbac/roles'],
            ['GET', '/api/v1/gdpr/export'],
            ['GET', '/api/v1/gst/summary'],
            ['POST', '/api/v1/gstin/verify'],
            ['GET', '/api/v1/audit/logs'],
            ['GET', '/api/v1/platform/metrics'],
            ['POST', '/api/v1/cache/clear'],
            ['GET', '/api/v1/portal/settings'],
            ['GET', '/api/v1/reports/export?format=csv'],
            ['POST', '/api/v1/reports/sales/export'],
            ['POST', '/api/v1/purchase-orders/po-123/send-email'],
        ])('blocks %s %s in Demo Sandbox mode', (method, path) => {
            const result = checkDemoAccess(method, path);
            expect(result.allowed).toBe(false);
            expect(result.reason).toBeTruthy();
        });

        test('restricts /users administration while permitting self reads', () => {
            expect(checkDemoAccess('GET', '/api/v1/users/me').allowed).toBe(true);
            expect(checkDemoAccess('GET', '/api/v1/users/profile').allowed).toBe(true);
            expect(checkDemoAccess('GET', '/api/v1/users').allowed).toBe(false);
            expect(checkDemoAccess('POST', '/api/v1/users').allowed).toBe(false);
            expect(checkDemoAccess('DELETE', '/api/v1/users/u-1').allowed).toBe(false);
            expect(checkDemoAccess('PATCH', '/api/v1/users/me').allowed).toBe(false);
        });

        test('restricts store mutations while permitting store reads', () => {
            expect(checkDemoAccess('GET', '/api/v1/stores').allowed).toBe(true);
            expect(checkDemoAccess('GET', '/api/v1/stores/store-1').allowed).toBe(true);
            expect(checkDemoAccess('POST', '/api/v1/stores').allowed).toBe(false);
            expect(checkDemoAccess('PUT', '/api/v1/stores/store-1').allowed).toBe(false);
            expect(checkDemoAccess('PATCH', '/api/v1/stores/store-1').allowed).toBe(false);
            expect(checkDemoAccess('DELETE', '/api/v1/stores/store-1').allowed).toBe(false);
        });

        test.each([
            ['GET', '/api/v1/dashboard/overview'],
            ['GET', '/api/v1/patients'],
            ['POST', '/api/v1/patients'],
            ['POST', '/api/v1/patients/pat-1/insurance'],
            ['GET', '/api/v1/prescriptions'],
            ['GET', '/api/v1/inventory/drugs'],
            ['POST', '/api/v1/sales'],
            ['GET', '/api/v1/purchase-orders'],
            ['POST', '/api/v1/purchase-orders'],
            ['PUT', '/api/v1/purchase-orders/po-1/approve'],
            ['GET', '/api/v1/suppliers'],
        ])('allows core route %s %s in Demo Sandbox mode', (method, path) => {
            expect(checkDemoAccess(method, path)).toEqual({ allowed: true });
        });
    });

    describe('demoGuard middleware', () => {
        test('passes through immediately when req.isDemoStore is false/unset', () => {
            const next = jest.fn();
            const req = { isDemoStore: false, method: 'GET', originalUrl: '/api/v1/subscriptions/current' };
            demoGuard(req, {}, next);
            expect(next).toHaveBeenCalledWith();
        });

        test('passes ApiError.forbidden when req.isDemoStore is true and route is blocked', () => {
            const next = jest.fn();
            const req = { isDemoStore: true, method: 'POST', originalUrl: '/api/v1/purchase-orders/po-1/send-email' };
            demoGuard(req, {}, next);
            expect(next).toHaveBeenCalledTimes(1);
            const err = next.mock.calls[0][0];
            expect(err).toBeDefined();
            expect(err.statusCode).toBe(403);
            expect(err.message).toMatch(/Demo Sandbox mode/);
        });

        test('allows permitted routes when req.isDemoStore is true', () => {
            const next = jest.fn();
            const req = { isDemoStore: true, method: 'POST', originalUrl: '/api/v1/purchase-orders' };
            demoGuard(req, {}, next);
            expect(next).toHaveBeenCalledWith();
        });
    });

    describe('POST /api/v1/auth/demo-login', () => {
        let server;
        let baseUrl;

        beforeAll(async () => {
            const app = express();
            app.use(express.json());
            app.use(cookieParser());
            app.use('/api/v1/auth', authRoutes);
            app.use((err, req, res, next) => {
                res.status(err.statusCode || 500).json({ success: false, message: err.message });
            });
            server = app.listen(0, '127.0.0.1');
            await new Promise((resolve) => server.once('listening', resolve));
            baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/auth`;
        });

        afterAll(async () => {
            await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
        });

        test('returns 200, sets httpOnly cookies, and exposes demo user, token, and permissions', async () => {
            authService.demoLogin.mockResolvedValue({
                user: {
                    id: 'demo-user-1',
                    email: 'demo@hoperxpharma.com',
                    role: 'ADMIN',
                    storeUsers: [{ storeId: 'demo-store-1', store: { id: 'demo-store-1', isDemo: true } }],
                },
                accessToken: 'demo-access-token',
                refreshToken: 'demo-refresh-token',
                permissions: ['dashboard.view', 'patients.manage'],
            });

            const res = await fetch(`${baseUrl}/demo-login`, { method: 'POST' });
            const body = await res.json();
            const setCookieHeader = res.headers.getSetCookie ? res.headers.getSetCookie().join('; ') : (res.headers.get('set-cookie') || '');

            expect(res.status).toBe(200);
            expect(authService.demoLogin).toHaveBeenCalledTimes(1);
            expect(body.success).toBe(true);
            expect(body.data.accessToken).toBe('demo-access-token');
            expect(body.data.user.email).toBe('demo@hoperxpharma.com');
            expect(body.data.permissions).toEqual(['dashboard.view', 'patients.manage']);
            expect(setCookieHeader).toContain('accessToken=demo-access-token');
            expect(setCookieHeader).toContain('refreshToken=demo-refresh-token');
            expect(setCookieHeader.toLowerCase()).toContain('httponly');
        });
    });
});
