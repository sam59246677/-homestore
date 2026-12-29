const express = require('express');

const supplierProductService = require('../services/supplier-product.service');

const { updateSupplierProductSchema, } = require('../validators/supplier-product.validator');

const validate = require('../middlewares/validate.middleware');
const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');

const { createSupplierAccountSchema, } = require('../validators/supplier.validator');

const supplierService = require('../services/supplier.service');
const supplierShipmentService = require('../services/supplier-shipment.service');

const { createShipmentSchema } = require('../validators/supplier-shipment.validator');

const router = express.Router();

// Create supplier account - Admin only
router.post(
  '/account',
  authMiddleware,
  authorizeRoles(1),
  validate(createSupplierAccountSchema),
  async (req, res, next) => {
    try {
      const result = await supplierService.createSupplierAccount(req.body);

      return res.status(201).json({
        success: true,
        message: 'Supplier account created successfully',
        data: result,
      });
    } catch (error) {
      if (error.message === 'SUPPLIER_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Supplier not found',
        });
      }

      if (error.message === 'SUPPLIER_INACTIVE') {
        return res.status(400).json({
          success: false,
          message: 'Supplier is inactive',
        });
      }

      if (error.message === 'SUPPLIER_ACCOUNT_ALREADY_EXISTS') {
        return res.status(409).json({
          success: false,
          message: 'Supplier account already exists',
        });
      }

      if (error.message === 'EMAIL_ALREADY_EXISTS') {
        return res.status(409).json({
          success: false,
          message: 'Email already exists',
        });
      }

      return next(error);
    }
  }
);

// Get current supplier account
router.get('/me', authMiddleware, authorizeRoles(4),
  async (req, res, next) => {
    try {
      const supplier = await supplierService.getSupplierForUser(req.session.user.id);

      return res.status(200).json({
        success: true,
        data: supplier,
      });
    } catch (error) {
      if (error.message === 'SUPPLIER_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Supplier not found',
        });
      }

      if (error.message === 'SUPPLIER_INACTIVE') {
        return res.status(403).json({
          success: false,
          message: 'Supplier account is inactive',
        });
      }

      return next(error);
    }
  }
);


// Get supplier products
router.get('/products', authMiddleware, authorizeRoles(4), async (req, res) => {
    try {
      const products =  await supplierProductService.getSupplierProducts( req.session.user.id );

      return res.status(200).json({
        success: true,
        data: products,
      });
    } catch (error) {
      if (
        error.message === 'SUPPLIER_NOT_FOUND' ||
        error.message === 'SUPPLIER_INACTIVE'
      ) {
        return res.status(403).json({
          success: false,
          message: error.message,
        });
      }

      console.error(error);

      return res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
);


// Get all shipments belonging to the current supplier.
router.get('/shipments', authMiddleware, authorizeRoles(4),
  async (req, res, next) => {
    try {
      const shipments =  await supplierShipmentService.getSupplierShipments( req.session.user.id );

      return res.status(200).json({
        success: true,
        count: shipments.length,
        data: shipments,
      });
    } catch (error) {
      if (
        error.message === 'SUPPLIER_NOT_FOUND' ||
        error.message === 'SUPPLIER_INACTIVE'
      ) {
        return res.status(403).json({
          success: false,
          message: error.message,
        });
      }

      return next(error);
    }
  }
);
// Update supplier product
router.put(
  '/products/:id',
  authMiddleware,
  authorizeRoles(4),
  validate(updateSupplierProductSchema),
  async (req, res) => {
    try {
      const supplierProductId = Number(req.params.id);

      if (
        !Number.isInteger(supplierProductId) ||
        supplierProductId <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid supplier product ID',
        });
      }

      const updatedProduct =
        await supplierProductService.updateSupplierProduct(
          req.session.user.id,
          supplierProductId,
          req.body
        );

      return res.status(200).json({
        success: true,
        message: 'Supplier product updated successfully',
        data: updatedProduct,
      });
    } catch (error) {
      if (error.message === 'SUPPLIER_PRODUCT_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Supplier product not found',
        });
      }

      if (
        error.message === 'SUPPLIER_NOT_FOUND' ||
        error.message === 'SUPPLIER_INACTIVE'
      ) {
        return res.status(403).json({
          success: false,
          message: error.message,
        });
      }

      console.error(error);

      return res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
);


