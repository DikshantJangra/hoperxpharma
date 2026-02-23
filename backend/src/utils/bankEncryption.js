/**
 * Bank Details Encryption Utility
 * 
 * Application-level encryption for sensitive financial fields
 * (e.g., StoreBankDetails.accountNumber).
 * 
 * Uses AES-256-GCM with a random IV per encryption.
 * Key is derived from BANK_ENCRYPTION_KEY env var.
 * 
 * Usage:
 *   const { encryptBankField, decryptBankField } = require('./bankEncryption');
 *   const encrypted = encryptBankField('1234567890');
 *   const decrypted = decryptBankField(encrypted); // '1234567890'
 */

const crypto = require('crypto');
const logger = require('../config/logger');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // GCM recommended
const TAG_LENGTH = 16;
const ENCODING = 'base64';

/**
 * Get or derive the 32-byte encryption key.
 * Falls back to a SHA-256 hash of the key if it's not exactly 32 bytes.
 */
function getKey() {
    const envKey = process.env.BANK_ENCRYPTION_KEY;
    if (!envKey) {
        throw new Error('BANK_ENCRYPTION_KEY environment variable is not set');
    }
    // Ensure exactly 32 bytes for AES-256
    return crypto.createHash('sha256').update(envKey).digest();
}

/**
 * Encrypt a plaintext string.
 * Returns: base64 string in format: iv:encrypted:authTag
 * 
 * @param {string} plaintext - The value to encrypt
 * @returns {string} Encrypted string (safe to store in DB)
 */
function encryptBankField(plaintext) {
    if (!plaintext) return plaintext;

    const key = getKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

    let encrypted = cipher.update(plaintext, 'utf8', ENCODING);
    encrypted += cipher.final(ENCODING);

    const authTag = cipher.getAuthTag();

    // Format: iv:encrypted:authTag (all base64)
    return [
        iv.toString(ENCODING),
        encrypted,
        authTag.toString(ENCODING),
    ].join(':');
}

/**
 * Decrypt an encrypted string.
 * 
 * @param {string} encryptedStr - The encrypted string from encryptBankField
 * @returns {string} Decrypted plaintext
 */
function decryptBankField(encryptedStr) {
    if (!encryptedStr) return encryptedStr;

    // Check if it looks encrypted (contains two colons)
    if (!encryptedStr.includes(':')) {
        // Likely plaintext (pre-migration data), return as-is
        logger.warn('decryptBankField: value does not look encrypted, returning as-is');
        return encryptedStr;
    }

    const key = getKey();
    const [ivB64, encryptedB64, tagB64] = encryptedStr.split(':');

    const iv = Buffer.from(ivB64, ENCODING);
    const encrypted = Buffer.from(encryptedB64, ENCODING);
    const authTag = Buffer.from(tagB64, ENCODING);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, null, 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
}

/**
 * Mask a bank account number for display (e.g., "XXXX1234").
 * Works on both encrypted and plaintext values.
 * 
 * @param {string} accountNumber - Encrypted or plain account number
 * @returns {string} Masked display string
 */
function maskAccountNumber(accountNumber) {
    if (!accountNumber) return '****';

    try {
        const plain = accountNumber.includes(':')
            ? decryptBankField(accountNumber)
            : accountNumber;

        if (plain.length <= 4) return '****';
        return 'XXXX' + plain.slice(-4);
    } catch {
        return '****';
    }
}

module.exports = {
    encryptBankField,
    decryptBankField,
    maskAccountNumber,
};
