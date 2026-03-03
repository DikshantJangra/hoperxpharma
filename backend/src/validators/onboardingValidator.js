const ApiError = require('../utils/ApiError');

/**
 * Validator for Onboarding Step 1 (Store Identity)
 */
const validateStoreIdentity = (data) => {
    const errors = {};

    const pharmacyName = (data.pharmacyName || data.name || '').trim();
    const address = (data.address || data.addressLine1 || '').trim();
    const city = (data.city || '').trim();
    const pinCode = (data.pinCode || '').trim();
    const state = (data.state || '').trim();
    const email = (data.email || '').trim();
    const phoneNumber = (data.phoneNumber || '').trim();

    if (!pharmacyName || pharmacyName.length < 3) {
        errors.pharmacyName = 'Pharmacy name is required (min 3 characters)';
    }

    if (!address || address.length < 5) {
        errors.address = 'Detailed address is required (min 5 characters)';
    }

    if (!city) {
        errors.city = 'City is required';
    }

    if (!pinCode || !/^\d{6}$/.test(pinCode)) {
        errors.pinCode = 'Valid 6-digit PIN code is required';
    }

    if (!state) {
        errors.state = 'State is required';
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.email = 'Invalid email format';
    }

    // High quality phone validation
    const cleanPhone = phoneNumber.replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)/, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        errors.phoneNumber = 'Valid 10-digit Indian mobile number is required';
    }

    if (!data.ownerFirstName || data.ownerFirstName.trim().length < 2) {
        errors.ownerFirstName = 'Owner first name is required';
    }

    if (!data.ownerLastName || data.ownerLastName.trim().length === 0) {
        errors.ownerLastName = 'Owner last name is required';
    }

    if (Object.keys(errors).length > 0) {
        throw ApiError.validation('Store identity validation failed', errors);
    }

    return true;
};

/**
 * Validator for Onboarding Step 2 (Licensing)
 */
const validateLicensing = (data) => {
    const errors = {};

    if (!data.dlNumberForm20 || data.dlNumberForm20.trim().length < 5) {
        errors.dlNumberForm20 = 'Valid Form 20 license number is required';
    }

    if (!data.dlNumberForm21 || data.dlNumberForm21.trim().length < 5) {
        errors.dlNumberForm21 = 'Valid Form 21 license number is required';
    }

    if (!data.dlValidityStart) {
        errors.dlValidityStart = 'License start date is required';
    }

    if (!data.dlValidityEnd) {
        errors.dlValidityEnd = 'License expiry date is required';
    }

    if (!data.gstin || !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(data.gstin)) {
        errors.gstin = 'Valid 15-character GSTIN is required';
    }

    if (data.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(data.pan)) {
        errors.pan = 'Invalid PAN format';
    }

    if (Object.keys(errors).length > 0) {
        throw ApiError.validation('Licensing validation failed', errors);
    }

    return true;
};

/**
 * Validator for Onboarding Step 4 (Inventory)
 */
const validateInventory = (data) => {
    if (!data) return true;
    const errors = {};

    if (data.lowStockThreshold !== undefined && (isNaN(data.lowStockThreshold) || data.lowStockThreshold < 0)) {
        errors.lowStockThreshold = 'Low stock threshold must be a non-negative number';
    }

    if (data.nearExpiryThreshold !== undefined && (isNaN(data.nearExpiryThreshold) || data.nearExpiryThreshold < 0)) {
        errors.nearExpiryThreshold = 'Near expiry threshold must be a non-negative number';
    }

    if (Object.keys(errors).length > 0) {
        throw ApiError.validation('Inventory settings validation failed', errors);
    }

    return true;
};

/**
 * Validator for Onboarding Step 5 (Suppliers)
 */
const validateSuppliers = (suppliers) => {
    if (!suppliers || !Array.isArray(suppliers)) return true;

    suppliers.forEach((supplier, index) => {
        const errors = {};
        if (!supplier.name || supplier.name.trim().length === 0) {
            errors.name = 'Supplier name is required';
        }

        const phone = (supplier.phone || '').trim().replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)/, '');
        if (!/^[6-9]\d{9}$/.test(phone)) {
            errors.phone = 'Valid 10-digit mobile number is required';
        }

        const email = (supplier.email || '').trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errors.email = 'Invalid email format';
        }

        if (supplier.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(supplier.gstin)) {
            errors.gstin = 'Invalid GSTIN format';
        }

        if (Object.keys(errors).length > 0) {
            throw ApiError.validation(`Supplier at index ${index} validation failed`, errors);
        }
    });

    return true;
};

/**
 * Validator for Onboarding Step 6 (POS)
 */
const validatePOS = (data) => {
    if (!data) return true;
    const errors = {};

    if (data.invoiceFormat && data.invoiceFormat.length > 50) {
        errors.invoiceFormat = 'Invoice format is too long';
    }

    if (data.upiId && !/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(data.upiId)) {
        errors.upiId = 'Invalid UPI ID format';
    }

    if (data.creditLimitPerCustomer !== undefined && (isNaN(data.creditLimitPerCustomer) || data.creditLimitPerCustomer < 0)) {
        errors.creditLimitPerCustomer = 'Credit limit must be a non-negative number';
    }

    if (Object.keys(errors).length > 0) {
        throw ApiError.validation('POS configuration validation failed', errors);
    }

    return true;
};

/**
 * Validator for Onboarding Step 7 (Users)
 */
const validateUsers = (users) => {
    if (!users || !Array.isArray(users)) return true;

    users.forEach((user, index) => {
        const errors = {};
        if (!user.firstName || user.firstName.trim().length === 0) {
            errors.firstName = 'First name is required';
        }
        if (!user.lastName || user.lastName.trim().length === 0) {
            errors.lastName = 'Last name is required';
        }

        const phone = (user.phone || '').trim().replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)/, '');
        if (!/^[6-9]\d{9}$/.test(phone)) {
            errors.phone = 'Valid 10-digit mobile number is required';
        }

        if (user.pin && !/^\d{4}$/.test(user.pin)) {
            errors.pin = 'PIN must be exactly 4 digits';
        }

        if (!user.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) {
            errors.email = 'Valid email is required';
        }

        if (Object.keys(errors).length > 0) {
            throw ApiError.validation(`User at index ${index} validation failed`, errors);
        }
    });

    return true;
};

module.exports = {
    validateStoreIdentity,
    validateLicensing,
    validateInventory,
    validateSuppliers,
    validatePOS,
    validateUsers
};
