const ApiError = require('../utils/ApiError');

/**
 * Validator for Onboarding Step 1 (Store Identity)
 */
const validateStoreIdentity = (data) => {
    const errors = {};

    // Accept both onboarding names and DB names
    const pharmacyName = data.pharmacyName || data.name;
    const address = data.address || data.addressLine1;
    const city = data.city;
    const pinCode = data.pinCode;
    const state = data.state;
    const email = data.email;
    const phoneNumber = data.phoneNumber;

    if (!pharmacyName || pharmacyName.trim().length < 3) {
        errors.pharmacyName = 'Pharmacy name must be at least 3 characters';
    } else if (pharmacyName.length > 100) {
        errors.pharmacyName = 'Pharmacy name cannot exceed 100 characters';
    }

    if (!address || address.trim().length < 5) {
        errors.address = 'Address is required (min 5 chars)';
    } else if (address.length > 500) {
        errors.address = 'Address cannot exceed 500 characters';
    }

    if (!city || city.trim().length === 0) {
        errors.city = 'City is required';
    } else if (city.length > 100) {
        errors.city = 'City name is too long';
    }

    if (!pinCode || !/^\d{6}$/.test(pinCode)) {
        errors.pinCode = 'Valid 6-digit PIN code is required';
    }

    if (!state || state.trim().length === 0) {
        errors.state = 'State is required';
    }

    // Email is optional — only validate format if provided
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.email = 'Invalid email format';
    }

    if (!phoneNumber || !/^[6-9]\d{9}$/.test(phoneNumber)) {
        errors.phoneNumber = 'Valid 10-digit phone number is required';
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
    } else if (data.dlNumberForm20.length > 50) {
        errors.dlNumberForm20 = 'License number is too long';
    }

    if (!data.dlNumberForm21 || data.dlNumberForm21.trim().length < 5) {
        errors.dlNumberForm21 = 'Valid Form 21 license number is required';
    } else if (data.dlNumberForm21.length > 50) {
        errors.dlNumberForm21 = 'License number is too long';
    }

    if (data.dlNumber && data.dlNumber.length > 255) {
        errors.dlNumber = 'Joined license number is too long';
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
        errors.lowStockThreshold = 'Low stock threshold must be a positive number';
    }

    if (data.nearExpiryThreshold !== undefined && (isNaN(data.nearExpiryThreshold) || data.nearExpiryThreshold < 0)) {
        errors.nearExpiryThreshold = 'Near expiry threshold must be a positive number';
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
        } else if (supplier.name.length > 100) {
            errors.name = 'Supplier name is too long';
        }

        if (!supplier.phone || !/^\d{10}$/.test(supplier.phone)) {
            errors.phone = 'Valid 10-digit phone number is required';
        }

        if (supplier.email && (supplier.email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supplier.email))) {
            errors.email = 'Invalid or too long email';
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

    if (data.footerText && data.footerText.length > 255) {
        errors.footerText = 'Footer text is too long';
    }

    if (data.upiId && !/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(data.upiId)) {
        errors.upiId = 'Invalid UPI ID format';
    } else if (data.upiId && data.upiId.length > 100) {
        errors.upiId = 'UPI ID is too long';
    }

    if (data.creditLimitPerCustomer !== undefined && (isNaN(data.creditLimitPerCustomer) || data.creditLimitPerCustomer < 0)) {
        errors.creditLimitPerCustomer = 'Credit limit must be a positive number';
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
        if (!user.name || user.name.trim().length === 0) {
            errors.name = 'User name is required';
        } else if (user.name.length > 100) {
            errors.name = 'Name is too long';
        }

        if (!user.phone || !/^\d{10}$/.test(user.phone)) {
            errors.phone = 'Valid 10-digit phone number is required';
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
