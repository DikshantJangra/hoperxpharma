import { apiClient } from './client';

export interface Store {
    id: string;
    name: string;
    displayName?: string;
    email?: string;
    phoneNumber: string;
    whatsapp?: string;
    businessType?: string;
    logoUrl?: string;
    signatureUrl?: string;
    /** @deprecated Use storeBankDetails instead */
    bankDetails?: {
        upiId?: string;
        bankName?: string;
        accountNumber?: string;
        ifsc?: string;
    };
    storeBankDetails?: {
        upiId?: string;
        bankName?: string;
        accountNumber?: string;
        ifscCode?: string;
        branchName?: string;
    };

    // Address
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    pinCode: string;
    landmark?: string;

    // Licenses
    gstin?: string;
    dlNumber?: string;

    // Operations
    is24x7?: boolean;
    homeDelivery?: boolean;

    // Settings
    settings?: {
        invoiceFormat?: string;
        footerText?: string;
    };

    createdAt: string;
}

export interface SubscriptionPlan {
    id: string;
    name: string;
    displayName: string;
    description: string;
    price: number;
    currency: string;
    billingCycle: string;
    maxPatients?: number;
    maxPrescriptions?: number;
    maxStorageGB?: number;
    whatsappIntegration: boolean;
    advancedAnalytics: boolean;
    multiStoreSupport: boolean;
    apiAccess: boolean;
}

export interface Subscription {
    id: string;
    storeId: string;
    planId: string;
    status: string;
    startDate: string;
    endDate: string;
    plan: SubscriptionPlan;
}

export interface UsageStats {
    patients: number;
    prescriptions: number;
    storageGB: number;
}

export const storesApi = {
    /**
     * Get user's stores
     */
    async getStores() {
        const response = await apiClient.get('/stores');
        return response.data as Store[];
    },

    /**
     * Get current user's primary store
     */
    async getMyStore() {
        const response = await apiClient.get('/stores/me');
        return response.data as Store;
    },

    /**
     * Get store by ID
     */
    async getStoreById(id: string) {
        const response = await apiClient.get(`/stores/${id}`);
        return response.data as Store;
    },

    /**
     * Update store
     */
    async updateStore(id: string, data: Partial<Store>) {
        const response = await apiClient.put(`/stores/${id}`, data);
        return response.data;
    },

    /**
     * Get store statistics
     */
    async getStoreStats(id: string) {
        const response = await apiClient.get(`/stores/${id}/stats`);
        return response.data;
    },

    /**
     * Get available subscription plans
     */
    async getPlans() {
        const response = await apiClient.get('/stores/subscriptions/plans');
        return response.data as SubscriptionPlan[];
    },

    /**
     * Get store subscription
     */
    async getSubscription(storeId: string) {
        const response = await apiClient.get(`/stores/${storeId}/subscription`);
        return response.data as Subscription;
    },

    /**
     * Get subscription usage
     */
    async getUsage(storeId: string) {
        const response = await apiClient.get(`/stores/${storeId}/subscription/usage`);
        return response.data;
    },

    /**
     * Request logo upload URL
     */
    async requestLogoUpload(storeId: string, fileName: string) {
        const response = await apiClient.post(`/stores/${storeId}/logo/upload-request`, { fileName });
        return response.data;
    },

    /**
     * Process logo upload
     */
    async processLogoUpload(storeId: string, tempKey: string, fileName: string) {
        const response = await apiClient.post(`/stores/${storeId}/logo/process`, { tempKey, fileName });
        return response.data;
    },

    /**
     * Request signature upload URL
     */
    async requestSignatureUpload(storeId: string, fileName: string) {
        const response = await apiClient.post(`/stores/${storeId}/signature/upload-request`, { fileName });
        return response.data;
    },

    /**
     * Process signature upload
     */
    async processSignatureUpload(storeId: string, tempKey: string, fileName: string) {
        const response = await apiClient.post(`/stores/${storeId}/signature/process`, { tempKey, fileName });
        return response.data;
    },

    /**
     * Get store settings
     */
    async getSettings() {
        const response = await apiClient.get('/stores/settings');
        return response.data as StoreSettings;
    },

    /**
     * Update store settings
     */
    async updateSettings(data: Partial<StoreSettings>) {
        const response = await apiClient.patch('/stores/settings', data);
        return response.data as StoreSettings;
    }
};

export interface StoreSettings {
    id: string;
    storeId: string;
    lowStockThreshold?: number;
    nearExpiryThreshold?: number;
    defaultUoM?: string;
    defaultGSTSlab?: string;
    batchTracking?: boolean;
    autoGenerateCodes?: boolean;
    purchaseRounding?: boolean;
    allowNegativeStock?: boolean;
    invoiceFormat?: string;
    paymentMethods?: string[];
    billingType?: string;
    printFormat?: string;
    footerText?: string;
    autoRounding?: boolean;
    defaultCustomerType?: string;
    enableGSTBilling?: boolean;
    workbenchMode?: string;
    upiId?: string;
    createdAt: string;
    updatedAt: string;
}
