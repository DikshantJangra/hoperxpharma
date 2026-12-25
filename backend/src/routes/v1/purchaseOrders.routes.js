const express = require('express');
const poController = require('../../controllers/purchaseOrders/purchaseOrderController');
const { authenticate } = require('../../middlewares/auth');
const { requireStoreAccess, requirePharmacist } = require('../../middlewares/rbac');
const validate = require('../../middlewares/validate');
const {
    supplierCreateSchema,
    supplierUpdateSchema,
    poCreateSchema,
    poUpdateSchema,
    poValidateSchema,
    receiptCreateSchema,
    poQuerySchema,
} = require('../../validators/purchaseOrder.validator');
const templateController = require('../../controllers/purchaseOrders/poTemplateController');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

/**
 * Supplier routes
 */
router.get('/suppliers', requireStoreAccess, validate(poQuerySchema, 'query'), poController.getSuppliers);
router.get('/suppliers/:id', requireStoreAccess, poController.getSupplierById);
router.post('/suppliers', requirePharmacist, validate(supplierCreateSchema), poController.createSupplier);
router.put('/suppliers/:id', requirePharmacist, validate(supplierUpdateSchema), poController.updateSupplier);

// Register static template paths before /:id, which would otherwise capture /templates.
router.get('/templates', requireStoreAccess, templateController.getTemplates);
router.get('/templates/:id', requireStoreAccess, templateController.getTemplateById);
router.post('/templates', requireStoreAccess, templateController.createTemplate);
router.put('/templates/:id', requireStoreAccess, templateController.updateTemplate);
router.delete('/templates/:id', requireStoreAccess, templateController.deleteTemplate);
router.post('/templates/:id/load', requireStoreAccess, templateController.loadTemplate);
router.post('/templates/:id/duplicate', requireStoreAccess, templateController.duplicateTemplate);

/**
 * Purchase Order routes (require store access)
 */
router.get('/', requireStoreAccess, validate(poQuerySchema, 'query'), poController.getPurchaseOrders);
router.get('/stats', requireStoreAccess, poController.getPOStats);
router.get('/inventory/suggestions', requireStoreAccess, poController.getInventorySuggestions);
router.post('/validate', requireStoreAccess, validate(poValidateSchema), poController.validatePO);
router.get('/:id/pdf', requireStoreAccess, poController.getPreviewPdf);
router.get('/:id', requireStoreAccess, poController.getPOById);
router.post('/', requireStoreAccess, validate(poCreateSchema), poController.createPO);
router.put('/:id', requireStoreAccess, validate(poUpdateSchema), poController.updatePO);
router.post('/:id/request-approval', requireStoreAccess, poController.requestApproval);
router.put('/:id/approve', requirePharmacist, poController.approvePO);
router.put('/:id/send', requirePharmacist, poController.sendPO);
router.post('/:id/receipts', requireStoreAccess, validate(receiptCreateSchema), poController.createReceipt);
router.post('/:id/cancel', requireStoreAccess, poController.cancelPO);
router.delete('/:id', requirePharmacist, poController.deletePO);

/**
 * Email PO to supplier
 */
router.post('/:id/send-email', requireStoreAccess, poController.sendPOEmail);


/**
 * Efficient PO Composer routes
 */
router.post('/calc', requireStoreAccess, poController.calculatePO);
router.post('/bulk-add', requireStoreAccess, poController.bulkAddItems);
router.put('/:id/autosave', requireStoreAccess, poController.autosavePO);

module.exports = router;
