
const crypto = require('crypto');

const supplierService = require('./supplier.service');
const supplierShipmentRepository = require('../repositories/supplier-shipment.repository');

// Get purchase order items available for shipment.
const getAvailablePurchaseOrderItems = async (userId) => {
  const supplier = await supplierService.getSupplierForUser(userId);

  return supplierShipmentRepository.findAvailablePurchaseOrderItems(
    supplier.id
  );
};

// Create a pending shipment.
const createShipment = async (userId, shipmentData) => {
  const supplier = await supplierService.getSupplierForUser(userId);

  const {
    items,
    tracking_number,
    shipping_note,
  } = shipmentData;

  return supplierShipmentRepository.createShipmentTransaction(
    async (client) => {
      const temporaryNumber = `HSS-TEMP-${crypto.randomUUID()}`;

      const shipment = await supplierShipmentRepository.createShipment(
        client,
        supplier.id,
        temporaryNumber,
        items,
        tracking_number,
        shipping_note
      );

      const updatedResult = await client.query(
        `UPDATE supplier_shipments
         SET shipment_number = $1,
             updated_at = NOW()
         WHERE id = $2
           AND supplier_id = $3
         RETURNING *`,
        [
          `HSS-${shipment.id}`,
          shipment.id,
          supplier.id,
        ]
      );

      if (updatedResult.rowCount !== 1) {
        throw new Error('SHIPMENT_NUMBER_GENERATION_FAILED');
      }

      return updatedResult.rows[0];
    }
  );
};

// Ship a pending shipment.
const shipShipment = async (userId, shipmentId) => {
  const supplier = await supplierService.getSupplierForUser(userId);

  return supplierShipmentRepository.createShipmentTransaction(
    async (client) => {
      return supplierShipmentRepository.shipShipment(
        client,
        shipmentId,
        supplier.id
      );
    }
  );
};

// Admin confirms actual receipt of a supplier shipment.
const receiveShipment = async (
  shipmentId,
  receivedBy,
  requestedItems
) => {
  return supplierShipmentRepository.createShipmentTransaction(
    async (client) => {
      return supplierShipmentRepository.receiveShipment(
        client,
        shipmentId,
        receivedBy,
        requestedItems
      );
    }
  );
};


// Get all shipments belonging to the current supplier.
const getSupplierShipments = async (userId) => {
  const supplier = await supplierService.getSupplierForUser(userId);

  return supplierShipmentRepository.findShipmentsBySupplierId( supplier.id );
};

// Get shipments waiting for admin receipt.
const getReceivableShipments = async () => {
  return supplierShipmentRepository.findReceivableShipments();
};




module.exports = {
  getAvailablePurchaseOrderItems,
  createShipment,
  shipShipment,
  receiveShipment,
  getSupplierShipments,
  getReceivableShipments,
};
