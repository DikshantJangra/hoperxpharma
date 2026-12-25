import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.NEXT_PUBLIC_API_URL ??= 'http://localhost:8000/api/v1';

describe('Frontend API Client Contracts', () => {
    afterEach(() => {
        mock.restoreAll();
    });

    it('forwards JSON payload in DELETE requests when options.data is provided', async () => {
        const { apiClient, tokenManager } = await import('../../lib/api/client');
        tokenManager.clearTokens();

        const calls: Array<{ url: string; init?: RequestInit }> = [];
        mock.method(globalThis, 'fetch', async (url: string | URL | Request, init?: RequestInit) => {
            calls.push({ url: String(url), init });
            return new Response(JSON.stringify({ success: true }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        });

        await apiClient.delete('/sessions/revoke', { data: { sessionId: 'sess-123' } });

        assert.equal(calls.length, 1);
        assert.equal(calls[0].init?.method, 'DELETE');
        assert.equal(calls[0].init?.body, JSON.stringify({ sessionId: 'sess-123' }));
    });

    it('unwraps backend { success, data } envelope cleanly in fefoApi and behavioralApi', async () => {
        const { tokenManager } = await import('../../lib/api/client');
        const { fefoApi } = await import('../../lib/api/fefo');
        const { behavioralApi } = await import('../../lib/api/behavioral');
        tokenManager.clearTokens();

        const sampleRecommendation = {
            recommendedBatchId: 'batch-1',
            batchNumber: 'B001',
            expiryDate: '2027-01-01',
            baseUnitQuantity: 50,
            mrp: 100,
            daysToExpiry: 120,
            alternativeBatches: [],
            expiryRisk: {
                totalAtRisk: 0,
                categories: { expired: 0, critical: 0, warning: 0, caution: 0, safe: 1 },
                batchesExpiringSoon: 0,
                totalBatches: 1,
            },
        };

        const sampleInsight = {
            storeId: 'store-1',
            period: { days: 7, startDate: '2026-12-18', endDate: '2026-12-25' },
            totalEmployeesTracked: 3,
            highRiskEmployees: 1,
            storeAverageAnomalyScore: 42,
            highRiskList: [],
        };

        mock.method(globalThis, 'fetch', async (url: string | URL | Request) => {
            const target = String(url);
            if (target.includes('/fefo/recommend')) {
                return new Response(JSON.stringify({ success: true, data: sampleRecommendation }), { status: 200 });
            }
            if (target.includes('/behavioral/store-insights')) {
                return new Response(JSON.stringify({ success: true, data: sampleInsight }), { status: 200 });
            }
            return new Response(JSON.stringify({ success: true, data: null }), { status: 200 });
        });

        const rec = await fefoApi.recommendBatch('drug-1', 2);
        assert.deepEqual(rec, sampleRecommendation);

        const insights = await behavioralApi.getStoreInsights(7);
        assert.deepEqual(insights, sampleInsight);
    });

    it('exposes response { status, data } on ApiRequestError for both constructor and failed fetch responses', async () => {
        const { ApiRequestError } = await import('../../lib/api/errors');
        const { apiClient, tokenManager } = await import('../../lib/api/client');
        tokenManager.clearTokens();

        const directError = new ApiRequestError(422, 'Validation failed', {
            message: 'Validation failed',
            errors: ['Invalid GSTIN'],
        });
        assert.equal(directError.statusCode, 422);
        assert.deepEqual(directError.response, {
            status: 422,
            data: { message: 'Validation failed', errors: ['Invalid GSTIN'] },
        });

        mock.method(globalThis, 'fetch', async () => {
            return new Response(JSON.stringify({ success: false, message: 'Forbidden in demo' }), {
                status: 403,
                headers: { 'Content-Type': 'application/json' },
            });
        });

        await assert.rejects(
            () => apiClient.get('/subscriptions/current'),
            (err: any) => {
                assert.equal(err.statusCode, 403);
                assert.equal(err.response?.status, 403);
                assert.equal(err.response?.data?.message, 'Forbidden in demo');
                return true;
            }
        );
    });

    it('calls /auth/demo-login as a public auth endpoint and stores returned accessToken', async () => {
        const { tokenManager } = await import('../../lib/api/client');
        const { authApi } = await import('../../lib/api/auth');
        tokenManager.clearTokens();

        const calls: Array<{ url: string; method?: string }> = [];
        mock.method(globalThis, 'fetch', async (url: string | URL | Request, init?: RequestInit) => {
            calls.push({ url: String(url), method: init?.method });
            return new Response(
                JSON.stringify({
                    success: true,
                    statusCode: 200,
                    message: 'Demo session started',
                    data: {
                        user: { id: 'demo-1', email: 'demo@hoperxpharma.com' },
                        accessToken: 'demo-jwt-123',
                        permissions: ['dashboard.view'],
                    },
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
        });

        const res = await authApi.demoLogin();
        assert.equal(calls.length, 1);
        assert.match(calls[0].url, /\/auth\/demo-login$/);
        assert.equal(calls[0].method, 'POST');
        assert.equal(res.data.accessToken, 'demo-jwt-123');
        assert.equal(tokenManager.getAccessToken(), 'demo-jwt-123');
        tokenManager.clearTokens();
    });

    it('unwraps purchaseOrderApi and patientsApi responses cleanly', async () => {
        const { tokenManager } = await import('../../lib/api/client');
        const { purchaseOrderApi } = await import('../../lib/api/purchaseOrders');
        const { patientsApi } = await import('../../lib/api/patients');
        tokenManager.clearTokens();

        mock.method(globalThis, 'fetch', async (url: string | URL | Request, init?: RequestInit) => {
            const target = String(url);
            if (target.includes('/purchase-orders/stats')) {
                return new Response(JSON.stringify({ success: true, data: { totalPOs: 4, pendingApproval: 1 } }), { status: 200 });
            }
            if (target.endsWith('/patients') && init?.method === 'POST') {
                return new Response(JSON.stringify({ success: true, data: { id: 'pat-1', firstName: 'Walkin', lastName: '' } }), { status: 201 });
            }
            if (target.endsWith('/patients/pat-1/insurance') && init?.method === 'POST') {
                return new Response(JSON.stringify({ success: true, data: { id: 'ins-1', provider: 'Star Health' } }), { status: 201 });
            }
            return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
        });

        const stats = await purchaseOrderApi.getStats();
        assert.deepEqual(stats, { totalPOs: 4, pendingApproval: 1 });

        const createdPatient = await patientsApi.createPatient({ firstName: 'Walkin', phoneNumber: '9876543210' });
        assert.equal(createdPatient.data.id, 'pat-1');

        const addedInsurance = await patientsApi.addInsurance('pat-1', {
            provider: 'Star Health',
            policyNumber: 'POL-1',
            validTo: '2027-12-31',
        });
        assert.equal(addedInsurance.id, 'ins-1');
    });
});
