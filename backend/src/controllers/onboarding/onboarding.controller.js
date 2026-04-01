// backend/src/controllers/onboarding/onboarding.controller.js

const { PrismaClient } = require('@prisma/client');
const logger = require('../../config/logger');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../middlewares/asyncHandler');

const prisma = require('../../db/prisma');

// Map day names to numbers (0 = Sunday, 6 = Saturday)
const DAY_MAP = {
    'Sunday': 0,
    'Monday': 1,
    'Tuesday': 2,
    'Wednesday': 3,
    'Thursday': 4,
    'Friday': 5,
    'Saturday': 6
};

/**
 * Get onboarding progress for the current user
 */
const getProgress = asyncHandler(async (req, res) => {
    // If no user is authenticated, return empty progress
    // Authenticated route matching
    if (!req.user || !req.user.id) {
        throw new ApiError(401, 'User authentication required for progress');
    }

    const progress = await prisma.onboardingProgress.findUnique({
        where: { userId: req.user.id }
    });

    if (progress && progress.data) {
        console.log(`[DEBUG_LOAD] User: ${req.user.id}`);
        const d = progress.data;
        if (d.inventory) console.log('[DEBUG_LOAD] Inventory:', JSON.stringify(d.inventory));
        if (d.pos) console.log('[DEBUG_LOAD] POS:', JSON.stringify(d.pos));
    }

    if (!progress) {
        return res.status(200).json(new ApiResponse(200, {
            currentStep: 1,
            completedSteps: [],
            data: {},
            isComplete: false
        }));
    }

    return res.status(200).json(new ApiResponse(200, progress));
});

/**
 * Save onboarding progress for the current user
 */
const saveProgress = asyncHandler(async (req, res) => {
    // If no user is authenticated, skip saving
    if (!req.user || !req.user.id) {
        return res.status(200).json(new ApiResponse(200, { success: true }));
    }

    // Debug Request
    console.log('[DEBUG_SAVE_REQ] Content-Type:', req.headers['content-type']);
    console.log('[DEBUG_SAVE_REQ] Body Keys:', Object.keys(req.body));
    if (req.body.data) {
        console.log('[DEBUG_SAVE_REQ] Data Type:', typeof req.body.data);
    } else {
        console.log('[DEBUG_SAVE_REQ] req.body.data is MISSING or NULL');
    }

    const { currentStep, completedSteps, data, isComplete, idempotencyKey } = req.body;

    // Debug Log
    if (data) {
        console.log(`[DEBUG_SAVE] User: ${req.user.id} | Step: ${currentStep}`);
        if (data.storeIdentity) console.log('[DEBUG_SAVE] Identity:', JSON.stringify(data.storeIdentity));
        if (data.inventory) console.log('[DEBUG_SAVE] Inventory:', JSON.stringify(data.inventory));
        if (data.pos) console.log('[DEBUG_SAVE] POS:', JSON.stringify(data.pos));
    }

    // Validate data is not empty if step > 1
    if (currentStep > 1 && (!data || Object.keys(data).length === 0)) {
        logger.warn(`User ${req.user.id}: Saving EMPTY data for step > 1`);
    }

    // Fetch existing progress first
    const existing = await prisma.onboardingProgress.findUnique({
        where: { userId: req.user.id }
    });

    // Deep merge data
    const existingData = (existing && existing.data) ? existing.data : {};
    const newData = data || {};

    const mergedData = {
        ...existingData,
        ...newData,
    };

    // Explicitly merge sub-sections to be safe
    if (existingData.storeIdentity && newData.storeIdentity) {
        mergedData.storeIdentity = { ...existingData.storeIdentity, ...newData.storeIdentity };
    }
    if (existingData.inventory && newData.inventory) {
        mergedData.inventory = { ...existingData.inventory, ...newData.inventory };
    }
    if (existingData.pos && newData.pos) {
        mergedData.pos = { ...existingData.pos, ...newData.pos };
    }
    if (existingData.timings && newData.timings) {
        mergedData.timings = { ...existingData.timings, ...newData.timings };
    }
    if (existingData.licensing && newData.licensing) {
        mergedData.licensing = { ...existingData.licensing, ...newData.licensing };
    }
    if (existingData.integrations && newData.integrations) {
        mergedData.integrations = { ...existingData.integrations, ...newData.integrations };
    }

    // Store idempotency key if provided
    if (idempotencyKey) {
        mergedData.lastIdempotencyKey = idempotencyKey;
    }

    const progress = await prisma.onboardingProgress.upsert({
        where: { userId: req.user.id },
        update: {
            currentStep: currentStep || existing?.currentStep || 1,
            completedSteps: completedSteps || existing?.completedSteps || [],
            data: mergedData,
            // once isComplete is true, don't let it go back to false via auto-save
            isComplete: existing?.isComplete || (isComplete !== undefined ? isComplete : false)
        },
        create: {
            userId: req.user.id,
            currentStep: currentStep || 1,
            completedSteps: completedSteps || [],
            data: mergedData,
            isComplete: isComplete || false
        }
    });

    if (mergedData.storeIdentity) console.log('[DEBUG_DB_SAVE] Merged Store Identity:', JSON.stringify(mergedData.storeIdentity));
    if (mergedData.inventory) console.log('[DEBUG_DB_SAVE] Merged Inventory:', JSON.stringify(mergedData.inventory));

    logger.info(`Saved progress for user ${req.user.id}`);

    return res.status(200).json(new ApiResponse(200, progress));
});

/**
 * Complete onboarding: create store, licenses, operating hours in a transaction.
 * Expected payload:
 * {
 *   store: { name, displayName, addressLine1, addressLine2?, city, state, pinCode, phoneNumber, email?, whatsapp?, gstin?, dlNumber?, dlValidityStart?, dlValidityEnd?, dlDocument?, gstCertificate? },
 *   licenses: [{ type, licenseNumber, issuedBy, issuedDate, expiryDate, documentUrl? }],
 *   operatingHours: [{ dayOfWeek, openTime, closeTime, isClosed }]
 * }
 */
const onboardingService = require('../../services/onboarding/onboardingService');

/**
 * Complete onboarding: create store, licenses, operating hours, etc using the service layer.
 */
const completeOnboarding = asyncHandler(async (req, res) => {
    const { store } = req.body;

    if (!store || !store.name) {
        throw new ApiError(400, 'Store data is required');
    }

    if (!req.user || !req.user.id) {
        throw new ApiError(401, 'User must be authenticated');
    }

    try {
        // Delegate to service layer which handles:
        // 1. Store creation transaction
        // 2. Data imports (Patients, Inventory, etc.)
        // 3. Email/WhatsApp integrations
        // 4. Trial subscription
        // 5. Welcome emails
        // 6. Asset migration (logo/profile pic)
        const result = await onboardingService.completeOnboarding(req.body, req.user.id);

        return res.status(201).json(new ApiResponse(201, result.store, result.message || 'Onboarding completed successfully'));
    } catch (err) {
        logger.error('Onboarding error:', err);
        if (err instanceof ApiError) {
            throw err;
        }
        throw new ApiError(500, `Failed to complete onboarding: ${err.message}`);
    }
});

module.exports = {
    getProgress,
    saveProgress,
    completeOnboarding,
};
