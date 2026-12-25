const { z } = require('zod');

const emptyToUndefined = (val) => {
    if (typeof val === 'string') {
        const trimmed = val.trim();
        return trimmed === '' ? undefined : trimmed;
    }
    return val === null ? undefined : val;
};

const normalizePhone = (val) => {
    const cleaned = emptyToUndefined(val);
    if (typeof cleaned !== 'string') return cleaned;
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) {
        return digits.slice(2);
    }
    if (digits.length === 11 && digits.startsWith('0')) {
        return digits.slice(1);
    }
    return digits;
};

const optionalNormalizedString = () => z.preprocess(emptyToUndefined, z.string().optional());

const optionalDateTransform = z.preprocess(emptyToUndefined, z.string().optional()).transform((val) => {
    if (!val) return undefined;
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        return new Date(val + 'T00:00:00.000Z').toISOString();
    }
    return val;
});

const optionalGenderTransform = z.preprocess(emptyToUndefined, z.string().optional())
    .transform((val) => {
        if (!val) return undefined;
        const normalized = val.toLowerCase();
        if (normalized === 'male') return 'MALE';
        if (normalized === 'female') return 'FEMALE';
        if (normalized === 'other') return 'OTHER';
        return val;
    })
    .pipe(z.enum(['MALE', 'FEMALE', 'OTHER']).optional());

/**
 * Patient creation schema
 */
const patientCreateSchema = z.object({
    storeId: z.string().cuid().optional(), // Optional - added by controller from req.storeId
    firstName: z.string().trim().min(1, 'First name is required'),
    middleName: optionalNormalizedString(),
    lastName: z.preprocess((val) => {
        if (typeof val === 'string') return val.trim();
        return val === null || val === undefined ? '' : val;
    }, z.string().default('')), // Optional for quick add, required non-null by Prisma
    dateOfBirth: optionalDateTransform,
    gender: optionalGenderTransform,
    phoneNumber: z.preprocess(normalizePhone, z.string().regex(/^[6-9]\d{9}$/, 'Invalid Indian phone number')),
    email: z.preprocess(emptyToUndefined, z.string().email().optional()),
    addressLine1: optionalNormalizedString(),
    addressLine2: optionalNormalizedString(),
    city: optionalNormalizedString(),
    state: optionalNormalizedString(),
    pinCode: z.preprocess(emptyToUndefined, z.string().regex(/^\d{6}$/, 'Invalid PIN code').optional()),
    bloodGroup: optionalNormalizedString(),
    allergies: z.array(z.string()).optional(),
    chronicConditions: z.array(z.string()).optional(),
    emergencyContactName: optionalNormalizedString(),
    emergencyContactPhone: z.preprocess(normalizePhone, z.string().regex(/^[6-9]\d{9}$/, 'Invalid emergency contact phone').optional()),
    lifecycleStage: z.preprocess(emptyToUndefined, z.enum(['IDENTIFIED', 'ESTABLISHED', 'TRUSTED', 'CREDIT_ELIGIBLE']).optional()),
    manualTrustLevel: z.preprocess(emptyToUndefined, z.enum(['LOW', 'MEDIUM', 'HIGH']).optional()),
    creditEnabled: z.boolean().optional(),
    creditLimit: z.coerce.number().min(0).optional(),
});

/**
 * Patient update schema
 */
const patientUpdateSchema = z.object({
    firstName: z.string().trim().min(1).optional(),
    middleName: optionalNormalizedString(),
    lastName: z.preprocess(emptyToUndefined, z.string().optional()),
    dateOfBirth: optionalDateTransform,
    gender: optionalGenderTransform,
    phoneNumber: z.preprocess(normalizePhone, z.string().regex(/^[6-9]\d{9}$/).optional()),
    email: z.preprocess(emptyToUndefined, z.string().email().optional()),
    addressLine1: optionalNormalizedString(),
    addressLine2: optionalNormalizedString(),
    city: optionalNormalizedString(),
    state: optionalNormalizedString(),
    pinCode: z.preprocess(emptyToUndefined, z.string().regex(/^\d{6}$/).optional()),
    bloodGroup: optionalNormalizedString(),
    allergies: z.array(z.string()).optional(),
    chronicConditions: z.array(z.string()).optional(),
    emergencyContactName: optionalNormalizedString(),
    emergencyContactPhone: z.preprocess(normalizePhone, z.string().regex(/^[6-9]\d{9}$/).optional()),
    lifecycleStage: z.preprocess(emptyToUndefined, z.enum(['IDENTIFIED', 'ESTABLISHED', 'TRUSTED', 'CREDIT_ELIGIBLE']).optional()),
    manualTrustLevel: z.preprocess(emptyToUndefined, z.enum(['LOW', 'MEDIUM', 'HIGH']).optional()),
    creditEnabled: z.boolean().optional(),
    creditLimit: z.coerce.number().min(0).optional(),
});

/**
 * Consent creation schema
 */
const consentCreateSchema = z.object({
    patientId: z.string().cuid(),
    type: z.enum(['Data Processing', 'Marketing', 'WhatsApp']),
    status: z.enum(['Active', 'Withdrawn']).default('Active'),
    expiryDate: z.string().datetime().optional(),
    digitalSignatureUrl: z.string().url().optional(),
});

/**
 * Insurance creation schema
 */
const insuranceCreateSchema = z.object({
    patientId: z.string().cuid().optional(),
    provider: z.string().trim().min(1, 'Provider is required'),
    policyNumber: z.string().trim().min(1, 'Policy number is required'),
    groupNumber: optionalNormalizedString(),
    validFrom: z.preprocess(emptyToUndefined, z.string().optional()),
    validUntil: z.preprocess(emptyToUndefined, z.string().optional()),
    validTo: z.preprocess(emptyToUndefined, z.string().optional()),
    status: z.enum(['active', 'inactive']).default('active'),
}).refine((data) => Boolean(data.validUntil || data.validTo), {
    message: 'Valid until date is required',
    path: ['validUntil'],
});

/**
 * Query parameters schema
 */
const patientQuerySchema = z.object({
    page: z.string().transform(Number).pipe(z.number().int().positive()).optional(),
    limit: z.string().transform(Number).pipe(z.number().int().positive().max(100)).optional(),
    search: z.string().optional(),
});

const creditPolicyUpdateSchema = z.object({
    maxCreditIdentified: z.number().nonnegative().optional(),
    maxCreditEstablished: z.number().nonnegative().optional(),
    maxCreditTrusted: z.number().nonnegative().optional(),
    gracePeriodDays: z.number().int().nonnegative().optional(),
    lateAfterDays: z.number().int().nonnegative().optional(),
    autoSuspendAfterLates: z.number().int().nonnegative().optional(),
    minOnTimeRate: z.number().min(0).max(1).optional(),
    minVisitsEstablished: z.number().int().nonnegative().optional(),
    minVisitsTrusted: z.number().int().nonnegative().optional(),
    minDaysSinceFirstVisit: z.number().int().nonnegative().optional(),
    riskTolerance: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
});

module.exports = {
    patientCreateSchema,
    patientUpdateSchema,
    consentCreateSchema,
    insuranceCreateSchema,
    patientQuerySchema,
    creditPolicyUpdateSchema,
};