// Get purchase order items available for shipment.
router.get(
  '/purchase-orders/available',
  authMiddleware,
  authorizeRoles(4),
  async (req, res, next) => {
    try {
      const items =
        await supplierShipmentService.getAvailablePurchaseOrderItems(
          req.session.user.id
        );

      return res.status(200).json({
        success: true,
        data: items,
      });
    } catch (error) {
      if (
        error.message === 'SUPPLIER_NOT_FOUND' ||
        error.message === 'SUPPLIER_INACTIVE'
      ) {
        return res.status(403).json({
          success: false,
          message: error.message,
        });
      }

      return next(error);
    }
  }
);

// Get all shipments belonging to the current supplier.
router.get(
  '/shipments',
  authMiddleware,
  authorizeRoles(4),
  async (req, res, next) => {
    try {
      const shipments =
        await supplierShipmentService.getSupplierShipments(
          req.session.user.id
        );

      return res.status(200).json({
        success: true,
        count: shipments.length,
        data: shipments,
      });
    } catch (error) {
      if (
        error.message === 'SUPPLIER_NOT_FOUND' ||
        error.message === 'SUPPLIER_INACTIVE'
      ) {
        return res.status(403).json({
          success: false,
          message: error.message,
        });
      }

      return next(error);
    }
  }
);

// Create a pending shipment.
router.post(
  '/shipments',
  authMiddleware,
  authorizeRoles(4),
  validate(createShipmentSchema),
  async (req, res, next) => {
    try {
      const shipment =
        await supplierShipmentService.createShipment(
          req.session.user.id,
          req.body
        );

      return res.status(201).json({
        success: true,
        message: 'Shipment created successfully',
        data: shipment,
      });
    } catch (error) {
      const conflicts = [
        'PURCHASE_ORDER_ITEM_NOT_AVAILABLE',
        'SHIPMENT_QUANTITY_EXCEEDS_REMAINING',
      ];

      if (conflicts.includes(error.message)) {
        return res.status(409).json({
          success: false,
          message: error.message,
        });
      }

      if (
        error.message === 'SUPPLIER_NOT_FOUND' ||
        error.message === 'SUPPLIER_INACTIVE'
      ) {
        return res.status(403).json({
          success: false,
          message: error.message,
        });
      }

      return next(error);
    }
  }
);

// Ship a pending shipment.
router.patch('/shipments/:id/ship', authMiddleware, authorizeRoles(4),
  async (req, res, next) => {
    try {
      const shipmentId = Number(req.params.id);

      if ( !Number.isSafeInteger(shipmentId) || shipmentId <= 0 ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid shipment ID',
        });
      }

      const shipment =
        await supplierShipmentService.shipShipment(
          req.session.user.id,
          shipmentId
        );

      return res.status(200).json({
        success: true,
        message: 'Shipment shipped successfully',
        data: shipment,
      });
    } catch (error) {
      const conflicts = [
        'SHIPMENT_NOT_PENDING',
        'SHIPMENT_HAS_NO_ITEMS',
        'SUPPLIER_PRODUCT_NOT_FOUND',
        'SUPPLIER_PRODUCT_INACTIVE',
        'INSUFFICIENT_SUPPLIER_STOCK',
      ];

      if (conflicts.includes(error.message)) {
        return res.status(409).json({
          success: false,
          message: error.message,
        });
      }

      if (error.message === 'SHIPMENT_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Shipment not found',
        });
      }

      if (
        error.message === 'SUPPLIER_NOT_FOUND' ||
        error.message === 'SUPPLIER_INACTIVE'
      ) {
        return res.status(403).json({
          success: false,
          message: error.message,
        });
      }

      return next(error);
    }
  }
);


module.exports = router;