const storeSettingsService = require('../../services/stores/storeSettingsService');
const asyncHandler = require('../../middlewares/asyncHandler');
const ApiResponse = require('../../utils/ApiResponse');
const ApiError = require('../../utils/ApiError');

/**
 * Store Settings - Controller
 * Allows users to fetch and update store-specific settings
 */

/**
 * Get current store settings
 */
const getSettings = asyncHandler(async (req, res) => {
    // Current user's store ID should be in their authenticated user object
    const storeId = req.user.storeId;
    if (!storeId) {
        throw ApiError.unauthorized('User not associated with any store');
    }

    const settings = await storeSettingsService.getSettings(storeId);

    // Return a standardized response
    const response = ApiResponse.success(settings);
    res.status(response.statusCode).json(response);
});

/**
 * Update current store settings
 */
const updateSettings = asyncHandler(async (req, res) => {
    // Current user's store ID should be in their authenticated user object
    const storeId = req.user.storeId;
    if (!storeId) {
        throw ApiError.unauthorized('User not associated with any store');
    }

    const updatedSettings = await storeSettingsService.updateSettings(storeId, req.body);

    const response = ApiResponse.success(updatedSettings, 'Store settings updated successfully');
    res.status(response.statusCode).json(response);
});

module.exports = {
    getSettings,
    updateSettings
};
