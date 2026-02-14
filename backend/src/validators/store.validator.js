const { z } = require('zod');

/**
 * Store creation schema
 */
const storeCreateSchema = z.object({
    name: z.string().min(1, 'Store name is required'),
    displayName: z.string().optional(),
    businessType: z.union([z.string(), z.array(z.string())]).optional(),
    gstin: z.string().optional().nullable(),
    dlNumber: z.string().optional().nullable(),
    pan: z.string().optional().nullable(),
    addressLine1: z.string().min(1, 'Address is required'),
    addressLine2: z.string().optional().nullable(),
    city: z.string().min(1, 'City is required'),
    state: z.string().min(1, 'State is required'),
    pinCode: z.string().regex(/^\d{6}$/, 'Invalid PIN code'),
    landmark: z.string().optional().nullable(),
    phoneNumber: z.string().regex(/^(\+?\d{1,4})?\d{10}$/, 'Invalid phone number format'),
    email: z.string().email().optional().nullable(),
    whatsapp: z.string().optional().nullable(),
    storeLogo: z.string().optional().nullable(),
    is24x7: z.boolean().optional(),
    homeDelivery: z.boolean().optional(),
    bankDetails: z.object({
        upiId: z.string().optional(),
        bankName: z.string().optional(),
        accountNumber: z.string().optional(),
        ifsc: z.string().optional(),
        branch: z.string().optional()
    }).optional().nullable(),
    settings: z.object({
        invoiceFormat: z.string().optional(),
        footerText: z.string().optional(),
        lowStockThreshold: z.number().optional(),
        defaultUoM: z.string().optional(),
        defaultGSTSlab: z.string().optional(),
        batchTracking: z.boolean().optional(),
        autoGenerateCodes: z.boolean().optional(),
        purchaseRounding: z.boolean().optional(),
        invoiceFormat: z.string().optional(),
        paymentMethods: z.array(z.string()).optional(),
        upiId: z.string().optional(),
        billingType: z.enum(['MRP-based', 'Discount-based', 'Manual']).optional(),
        printFormat: z.string().optional(),
        autoRounding: z.boolean().optional(),
        defaultCustomerType: z.string().optional(),
        enableGSTBilling: z.boolean().optional()
    }).optional(),
});

/**
 * Store update schema
 */
const storeUpdateSchema = storeCreateSchema.partial();

/**
 * License schema
 */
const licenseSchema = z.object({
    type: z.enum(['Drug License', 'Drug License (Form 20)', 'Drug License (Form 21)', 'FSSAI', 'GST', 'Other']),
    licenseNumber: z.string().min(1, 'License number is required'),
    issuedBy: z.string().min(1, 'Issuing authority is required'),
    issuedDate: z.string(),
    expiryDate: z.string(),
    documentUrl: z.string().optional().nullable(),
});

/**
 * Operating hours schema
 */
const operatingHoursSchema = z.object({
    dayOfWeek: z.union([z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']), z.number().min(0).max(6)]),
    openTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format (HH:MM)'),
    closeTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format (HH:MM)'),
    isClosed: z.boolean().default(false),
    lunchStart: z.string().optional().nullable(),
    lunchEnd: z.string().optional().nullable(),
});

/**
 * Device schema
 */
const deviceSchema = z.object({
    name: z.string().min(1, 'Device name is required'),
    type: z.enum(['POS', 'Tablet', 'Mobile', 'Desktop']),
    deviceId: z.string().min(1, 'Device ID is required'),
    isActive: z.boolean().default(true),
});

/**
 * Complete onboarding schema
 */
const completeOnboardingSchema = z.object({
    store: storeCreateSchema,
    licenses: z.array(licenseSchema).optional(),
    operatingHours: z.array(operatingHoursSchema).optional(),
    suppliers: z.array(z.any()).optional(),
    users: z.array(z.any()).optional(),
});

module.exports = {
    storeCreateSchema,
    storeUpdateSchema,
    licenseSchema,
    operatingHoursSchema,
    deviceSchema,
    completeOnboardingSchema,
};
