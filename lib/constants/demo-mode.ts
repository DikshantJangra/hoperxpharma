export const DEMO_ALLOWED_EXACT_PATHS = new Set<string>([
    '/dashboard/overview',
    '/patients',
    '/patients/list',
    '/patients/add',
    '/patients/history',
    '/prescriptions',
    '/prescriptions/all-prescriptions',
    '/inventory',
    '/inventory/stock',
    '/inventory/batches',
    '/orders',
    '/orders/pending',
    '/orders/new-po',
    '/orders/new-po-v2',
    '/procurement/purchase-orders',
    '/procurement/purchase-orders/new',
    '/pos',
    '/pos/new-sale',
    '/pos/invoices',
    '/suppliers',
]);

const DEMO_DISALLOWED_PATIENT_SEGMENTS = new Set(['consents', 'refills']);
const DEMO_DISALLOWED_ORDER_SEGMENTS = new Set(['invoices', 'received', 'returns']);

export function normalizeDemoPathname(pathname?: string | null): string {
    if (!pathname) return '/';
    const base = pathname.split('?')[0].split('#')[0];
    if (base.length > 1 && base.endsWith('/')) {
        return base.slice(0, -1);
    }
    return base || '/';
}

export function isDemoAllowedPath(pathname?: string | null): boolean {
    const clean = normalizeDemoPathname(pathname);

    if (DEMO_ALLOWED_EXACT_PATHS.has(clean)) {
        return true;
    }

    // Allow dynamic /patients/[id] (and nested /patients/[id]/...) while blocking /patients/consents or /patients/refills
    if (clean.startsWith('/patients/')) {
        const segment = clean.slice('/patients/'.length).split('/')[0];
        return Boolean(segment) && !DEMO_DISALLOWED_PATIENT_SEGMENTS.has(segment);
    }

    // Allow /prescriptions/[id] while blocking unrelated subpages
    if (clean.startsWith('/prescriptions/')) {
        const segment = clean.slice('/prescriptions/'.length).split('/')[0];
        return Boolean(segment);
    }

    // Allow /orders/[id] (for viewing/editing a PO) while blocking /orders/received, /orders/returns, /orders/invoices
    if (clean.startsWith('/orders/')) {
        const segment = clean.slice('/orders/'.length).split('/')[0];
        return Boolean(segment) && !DEMO_DISALLOWED_ORDER_SEGMENTS.has(segment);
    }

    return false;
}

export function filterMenuItemsForDemo<T extends { path?: string; subItems?: Array<{ path: string }> }>(
    items: T[],
    isDemo: boolean
): T[] {
    if (!isDemo) return items;

    return items.reduce<T[]>((acc, item) => {
        if (item.subItems && item.subItems.length > 0) {
            const allowedSubItems = item.subItems.filter((sub) => isDemoAllowedPath(sub.path));
            if (allowedSubItems.length > 0) {
                acc.push({
                    ...item,
                    subItems: allowedSubItems,
                });
            }
            return acc;
        }

        if (item.path && isDemoAllowedPath(item.path)) {
            acc.push(item);
        }
        return acc;
    }, []);
}
