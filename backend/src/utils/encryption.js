/**
 * Field-Level Encryption Utility
 * Phase 5.1 - Security & Compliance
 * T5.1.1 - T5.1.9: Encrypt sensitive fields (PHI, tokens, API keys)
 * 
 * Uses AES-256-GCM for encryption with authenticated encryption
 * Key management via environment variables (should be moved to KMS in production)
 */

const crypto = require('crypto');

// Configuration
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16; // 128 bits
const AUTH_TAG_LENGTH = 16; // 128 bits
const SALT_LENGTH = 64;

/**
 * Get encryption key from environment
 * In production, this should use AWS KMS, Azure Key Vault, or similar
 */
function getEncryptionKey() {
  const key = process.env.ENCRYPTION_KEY ||
    process.env.WHATSAPP_ENCRYPTION_KEY ||
    process.env.SMTP_ENCRYPTION_KEY;
  if (!key) {
    throw new Error('ENCRYPTION_KEY or SMTP_ENCRYPTION_KEY environment variable is not set');
  }

  // Ensure key is 32 bytes (256 bits)
  return crypto.createHash('sha256').update(key).digest();
}

/**
 * Encrypt a string value
 * @param {string} plaintext - The value to encrypt
 * @returns {string} - Base64 encoded encrypted value with IV and auth tag
 */
function encrypt(plaintext) {
  if (!plaintext) {
    return null;
  }

  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');

    const authTag = cipher.getAuthTag();

    // Combine IV + encrypted data + auth tag
    const combined = Buffer.concat([
      iv,
      Buffer.from(encrypted, 'base64'),
      authTag
    ]);

    return combined.toString('base64');
  } catch (error) {
    console.error('Encryption error:', error);
    throw new Error('Failed to encrypt data');
  }
}

/**
 * Decrypt an encrypted string value
 * @param {string} encryptedData - Base64 encoded encrypted value
 * @returns {string} - Decrypted plaintext
 */
