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
    pinCode: z.coerce.string().regex(/^\d{6}$/, 'Invalid PIN code'),
    landmark: z.string().optional().nullable(),
    phoneNumber: z.coerce.string().regex(/^(\+?\d{1,4})?\d{10}$/, 'Invalid phone number format'),
    email: z.string().email().optional().or(z.literal("")).nullable(),
    whatsapp: z.coerce.string().optional().nullable(),
    storeLogo: z.string().optional().nullable(),
    contactName: z.string().optional().nullable(),
    ownerFirstName: z.string().optional().nullable(),
    ownerLastName: z.string().optional().nullable(),
    profilePic: z.string().optional().nullable(),
    profileBio: z.string().optional().nullable(),
    approvalPin: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits').optional().nullable(),
    is24x7: z.boolean().optional(),
    homeDelivery: z.boolean().optional(),
    /** @deprecated Use StoreBankDetails model. Kept for backward compat during migration. */
    bankDetails: z.object({
        upiId: z.string().optional(),
        bankName: z.string().optional(),
        accountNumber: z.coerce.string().optional(),
        ifsc: z.string().optional(),
        branch: z.string().optional()
    }).optional().nullable(),
    settings: z.object({
        invoiceFormat: z.string().optional(),
        footerText: z.string().optional(),
        lowStockThreshold: z.number().optional(),
        defaultUoM: z.string().optional(),
        defaultGSTSlab: z.coerce.string().optional(),
        enableLowStockAlerts: z.boolean().optional(),
        showGenericSubstitutes: z.boolean().optional(),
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
 * Supplier schema
 */
const supplierSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    category: z.string().optional(),
    phone: z.coerce.string().min(10, 'Phone must be at least 10 digits').optional().or(z.literal("")).nullable(),
    email: z.string().email().optional().or(z.literal("")).nullable(),
    gstin: z.string().optional().nullable(),
    dlNumber: z.string().optional().nullable(),
    pan: z.string().optional().nullable(),
    deliveryArea: z.string().optional().nullable(),
    addressLine1: z.string().optional().nullable(),
    city: z.string().optional().nullable(),
    state: z.string().optional().nullable(),
    pinCode: z.union([z.string(), z.number()]).transform(val => val ? String(val) : null).optional().nullable(),
    creditTerms: z.union([z.string(), z.number()]).transform(val => val ? String(val) : null).optional().nullable(),
});

/**
 * User/Team Member schema
 */
const userSchema = z.object({
    email: z.string().email(),
    role: z.string(),
    phone: z.coerce.string().optional().nullable(),
    firstName: z.string(),
    lastName: z.string().optional(),
    pin: z.coerce.string().optional(),
    password: z.string().optional(),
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
    suppliers: z.array(supplierSchema).optional(),
    users: z.array(userSchema).optional(),
    pos: z.any().optional(),
    inventory: z.any().optional(),
    integrations: z.any().optional(),
    imports: z.any().optional(),
});

module.exports = {
    storeCreateSchema,
    storeUpdateSchema,
    licenseSchema,
    operatingHoursSchema,
    deviceSchema,
    completeOnboardingSchema,
};
