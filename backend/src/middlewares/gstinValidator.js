const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Compute checksum digit for GSTIN using Luhn mod-36 algorithm
 */
function computeChecksum(gstin14) {
    let factor = 2, sum = 0;
    
    for (let i = 13; i >= 0; i--) {
        let addend = factor * CHARS.indexOf(gstin14[i]);
        factor = factor === 2 ? 1 : 2;
        addend = Math.floor(addend / 36) + (addend % 36);
        sum += addend;
    }
    
    return CHARS[(36 - (sum % 36)) % 36];
}

/**
 * Validate GSTIN format and checksum
 */
function validateGSTIN(gstin) {
    if (!gstin || gstin.length !== 15) return false;
    
    const re = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
    if (!re.test(gstin)) return false;
    
    return computeChecksum(gstin.substring(0, 14)) === gstin[14];
}

/**
 * Express middleware for GSTIN validation
 */
module.exports = (req, res, next) => {
    const gstin = (req.body.gstin || req.query.gstin || '').toUpperCase();
    
    if (!validateGSTIN(gstin)) {
        return res.status(400).json({ 
            success: false,
            error: 'INVALID_GSTIN_FORMAT',
            message: 'Invalid GSTIN format or checksum'
        });
    }
    
    req.body.gstin = gstin;
    next();
};

module.exports.validateGSTIN = validateGSTIN;