function decrypt(encryptedData) {
  if (!encryptedData) {
    return null;
  }

  // Try multiple keys if one fails (for compatibility during key rotation)
  const keysToTry = [
    process.env.ENCRYPTION_KEY,
    process.env.WHATSAPP_ENCRYPTION_KEY,
    process.env.SMTP_ENCRYPTION_KEY
  ].filter(Boolean);

  for (const rawKey of keysToTry) {
    try {
      const key = crypto.createHash('sha256').update(rawKey).digest();
      const combined = Buffer.from(encryptedData, 'base64');

      // Extract IV, encrypted data, and auth tag
      const iv = combined.slice(0, IV_LENGTH);
      const authTag = combined.slice(-AUTH_TAG_LENGTH);
      const encrypted = combined.slice(IV_LENGTH, -AUTH_TAG_LENGTH);

      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(encrypted, undefined, 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      // Continue to next key
    }
  }

  console.error('Decryption failed with all available keys');
  return null;
}

/**
 * Encrypt multiple fields in an object
 * @param {object} data - Object containing fields to encrypt
 * @param {string[]} fields - Array of field names to encrypt
 * @returns {object} - Object with encrypted fields
 */
function encryptFields(data, fields) {
  const encrypted = { ...data };

  for (const field of fields) {
    if (data[field]) {
      encrypted[field] = encrypt(data[field]);
    }
  }

  return encrypted;
}

/**
 * Decrypt multiple fields in an object
 * @param {object} data - Object containing encrypted fields
 * @param {string[]} fields - Array of field names to decrypt
 * @returns {object} - Object with decrypted fields
 */
function decryptFields(data, fields) {
  const decrypted = { ...data };

  for (const field of fields) {
    if (data[field]) {
      try {
        decrypted[field] = decrypt(data[field]);
      } catch (error) {
        console.error(`Failed to decrypt field ${field}:`, error);
        decrypted[field] = null;
      }
    }
  }

  return decrypted;
}

/**
 * Hash a value (one-way, for passwords, PINs, etc.)
 * @param {string} value - Value to hash
 * @param {string} salt - Optional salt (will generate if not provided)
 * @returns {object} - { hash, salt }
 */
function hashValue(value, salt = null) {
  if (!salt) {
    salt = crypto.randomBytes(SALT_LENGTH).toString('hex');
  }

  const hash = crypto.pbkdf2Sync(value, salt, 100000, 64, 'sha512').toString('hex');

  return { hash, salt };
}

/**
 * Verify a hashed value
 * @param {string} value - Value to verify
 * @param {string} hash - Stored hash
 * @param {string} salt - Stored salt
 * @returns {boolean} - True if value matches hash
 */
function verifyHash(value, hash, salt) {
  const { hash: computedHash } = hashValue(value, salt);
  return crypto.timingSafeEqual(
    Buffer.from(hash, 'hex'),
    Buffer.from(computedHash, 'hex')
  );
}

/**
 * Encrypt Patient PHI fields
 * T5.1.1: Encrypt Patient.allergies and chronicConditions
 */
function encryptPatientPHI(patient) {
  const encrypted = { ...patient };

  // Encrypt allergies array
  if (patient.allergies && Array.isArray(patient.allergies)) {
    encrypted.allergies = patient.allergies.map(allergy => encrypt(allergy));
  }

  // Encrypt chronic conditions array
  if (patient.chronicConditions && Array.isArray(patient.chronicConditions)) {
    encrypted.chronicConditions = patient.chronicConditions.map(condition => encrypt(condition));
  }

  return encrypted;
}

/**
 * Decrypt Patient PHI fields
 */
function decryptPatientPHI(patient) {
  const decrypted = { ...patient };

  // Decrypt allergies array
  if (patient.allergies && Array.isArray(patient.allergies)) {
    decrypted.allergies = patient.allergies.map(allergy => {
      try {
        return decrypt(allergy);
      } catch (error) {
        console.error('Failed to decrypt allergy:', error);
        return null;
      }
    }).filter(Boolean);
  }

  // Decrypt chronic conditions array
  if (patient.chronicConditions && Array.isArray(patient.chronicConditions)) {
    decrypted.chronicConditions = patient.chronicConditions.map(condition => {
      try {
        return decrypt(condition);
      } catch (error) {
        console.error('Failed to decrypt chronic condition:', error);
        return null;
      }
    }).filter(Boolean);
  }

  return decrypted;
}

/**
 * Encrypt OAuth tokens
 * T5.1.3, T5.1.4, T5.1.6, T5.1.7
 */
const OAUTH_FIELDS = ['accessToken', 'refreshToken', 'tempToken'];

function encryptOAuthTokens(data) {
  return encryptFields(data, OAUTH_FIELDS);
}

function decryptOAuthTokens(data) {
  return decryptFields(data, OAUTH_FIELDS);
}

/**
 * Encrypt API keys and secrets
 * T5.1.5
 */
const API_KEY_FIELDS = ['apiKey', 'apiSecret', 'webhookSecret'];

function encryptAPIKeys(data) {
  return encryptFields(data, API_KEY_FIELDS);
}

function decryptAPIKeys(data) {
  return decryptFields(data, API_KEY_FIELDS);
}

/**
 * Generate a secure random token
 * @param {number} length - Length in bytes (default 32)
 * @returns {string} - Hex encoded token
 */
function generateSecureToken(length = 32) {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate a secure random PIN
 * @param {number} length - Length of PIN (default 6)
 * @returns {string} - Numeric PIN
 */
function generateSecurePIN(length = 6) {
  const max = Math.pow(10, length);
  const pin = crypto.randomInt(0, max);
  return pin.toString().padStart(length, '0');
}

module.exports = {
  encrypt,
  decrypt,
  encryptToken: encrypt,   // Alias used by whatsappAccountRepository
  decryptToken: decrypt,   // Alias used by whatsappAccountRepository
  encryptFields,
  decryptFields,
  hashValue,
  verifyHash,
  encryptPatientPHI,
  decryptPatientPHI,
  encryptOAuthTokens,
  decryptOAuthTokens,
  encryptAPIKeys,
  decryptAPIKeys,
  generateSecureToken,
  generateSecurePIN
};
