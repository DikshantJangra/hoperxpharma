/**
 * Prisma Middleware for Automatic Field Encryption/Decryption
 * Phase 5.1 - Security & Compliance
 * 
 * Automatically encrypts sensitive fields before write operations
 * and decrypts them after read operations
 */

const {
  encryptPatientPHI,
  decryptPatientPHI,
  encryptOAuthTokens,
  decryptOAuthTokens,
  encryptAPIKeys,
  decryptAPIKeys
} = require('../utils/encryption');

/**
 * Configuration for which models and fields need encryption
 */
const ENCRYPTION_CONFIG = {
  Patient: {
    encrypt: encryptPatientPHI,
    decrypt: decryptPatientPHI,
    fields: ['allergies', 'chronicConditions']
  },
  EmailAccount: {
    encrypt: encryptOAuthTokens,
    decrypt: decryptOAuthTokens,
    fields: ['accessToken', 'refreshToken']
  },
  PlatformEmailConfig: {
    encrypt: encryptOAuthTokens,
    decrypt: decryptOAuthTokens,
    fields: ['accessToken', 'refreshToken']
  },
  WhatsAppAccount: {
    encrypt: encryptOAuthTokens,
    decrypt: decryptOAuthTokens,
    fields: ['accessToken', 'tempToken']
  },
  GmailConfig: {
    encrypt: encryptOAuthTokens,
    decrypt: decryptOAuthTokens,
    fields: ['accessToken', 'refreshToken']
  },
  PaymentGateway: {
    encrypt: encryptAPIKeys,
    decrypt: decryptAPIKeys,
    fields: ['apiKey', 'apiSecret', 'webhookSecret']
  }
};

/**
 * Check if a model needs encryption
 */
function needsEncryption(model) {
  return ENCRYPTION_CONFIG.hasOwnProperty(model);
}

/**
 * Encrypt data before write operations
 */
function encryptData(model, data) {
  if (!needsEncryption(model) || !data) {
    return data;
  }
  
  const config = ENCRYPTION_CONFIG[model];
  
  try {
    return config.encrypt(data);
  } catch (error) {
    console.error(`Encryption error for ${model}:`, error);
    throw error;
  }
}

/**
 * Decrypt data after read operations
 */
function decryptData(model, data) {
  if (!needsEncryption(model) || !data) {
    return data;
  }
  
  const config = ENCRYPTION_CONFIG[model];
  
  try {
    return config.decrypt(data);
  } catch (error) {
    console.error(`Decryption error for ${model}:`, error);
    // Return data as-is if decryption fails (might be unencrypted legacy data)
    return data;
  }
}

/**
 * Decrypt array of results
 */
function decryptArray(model, results) {
  if (!Array.isArray(results)) {
    return results;
  }
  
  return results.map(item => decryptData(model, item));
}

/**
 * Prisma middleware for encryption/decryption
 */
function encryptionMiddleware(params, next) {
  const { model, action, args } = params;
  
  // Skip if model doesn't need encryption
  if (!needsEncryption(model)) {
    return next(params);
  }
  
  // Encrypt data before write operations
  if (['create', 'update', 'upsert', 'createMany', 'updateMany'].includes(action)) {
    if (args.data) {
      args.data = encryptData(model, args.data);
    }
    
    // Handle upsert create and update separately
    if (action === 'upsert') {
      if (args.create) {
        args.create = encryptData(model, args.create);
      }
      if (args.update) {
        args.update = encryptData(model, args.update);
      }
    }
  }
  
  // Execute the query
  return next(params).then(result => {
    // Decrypt data after read operations
    if (['findUnique', 'findFirst', 'findMany', 'create', 'update', 'upsert'].includes(action)) {
      if (Array.isArray(result)) {
        return decryptArray(model, result);
      } else if (result) {
        return decryptData(model, result);
      }
    }
    
    return result;
  });
}

/**
 * Register encryption middleware with Prisma client
 */
function registerEncryptionMiddleware(prisma) {
  prisma.$use(encryptionMiddleware);
  console.log('Encryption middleware registered');
}

module.exports = {
  encryptionMiddleware,
  registerEncryptionMiddleware,
  encryptData,
  decryptData,
  ENCRYPTION_CONFIG
};
