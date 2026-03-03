CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'PHARMACIST',
    "approvalPin" TEXT,
    "isActive" BOOLEAN NOT NULL ,
    "isEmailVerified" BOOLEAN NOT NULL ,
    "pinHash" TEXT,
    "pinAttempts" INTEGER NOT NULL ,
    "pinLockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "faceDataUrl" TEXT,
    "hourlyRate" DECIMAL,
    "monthlyRate" DECIMAL,
    "shiftId" TEXT,
    "joiningDate" TIMESTAMP(3),
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "employeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "signatureUrl" TEXT,
    "preferences" JSONB,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "OnboardingProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "currentStep" INTEGER NOT NULL ,
    "completedSteps" INTEGER,
    "data" JSONB NOT NULL,
    "isComplete" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "mode" TEXT,
    CONSTRAINT "OnboardingProgress_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MagicLink" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "MagicLink_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "builtIn" BOOLEAN NOT NULL ,
    "category" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "storeId" TEXT,
    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "resource" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,
    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);
CREATE TABLE "StoreUser" (
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL ,
    "assignedAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "StoreUser_pkey" PRIMARY KEY ("userId","storeId")
);
CREATE TABLE "UserRoleAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "storeId" TEXT,
    "assignedAt" TIMESTAMP(3) NOT NULL ,
    "assignedBy" TEXT,
    CONSTRAINT "UserRoleAssignment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AdminPin" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "salt" TEXT NOT NULL,
    "failedAttempts" INTEGER NOT NULL ,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    CONSTRAINT "AdminPin_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "BusinessTypeConfig" (
    "id" TEXT NOT NULL,
    "businessType" TEXT NOT NULL,
    "featureConfig" JSONB NOT NULL,
    "enabledSections" TEXT,
    "defaultPermissions" TEXT,
    "description" TEXT,
    "icon" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BusinessTypeConfig_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Store" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "businessType" TEXT,
    "logoUrl" TEXT,
    "addressLine1" TEXT NOT NULL,
    "addressLine2" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "pinCode" TEXT NOT NULL,
    "landmark" TEXT,
    "is24x7" BOOLEAN NOT NULL ,
    "homeDelivery" BOOLEAN NOT NULL ,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "geofenceRadius" INTEGER ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "dlNumber" TEXT,
    "gstin" TEXT,
    "whatsapp" TEXT,
    "pan" TEXT,
    "featureOverrides" JSONB,
    "bankDetails" JSONB,
    "jurisdiction" TEXT,
    "signatureUrl" TEXT,
    "termsAndConditions" TEXT,
    "whatsappMode" TEXT,
    "isDemo" BOOLEAN NOT NULL ,
    "rxNumberCounter" INTEGER NOT NULL ,
    "rxNumberFormat" TEXT DEFAULT 'SXXX-PREFIX-YY-NNNNNN',
    "rxNumberPrefix" TEXT DEFAULT 'RX',
    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StoreCreditPolicy" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "maxCreditIdentified" DECIMAL NOT NULL ,
    "maxCreditEstablished" DECIMAL NOT NULL ,
    "maxCreditTrusted" DECIMAL NOT NULL ,
    "gracePeriodDays" INTEGER NOT NULL ,
    "lateAfterDays" INTEGER NOT NULL ,
    "autoSuspendAfterLates" INTEGER NOT NULL ,
    "minOnTimeRate" DOUBLE PRECISION NOT NULL ,
    "minVisitsEstablished" INTEGER NOT NULL ,
    "minVisitsTrusted" INTEGER NOT NULL ,
    "minDaysSinceFirstVisit" INTEGER NOT NULL ,
    "riskTolerance" "RiskTolerance" NOT NULL DEFAULT 'MEDIUM',
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StoreCreditPolicy_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StoreLicense" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3) NOT NULL,
    "documentUrl" TEXT,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StoreLicense_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StoreOperatingHours" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "openTime" TEXT NOT NULL,
    "closeTime" TEXT NOT NULL,
    "isClosed" BOOLEAN NOT NULL ,
    "lunchStart" TEXT,
    "lunchEnd" TEXT,
    CONSTRAINT "StoreOperatingHours_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StoreSettings" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "lowStockThreshold" INTEGER NOT NULL ,
    "nearExpiryThreshold" INTEGER NOT NULL ,
    "defaultUoM" TEXT NOT NULL DEFAULT 'Units',
    "defaultGSTSlab" TEXT NOT NULL DEFAULT '12',
    "batchTracking" BOOLEAN NOT NULL ,
    "autoGenerateCodes" BOOLEAN NOT NULL ,
    "purchaseRounding" BOOLEAN NOT NULL ,
    "allowNegativeStock" BOOLEAN NOT NULL ,
    "invoiceFormat" TEXT NOT NULL DEFAULT 'INV-{YY}{MM}-{SEQ:4}',
    "paymentMethods" TEXT NOT NULL DEFAULT 'Cash',
    "billingType" TEXT NOT NULL DEFAULT 'MRP-based',
    "printFormat" TEXT NOT NULL DEFAULT 'Thermal',
    "footerText" TEXT NOT NULL DEFAULT 'Thank you for your business!',
    "autoRounding" BOOLEAN NOT NULL ,
    "defaultCustomerType" TEXT NOT NULL DEFAULT 'Walk-in',
    "enableGSTBilling" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "workbenchMode" TEXT NOT NULL DEFAULT 'SIMPLE',
    "upiId" TEXT,
    CONSTRAINT "StoreSettings_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "HardwareDevice" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "serialNumber" TEXT,
    "ipAddress" TEXT,
    "macAddress" TEXT,
    "status" TEXT NOT NULL,
    "lastPingAt" TIMESTAMP(3),
    "firmwareVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HardwareDevice_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SubscriptionPlan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "billingCycle" TEXT NOT NULL,
    "patientLimit" INTEGER,
    "prescriptionLimit" INTEGER,
    "storageLimit" INTEGER,
    "multiStore" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "planId" TEXT,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIAL',
    "trialEndsAt" TIMESTAMP(3),
    "currentPeriodStart" TIMESTAMP(3) NOT NULL,
    "currentPeriodEnd" TIMESTAMP(3) NOT NULL,
    "autoRenew" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "activeVerticals" TEXT ,
    "billingCycle" TEXT NOT NULL DEFAULT 'monthly',
    "comboBundle" TEXT,
    "monthlyAmount" DECIMAL,
    "welcomeShown" BOOLEAN NOT NULL ,
    "welcomeShownAt" TIMESTAMP(3),
    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "UsageQuota" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "patientCountUsed" INTEGER NOT NULL ,
    "prescriptionCountUsed" INTEGER NOT NULL ,
    "storageMbUsed" INTEGER NOT NULL ,
    "resetsAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UsageQuota_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "amount" DECIMAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" TEXT NOT NULL,
    "method" TEXT,
    "razorpayOrderId" TEXT NOT NULL,
    "razorpayPaymentId" TEXT,
    "razorpaySignature" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "userId" TEXT,
    "idempotencyKey" TEXT,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PaymentEvent" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventSource" TEXT NOT NULL,
    "oldStatus" TEXT,
    "newStatus" TEXT NOT NULL,
    "rawPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "createdBy" TEXT NOT NULL,
    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WebhookEvent" (
    "id" TEXT NOT NULL,
    "razorpayEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "rawPayload" JSONB NOT NULL,
    "processed" BOOLEAN NOT NULL ,
    "processingError" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL ,
    "processedAt" TIMESTAMP(3),
    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PaymentReconciliation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "razorpayStatus" TEXT,
    "apiResponse" JSONB,
    "resolution" TEXT,
    "notes" TEXT,
    "attemptedAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "PaymentReconciliation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "IdempotencyCache" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "responseBody" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IdempotencyCache_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "middleName" TEXT,
    "lastName" TEXT NOT NULL,
    "dateOfBirth" TIMESTAMP(3),
    "gender" TEXT,
    "photoUrl" TEXT,
    "phoneNumber" TEXT NOT NULL,
    "email" TEXT,
    "addressLine1" TEXT,
    "addressLine2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pinCode" TEXT,
    "bloodGroup" TEXT,
    "allergies" TEXT,
    "chronicConditions" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "lifecycleStage" "PatientLifecycleStage" NOT NULL DEFAULT 'IDENTIFIED',
    "manualTrustLevel" "TrustLevel",
    "creditEnabled" BOOLEAN NOT NULL ,
    "creditSuspendedAt" TIMESTAMP(3),
    "profileStrength" INTEGER NOT NULL ,
    "lastVisitAt" TIMESTAMP(3),
    "creditLimit" DECIMAL NOT NULL ,
    "currentBalance" DECIMAL NOT NULL ,
    "visitCount" INTEGER NOT NULL ,
    "firstVisitAt" TIMESTAMP(3),
    "avgBillAmount" DECIMAL,
    "onTimePaymentRate" DECIMAL,
    "systemTrustLevel" "TrustLevel",
    "riskLevel" "RiskLevel",
    "profileLastCalculatedAt" TIMESTAMP(3),
    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SavedFilter" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'filter',
    "alertEnabled" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SavedFilter_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PatientConsent" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "grantedDate" TIMESTAMP(3) NOT NULL ,
    "expiryDate" TIMESTAMP(3),
    "digitalSignatureUrl" TEXT,
    CONSTRAINT "PatientConsent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PatientInsurance" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "policyNumber" TEXT NOT NULL,
    "groupNumber" TEXT,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PatientInsurance_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PatientAdherence" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "expectedRefillDate" TIMESTAMP(3) NOT NULL,
    "actualRefillDate" TIMESTAMP(3),
    "adherenceRate" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "PatientAdherence_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "InteractionCheckLog" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "prescriptionId" TEXT,
    "checkedBy" TEXT NOT NULL,
    "drugIds" TEXT,
    "hasInteractions" BOOLEAN NOT NULL,
    "severity" TEXT,
    "apiResponse" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "InteractionCheckLog_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CustomerLedger" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "type" "LedgerType" NOT NULL,
    "amount" DECIMAL NOT NULL,
    "balanceAfter" DECIMAL NOT NULL,
    "referenceType" "LedgerReferenceType" NOT NULL,
    "referenceId" TEXT,
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "CustomerLedger_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Drug" (
    "id" TEXT NOT NULL,
    "rxcui" TEXT,
    "canonicalId" TEXT,
    "name" TEXT NOT NULL,
    "genericName" TEXT,
    "strength" TEXT,
    "form" TEXT,
    "manufacturer" TEXT,
    "schedule" TEXT,
    "hsnCode" TEXT,
    "gstRate" DECIMAL NOT NULL ,
    "requiresPrescription" BOOLEAN NOT NULL ,
    "defaultUnit" TEXT,
    "lowStockThreshold" INTEGER,
    "description" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "storeId" TEXT NOT NULL,
    "hsnCodeId" TEXT,
    "baseUnit" TEXT,
    "displayUnit" TEXT,
    "lowStockThresholdBase" DECIMAL,
    "ingestionStatus" "DrugIngestionStatus" NOT NULL DEFAULT 'SALT_PENDING',
    "ocrMetadata" JSONB,
    "stripImageUrl" TEXT,
    "confirmedBy" TEXT,
    "confirmedAt" TIMESTAMP(3),
    CONSTRAINT "Drug_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TaxSlab" (
    "id" TEXT NOT NULL,
    "storeId" TEXT,
    "name" TEXT NOT NULL,
    "rate" DECIMAL NOT NULL,
    "taxType" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL ,
    "isSplit" BOOLEAN NOT NULL ,
    "cgstRate" DECIMAL,
    "sgstRate" DECIMAL,
    "igstRate" DECIMAL,
    "cessRate" DECIMAL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TaxSlab_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "HsnCode" (
    "id" TEXT NOT NULL,
    "storeId" TEXT,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "taxSlabId" TEXT NOT NULL,
    "category" TEXT,
    "isActive" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HsnCode_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TaxRate" (
    "id" TEXT NOT NULL,
    "hsnCode" TEXT NOT NULL,
    "gstRate" DECIMAL NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TaxRate_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "InventoryBatch" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "batchNumber" TEXT NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "mrp" DECIMAL NOT NULL,
    "purchasePrice" DECIMAL NOT NULL,
    "supplierId" TEXT,
    "location" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "barcodeType" TEXT,
    "baseUnitQuantity" DECIMAL NOT NULL ,
    "baseUnitReserved" DECIMAL NOT NULL ,
    "internalQRCode" TEXT,
    "looseTabletsCount" INTEGER NOT NULL ,
    "manufacturerBarcode" TEXT,
    "partialStripsCount" INTEGER NOT NULL ,
    "receivedQuantity" INTEGER,
    "receivedUnit" TEXT,
    "tabletsPerStrip" INTEGER,
    CONSTRAINT "InventoryBatch_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "movementType" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "baseUnitQuantity" DECIMAL,
    "movementUnit" TEXT,
    "originalQuantity" INTEGER,
    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StockAdjustment" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantityAdjusted" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "StockAdjustment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StockAlert" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "alertType" TEXT NOT NULL,
    "threshold" INTEGER,
    "currentValue" INTEGER,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "StockAlert_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "InventoryCount" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "countDate" TIMESTAMP(3) NOT NULL,
    "countedBy" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "discrepancies" JSONB,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "InventoryCount_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "InventoryForecast" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "forecastDate" TIMESTAMP(3) NOT NULL,
    "predictedDemand" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "algorithm" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "InventoryForecast_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Prescription" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "prescriberId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "priority" TEXT NOT NULL DEFAULT 'Normal',
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "notes" TEXT,
    "controlledFlag" BOOLEAN NOT NULL ,
    "eRxId" TEXT,
    "eRxMetadata" JSONB,
    "nextRefillDue" TIMESTAMP(3),
    "ocrConfidence" DOUBLE PRECISION,
    "ocrText" TEXT,
    "reminderSent" TIMESTAMP(3),
    "uploadedImages" TEXT,
    "prescriptionNumber" TEXT NOT NULL,
    "type" "PrescriptionType" NOT NULL DEFAULT 'REGULAR',
    "issueDate" TIMESTAMP(3) NOT NULL ,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "totalRefills" INTEGER NOT NULL ,
    "status" "PrescriptionStatus" NOT NULL DEFAULT 'DRAFT',
    CONSTRAINT "Prescription_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PrescriptionItem" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "quantityPrescribed" INTEGER NOT NULL,
    "sig" TEXT,
    "daysSupply" INTEGER,
    "isControlled" BOOLEAN NOT NULL ,
    "batchId" TEXT,
    "conversionFactor" DECIMAL,
    "unit" TEXT,
    CONSTRAINT "PrescriptionItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Prescriber" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "licenseNumber" TEXT NOT NULL,
    "clinic" TEXT,
    "phoneNumber" TEXT,
    "email" TEXT,
    "specialty" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "storeId" TEXT NOT NULL,
    CONSTRAINT "Prescriber_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PrescriptionVersion" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "instructions" TEXT,
    "substitutionNotes" TEXT,
    "attachments" JSONB,
    "changedReason" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "PrescriptionVersion_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PrescriptionItemVersion" (
    "id" TEXT NOT NULL,
    "prescriptionVersionId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "batchId" TEXT,
    "quantityPrescribed" INTEGER NOT NULL,
    "sig" TEXT,
    "daysSupply" INTEGER,
    "substitutionAllowed" BOOLEAN NOT NULL ,
    "isControlled" BOOLEAN NOT NULL ,
    "refillsAllowed" INTEGER NOT NULL ,
    "conversionFactor" DECIMAL,
    "unit" TEXT,
    CONSTRAINT "PrescriptionItemVersion_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Refill" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "refillNumber" INTEGER NOT NULL,
    "authorizedQty" INTEGER NOT NULL,
    "dispensedQty" INTEGER NOT NULL ,
    "remainingQty" INTEGER NOT NULL,
    "status" "RefillStatus" NOT NULL DEFAULT 'AVAILABLE',
    "expiresAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Refill_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "RefillItem" (
    "id" TEXT NOT NULL,
    "refillId" TEXT NOT NULL,
    "prescriptionItemId" TEXT NOT NULL,
    "quantityDispensed" INTEGER NOT NULL ,
    "dispensedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RefillItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Dispense" (
    "id" TEXT NOT NULL,
    "refillId" TEXT NOT NULL,
    "prescriptionVersionId" TEXT NOT NULL,
    "status" "DispenseStatus" NOT NULL DEFAULT 'QUEUED',
    "queuedAt" TIMESTAMP(3) NOT NULL ,
    "verifyingAt" TIMESTAMP(3),
    "fillingAt" TIMESTAMP(3),
    "checkingAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "queuedBy" TEXT,
    "verifiedBy" TEXT,
    "filledBy" TEXT,
    "checkedBy" TEXT,
    "dispensedBy" TEXT,
    "quantityDispensed" INTEGER,
    "notes" TEXT,
    "cancellationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Dispense_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PrescriptionFile" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "r2Key" TEXT,
    "fileUrl" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "originalSize" BIGINT,
    "compressedSize" BIGINT,
    "ocrData" JSONB,
    "uploadedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "PrescriptionFile_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DispenseEvent" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "workflowStatus" "DispenseWorkflowStatus" NOT NULL DEFAULT 'INTAKE',
    "intakeBy" TEXT,
    "intakeAt" TIMESTAMP(3),
    "verifyBy" TEXT,
    "verifyAt" TIMESTAMP(3),
    "fillBy" TEXT,
    "fillAt" TIMESTAMP(3),
    "checkBy" TEXT,
    "checkAt" TIMESTAMP(3),
    "releaseBy" TEXT,
    "releaseAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "DispenseEvent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DispenseItem" (
    "id" TEXT NOT NULL,
    "dispenseEventId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantityDispensed" INTEGER NOT NULL,
    CONSTRAINT "DispenseItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "daysOfWeek" INTEGER,
    "isActive" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AttendanceLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "checkInTime" TIMESTAMP(3) NOT NULL,
    "checkOutTime" TIMESTAMP(3),
    "locationSnapshot" JSONB,
    "faceVerificationScore" DOUBLE PRECISION,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AttendanceLog_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StaffDocument" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "expiryDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StaffDocument_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PerformanceMetric" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "salesAmount" DECIMAL NOT NULL,
    "hoursWorked" DOUBLE PRECISION NOT NULL,
    "prescriptionsProcessed" INTEGER NOT NULL ,
    "prescriptionsVerified" INTEGER NOT NULL ,
    "prescriptionsRejected" INTEGER NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "PerformanceMetric_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DispenseWorkflowStep" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "stepName" TEXT NOT NULL,
    "isRequired" BOOLEAN NOT NULL ,
    "order" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "DispenseWorkflowStep_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "gstin" TEXT,
    "dlNumber" TEXT,
    "pan" TEXT,
    "contactName" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "email" TEXT,
    "whatsapp" TEXT,
    "addressLine1" TEXT,
    "addressLine2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pinCode" TEXT,
    "paymentTerms" TEXT,
    "creditLimit" DECIMAL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "storeId" TEXT NOT NULL,
    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SupplierLicense" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3) NOT NULL,
    "documentUrl" TEXT,
    CONSTRAINT "SupplierLicense_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "poNumber" TEXT NOT NULL,
    "status" "POStatus" NOT NULL DEFAULT 'DRAFT',
    "orderDate" TIMESTAMP(3) NOT NULL ,
    "expectedDeliveryDate" TIMESTAMP(3),
    "subtotal" DECIMAL NOT NULL,
    "taxAmount" DECIMAL NOT NULL,
    "total" DECIMAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "paymentTerms" TEXT,
    "createdBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "notes" TEXT,
    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "po_attachments" (
    "id" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "originalSize" BIGINT NOT NULL,
    "compressedSize" BIGINT NOT NULL,
    "r2Key" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL ,
    "uploadedBy" TEXT NOT NULL,
    CONSTRAINT "po_attachments_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "receivedQty" INTEGER NOT NULL ,
    "packSize" INTEGER NOT NULL ,
    "packUnit" TEXT NOT NULL DEFAULT 'Strip',
    "unitPrice" DECIMAL NOT NULL,
    "discountPercent" DECIMAL NOT NULL ,
    "gstPercent" DECIMAL NOT NULL,
    "lineTotal" DECIMAL NOT NULL,
    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "POReceipt" (
    "id" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "receiptDate" TIMESTAMP(3) NOT NULL ,
    "receivedBy" TEXT NOT NULL,
    "notes" TEXT,
    "itemsReceived" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "POReceipt_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "POTemplate" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "supplierId" TEXT,
    "paymentTerms" TEXT,
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL ,
    "usageCount" INTEGER NOT NULL ,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "POTemplate_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "POTemplateItem" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL,
    "discountPercent" DECIMAL NOT NULL ,
    CONSTRAINT "POTemplateItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GoodsReceivedNote" (
    "id" TEXT NOT NULL,
    "grnNumber" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "status" "GRNStatus" NOT NULL DEFAULT 'DRAFT',
    "supplierInvoiceNo" TEXT,
    "supplierInvoiceDate" TIMESTAMP(3),
    "receivedBy" TEXT NOT NULL,
    "receivedDate" TIMESTAMP(3) NOT NULL ,
    "subtotal" DECIMAL NOT NULL,
    "taxAmount" DECIMAL NOT NULL,
    "total" DECIMAL NOT NULL,
    "notes" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoodsReceivedNote_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "grn_attachments" (
    "id" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "originalSize" BIGINT NOT NULL,
    "compressedSize" BIGINT NOT NULL,
    "r2Key" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL ,
    "uploadedBy" TEXT NOT NULL,
    CONSTRAINT "grn_attachments_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GRNItem" (
    "id" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    "poItemId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "orderedQty" INTEGER NOT NULL,
    "receivedQty" INTEGER NOT NULL,
    "freeQty" INTEGER NOT NULL ,
    "rejectedQty" INTEGER NOT NULL ,
    "batchNumber" TEXT NOT NULL,
    "expiryDate" TIMESTAMP(3),
    "mrp" DECIMAL NOT NULL,
    "unitPrice" DECIMAL NOT NULL,
    "discountPercent" DECIMAL NOT NULL ,
    "gstPercent" DECIMAL NOT NULL,
    "lineTotal" DECIMAL NOT NULL,
    "discountType" TEXT NOT NULL DEFAULT 'BEFORE_GST',
    "location" TEXT,
    "isSplit" BOOLEAN NOT NULL ,
    "parentItemId" TEXT,
    "manufacturerBarcode" TEXT,
    CONSTRAINT "GRNItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "grn_discrepancies" (
    "id" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    "grnItemId" TEXT,
    "reason" "DiscrepancyReason" NOT NULL,
    "resolution" "DiscrepancyResolution",
    "expectedQty" INTEGER,
    "actualQty" INTEGER,
    "discrepancyQty" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "debitNoteValue" DECIMAL,
    "debitNoteGenerated" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "grn_discrepancies_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "consolidated_invoices" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "supplierId" TEXT,
    "invoiceDate" TIMESTAMP(3) NOT NULL ,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "subtotal" DECIMAL NOT NULL,
    "taxAmount" DECIMAL NOT NULL,
    "total" DECIMAL NOT NULL,
    "type" "ConsolidatedInvoiceType" NOT NULL DEFAULT 'SINGLE_SUPPLIER',
    "status" "ConsolidatedInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "adjustments" DECIMAL NOT NULL ,
    "confirmedAt" TIMESTAMP(3),
    "confirmedBy" TEXT,
    "paidAmount" DECIMAL NOT NULL ,
    "paymentDate" TIMESTAMP(3),
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "supplierInvoiceDate" TIMESTAMP(3),
    "supplierInvoiceFile" TEXT,
    "supplierInvoiceNo" TEXT,
    CONSTRAINT "consolidated_invoices_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "consolidated_invoice_grns" (
    "id" TEXT NOT NULL,
    "consolidatedInvoiceId" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    CONSTRAINT "consolidated_invoice_grns_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "consolidated_invoice_items" (
    "id" TEXT NOT NULL,
    "consolidatedInvoiceId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "drugName" TEXT NOT NULL,
    "batchNumber" TEXT,
    "unit" TEXT NOT NULL,
    "unitPrice" DECIMAL NOT NULL,
    "gstPercent" DECIMAL NOT NULL,
    "discountPercent" DECIMAL NOT NULL ,
    "subtotal" DECIMAL NOT NULL,
    "taxAmount" DECIMAL NOT NULL,
    "lineTotal" DECIMAL NOT NULL,
    "billedQty" INTEGER NOT NULL,
    "disputeNotes" TEXT,
    "expiryDate" TIMESTAMP(3),
    "freeQty" INTEGER NOT NULL ,
    "grnItemId" TEXT,
    "grnNumber" TEXT,
    "isDisputed" BOOLEAN NOT NULL ,
    "isExcluded" BOOLEAN NOT NULL ,
    "poNumber" TEXT,
    "receivedDate" TIMESTAMP(3),
    "receivedQty" INTEGER NOT NULL,
    CONSTRAINT "consolidated_invoice_items_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "supplier_invoice_payments" (
    "id" TEXT NOT NULL,
    "consolidatedInvoiceId" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "referenceNumber" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "createdBy" TEXT NOT NULL,
    CONSTRAINT "supplier_invoice_payments_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SupplierReturn" (
    "id" TEXT NOT NULL,
    "returnNumber" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "status" "ReturnStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "notes" TEXT,
    "subtotal" DECIMAL NOT NULL,
    "taxAmount" DECIMAL NOT NULL,
    "total" DECIMAL NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "SupplierReturn_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SupplierReturnItem" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "batchNumber" TEXT NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL NOT NULL,
    "lineTotal" DECIMAL NOT NULL,
    "reason" "ReturnReason" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "SupplierReturnItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Sale" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "invoiceType" "InvoiceType" NOT NULL DEFAULT 'RECEIPT',
    "patientId" TEXT,
    "subtotal" DECIMAL NOT NULL,
    "discountAmount" DECIMAL NOT NULL ,
    "taxAmount" DECIMAL NOT NULL,
    "roundOff" DECIMAL NOT NULL ,
    "total" DECIMAL NOT NULL,
    "originalSaleId" TEXT,
    "creditReason" TEXT,
    "soldBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "status" "SaleStatus" NOT NULL DEFAULT 'COMPLETED',
    "prescriptionId" TEXT,
    "notes" TEXT,
    "attachments" JSONB,
    "balance" DECIMAL NOT NULL ,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PAID',
    "dispenseForPatientId" TEXT,
    "dispenseId" TEXT,
    "buyerGstin" TEXT,
    "placeOfSupply" TEXT,
    "cessAmount" DECIMAL NOT NULL ,
    "cgstAmount" DECIMAL NOT NULL ,
    "gstrCategory" TEXT,
    "igstAmount" DECIMAL NOT NULL ,
    "isIgst" BOOLEAN NOT NULL ,
    "sgstAmount" DECIMAL NOT NULL ,
    "taxableAmount" DECIMAL NOT NULL ,
    "expectedPaymentDate" TIMESTAMP(3),
    CONSTRAINT "Sale_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SaleItem" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "mrp" DECIMAL NOT NULL,
    "discount" DECIMAL NOT NULL ,
    "gstRate" DECIMAL NOT NULL,
    "lineTotal" DECIMAL NOT NULL,
    "cessAmount" DECIMAL NOT NULL ,
    "cgstAmount" DECIMAL NOT NULL ,
    "hsnCode" TEXT,
    "igstAmount" DECIMAL NOT NULL ,
    "sgstAmount" DECIMAL NOT NULL ,
    "taxSlabId" TEXT,
    "taxableAmount" DECIMAL NOT NULL ,
    "baseUnitQuantity" DECIMAL,
    "isPartialSale" BOOLEAN NOT NULL ,
    "overrideReason" TEXT,
    "partialQuantity" INTEGER,
    "partialStripId" TEXT,
    "scanMethod" TEXT,
    "scanned" BOOLEAN NOT NULL ,
    "unit" TEXT,
    "originalDrugId" TEXT,
    "substitutedAt" TIMESTAMP(3),
    "substitutionReason" TEXT,
    CONSTRAINT "SaleItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PaymentSplit" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "amount" DECIMAL NOT NULL,
    "cardLast4" TEXT,
    "cardBrand" TEXT,
    "cardAuthCode" TEXT,
    "upiTransactionId" TEXT,
    "upiVpa" TEXT,
    "walletProvider" TEXT,
    "walletTxnId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "PaymentSplit_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "InvoiceAllocation" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "InvoiceAllocation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SaleDraft" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "draftNumber" TEXT NOT NULL,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "customerId" TEXT,
    "items" JSONB NOT NULL,
    "subtotal" DECIMAL NOT NULL,
    "taxAmount" DECIMAL NOT NULL,
    "total" DECIMAL NOT NULL,
    "createdBy" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "dispenseFor" JSONB,
    "notes" TEXT,
    CONSTRAINT "SaleDraft_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SaleRefund" (
    "id" TEXT NOT NULL,
    "refundNumber" TEXT NOT NULL,
    "originalSaleId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "refundAmount" DECIMAL NOT NULL,
    "refundReason" TEXT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
    "requestedBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SaleRefund_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SaleRefundItem" (
    "id" TEXT NOT NULL,
    "refundId" TEXT NOT NULL,
    "saleItemId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "refundAmount" DECIMAL NOT NULL,
    "isResellable" BOOLEAN NOT NULL ,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "SaleRefundItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "vendorId" TEXT,
    "vendorName" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "dueDate" TIMESTAMP(3),
    "grossAmount" DECIMAL NOT NULL,
    "gstAmount" DECIMAL NOT NULL,
    "tdsAmount" DECIMAL NOT NULL ,
    "netAmount" DECIMAL NOT NULL,
    "categoryId" TEXT NOT NULL,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'DRAFT',
    "attachments" JSONB,
    "createdBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ExpenseCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "glAccount" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Claim" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "relatedSaleId" TEXT,
    "relatedPOId" TEXT,
    "reason" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "status" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Claim_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Reconciliation" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "reconcileDate" TIMESTAMP(3) NOT NULL,
    "expectedCash" DECIMAL NOT NULL,
    "actualCash" DECIMAL NOT NULL,
    "difference" DECIMAL NOT NULL,
    "cardAmount" DECIMAL NOT NULL,
    "upiAmount" DECIMAL NOT NULL,
    "walletAmount" DECIMAL NOT NULL,
    "notes" TEXT,
    "reconciledBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "Reconciliation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "OCRJob" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "documentUrl" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "extractedData" JSONB,
    "confidence" DOUBLE PRECISION,
    "vendorCandidates" JSONB,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "OCRJob_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "BankAccount" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "ifscCode" TEXT NOT NULL,
    "accountType" TEXT NOT NULL,
    "balance" DECIMAL NOT NULL,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "BankTransaction" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "txnDate" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL NOT NULL,
    "direction" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "bankReference" TEXT NOT NULL,
    "extractedInvoiceIds" TEXT,
    "extractedUpiId" TEXT,
    "status" TEXT NOT NULL,
    "matchedSaleId" TEXT,
    "matchedExpenseId" TEXT,
    "matchConfidence" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "BankTransaction_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MatchSuggestion" (
    "id" TEXT NOT NULL,
    "bankTxnId" TEXT NOT NULL,
    "candidateType" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    CONSTRAINT "MatchSuggestion_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PaymentGateway" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "merchantId" TEXT,
    "apiKey" TEXT,
    "apiSecret" TEXT,
    "webhookSecret" TEXT,
    "qrCodeUrl" TEXT,
    "upiVpa" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PaymentGateway_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GatewayTransaction" (
    "id" TEXT NOT NULL,
    "gatewayId" TEXT NOT NULL,
    "saleId" TEXT,
    "providerTxnId" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" TEXT NOT NULL,
    "paymentMethod" TEXT NOT NULL,
    "upiVpa" TEXT,
    "upiTxnId" TEXT,
    "cardLast4" TEXT,
    "cardNetwork" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "GatewayTransaction_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Settlement" (
    "id" TEXT NOT NULL,
    "gatewayId" TEXT NOT NULL,
    "settlementId" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "fee" DECIMAL NOT NULL,
    "tax" DECIMAL NOT NULL,
    "netAmount" DECIMAL NOT NULL,
    "status" TEXT NOT NULL,
    "utr" TEXT,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "Settlement_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WebhookLog" (
    "id" TEXT NOT NULL,
    "gatewayId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "retryCount" INTEGER NOT NULL ,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "WebhookLog_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "gst_ledger_entries" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL ,
    "eventId" TEXT NOT NULL,
    "eventType" "GSTEventType" NOT NULL,
    "hsnCode" TEXT NOT NULL,
    "taxableValue" DECIMAL NOT NULL,
    "cgstAmount" DECIMAL NOT NULL ,
    "sgstAmount" DECIMAL NOT NULL ,
    "igstAmount" DECIMAL NOT NULL ,
    "cessAmount" DECIMAL NOT NULL ,
    "itcEligible" BOOLEAN NOT NULL ,
    "itcStatus" "GSTItcStatus" NOT NULL DEFAULT 'INELIGIBLE',
    "placeOfSupply" TEXT,
    "reconciled" BOOLEAN NOT NULL ,
    "periodSnapshotId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "gst_ledger_entries_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "gst_period_snapshots" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "version" INTEGER NOT NULL ,
    "gstr1Data" JSONB,
    "gstr3bData" JSONB,
    "status" "GSTFilingStatus" NOT NULL DEFAULT 'DRAFT',
    "lockedAt" TIMESTAMP(3),
    "filedAt" TIMESTAMP(3),
    "ackNumber" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "gst_period_snapshots_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "gst_error_logs" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'ERROR',
    "errorCode" TEXT NOT NULL,
    "errorMessage" TEXT NOT NULL,
    "eventId" TEXT,
    "entityType" TEXT,
    "requestPayload" JSONB,
    "resolved" BOOLEAN NOT NULL ,
    "resolvedAt" TIMESTAMP(3),
    "resolutionNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "gst_error_logs_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "IRN" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "irn" TEXT NOT NULL,
    "ackNo" TEXT NOT NULL,
    "ackDate" TIMESTAMP(3) NOT NULL,
    "qrCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "IRN_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ComplianceCheck" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "checkType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "findings" JSONB NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "ComplianceCheck_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WhatsAppAccount" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "wabaId" TEXT,
    "phoneNumberId" TEXT,
    "phoneNumber" TEXT,
    "accessToken" TEXT,
    "tempToken" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "webhookSecret" TEXT,
    "status" "WhatsAppStatus" NOT NULL DEFAULT 'DISCONNECTED',
    "businessVerified" BOOLEAN NOT NULL ,
    "lastWebhookReceivedAt" TIMESTAMP(3),
    "businessDisplayName" TEXT,
    "businessAbout" TEXT,
    "businessProfilePictureUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WhatsAppAccount_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MarginLedger" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "saleItemId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "costPrice" DECIMAL NOT NULL,
    "sellingPrice" DECIMAL NOT NULL,
    "taxAmount" DECIMAL NOT NULL,
    "quantity" DECIMAL NOT NULL,
    "totalCost" DECIMAL NOT NULL,
    "totalRevenue" DECIMAL NOT NULL,
    "marginAmount" DECIMAL NOT NULL,
    "marginPercent" DECIMAL NOT NULL,
    "isProvisional" BOOLEAN NOT NULL ,
    "type" TEXT NOT NULL DEFAULT 'SALE',
    "notes" TEXT,
    "finalizedAt" TIMESTAMP(3) NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "MarginLedger_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "whatsappAccountId" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "displayName" TEXT,
    "profilePicUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "assignedAgentId" TEXT,
    "lastMessageAt" TIMESTAMP(3),
    "lastMessageBody" TEXT,
    "unreadCount" INTEGER NOT NULL ,
    "tags" TEXT ,
    "lastCustomerMessageAt" TIMESTAMP(3),
    "sessionActive" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "providerMessageId" TEXT,
    "wabaPhoneNumberId" TEXT,
    "direction" "MessageDirection" NOT NULL,
    "type" "MessageType" NOT NULL,
    "body" TEXT,
    "caption" TEXT,
    "mediaUrl" TEXT,
    "mediaType" TEXT,
    "mediaSize" INTEGER,
    "mediaFileName" TEXT,
    "from" TEXT,
    "to" TEXT,
    "status" "MessageStatus",
    "statusReason" TEXT,
    "templateName" TEXT,
    "templateLanguage" TEXT,
    "templateParams" JSONB,
    "payload" JSONB,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WhatsAppTemplate" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "whatsappAccountId" TEXT,
    "name" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "category" TEXT NOT NULL DEFAULT 'MARKETING',
    "headerType" TEXT,
    "headerText" TEXT,
    "body" TEXT NOT NULL,
    "footer" TEXT,
    "variables" TEXT ,
    "buttons" JSONB,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "rejectedReason" TEXT,
    "templateId" TEXT,
    "namespace" TEXT,
    "usageCount" INTEGER NOT NULL ,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WhatsAppTemplate_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WhatsAppOutboundQueue" (
    "id" BIGSERIAL NOT NULL,
    "storeId" TEXT NOT NULL,
    "conversationId" TEXT,
    "payload" JSONB NOT NULL,
    "attemptCount" INTEGER NOT NULL ,
    "maxAttempts" INTEGER NOT NULL ,
    "runAfter" TIMESTAMP(3) NOT NULL ,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "errorMessage" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WhatsAppOutboundQueue_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WhatsAppFlow" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "nodes" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL ,
    "lastRunAt" TIMESTAMP(3),
    "successRate" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WhatsAppFlow_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WhatsAppConsent" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "ipAddress" TEXT,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "grantedAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "WhatsAppConsent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmailMessageLog" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "templateId" TEXT,
    "providerMsgId" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "EmailMessageLog_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SMSMessageLog" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "providerMsgId" TEXT NOT NULL,
    "cost" DECIMAL,
    "sentAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "SMSMessageLog_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "targetAudience" JSONB NOT NULL,
    "messageContent" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CampaignTarget" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3),
    CONSTRAINT "CampaignTarget_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Coupon" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" DECIMAL NOT NULL,
    "usageLimit" INTEGER,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CouponUsage" (
    "id" TEXT NOT NULL,
    "couponId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "discountAmount" DECIMAL NOT NULL,
    "usedAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "CouponUsage_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LoyaltyProgram" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "tierName" TEXT NOT NULL,
    "pointsRequired" INTEGER NOT NULL,
    "benefits" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LoyaltyProgram_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "changes" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "metadata" JSONB,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AccessLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "userAgent" TEXT,
    "deviceInfo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "geolocation" JSONB,
    "loginMethod" TEXT,
    CONSTRAINT "AccessLog_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" "AlertStatus" NOT NULL DEFAULT 'NEW',
    "relatedType" TEXT,
    "relatedId" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "snoozeUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "actionLabel" TEXT,
    "actionUrl" TEXT,
    "blockAction" BOOLEAN NOT NULL ,
    "category" "AlertCategory" NOT NULL DEFAULT 'INVENTORY',
    "channels" "AlertChannel"[] DEFAULT ARRAY['IN_APP']::"AlertChannel"[],
    "expiresAt" TIMESTAMP(3),
    "metadata" JSONB,
    "seenAt" TIMESTAMP(3),
    "seenBy" TEXT,
    "priority" "AlertPriority" NOT NULL DEFAULT 'MEDIUM',
    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AlertPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "category" "AlertCategory" NOT NULL,
    "channels" "AlertChannel"[] DEFAULT ARRAY['IN_APP']::"AlertChannel"[],
    "enabled" BOOLEAN NOT NULL ,
    "quietHoursStart" TEXT,
    "quietHoursEnd" TEXT,
    "digestMode" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AlertPreference_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "BarcodeRegistry" (
    "id" TEXT NOT NULL,
    "barcode" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "barcodeType" TEXT NOT NULL,
    "manufacturerCode" TEXT,
    "unitType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BarcodeRegistry_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ScanAudit" (
    "id" TEXT NOT NULL,
    "barcodeId" TEXT,
    "employeeId" TEXT NOT NULL,
    "saleId" TEXT,
    "scannedAt" TIMESTAMP(3) NOT NULL ,
    "scanType" TEXT NOT NULL,
    "deviceType" TEXT,
    "storeId" TEXT NOT NULL,
    CONSTRAINT "ScanAudit_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "FEFODeviation" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "saleItemId" TEXT,
    "drugId" TEXT NOT NULL,
    "recommendedBatchId" TEXT NOT NULL,
    "actualBatchId" TEXT NOT NULL,
    "deviationDays" INTEGER NOT NULL,
    "employeeId" TEXT NOT NULL,
    "reason" TEXT,
    "storeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "FEFODeviation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmployeeBehaviorMetric" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "scanBypassCount" INTEGER NOT NULL ,
    "voidCount" INTEGER NOT NULL ,
    "overrideCount" INTEGER NOT NULL ,
    "fefoDeviationCount" INTEGER NOT NULL ,
    "manualEntryCount" INTEGER NOT NULL ,
    "totalSalesCount" INTEGER NOT NULL ,
    "manualEntryRate" DOUBLE PRECISION NOT NULL ,
    "anomalyScore" DOUBLE PRECISION NOT NULL ,
    "peerRank" INTEGER,
    "lastCalculatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EmployeeBehaviorMetric_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "OperationOverride" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "overrideType" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "originalValue" TEXT,
    "newValue" TEXT,
    "reason" TEXT NOT NULL,
    "approvedBy" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "OperationOverride_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Location" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "parentId" TEXT,
    "isActive" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Location_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LocationMapping" (
    "id" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL ,
    "lastRestockAt" TIMESTAMP(3) NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "LocationMapping_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LocationMismatch" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "expectedLocationId" TEXT NOT NULL,
    "suspectedLocationId" TEXT,
    "detectedAt" TIMESTAMP(3) NOT NULL ,
    "resolvedAt" TIMESTAMP(3),
    "resolution" TEXT,
    CONSTRAINT "LocationMismatch_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PartialStripInventory" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "stripIdentifier" TEXT NOT NULL,
    "totalTablets" INTEGER NOT NULL,
    "tabletsRemaining" INTEGER NOT NULL,
    "firstOpenedAt" TIMESTAMP(3) NOT NULL ,
    "lastSoldAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    CONSTRAINT "PartialStripInventory_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "APIKey" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "permissions" TEXT,
    "expiresAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "APIKey_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "APIRequest" (
    "id" TEXT NOT NULL,
    "apiKeyId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "responseTime" INTEGER NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "APIRequest_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WebhookEndpoint" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "events" TEXT,
    "secret" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WebhookEndpoint_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "BackupPlan" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "retentionDays" INTEGER NOT NULL,
    "includeDocuments" BOOLEAN NOT NULL ,
    "active" BOOLEAN NOT NULL ,
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BackupPlan_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "BackupSnapshot" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "size" BIGINT NOT NULL,
    "status" TEXT NOT NULL,
    "storageLocation" TEXT NOT NULL,
    "checksum" TEXT,
    "recordCounts" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "BackupSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PatientAudit" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "PatientAudit_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DrugUnit" (
    "id" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "baseUnit" TEXT NOT NULL,
    "parentUnit" TEXT,
    "childUnit" TEXT NOT NULL,
    "conversion" DECIMAL NOT NULL,
    "isDefault" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DrugUnit_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Salt" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scientificName" TEXT,
    "category" TEXT DEFAULT 'ACTIVE',
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "therapeuticClass" TEXT,
    "highRisk" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "aliases" TEXT,
    "createdBy" TEXT,
    "createdById" TEXT,
    CONSTRAINT "Salt_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DrugSaltLink" (
    "id" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "saltId" TEXT NOT NULL,
    "strengthValue" DECIMAL NOT NULL,
    "strengthUnit" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'PRIMARY',
    "order" INTEGER NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "DrugSaltLink_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SaltMappingAudit" (
    "id" TEXT NOT NULL,
    "drugId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "batchId" TEXT,
    "oldValue" JSONB,
    "newValue" JSONB NOT NULL,
    "ocrConfidence" DOUBLE PRECISION,
    "wasAutoMapped" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "SaltMappingAudit_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "UserAvatar" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sha" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL ,
    "isActive" BOOLEAN NOT NULL ,
    "uploadedAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "UserAvatar_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AvatarObject" (
    "sha" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "refCount" INTEGER NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "lastAccessed" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AvatarObject_pkey" PRIMARY KEY ("sha")
);
CREATE TABLE "EmailAccount" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "smtpHost" TEXT,
    "smtpPort" INTEGER,
    "smtpUser" TEXT,
    "smtpPasswordEncrypted" TEXT,
    "useTLS" BOOLEAN NOT NULL ,
    "isVerified" BOOLEAN NOT NULL ,
    "isActive" BOOLEAN NOT NULL ,
    "lastTestedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "isPrimary" BOOLEAN NOT NULL ,
    "authMethod" TEXT NOT NULL DEFAULT 'SMTP',
    "gmailAccessToken" TEXT,
    "gmailRefreshToken" TEXT,
    "gmailTokenExpiry" TIMESTAMP(3),
    "oauthConnectedAt" TIMESTAMP(3),
    CONSTRAINT "EmailAccount_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmailTemplate" (
    "id" TEXT NOT NULL,
    "emailAccountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "variables" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'general',
    "isBuiltIn" BOOLEAN NOT NULL ,
    "tags" TEXT ,
    CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmailLog" (
    "id" TEXT NOT NULL,
    "emailAccountId" TEXT NOT NULL,
    "to" TEXT,
    "cc" TEXT ,
    "bcc" TEXT ,
    "subject" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "attachments" JSONB,
    "status" "EmailStatus" NOT NULL,
    "errorMessage" TEXT,
    "sentBy" TEXT NOT NULL,
    "contextType" TEXT,
    "contextId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "sentAt" TIMESTAMP(3),
    CONSTRAINT "EmailLog_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PatientRelation" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "relatedPatientId" TEXT NOT NULL,
    "relationType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "PatientRelation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LoyaltyProfile" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "status" "LoyaltyStatus" NOT NULL DEFAULT 'NEW',
    "statusSince" TIMESTAMP(3) NOT NULL ,
    "totalPoints" INTEGER NOT NULL ,
    "purchaseCount" INTEGER NOT NULL ,
    "feedbackCount" INTEGER NOT NULL ,
    "daysSinceFirst" INTEGER NOT NULL ,
    "consistencyScore" DECIMAL NOT NULL ,
    "engagementScore" DECIMAL NOT NULL ,
    "lastPurchaseAt" TIMESTAMP(3),
    "nextMilestoneAt" TIMESTAMP(3),
    "milestoneProgress" DECIMAL NOT NULL ,
    "recognitionMessage" TEXT,
    "recognizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LoyaltyProfile_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LoyaltyEvent" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "eventType" "LoyaltyEventType" NOT NULL,
    "eventSource" TEXT,
    "points" INTEGER NOT NULL ,
    "frequencyBonus" INTEGER NOT NULL ,
    "timeBonus" INTEGER NOT NULL ,
    "metadata" JSONB,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "LoyaltyEvent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LoyaltyReward" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "type" "LoyaltyRewardType" NOT NULL,
    "status" "LoyaltyRewardStatus" NOT NULL DEFAULT 'LOCKED',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "minStatus" "LoyaltyStatus",
    "minPoints" INTEGER,
    "creditAmount" DECIMAL,
    "unlockedAt" TIMESTAMP(3),
    "redeemedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LoyaltyReward_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlatformEmailConfig" (
    "id" TEXT NOT NULL DEFAULT 'platform_email',
    "isActive" BOOLEAN NOT NULL ,
    "lastTestedAt" TIMESTAMP(3),
    "lastTestResult" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "authMethod" TEXT NOT NULL DEFAULT 'OAUTH',
    "connectedAt" TIMESTAMP(3),
    "gmailAccessToken" TEXT,
    "gmailEmail" TEXT,
    "gmailRefreshToken" TEXT,
    "gmailTokenExpiry" TIMESTAMP(3),
    CONSTRAINT "PlatformEmailConfig_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "medicine_master" (
    "canonical_id" TEXT NOT NULL,
    "legacyIds" TEXT ,
    "name" TEXT NOT NULL,
    "genericName" TEXT,
    "compositionText" TEXT NOT NULL,
    "strength" TEXT,
    "form" TEXT NOT NULL,
    "packSize" TEXT NOT NULL,
    "manufacturerId" TEXT,
    "manufacturerName" TEXT NOT NULL,
    "schedule" TEXT,
    "requiresPrescription" BOOLEAN NOT NULL ,
    "hsnCode" TEXT,
    "defaultGstRate" DECIMAL NOT NULL ,
    "primaryBarcode" TEXT,
    "alternativeBarcodes" TEXT ,
    "status" "MedicineStatus" NOT NULL DEFAULT 'PENDING',
    "confidenceScore" INTEGER NOT NULL ,
    "usageCount" INTEGER NOT NULL ,
    "globalImageUrls" TEXT ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "discontinuedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL ,
    "previousVersionId" TEXT,
    CONSTRAINT "medicine_master_pkey" PRIMARY KEY ("canonical_id")
);
CREATE TABLE "medicine_salt_link" (
    "id" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "saltId" TEXT NOT NULL,
    "saltName" TEXT NOT NULL,
    "strengthValue" DECIMAL NOT NULL,
    "strengthUnit" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'PRIMARY',
    "order" INTEGER NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "medicine_salt_link_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "store_overlay" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "canonicalId" TEXT NOT NULL,
    "customMrp" DECIMAL,
    "customPurchasePrice" DECIMAL,
    "customDiscount" DECIMAL,
    "customGstRate" DECIMAL,
    "discountPercentage" DECIMAL,
    "marginPercentage" DECIMAL,
    "stockQuantity" INTEGER ,
    "reorderLevel" INTEGER,
    "internalSku" TEXT,
    "internalBarcode" TEXT,
    "internalQrCode" TEXT,
    "lowStockThreshold" INTEGER,
    "reorderQuantity" INTEGER,
    "preferredSupplierId" TEXT,
    "customNotes" TEXT,
    "storeImageUrls" TEXT ,
    "isActive" BOOLEAN NOT NULL ,
    "isFavorite" BOOLEAN NOT NULL ,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "store_overlay_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "pending_medicine" (
    "id" TEXT NOT NULL,
    "submittedData" JSONB NOT NULL,
    "source" "IngestionSource" NOT NULL,
    "status" "PendingMedicineStatus" NOT NULL DEFAULT 'PENDING',
    "validationErrors" JSONB,
    "duplicateCandidates" JSONB,
    "confidenceScore" INTEGER NOT NULL ,
    "dataCompletenessScore" INTEGER NOT NULL ,
    "sourceStoreId" TEXT NOT NULL,
    "usedByStoreIds" TEXT ,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "resolvedCanonicalId" TEXT,
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "pending_medicine_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "medicine_version" (
    "id" TEXT NOT NULL,
    "canonical_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "changedFields" TEXT ,
    "change_reason" TEXT,
    "changeType" TEXT NOT NULL DEFAULT 'UPDATED',
    "changedBy" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL ,
    "isRolledBack" BOOLEAN NOT NULL ,
    "rolledBackAt" TIMESTAMP(3),
    "rolledBackBy" TEXT,
    CONSTRAINT "medicine_version_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "id_mapping" (
    "id" TEXT NOT NULL,
    "oldId" TEXT NOT NULL,
    "canonicalId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'CSV_MIGRATION',
    "createdAt" TIMESTAMP(3) NOT NULL ,
    CONSTRAINT "id_mapping_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "medicine_image" (
    "id" TEXT NOT NULL,
    "canonicalId" TEXT NOT NULL,
    "storeId" TEXT,
    "imageType" "ImageType" NOT NULL DEFAULT 'FRONT',
    "r2Key" TEXT,
    "fileUrl" TEXT,
    "url" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'image/webp',
    "isGlobal" BOOLEAN NOT NULL ,
    "contributedBy" TEXT,
    "contributedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL ,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "medicine_image_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CreditNote" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "balance" DECIMAL NOT NULL,
    "status" "CreditNoteStatus" NOT NULL DEFAULT 'ACTIVE',
    "issuedToId" TEXT,
    "issuedById" TEXT NOT NULL,
    "refundId" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL ,
    "expiresAt" TIMESTAMP(3),
    "notes" TEXT,
    CONSTRAINT "CreditNote_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_phoneNumber_key" ON "User"("phoneNumber");
CREATE UNIQUE INDEX "User_employeeId_key" ON "User"("employeeId");
CREATE INDEX "User_deletedAt_idx" ON "User"("deletedAt");
CREATE UNIQUE INDEX "OnboardingProgress_userId_key" ON "OnboardingProgress"("userId");
CREATE UNIQUE INDEX "MagicLink_token_key" ON "MagicLink"("token");
CREATE INDEX "MagicLink_email_idx" ON "MagicLink"("email");
CREATE INDEX "MagicLink_expiresAt_idx" ON "MagicLink"("expiresAt");
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");
CREATE INDEX "Role_builtIn_idx" ON "Role"("builtIn");
CREATE INDEX "Role_category_idx" ON "Role"("category");
CREATE INDEX "Role_storeId_idx" ON "Role"("storeId");
CREATE UNIQUE INDEX "Permission_code_key" ON "Permission"("code");
CREATE INDEX "Permission_category_idx" ON "Permission"("category");
CREATE INDEX "Permission_resource_idx" ON "Permission"("resource");
CREATE INDEX "StoreUser_storeId_idx" ON "StoreUser"("storeId");
CREATE INDEX "UserRoleAssignment_userId_idx" ON "UserRoleAssignment"("userId");
CREATE INDEX "UserRoleAssignment_roleId_idx" ON "UserRoleAssignment"("roleId");
CREATE INDEX "UserRoleAssignment_storeId_idx" ON "UserRoleAssignment"("storeId");
CREATE UNIQUE INDEX "UserRoleAssignment_userId_roleId_storeId_key" ON "UserRoleAssignment"("userId", "roleId", "storeId");
CREATE UNIQUE INDEX "AdminPin_userId_key" ON "AdminPin"("userId");
CREATE UNIQUE INDEX "BusinessTypeConfig_businessType_key" ON "BusinessTypeConfig"("businessType");
CREATE UNIQUE INDEX "Store_email_key" ON "Store"("email");
CREATE INDEX "Store_deletedAt_idx" ON "Store"("deletedAt");
CREATE UNIQUE INDEX "StoreCreditPolicy_storeId_key" ON "StoreCreditPolicy"("storeId");
CREATE INDEX "StoreLicense_storeId_type_idx" ON "StoreLicense"("storeId", "type");
CREATE INDEX "StoreLicense_validTo_idx" ON "StoreLicense"("validTo");
CREATE UNIQUE INDEX "StoreOperatingHours_storeId_dayOfWeek_key" ON "StoreOperatingHours"("storeId", "dayOfWeek");
CREATE UNIQUE INDEX "StoreSettings_storeId_key" ON "StoreSettings"("storeId");
CREATE INDEX "HardwareDevice_storeId_status_idx" ON "HardwareDevice"("storeId", "status");
CREATE UNIQUE INDEX "SubscriptionPlan_name_key" ON "SubscriptionPlan"("name");
CREATE UNIQUE INDEX "Subscription_storeId_key" ON "Subscription"("storeId");
CREATE INDEX "Subscription_status_idx" ON "Subscription"("status");
CREATE INDEX "Subscription_currentPeriodEnd_idx" ON "Subscription"("currentPeriodEnd");
CREATE UNIQUE INDEX "UsageQuota_subscriptionId_key" ON "UsageQuota"("subscriptionId");
CREATE UNIQUE INDEX "Payment_razorpayOrderId_key" ON "Payment"("razorpayOrderId");
CREATE UNIQUE INDEX "Payment_razorpayPaymentId_key" ON "Payment"("razorpayPaymentId");
CREATE INDEX "Payment_storeId_idx" ON "Payment"("storeId");
CREATE INDEX "Payment_razorpayOrderId_idx" ON "Payment"("razorpayOrderId");
CREATE INDEX "PaymentEvent_paymentId_idx" ON "PaymentEvent"("paymentId");
CREATE INDEX "PaymentEvent_eventType_idx" ON "PaymentEvent"("eventType");
CREATE UNIQUE INDEX "PaymentEvent_paymentId_createdAt_key" ON "PaymentEvent"("paymentId", "createdAt");
CREATE UNIQUE INDEX "WebhookEvent_razorpayEventId_key" ON "WebhookEvent"("razorpayEventId");
CREATE INDEX "WebhookEvent_eventType_processed_idx" ON "WebhookEvent"("eventType", "processed");
CREATE INDEX "PaymentReconciliation_paymentId_idx" ON "PaymentReconciliation"("paymentId");
CREATE UNIQUE INDEX "IdempotencyCache_key_key" ON "IdempotencyCache"("key");
CREATE INDEX "Patient_storeId_phoneNumber_idx" ON "Patient"("storeId", "phoneNumber");
CREATE INDEX "Patient_storeId_email_idx" ON "Patient"("storeId", "email");
CREATE INDEX "Patient_storeId_lastName_firstName_idx" ON "Patient"("storeId", "lastName", "firstName");
CREATE INDEX "Patient_storeId_deletedAt_idx" ON "Patient"("storeId", "deletedAt");
CREATE INDEX "SavedFilter_userId_type_idx" ON "SavedFilter"("userId", "type");
CREATE INDEX "PatientConsent_patientId_type_idx" ON "PatientConsent"("patientId", "type");
CREATE INDEX "PatientInsurance_patientId_idx" ON "PatientInsurance"("patientId");
CREATE INDEX "PatientAdherence_patientId_idx" ON "PatientAdherence"("patientId");
CREATE INDEX "PatientAdherence_expectedRefillDate_idx" ON "PatientAdherence"("expectedRefillDate");
CREATE INDEX "InteractionCheckLog_storeId_prescriptionId_idx" ON "InteractionCheckLog"("storeId", "prescriptionId");
CREATE INDEX "CustomerLedger_patientId_idx" ON "CustomerLedger"("patientId");
CREATE INDEX "CustomerLedger_storeId_idx" ON "CustomerLedger"("storeId");
CREATE INDEX "CustomerLedger_createdAt_idx" ON "CustomerLedger"("createdAt");
CREATE INDEX "Drug_storeId_name_idx" ON "Drug"("storeId", "name");
CREATE INDEX "Drug_storeId_hsnCode_idx" ON "Drug"("storeId", "hsnCode");
CREATE INDEX "Drug_storeId_ingestionStatus_idx" ON "Drug"("storeId", "ingestionStatus");
CREATE INDEX "Drug_storeId_canonicalId_idx" ON "Drug"("storeId", "canonicalId");
CREATE INDEX "TaxSlab_storeId_isActive_idx" ON "TaxSlab"("storeId", "isActive");
CREATE UNIQUE INDEX "TaxSlab_storeId_name_key" ON "TaxSlab"("storeId", "name");
CREATE INDEX "HsnCode_code_idx" ON "HsnCode"("code");
CREATE INDEX "HsnCode_category_idx" ON "HsnCode"("category");
CREATE UNIQUE INDEX "HsnCode_storeId_code_key" ON "HsnCode"("storeId", "code");
CREATE UNIQUE INDEX "TaxRate_hsnCode_key" ON "TaxRate"("hsnCode");
CREATE UNIQUE INDEX "InventoryBatch_internalQRCode_key" ON "InventoryBatch"("internalQRCode");
CREATE INDEX "InventoryBatch_storeId_expiryDate_baseUnitQuantity_idx" ON "InventoryBatch"("storeId", "expiryDate", "baseUnitQuantity");
CREATE INDEX "InventoryBatch_storeId_drugId_baseUnitQuantity_idx" ON "InventoryBatch"("storeId", "drugId", "baseUnitQuantity");
CREATE UNIQUE INDEX "InventoryBatch_storeId_batchNumber_drugId_key" ON "InventoryBatch"("storeId", "batchNumber", "drugId");
CREATE INDEX "StockMovement_batchId_createdAt_idx" ON "StockMovement"("batchId", "createdAt");
CREATE INDEX "StockMovement_referenceType_referenceId_idx" ON "StockMovement"("referenceType", "referenceId");
CREATE INDEX "StockMovement_userId_createdAt_idx" ON "StockMovement"("userId", "createdAt");
CREATE INDEX "StockAdjustment_storeId_createdAt_idx" ON "StockAdjustment"("storeId", "createdAt");
CREATE INDEX "StockAlert_storeId_status_idx" ON "StockAlert"("storeId", "status");
CREATE INDEX "InventoryCount_storeId_countDate_idx" ON "InventoryCount"("storeId", "countDate");
CREATE INDEX "InventoryForecast_storeId_forecastDate_idx" ON "InventoryForecast"("storeId", "forecastDate");
CREATE UNIQUE INDEX "InventoryForecast_storeId_drugId_forecastDate_key" ON "InventoryForecast"("storeId", "drugId", "forecastDate");
CREATE INDEX "Prescription_storeId_status_expiryDate_idx" ON "Prescription"("storeId", "status", "expiryDate");
CREATE INDEX "Prescription_patientId_status_createdAt_idx" ON "Prescription"("patientId", "status", "createdAt");
CREATE INDEX "Prescription_prescriberId_createdAt_idx" ON "Prescription"("prescriberId", "createdAt");
CREATE UNIQUE INDEX "Prescription_storeId_prescriptionNumber_key" ON "Prescription"("storeId", "prescriptionNumber");
CREATE INDEX "PrescriptionItem_prescriptionId_idx" ON "PrescriptionItem"("prescriptionId");
CREATE INDEX "PrescriptionItem_batchId_idx" ON "PrescriptionItem"("batchId");
CREATE INDEX "Prescriber_storeId_name_idx" ON "Prescriber"("storeId", "name");
CREATE UNIQUE INDEX "Prescriber_storeId_licenseNumber_key" ON "Prescriber"("storeId", "licenseNumber");
CREATE INDEX "PrescriptionVersion_prescriptionId_idx" ON "PrescriptionVersion"("prescriptionId");
CREATE UNIQUE INDEX "PrescriptionVersion_prescriptionId_versionNumber_key" ON "PrescriptionVersion"("prescriptionId", "versionNumber");
CREATE INDEX "PrescriptionItemVersion_prescriptionVersionId_idx" ON "PrescriptionItemVersion"("prescriptionVersionId");
CREATE INDEX "PrescriptionItemVersion_drugId_idx" ON "PrescriptionItemVersion"("drugId");
CREATE INDEX "PrescriptionItemVersion_batchId_idx" ON "PrescriptionItemVersion"("batchId");
CREATE INDEX "Refill_prescriptionId_idx" ON "Refill"("prescriptionId");
CREATE INDEX "Refill_expiresAt_idx" ON "Refill"("expiresAt");
CREATE UNIQUE INDEX "Refill_prescriptionId_refillNumber_key" ON "Refill"("prescriptionId", "refillNumber");
CREATE INDEX "RefillItem_refillId_idx" ON "RefillItem"("refillId");
CREATE INDEX "RefillItem_prescriptionItemId_idx" ON "RefillItem"("prescriptionItemId");
CREATE INDEX "Dispense_refillId_idx" ON "Dispense"("refillId");
CREATE INDEX "Dispense_prescriptionVersionId_idx" ON "Dispense"("prescriptionVersionId");
CREATE INDEX "PrescriptionFile_prescriptionId_idx" ON "PrescriptionFile"("prescriptionId");
CREATE INDEX "DispenseEvent_prescriptionId_idx" ON "DispenseEvent"("prescriptionId");
CREATE INDEX "DispenseItem_dispenseEventId_idx" ON "DispenseItem"("dispenseEventId");
CREATE INDEX "Shift_storeId_idx" ON "Shift"("storeId");
CREATE INDEX "Shift_storeId_isActive_idx" ON "Shift"("storeId", "isActive");
CREATE INDEX "AttendanceLog_userId_checkInTime_idx" ON "AttendanceLog"("userId", "checkInTime");
CREATE INDEX "AttendanceLog_storeId_checkInTime_idx" ON "AttendanceLog"("storeId", "checkInTime");
CREATE INDEX "AttendanceLog_userId_storeId_checkInTime_idx" ON "AttendanceLog"("userId", "storeId", "checkInTime");
CREATE INDEX "StaffDocument_userId_idx" ON "StaffDocument"("userId");
CREATE INDEX "StaffDocument_userId_status_idx" ON "StaffDocument"("userId", "status");
CREATE INDEX "PerformanceMetric_userId_date_idx" ON "PerformanceMetric"("userId", "date");
CREATE INDEX "PerformanceMetric_storeId_date_idx" ON "PerformanceMetric"("storeId", "date");
CREATE UNIQUE INDEX "PerformanceMetric_userId_storeId_date_key" ON "PerformanceMetric"("userId", "storeId", "date");
CREATE UNIQUE INDEX "DispenseWorkflowStep_storeId_stepName_key" ON "DispenseWorkflowStep"("storeId", "stepName");
CREATE INDEX "Supplier_storeId_status_idx" ON "Supplier"("storeId", "status");
CREATE INDEX "Supplier_storeId_deletedAt_idx" ON "Supplier"("storeId", "deletedAt");
CREATE INDEX "SupplierLicense_supplierId_idx" ON "SupplierLicense"("supplierId");
CREATE UNIQUE INDEX "PurchaseOrder_poNumber_key" ON "PurchaseOrder"("poNumber");
CREATE INDEX "PurchaseOrder_storeId_status_idx" ON "PurchaseOrder"("storeId", "status");
CREATE INDEX "PurchaseOrder_supplierId_idx" ON "PurchaseOrder"("supplierId");
CREATE INDEX "PurchaseOrder_storeId_deletedAt_idx" ON "PurchaseOrder"("storeId", "deletedAt");
CREATE INDEX "po_attachments_purchaseOrderId_idx" ON "po_attachments"("purchaseOrderId");
CREATE INDEX "PurchaseOrderItem_poId_idx" ON "PurchaseOrderItem"("poId");
CREATE INDEX "POReceipt_poId_idx" ON "POReceipt"("poId");
CREATE INDEX "POTemplate_storeId_isActive_idx" ON "POTemplate"("storeId", "isActive");
CREATE INDEX "POTemplate_storeId_deletedAt_idx" ON "POTemplate"("storeId", "deletedAt");
CREATE INDEX "POTemplateItem_templateId_idx" ON "POTemplateItem"("templateId");
CREATE UNIQUE INDEX "GoodsReceivedNote_grnNumber_key" ON "GoodsReceivedNote"("grnNumber");
CREATE INDEX "GoodsReceivedNote_poId_idx" ON "GoodsReceivedNote"("poId");
CREATE INDEX "GoodsReceivedNote_storeId_status_idx" ON "GoodsReceivedNote"("storeId", "status");
CREATE INDEX "grn_attachments_grnId_idx" ON "grn_attachments"("grnId");
CREATE INDEX "GRNItem_grnId_idx" ON "GRNItem"("grnId");
CREATE INDEX "GRNItem_poItemId_idx" ON "GRNItem"("poItemId");
CREATE INDEX "GRNItem_parentItemId_idx" ON "GRNItem"("parentItemId");
CREATE INDEX "grn_discrepancies_grnId_idx" ON "grn_discrepancies"("grnId");
CREATE INDEX "grn_discrepancies_reason_idx" ON "grn_discrepancies"("reason");
CREATE UNIQUE INDEX "consolidated_invoices_invoiceNumber_key" ON "consolidated_invoices"("invoiceNumber");
CREATE INDEX "consolidated_invoices_storeId_invoiceDate_idx" ON "consolidated_invoices"("storeId", "invoiceDate");
CREATE INDEX "consolidated_invoices_supplierId_idx" ON "consolidated_invoices"("supplierId");
CREATE INDEX "consolidated_invoices_status_idx" ON "consolidated_invoices"("status");
CREATE INDEX "consolidated_invoice_grns_grnId_idx" ON "consolidated_invoice_grns"("grnId");
CREATE UNIQUE INDEX "consolidated_invoice_grns_consolidatedInvoiceId_grnId_key" ON "consolidated_invoice_grns"("consolidatedInvoiceId", "grnId");
CREATE INDEX "consolidated_invoice_items_consolidatedInvoiceId_idx" ON "consolidated_invoice_items"("consolidatedInvoiceId");
CREATE INDEX "supplier_invoice_payments_consolidatedInvoiceId_idx" ON "supplier_invoice_payments"("consolidatedInvoiceId");
CREATE INDEX "supplier_invoice_payments_paymentDate_idx" ON "supplier_invoice_payments"("paymentDate");
CREATE UNIQUE INDEX "SupplierReturn_returnNumber_key" ON "SupplierReturn"("returnNumber");
CREATE INDEX "SupplierReturn_storeId_status_idx" ON "SupplierReturn"("storeId", "status");
CREATE INDEX "SupplierReturn_poId_idx" ON "SupplierReturn"("poId");
CREATE INDEX "SupplierReturnItem_returnId_idx" ON "SupplierReturnItem"("returnId");
CREATE INDEX "SupplierReturnItem_drugId_idx" ON "SupplierReturnItem"("drugId");
CREATE UNIQUE INDEX "Sale_invoiceNumber_key" ON "Sale"("invoiceNumber");
CREATE UNIQUE INDEX "Sale_dispenseId_key" ON "Sale"("dispenseId");
CREATE INDEX "Sale_storeId_createdAt_status_idx" ON "Sale"("storeId", "createdAt", "status");
CREATE INDEX "Sale_storeId_patientId_createdAt_idx" ON "Sale"("storeId", "patientId", "createdAt");
CREATE INDEX "Sale_soldBy_createdAt_idx" ON "Sale"("soldBy", "createdAt");
CREATE INDEX "Sale_storeId_createdAt_idx" ON "Sale"("storeId", "createdAt");
CREATE INDEX "SaleItem_saleId_idx" ON "SaleItem"("saleId");
CREATE INDEX "SaleItem_hsnCode_idx" ON "SaleItem"("hsnCode");
CREATE INDEX "PaymentSplit_saleId_idx" ON "PaymentSplit"("saleId");
CREATE INDEX "InvoiceAllocation_saleId_idx" ON "InvoiceAllocation"("saleId");
CREATE INDEX "InvoiceAllocation_ledgerId_idx" ON "InvoiceAllocation"("ledgerId");
CREATE UNIQUE INDEX "SaleDraft_draftNumber_key" ON "SaleDraft"("draftNumber");
CREATE INDEX "SaleDraft_storeId_createdAt_idx" ON "SaleDraft"("storeId", "createdAt");
CREATE INDEX "SaleDraft_expiresAt_idx" ON "SaleDraft"("expiresAt");
CREATE INDEX "SaleDraft_storeId_expiresAt_idx" ON "SaleDraft"("storeId", "expiresAt");
CREATE UNIQUE INDEX "SaleRefund_refundNumber_key" ON "SaleRefund"("refundNumber");
CREATE INDEX "SaleRefund_storeId_status_idx" ON "SaleRefund"("storeId", "status");
CREATE INDEX "SaleRefund_originalSaleId_idx" ON "SaleRefund"("originalSaleId");
CREATE INDEX "SaleRefund_storeId_createdAt_idx" ON "SaleRefund"("storeId", "createdAt");
CREATE INDEX "SaleRefundItem_refundId_idx" ON "SaleRefundItem"("refundId");
CREATE INDEX "SaleRefundItem_saleItemId_idx" ON "SaleRefundItem"("saleItemId");
CREATE INDEX "Expense_storeId_status_idx" ON "Expense"("storeId", "status");
CREATE INDEX "Expense_storeId_deletedAt_idx" ON "Expense"("storeId", "deletedAt");
CREATE UNIQUE INDEX "ExpenseCategory_name_key" ON "ExpenseCategory"("name");
CREATE INDEX "Claim_storeId_status_idx" ON "Claim"("storeId", "status");
CREATE INDEX "Reconciliation_storeId_reconcileDate_idx" ON "Reconciliation"("storeId", "reconcileDate");
CREATE INDEX "OCRJob_storeId_status_idx" ON "OCRJob"("storeId", "status");
CREATE INDEX "BankAccount_storeId_idx" ON "BankAccount"("storeId");
CREATE INDEX "BankTransaction_accountId_txnDate_idx" ON "BankTransaction"("accountId", "txnDate");
CREATE INDEX "BankTransaction_status_idx" ON "BankTransaction"("status");
CREATE INDEX "MatchSuggestion_bankTxnId_idx" ON "MatchSuggestion"("bankTxnId");
CREATE INDEX "PaymentGateway_storeId_status_idx" ON "PaymentGateway"("storeId", "status");
CREATE UNIQUE INDEX "GatewayTransaction_providerTxnId_key" ON "GatewayTransaction"("providerTxnId");
CREATE INDEX "GatewayTransaction_gatewayId_status_idx" ON "GatewayTransaction"("gatewayId", "status");
CREATE INDEX "GatewayTransaction_saleId_idx" ON "GatewayTransaction"("saleId");
CREATE UNIQUE INDEX "Settlement_settlementId_key" ON "Settlement"("settlementId");
CREATE INDEX "Settlement_gatewayId_status_idx" ON "Settlement"("gatewayId", "status");
CREATE INDEX "WebhookLog_gatewayId_createdAt_idx" ON "WebhookLog"("gatewayId", "createdAt");
CREATE INDEX "gst_ledger_entries_storeId_date_idx" ON "gst_ledger_entries"("storeId", "date");
CREATE INDEX "gst_ledger_entries_eventId_eventType_idx" ON "gst_ledger_entries"("eventId", "eventType");
CREATE INDEX "gst_ledger_entries_hsnCode_idx" ON "gst_ledger_entries"("hsnCode");
CREATE INDEX "gst_ledger_entries_itcStatus_idx" ON "gst_ledger_entries"("itcStatus");
CREATE INDEX "gst_period_snapshots_storeId_status_idx" ON "gst_period_snapshots"("storeId", "status");
CREATE UNIQUE INDEX "gst_period_snapshots_storeId_period_version_key" ON "gst_period_snapshots"("storeId", "period", "version");
CREATE INDEX "gst_error_logs_storeId_resolved_idx" ON "gst_error_logs"("storeId", "resolved");
CREATE INDEX "gst_error_logs_errorCode_idx" ON "gst_error_logs"("errorCode");
CREATE UNIQUE INDEX "IRN_saleId_key" ON "IRN"("saleId");
CREATE UNIQUE INDEX "IRN_irn_key" ON "IRN"("irn");
CREATE INDEX "ComplianceCheck_storeId_checkType_idx" ON "ComplianceCheck"("storeId", "checkType");
CREATE UNIQUE INDEX "WhatsAppAccount_storeId_key" ON "WhatsAppAccount"("storeId");
CREATE UNIQUE INDEX "WhatsAppAccount_phoneNumberId_key" ON "WhatsAppAccount"("phoneNumberId");
CREATE INDEX "WhatsAppAccount_storeId_status_idx" ON "WhatsAppAccount"("storeId", "status");
CREATE INDEX "MarginLedger_storeId_finalizedAt_idx" ON "MarginLedger"("storeId", "finalizedAt");
CREATE INDEX "MarginLedger_saleId_idx" ON "MarginLedger"("saleId");
CREATE INDEX "MarginLedger_drugId_idx" ON "MarginLedger"("drugId");
CREATE INDEX "MarginLedger_batchId_idx" ON "MarginLedger"("batchId");
CREATE INDEX "Conversation_storeId_status_idx" ON "Conversation"("storeId", "status");
CREATE INDEX "Conversation_storeId_lastMessageAt_idx" ON "Conversation"("storeId", "lastMessageAt");
CREATE INDEX "Conversation_assignedAgentId_idx" ON "Conversation"("assignedAgentId");
CREATE UNIQUE INDEX "Conversation_storeId_phoneNumber_key" ON "Conversation"("storeId", "phoneNumber");
CREATE UNIQUE INDEX "Message_providerMessageId_key" ON "Message"("providerMessageId");
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");
CREATE INDEX "Message_storeId_direction_createdAt_idx" ON "Message"("storeId", "direction", "createdAt");
CREATE INDEX "WhatsAppTemplate_storeId_status_idx" ON "WhatsAppTemplate"("storeId", "status");
CREATE UNIQUE INDEX "WhatsAppTemplate_storeId_name_language_key" ON "WhatsAppTemplate"("storeId", "name", "language");
CREATE INDEX "WhatsAppOutboundQueue_storeId_status_runAfter_idx" ON "WhatsAppOutboundQueue"("storeId", "status", "runAfter");
CREATE INDEX "WhatsAppOutboundQueue_status_runAfter_idx" ON "WhatsAppOutboundQueue"("status", "runAfter");
CREATE INDEX "WhatsAppFlow_storeId_active_idx" ON "WhatsAppFlow"("storeId", "active");
CREATE INDEX "WhatsAppConsent_patientId_revokedAt_idx" ON "WhatsAppConsent"("patientId", "revokedAt");
CREATE INDEX "EmailMessageLog_storeId_sentAt_idx" ON "EmailMessageLog"("storeId", "sentAt");
CREATE INDEX "SMSMessageLog_storeId_sentAt_idx" ON "SMSMessageLog"("storeId", "sentAt");
CREATE INDEX "Campaign_storeId_status_idx" ON "Campaign"("storeId", "status");
CREATE INDEX "CampaignTarget_campaignId_status_idx" ON "CampaignTarget"("campaignId", "status");
CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");
CREATE INDEX "Coupon_validFrom_validTo_idx" ON "Coupon"("validFrom", "validTo");
CREATE INDEX "CouponUsage_couponId_idx" ON "CouponUsage"("couponId");
CREATE INDEX "LoyaltyProgram_storeId_idx" ON "LoyaltyProgram"("storeId");
CREATE INDEX "AuditLog_storeId_userId_createdAt_idx" ON "AuditLog"("storeId", "userId", "createdAt");
CREATE INDEX "AuditLog_storeId_entityType_entityId_idx" ON "AuditLog"("storeId", "entityType", "entityId");
CREATE INDEX "AccessLog_userId_createdAt_idx" ON "AccessLog"("userId", "createdAt");
CREATE INDEX "AccessLog_eventType_createdAt_idx" ON "AccessLog"("eventType", "createdAt");
CREATE INDEX "AccessLog_loginMethod_createdAt_idx" ON "AccessLog"("loginMethod", "createdAt");
CREATE INDEX "Alert_storeId_status_priority_idx" ON "Alert"("storeId", "status", "priority");
CREATE INDEX "Alert_storeId_category_idx" ON "Alert"("storeId", "category");
CREATE INDEX "Alert_storeId_status_severity_idx" ON "Alert"("storeId", "status", "severity");
CREATE INDEX "Alert_relatedType_relatedId_idx" ON "Alert"("relatedType", "relatedId");
CREATE INDEX "AlertPreference_userId_storeId_idx" ON "AlertPreference"("userId", "storeId");
CREATE UNIQUE INDEX "AlertPreference_userId_storeId_category_key" ON "AlertPreference"("userId", "storeId", "category");
CREATE UNIQUE INDEX "BarcodeRegistry_barcode_key" ON "BarcodeRegistry"("barcode");
CREATE INDEX "BarcodeRegistry_batchId_idx" ON "BarcodeRegistry"("batchId");
CREATE INDEX "ScanAudit_employeeId_scannedAt_idx" ON "ScanAudit"("employeeId", "scannedAt");
CREATE INDEX "ScanAudit_barcodeId_scannedAt_idx" ON "ScanAudit"("barcodeId", "scannedAt");
CREATE INDEX "ScanAudit_storeId_scannedAt_idx" ON "ScanAudit"("storeId", "scannedAt");
CREATE INDEX "FEFODeviation_employeeId_createdAt_idx" ON "FEFODeviation"("employeeId", "createdAt");
CREATE INDEX "FEFODeviation_drugId_createdAt_idx" ON "FEFODeviation"("drugId", "createdAt");
CREATE INDEX "FEFODeviation_storeId_createdAt_idx" ON "FEFODeviation"("storeId", "createdAt");
CREATE INDEX "EmployeeBehaviorMetric_date_anomalyScore_idx" ON "EmployeeBehaviorMetric"("date", "anomalyScore");
CREATE INDEX "EmployeeBehaviorMetric_storeId_date_idx" ON "EmployeeBehaviorMetric"("storeId", "date");
CREATE INDEX "EmployeeBehaviorMetric_employeeId_date_idx" ON "EmployeeBehaviorMetric"("employeeId", "date");
CREATE UNIQUE INDEX "EmployeeBehaviorMetric_employeeId_storeId_date_key" ON "EmployeeBehaviorMetric"("employeeId", "storeId", "date");
CREATE INDEX "OperationOverride_employeeId_timestamp_idx" ON "OperationOverride"("employeeId", "timestamp");
CREATE INDEX "OperationOverride_overrideType_timestamp_idx" ON "OperationOverride"("overrideType", "timestamp");
CREATE INDEX "OperationOverride_storeId_timestamp_idx" ON "OperationOverride"("storeId", "timestamp");
CREATE INDEX "Location_storeId_isActive_idx" ON "Location"("storeId", "isActive");
CREATE INDEX "Location_parentId_idx" ON "Location"("parentId");
CREATE UNIQUE INDEX "Location_storeId_name_key" ON "Location"("storeId", "name");
CREATE INDEX "LocationMapping_locationId_idx" ON "LocationMapping"("locationId");
CREATE INDEX "LocationMapping_storeId_idx" ON "LocationMapping"("storeId");
CREATE UNIQUE INDEX "LocationMapping_drugId_locationId_key" ON "LocationMapping"("drugId", "locationId");
CREATE INDEX "LocationMismatch_drugId_detectedAt_idx" ON "LocationMismatch"("drugId", "detectedAt");
CREATE INDEX "LocationMismatch_storeId_detectedAt_resolvedAt_idx" ON "LocationMismatch"("storeId", "detectedAt", "resolvedAt");
CREATE INDEX "PartialStripInventory_batchId_tabletsRemaining_idx" ON "PartialStripInventory"("batchId", "tabletsRemaining");
CREATE INDEX "PartialStripInventory_storeId_tabletsRemaining_idx" ON "PartialStripInventory"("storeId", "tabletsRemaining");
CREATE INDEX "APIKey_storeId_revokedAt_idx" ON "APIKey"("storeId", "revokedAt");
CREATE INDEX "APIRequest_apiKeyId_createdAt_idx" ON "APIRequest"("apiKeyId", "createdAt");
CREATE INDEX "APIRequest_createdAt_idx" ON "APIRequest"("createdAt");
CREATE INDEX "WebhookEndpoint_storeId_active_idx" ON "WebhookEndpoint"("storeId", "active");
CREATE INDEX "BackupPlan_storeId_active_idx" ON "BackupPlan"("storeId", "active");
CREATE INDEX "BackupSnapshot_storeId_createdAt_idx" ON "BackupSnapshot"("storeId", "createdAt");
CREATE INDEX "Document_storeId_entityType_entityId_idx" ON "Document"("storeId", "entityType", "entityId");
CREATE INDEX "PatientAudit_patientId_createdAt_idx" ON "PatientAudit"("patientId", "createdAt");
CREATE INDEX "DrugUnit_drugId_isDefault_idx" ON "DrugUnit"("drugId", "isDefault");
CREATE INDEX "DrugUnit_drugId_baseUnit_idx" ON "DrugUnit"("drugId", "baseUnit");
CREATE UNIQUE INDEX "DrugUnit_drugId_parentUnit_childUnit_key" ON "DrugUnit"("drugId", "parentUnit", "childUnit");
CREATE UNIQUE INDEX "Salt_name_key" ON "Salt"("name");
CREATE INDEX "DrugSaltLink_drugId_idx" ON "DrugSaltLink"("drugId");
CREATE INDEX "DrugSaltLink_saltId_idx" ON "DrugSaltLink"("saltId");
CREATE INDEX "DrugSaltLink_saltId_strengthValue_strengthUnit_idx" ON "DrugSaltLink"("saltId", "strengthValue", "strengthUnit");
CREATE INDEX "DrugSaltLink_drugId_role_idx" ON "DrugSaltLink"("drugId", "role");
CREATE UNIQUE INDEX "DrugSaltLink_drugId_saltId_key" ON "DrugSaltLink"("drugId", "saltId");
CREATE INDEX "SaltMappingAudit_drugId_createdAt_idx" ON "SaltMappingAudit"("drugId", "createdAt");
CREATE INDEX "SaltMappingAudit_userId_createdAt_idx" ON "SaltMappingAudit"("userId", "createdAt");
CREATE INDEX "SaltMappingAudit_batchId_idx" ON "SaltMappingAudit"("batchId");
CREATE INDEX "SaltMappingAudit_action_idx" ON "SaltMappingAudit"("action");
CREATE INDEX "UserAvatar_userId_isActive_idx" ON "UserAvatar"("userId", "isActive");
CREATE INDEX "UserAvatar_sha_idx" ON "UserAvatar"("sha");
CREATE INDEX "EmailAccount_storeId_isPrimary_idx" ON "EmailAccount"("storeId", "isPrimary");
CREATE INDEX "EmailAccount_email_idx" ON "EmailAccount"("email");
CREATE UNIQUE INDEX "EmailAccount_storeId_email_key" ON "EmailAccount"("storeId", "email");
CREATE INDEX "EmailTemplate_emailAccountId_idx" ON "EmailTemplate"("emailAccountId");
CREATE INDEX "EmailTemplate_emailAccountId_category_idx" ON "EmailTemplate"("emailAccountId", "category");
CREATE INDEX "EmailLog_emailAccountId_createdAt_idx" ON "EmailLog"("emailAccountId", "createdAt");
CREATE INDEX "EmailLog_status_idx" ON "EmailLog"("status");
CREATE INDEX "EmailLog_contextType_contextId_idx" ON "EmailLog"("contextType", "contextId");
CREATE INDEX "PatientRelation_patientId_idx" ON "PatientRelation"("patientId");
CREATE UNIQUE INDEX "PatientRelation_patientId_relatedPatientId_key" ON "PatientRelation"("patientId", "relatedPatientId");
CREATE UNIQUE INDEX "LoyaltyProfile_patientId_key" ON "LoyaltyProfile"("patientId");
CREATE INDEX "LoyaltyProfile_patientId_idx" ON "LoyaltyProfile"("patientId");
CREATE INDEX "LoyaltyProfile_storeId_status_idx" ON "LoyaltyProfile"("storeId", "status");
CREATE INDEX "LoyaltyProfile_storeId_updatedAt_idx" ON "LoyaltyProfile"("storeId", "updatedAt");
CREATE INDEX "LoyaltyEvent_profileId_createdAt_idx" ON "LoyaltyEvent"("profileId", "createdAt");
CREATE INDEX "LoyaltyEvent_storeId_eventType_createdAt_idx" ON "LoyaltyEvent"("storeId", "eventType", "createdAt");
CREATE INDEX "LoyaltyReward_profileId_status_idx" ON "LoyaltyReward"("profileId", "status");
CREATE INDEX "LoyaltyReward_storeId_type_idx" ON "LoyaltyReward"("storeId", "type");
CREATE UNIQUE INDEX "medicine_master_primaryBarcode_key" ON "medicine_master"("primaryBarcode");
CREATE INDEX "medicine_master_name_idx" ON "medicine_master"("name");
CREATE INDEX "medicine_master_manufacturerName_idx" ON "medicine_master"("manufacturerName");
CREATE INDEX "medicine_master_status_idx" ON "medicine_master"("status");
CREATE INDEX "medicine_salt_link_medicineId_idx" ON "medicine_salt_link"("medicineId");
CREATE INDEX "medicine_salt_link_saltId_idx" ON "medicine_salt_link"("saltId");
CREATE INDEX "medicine_salt_link_saltId_strengthValue_strengthUnit_idx" ON "medicine_salt_link"("saltId", "strengthValue", "strengthUnit");
CREATE UNIQUE INDEX "medicine_salt_link_medicineId_saltId_key" ON "medicine_salt_link"("medicineId", "saltId");
CREATE INDEX "store_overlay_storeId_idx" ON "store_overlay"("storeId");
CREATE INDEX "store_overlay_canonicalId_idx" ON "store_overlay"("canonicalId");
CREATE INDEX "store_overlay_storeId_isActive_idx" ON "store_overlay"("storeId", "isActive");
CREATE INDEX "store_overlay_storeId_isFavorite_idx" ON "store_overlay"("storeId", "isFavorite");
CREATE UNIQUE INDEX "store_overlay_storeId_canonicalId_key" ON "store_overlay"("storeId", "canonicalId");
CREATE INDEX "pending_medicine_status_idx" ON "pending_medicine"("status");
CREATE INDEX "pending_medicine_sourceStoreId_idx" ON "pending_medicine"("sourceStoreId");
CREATE INDEX "pending_medicine_resolvedCanonicalId_idx" ON "pending_medicine"("resolvedCanonicalId");
CREATE INDEX "medicine_version_canonical_id_changedAt_idx" ON "medicine_version"("canonical_id", "changedAt");
CREATE INDEX "medicine_version_changedBy_idx" ON "medicine_version"("changedBy");
CREATE UNIQUE INDEX "medicine_version_canonical_id_version_key" ON "medicine_version"("canonical_id", "version");
CREATE UNIQUE INDEX "id_mapping_oldId_key" ON "id_mapping"("oldId");
CREATE INDEX "id_mapping_canonicalId_idx" ON "id_mapping"("canonicalId");
CREATE INDEX "id_mapping_source_idx" ON "id_mapping"("source");
CREATE INDEX "medicine_image_canonicalId_idx" ON "medicine_image"("canonicalId");
CREATE INDEX "medicine_image_contentHash_idx" ON "medicine_image"("contentHash");
CREATE INDEX "medicine_image_isGlobal_idx" ON "medicine_image"("isGlobal");
CREATE INDEX "medicine_image_storeId_idx" ON "medicine_image"("storeId");
CREATE UNIQUE INDEX "medicine_image_canonicalId_imageType_storeId_key" ON "medicine_image"("canonicalId", "imageType", "storeId");
CREATE UNIQUE INDEX "CreditNote_code_key" ON "CreditNote"("code");
CREATE UNIQUE INDEX "CreditNote_refundId_key" ON "CreditNote"("refundId");
CREATE INDEX "CreditNote_storeId_idx" ON "CreditNote"("storeId");
CREATE INDEX "CreditNote_issuedToId_idx" ON "CreditNote"("issuedToId");
CREATE INDEX "CreditNote_code_idx" ON "CreditNote"("code");
ALTER TABLE "User" ADD CONSTRAINT "User_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OnboardingProgress" ADD CONSTRAINT "OnboardingProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Role" ADD CONSTRAINT "Role_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreUser" ADD CONSTRAINT "StoreUser_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreUser" ADD CONSTRAINT "StoreUser_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserRoleAssignment" ADD CONSTRAINT "UserRoleAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserRoleAssignment" ADD CONSTRAINT "UserRoleAssignment_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserRoleAssignment" ADD CONSTRAINT "UserRoleAssignment_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdminPin" ADD CONSTRAINT "AdminPin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreCreditPolicy" ADD CONSTRAINT "StoreCreditPolicy_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreLicense" ADD CONSTRAINT "StoreLicense_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreOperatingHours" ADD CONSTRAINT "StoreOperatingHours_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HardwareDevice" ADD CONSTRAINT "HardwareDevice_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UsageQuota" ADD CONSTRAINT "UsageQuota_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedFilter" ADD CONSTRAINT "SavedFilter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PatientConsent" ADD CONSTRAINT "PatientConsent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PatientInsurance" ADD CONSTRAINT "PatientInsurance_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PatientAdherence" ADD CONSTRAINT "PatientAdherence_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerLedger" ADD CONSTRAINT "CustomerLedger_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerLedger" ADD CONSTRAINT "CustomerLedger_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Drug" ADD CONSTRAINT "Drug_hsnCodeId_fkey" FOREIGN KEY ("hsnCodeId") REFERENCES "HsnCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Drug" ADD CONSTRAINT "Drug_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Drug" ADD CONSTRAINT "Drug_confirmedBy_fkey" FOREIGN KEY ("confirmedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Drug" ADD CONSTRAINT "Drug_canonicalId_fkey" FOREIGN KEY ("canonicalId") REFERENCES "medicine_master"("canonical_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HsnCode" ADD CONSTRAINT "HsnCode_taxSlabId_fkey" FOREIGN KEY ("taxSlabId") REFERENCES "TaxSlab"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_prescriberId_fkey" FOREIGN KEY ("prescriberId") REFERENCES "Prescriber"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PrescriptionItem" ADD CONSTRAINT "PrescriptionItem_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PrescriptionItem" ADD CONSTRAINT "PrescriptionItem_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionItem" ADD CONSTRAINT "PrescriptionItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Prescriber" ADD CONSTRAINT "Prescriber_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PrescriptionVersion" ADD CONSTRAINT "PrescriptionVersion_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PrescriptionItemVersion" ADD CONSTRAINT "PrescriptionItemVersion_prescriptionVersionId_fkey" FOREIGN KEY ("prescriptionVersionId") REFERENCES "PrescriptionVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PrescriptionItemVersion" ADD CONSTRAINT "PrescriptionItemVersion_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionItemVersion" ADD CONSTRAINT "PrescriptionItemVersion_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Refill" ADD CONSTRAINT "Refill_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RefillItem" ADD CONSTRAINT "RefillItem_refillId_fkey" FOREIGN KEY ("refillId") REFERENCES "Refill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RefillItem" ADD CONSTRAINT "RefillItem_prescriptionItemId_fkey" FOREIGN KEY ("prescriptionItemId") REFERENCES "PrescriptionItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Dispense" ADD CONSTRAINT "Dispense_refillId_fkey" FOREIGN KEY ("refillId") REFERENCES "Refill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Dispense" ADD CONSTRAINT "Dispense_prescriptionVersionId_fkey" FOREIGN KEY ("prescriptionVersionId") REFERENCES "PrescriptionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionFile" ADD CONSTRAINT "PrescriptionFile_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DispenseEvent" ADD CONSTRAINT "DispenseEvent_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DispenseItem" ADD CONSTRAINT "DispenseItem_dispenseEventId_fkey" FOREIGN KEY ("dispenseEventId") REFERENCES "DispenseEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DispenseItem" ADD CONSTRAINT "DispenseItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AttendanceLog" ADD CONSTRAINT "AttendanceLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AttendanceLog" ADD CONSTRAINT "AttendanceLog_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffDocument" ADD CONSTRAINT "StaffDocument_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PerformanceMetric" ADD CONSTRAINT "PerformanceMetric_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PerformanceMetric" ADD CONSTRAINT "PerformanceMetric_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierLicense" ADD CONSTRAINT "SupplierLicense_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "po_attachments" ADD CONSTRAINT "po_attachments_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "POReceipt" ADD CONSTRAINT "POReceipt_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "POTemplateItem" ADD CONSTRAINT "POTemplateItem_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "POTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoodsReceivedNote" ADD CONSTRAINT "GoodsReceivedNote_receivedBy_fkey" FOREIGN KEY ("receivedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoodsReceivedNote" ADD CONSTRAINT "GoodsReceivedNote_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoodsReceivedNote" ADD CONSTRAINT "GoodsReceivedNote_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "grn_attachments" ADD CONSTRAINT "grn_attachments_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "GoodsReceivedNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GRNItem" ADD CONSTRAINT "GRNItem_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "GoodsReceivedNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GRNItem" ADD CONSTRAINT "GRNItem_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GRNItem" ADD CONSTRAINT "GRNItem_parentItemId_fkey" FOREIGN KEY ("parentItemId") REFERENCES "GRNItem"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "grn_discrepancies" ADD CONSTRAINT "grn_discrepancies_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "GoodsReceivedNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "consolidated_invoices" ADD CONSTRAINT "consolidated_invoices_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "consolidated_invoices" ADD CONSTRAINT "consolidated_invoices_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "consolidated_invoices" ADD CONSTRAINT "consolidated_invoices_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "consolidated_invoices" ADD CONSTRAINT "consolidated_invoices_confirmedBy_fkey" FOREIGN KEY ("confirmedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "consolidated_invoice_grns" ADD CONSTRAINT "consolidated_invoice_grns_consolidatedInvoiceId_fkey" FOREIGN KEY ("consolidatedInvoiceId") REFERENCES "consolidated_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "consolidated_invoice_grns" ADD CONSTRAINT "consolidated_invoice_grns_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "GoodsReceivedNote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "consolidated_invoice_items" ADD CONSTRAINT "consolidated_invoice_items_consolidatedInvoiceId_fkey" FOREIGN KEY ("consolidatedInvoiceId") REFERENCES "consolidated_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "consolidated_invoice_items" ADD CONSTRAINT "consolidated_invoice_items_grnItemId_fkey" FOREIGN KEY ("grnItemId") REFERENCES "GRNItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "supplier_invoice_payments" ADD CONSTRAINT "supplier_invoice_payments_consolidatedInvoiceId_fkey" FOREIGN KEY ("consolidatedInvoiceId") REFERENCES "consolidated_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier_invoice_payments" ADD CONSTRAINT "supplier_invoice_payments_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierReturn" ADD CONSTRAINT "SupplierReturn_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierReturn" ADD CONSTRAINT "SupplierReturn_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierReturn" ADD CONSTRAINT "SupplierReturn_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierReturn" ADD CONSTRAINT "SupplierReturn_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierReturn" ADD CONSTRAINT "SupplierReturn_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupplierReturnItem" ADD CONSTRAINT "SupplierReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "SupplierReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierReturnItem" ADD CONSTRAINT "SupplierReturnItem_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_dispenseId_fkey" FOREIGN KEY ("dispenseId") REFERENCES "Dispense"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_dispenseForPatientId_fkey" FOREIGN KEY ("dispenseForPatientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_originalSaleId_fkey" FOREIGN KEY ("originalSaleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentSplit" ADD CONSTRAINT "PaymentSplit_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InvoiceAllocation" ADD CONSTRAINT "InvoiceAllocation_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InvoiceAllocation" ADD CONSTRAINT "InvoiceAllocation_ledgerId_fkey" FOREIGN KEY ("ledgerId") REFERENCES "CustomerLedger"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleDraft" ADD CONSTRAINT "SaleDraft_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleRefund" ADD CONSTRAINT "SaleRefund_originalSaleId_fkey" FOREIGN KEY ("originalSaleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "SaleRefund" ADD CONSTRAINT "SaleRefund_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleRefundItem" ADD CONSTRAINT "SaleRefundItem_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "SaleRefund"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankTransaction" ADD CONSTRAINT "BankTransaction_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "BankAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MatchSuggestion" ADD CONSTRAINT "MatchSuggestion_bankTxnId_fkey" FOREIGN KEY ("bankTxnId") REFERENCES "BankTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GatewayTransaction" ADD CONSTRAINT "GatewayTransaction_gatewayId_fkey" FOREIGN KEY ("gatewayId") REFERENCES "PaymentGateway"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_gatewayId_fkey" FOREIGN KEY ("gatewayId") REFERENCES "PaymentGateway"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WebhookLog" ADD CONSTRAINT "WebhookLog_gatewayId_fkey" FOREIGN KEY ("gatewayId") REFERENCES "PaymentGateway"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gst_ledger_entries" ADD CONSTRAINT "gst_ledger_entries_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "gst_ledger_entries" ADD CONSTRAINT "gst_ledger_entries_periodSnapshotId_fkey" FOREIGN KEY ("periodSnapshotId") REFERENCES "gst_period_snapshots"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "gst_period_snapshots" ADD CONSTRAINT "gst_period_snapshots_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "gst_error_logs" ADD CONSTRAINT "gst_error_logs_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WhatsAppAccount" ADD CONSTRAINT "WhatsAppAccount_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarginLedger" ADD CONSTRAINT "MarginLedger_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarginLedger" ADD CONSTRAINT "MarginLedger_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MarginLedger" ADD CONSTRAINT "MarginLedger_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MarginLedger" ADD CONSTRAINT "MarginLedger_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarginLedger" ADD CONSTRAINT "MarginLedger_saleItemId_fkey" FOREIGN KEY ("saleItemId") REFERENCES "SaleItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_whatsappAccountId_fkey" FOREIGN KEY ("whatsappAccountId") REFERENCES "WhatsAppAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WhatsAppTemplate" ADD CONSTRAINT "WhatsAppTemplate_whatsappAccountId_fkey" FOREIGN KEY ("whatsappAccountId") REFERENCES "WhatsAppAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignTarget" ADD CONSTRAINT "CampaignTarget_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AlertPreference" ADD CONSTRAINT "AlertPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AlertPreference" ADD CONSTRAINT "AlertPreference_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BarcodeRegistry" ADD CONSTRAINT "BarcodeRegistry_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ScanAudit" ADD CONSTRAINT "ScanAudit_barcodeId_fkey" FOREIGN KEY ("barcodeId") REFERENCES "BarcodeRegistry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Location" ADD CONSTRAINT "Location_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "LocationMapping" ADD CONSTRAINT "LocationMapping_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LocationMapping" ADD CONSTRAINT "LocationMapping_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LocationMismatch" ADD CONSTRAINT "LocationMismatch_expectedLocationId_fkey" FOREIGN KEY ("expectedLocationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartialStripInventory" ADD CONSTRAINT "PartialStripInventory_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "APIRequest" ADD CONSTRAINT "APIRequest_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "APIKey"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BackupSnapshot" ADD CONSTRAINT "BackupSnapshot_planId_fkey" FOREIGN KEY ("planId") REFERENCES "BackupPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientAudit" ADD CONSTRAINT "PatientAudit_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DrugUnit" ADD CONSTRAINT "DrugUnit_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Salt" ADD CONSTRAINT "Salt_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DrugSaltLink" ADD CONSTRAINT "DrugSaltLink_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DrugSaltLink" ADD CONSTRAINT "DrugSaltLink_saltId_fkey" FOREIGN KEY ("saltId") REFERENCES "Salt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaltMappingAudit" ADD CONSTRAINT "SaltMappingAudit_drugId_fkey" FOREIGN KEY ("drugId") REFERENCES "Drug"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaltMappingAudit" ADD CONSTRAINT "SaltMappingAudit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserAvatar" ADD CONSTRAINT "UserAvatar_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmailAccount" ADD CONSTRAINT "EmailAccount_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmailTemplate" ADD CONSTRAINT "EmailTemplate_emailAccountId_fkey" FOREIGN KEY ("emailAccountId") REFERENCES "EmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmailLog" ADD CONSTRAINT "EmailLog_emailAccountId_fkey" FOREIGN KEY ("emailAccountId") REFERENCES "EmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PatientRelation" ADD CONSTRAINT "PatientRelation_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PatientRelation" ADD CONSTRAINT "PatientRelation_relatedPatientId_fkey" FOREIGN KEY ("relatedPatientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LoyaltyProfile" ADD CONSTRAINT "LoyaltyProfile_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LoyaltyEvent" ADD CONSTRAINT "LoyaltyEvent_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "LoyaltyProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LoyaltyReward" ADD CONSTRAINT "LoyaltyReward_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "LoyaltyProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "medicine_salt_link" ADD CONSTRAINT "medicine_salt_link_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "medicine_master"("canonical_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "medicine_salt_link" ADD CONSTRAINT "medicine_salt_link_saltId_fkey" FOREIGN KEY ("saltId") REFERENCES "Salt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_overlay" ADD CONSTRAINT "store_overlay_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_overlay" ADD CONSTRAINT "store_overlay_canonicalId_fkey" FOREIGN KEY ("canonicalId") REFERENCES "medicine_master"("canonical_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pending_medicine" ADD CONSTRAINT "pending_medicine_resolvedCanonicalId_fkey" FOREIGN KEY ("resolvedCanonicalId") REFERENCES "medicine_master"("canonical_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "medicine_version" ADD CONSTRAINT "medicine_version_canonical_id_fkey" FOREIGN KEY ("canonical_id") REFERENCES "medicine_master"("canonical_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "id_mapping" ADD CONSTRAINT "id_mapping_canonicalId_fkey" FOREIGN KEY ("canonicalId") REFERENCES "medicine_master"("canonical_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_issuedToId_fkey" FOREIGN KEY ("issuedToId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "SaleRefund"("id") ON DELETE SET NULL ON UPDATE CASCADE;