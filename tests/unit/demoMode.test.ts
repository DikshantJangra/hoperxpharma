import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    isDemoAllowedPath,
    normalizeDemoPathname,
    filterMenuItemsForDemo,
} from '../../lib/constants/demo-mode';

describe('Frontend Demo Mode Rules & Signup-Only Instant Demo', () => {
    it('normalizes trailing slashes, query parameters, and hashes', () => {
        assert.equal(normalizeDemoPathname('/dashboard/overview/?tab=today#top'), '/dashboard/overview');
        assert.equal(normalizeDemoPathname('/orders/po-123/'), '/orders/po-123');
        assert.equal(normalizeDemoPathname(''), '/');
        assert.equal(normalizeDemoPathname(null), '/');
    });

    it('allows core demo pharmacy paths and dynamic patient/prescription/order details', () => {
        const allowed = [
            '/dashboard/overview',
            '/patients',
            '/patients/list',
            '/patients/add',
            '/patients/pat-123',
            '/patients/pat-123/history',
            '/prescriptions',
            '/prescriptions/all-prescriptions',
            '/prescriptions/rx-123',
            '/inventory',
            '/inventory/stock',
            '/inventory/batches',
            '/orders',
            '/orders/pending',
            '/orders/new-po',
            '/orders/po-999',
            '/procurement/purchase-orders',
            '/procurement/purchase-orders/new',
            '/pos',
            '/pos/new-sale',
            '/pos/invoices',
            '/suppliers',
        ];

        for (const p of allowed) {
            assert.equal(isDemoAllowedPath(p), true, `Expected ${p} to be allowed in demo mode`);
        }
    });

    it('blocks restricted admin, billing, reports, settings, and disallowed sub-routes in demo mode', () => {
        const blocked = [
            '/patients/consents',
            '/patients/refills',
            '/orders/invoices',
            '/orders/received',
            '/orders/returns',
            '/reports',
            '/reports/sales',
            '/settings',
            '/store/billing',
            '/team',
            '/gst',
            '/audit',
        ];

        for (const p of blocked) {
            assert.equal(isDemoAllowedPath(p), false, `Expected ${p} to be blocked in demo mode`);
        }
    });

    it('filters menu items and subitems strictly for demo mode while leaving normal mode intact', () => {
        const menu = [
            { label: 'Overview', path: '/dashboard/overview' },
            {
                label: 'Patients',
                path: '/patients',
                subItems: [
                    { label: 'All Patients', path: '/patients/list' },
                    { label: 'Consents', path: '/patients/consents' },
                    { label: 'Refills', path: '/patients/refills' },
                ],
            },
            {
                label: 'Orders',
                path: '/orders',
                subItems: [
                    { label: 'Purchase Orders', path: '/procurement/purchase-orders' },
                    { label: 'Returns', path: '/orders/returns' },
                ],
            },
            { label: 'Settings', path: '/settings' },
        ];

        assert.deepEqual(filterMenuItemsForDemo(menu, false), menu);

        const filtered = filterMenuItemsForDemo(menu, true);
        assert.deepEqual(filtered, [
            { label: 'Overview', path: '/dashboard/overview' },
            {
                label: 'Patients',
                path: '/patients',
                subItems: [{ label: 'All Patients', path: '/patients/list' }],
            },
            {
                label: 'Orders',
                path: '/orders',
                subItems: [{ label: 'Purchase Orders', path: '/procurement/purchase-orders' }],
            },
        ]);
    });

    it('ensures Try Instant Demo button is strictly gated to signup (!isLogin) and never rendered on login', () => {
        const repoRoot = path.resolve(process.cwd());
        const choiceScreenSrc = fs.readFileSync(
            path.join(repoRoot, 'components/auth/AuthChoiceScreen.tsx'),
            'utf8'
        );
        const loginPageSrc = fs.readFileSync(
            path.join(repoRoot, 'app/(auth)/login/page.tsx'),
            'utf8'
        );
        const signupPageSrc = fs.readFileSync(
            path.join(repoRoot, 'app/(auth)/signup/page.tsx'),
            'utf8'
        );

        assert.match(choiceScreenSrc, /\{!isLogin && \(/);
        assert.match(choiceScreenSrc, /data-testid="try-instant-demo-btn"/);
        assert.match(loginPageSrc, /<AuthChoiceScreen\s+mode="login"/);
        assert.doesNotMatch(loginPageSrc, /try-instant-demo-btn|demoLogin/);
        assert.match(signupPageSrc, /<AuthChoiceScreen\s+mode="signup"/);
    });
});
