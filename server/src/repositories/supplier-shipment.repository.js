
const pool = require('../config/db');

// Get purchase order items that still have an available quantity.
const findAvailablePurchaseOrderItems = async (supplierId) => {
  const result = await pool.query(
    `SELECT
       po.id AS purchase_order_id,
       po.purchase_order_number,
       po.status AS purchase_order_status,
       po.currency,
       poi.id AS purchase_order_item_id,
       poi.supplier_product_id,
       poi.product_id,
       p.name AS product_name,
       p.sku,
       p.model_number,
       poi.quantity AS purchased_quantity,
       COALESCE(a.allocated_quantity, 0)::integer AS allocated_quantity,
       (
         poi.quantity - COALESCE(a.allocated_quantity, 0)
       )::integer AS remaining_quantity
     FROM supplier_purchase_orders po
     INNER JOIN supplier_purchase_order_items poi
       ON poi.purchase_order_id = po.id
      AND poi.supplier_id = po.supplier_id
     INNER JOIN products p
       ON p.id = poi.product_id
     LEFT JOIN LATERAL (
       SELECT COALESCE(SUM(si.quantity), 0) AS allocated_quantity
       FROM supplier_shipment_items si
       INNER JOIN supplier_shipments s
         ON s.id = si.shipment_id
       WHERE si.purchase_order_item_id = poi.id
         AND si.supplier_id = poi.supplier_id
         AND s.supplier_id = po.supplier_id
         AND s.status <> 'cancelled'
     ) a ON TRUE
     WHERE po.supplier_id = $1
       AND po.status IN ('held', 'partially_shipped')
       AND p.is_active = TRUE
       AND poi.quantity > COALESCE(a.allocated_quantity, 0)
     ORDER BY po.id DESC, poi.id ASC`,
    [supplierId]
  );

  return result.rows;
};

// Create a database transaction for shipment operations.
const createShipmentTransaction = async (callback) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await callback(client);

    await client.query('COMMIT');

    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// Create a pending shipment and reserve purchase order item quantities.
const createShipment = async (
  client,
  supplierId,
  shipmentNumber,
  items,
  trackingNumber,
  shippingNote
) => {
  const itemIds = items.map((item) => item.purchase_order_item_id);

  // Lock related purchase orders.
  await client.query(
    `SELECT po.id
     FROM supplier_purchase_orders po
     WHERE po.supplier_id = $1
       AND po.status IN ('held', 'partially_shipped')
       AND po.id IN (
         SELECT poi.purchase_order_id
         FROM supplier_purchase_order_items poi
         INNER JOIN products p ON p.id = poi.product_id
         WHERE poi.id = ANY($2::bigint[])
           AND poi.supplier_id = $1
           AND p.is_active = TRUE
       )
     ORDER BY po.id
     FOR UPDATE`,
    [supplierId, itemIds]
  );

  // Lock purchase order items.
  const purchaseItemsResult = await client.query(
    `SELECT
       poi.id,
       poi.quantity,
       poi.supplier_product_id,
       po.id AS purchase_order_id,
       po.status AS purchase_order_status
     FROM supplier_purchase_order_items poi
     INNER JOIN supplier_purchase_orders po
       ON po.id = poi.purchase_order_id
      AND po.supplier_id = poi.supplier_id
     INNER JOIN products p ON p.id = poi.product_id
     WHERE poi.id = ANY($2::bigint[])
       AND poi.supplier_id = $1
       AND po.status IN ('held', 'partially_shipped')
       AND p.is_active = TRUE
     ORDER BY poi.id
     FOR UPDATE OF poi`,
    [supplierId, itemIds]
  );

  if (purchaseItemsResult.rows.length !== items.length) {
    throw new Error('PURCHASE_ORDER_ITEM_NOT_AVAILABLE');
  }

  for (const item of items) {
    const purchaseItem = purchaseItemsResult.rows.find(
      (row) => Number(row.id) === item.purchase_order_item_id
    );

    const allocatedResult = await client.query(
      `SELECT COALESCE(SUM(si.quantity), 0)::integer AS allocated_quantity
       FROM supplier_shipment_items si
       INNER JOIN supplier_shipments s ON s.id = si.shipment_id
       WHERE si.purchase_order_item_id = $1
         AND si.supplier_id = $2
         AND s.supplier_id = $2
         AND s.status <> 'cancelled'`,
      [item.purchase_order_item_id, supplierId]
    );

    const allocated = Number(
      allocatedResult.rows[0].allocated_quantity
    );

    const remaining = Number(purchaseItem.quantity) - allocated;

    if (item.quantity > remaining) {
      throw new Error('SHIPMENT_QUANTITY_EXCEEDS_REMAINING');
    }
  }

  const shipmentResult = await client.query(
    `INSERT INTO supplier_shipments (
       supplier_id,
       shipment_number,
       status,
       tracking_number,
       shipping_note
     )
     VALUES ($1, $2, 'pending', $3, $4)
     RETURNING *`,
    [
      supplierId,
      shipmentNumber,
      trackingNumber || null,
      shippingNote || null,
    ]
  );

  const shipment = shipmentResult.rows[0];

  for (const item of items) {
    await client.query(
      `INSERT INTO supplier_shipment_items (
         shipment_id,
         purchase_order_item_id,
         quantity,
         supplier_id
       )
       VALUES ($1, $2, $3, $4)`,
      [
        shipment.id,
        item.purchase_order_item_id,
        item.quantity,
        supplierId,
      ]
    );
  }

  return shipment;
};

// Atomically ship a pending shipment and decrease supplier stock.
const shipShipment = async (client, shipmentId, supplierId) => {
  const shipmentResult = await client.query(
    `SELECT *
     FROM supplier_shipments
     WHERE id = $1 AND supplier_id = $2
     FOR UPDATE`,
    [shipmentId, supplierId]
  );

  if (shipmentResult.rows.length === 0) {
    throw new Error('SHIPMENT_NOT_FOUND');
  }

  const shipment = shipmentResult.rows[0];

  if (shipment.status !== 'pending') {
    throw new Error('SHIPMENT_NOT_PENDING');
  }

  const itemsResult = await client.query(
    `SELECT
       si.id,
       si.quantity,
       poi.supplier_product_id,
       poi.product_id
     FROM supplier_shipment_items si
     INNER JOIN supplier_purchase_order_items poi
       ON poi.id = si.purchase_order_item_id
      AND poi.supplier_id = si.supplier_id
     WHERE si.shipment_id = $1
       AND si.supplier_id = $2
     ORDER BY si.id
     FOR UPDATE OF si`,
    [shipmentId, supplierId]
  );

  if (itemsResult.rows.length === 0) {
    throw new Error('SHIPMENT_HAS_NO_ITEMS');
  }

  await client.query(
    `SELECT po.id
     FROM supplier_purchase_orders po
     WHERE po.supplier_id = $2
       AND po.id IN (
         SELECT DISTINCT poi.purchase_order_id
         FROM supplier_shipment_items si
         INNER JOIN supplier_purchase_order_items poi
           ON poi.id = si.purchase_order_item_id
          AND poi.supplier_id = si.supplier_id
         WHERE si.shipment_id = $1
           AND si.supplier_id = $2
       )
     ORDER BY po.id
     FOR UPDATE`,
    [shipmentId, supplierId]
  );

  // Aggregate quantities by supplier product.
  const requiredByProduct = new Map();

  for (const item of itemsResult.rows) {
    const productId = Number(item.supplier_product_id);

    requiredByProduct.set(
      productId,
      (requiredByProduct.get(productId) || 0) +
      Number(item.quantity)
    );
  }

  const supplierProductIds = [...requiredByProduct.keys()].sort(
    (a, b) => a - b
  );

  const stockResult = await client.query(
    `SELECT id, supplier_stock, is_active
     FROM supplier_products
     WHERE supplier_id = $1
       AND id = ANY($2::bigint[])
     ORDER BY id
     FOR UPDATE`,
    [supplierId, supplierProductIds]
  );

  if (stockResult.rows.length !== supplierProductIds.length) {
    throw new Error('SUPPLIER_PRODUCT_NOT_FOUND');
  }

  for (const product of stockResult.rows) {
    const requiredQuantity = requiredByProduct.get(Number(product.id));

    if (!product.is_active) {
      throw new Error('SUPPLIER_PRODUCT_INACTIVE');
    }

    if (Number(product.supplier_stock) < requiredQuantity) {
      throw new Error('INSUFFICIENT_SUPPLIER_STOCK');
    }
  }

  for (const productId of supplierProductIds) {
    const requiredQuantity = requiredByProduct.get(productId);

    const updateResult = await client.query(
      `UPDATE supplier_products
       SET supplier_stock = supplier_stock - $1,
           updated_at = NOW()
       WHERE id = $2
         AND supplier_id = $3
         AND supplier_stock >= $1
       RETURNING id`,
      [requiredQuantity, productId, supplierId]
    );

    if (updateResult.rowCount !== 1) {
      throw new Error('INSUFFICIENT_SUPPLIER_STOCK');
    }
  }

  // Update shipment status to shipped.
  const updatedShipmentResult = await client.query(
    `UPDATE supplier_shipments
     SET status = 'shipped',
         shipped_at = NOW(),
         updated_at = NOW()
     WHERE id = $1
       AND supplier_id = $2
       AND status = 'pending'
     RETURNING *`,
    [shipmentId, supplierId]
  );

  if (updatedShipmentResult.rows.length === 0) {
    throw new Error('SHIPMENT_NOT_PENDING');
  }

  await client.query(
    `UPDATE supplier_purchase_orders po
     SET status = 'partially_shipped',
         updated_at = NOW()
     WHERE po.id IN (
       SELECT DISTINCT poi.purchase_order_id
       FROM supplier_shipment_items si
       INNER JOIN supplier_purchase_order_items poi
         ON poi.id = si.purchase_order_item_id
        AND poi.supplier_id = si.supplier_id
       WHERE si.shipment_id = $1
         AND si.supplier_id = $2
     )
       AND po.supplier_id = $2
       AND po.status = 'held'`,
    [shipmentId, supplierId]
  );

  return updatedShipmentResult.rows[0];
};

// Receive shipment items and update store inventory atomically.
const receiveShipment = async (
  client,
  shipmentId,
  receivedBy,
  requestedItems
) => {
  // 1. Lock shipment header.
  const shipmentResult = await client.query(
    `SELECT *
     FROM supplier_shipments
     WHERE id = $1
     FOR UPDATE`,
    [shipmentId]
  );

  if (shipmentResult.rows.length === 0) {
    throw new Error('SHIPMENT_NOT_FOUND');
  }

  const shipment = shipmentResult.rows[0];
  const supplierId = Number(shipment.supplier_id);

  if (
    !['shipped', 'in_transit', 'partially_received'].includes(
      shipment.status
    )
  ) {
    throw new Error('SHIPMENT_NOT_RECEIVABLE');
  }

  // 2. Lock shipment items.
  const itemsResult = await client.query(
    `SELECT
       si.id,
       si.quantity,
       si.received_quantity,
       si.purchase_order_item_id,
       poi.purchase_order_id,
       poi.product_id
     FROM supplier_shipment_items si
     INNER JOIN supplier_purchase_order_items poi
       ON poi.id = si.purchase_order_item_id
      AND poi.supplier_id = si.supplier_id
     WHERE si.shipment_id = $1
       AND si.supplier_id = $2
     ORDER BY si.id
     FOR UPDATE OF si`,
    [shipmentId, supplierId]
  );

  const shipmentItems = itemsResult.rows;

  if (shipmentItems.length === 0) {
    throw new Error('SHIPMENT_HAS_NO_ITEMS');
  }

  const itemsById = new Map(
    shipmentItems.map((item) => [String(item.id), item])
  );

  const selectedItems = [];
  const requestedIds = new Set();

  for (const requested of requestedItems) {
    const key = String(requested.shipment_item_id);

    if (requestedIds.has(key)) {
      throw new Error('DUPLICATE_SHIPMENT_ITEM');
    }

    requestedIds.add(key);

    const item = itemsById.get(key);

    if (!item) {
      throw new Error('SHIPMENT_ITEM_NOT_FOUND');
    }

    const remaining =
      Number(item.quantity) - Number(item.received_quantity);

    if (requested.quantity > remaining) {
      throw new Error('RECEIVED_QUANTITY_EXCEEDS_REMAINING');
    }

    selectedItems.push({
      shipmentItem: item,
      quantity: requested.quantity,
    });
  }

  if (selectedItems.length === 0) {
    throw new Error('NO_RECEIPT_ITEMS');
  }

  // 3. Lock related purchase orders.
  const purchaseOrderIds = [
    ...new Set(
      shipmentItems.map((item) => Number(item.purchase_order_id))
    ),
  ].sort((a, b) => a - b);

  await client.query(
    `SELECT id
     FROM supplier_purchase_orders
     WHERE supplier_id = $1
       AND id = ANY($2::bigint[])
     ORDER BY id
     FOR UPDATE`,
    [supplierId, purchaseOrderIds]
  );

  // Lock related purchase order items.
  const purchaseOrderItemIds = [
    ...new Set(
      shipmentItems.map((item) => Number(item.purchase_order_item_id))
    ),
  ].sort((a, b) => a - b);

  await client.query(
    `SELECT id
     FROM supplier_purchase_order_items
     WHERE supplier_id = $1
       AND id = ANY($2::bigint[])
     ORDER BY id
     FOR UPDATE`,
    [supplierId, purchaseOrderItemIds]
  );

  // 4. Aggregate received quantities by product.
  const quantityByProduct = new Map();

  for (const { shipmentItem, quantity } of selectedItems) {
    const productId = Number(shipmentItem.product_id);

    quantityByProduct.set(
      productId,
      (quantityByProduct.get(productId) || 0) + quantity
    );
  }

  const productIds = [...quantityByProduct.keys()].sort(
    (a, b) => a - b
  );

  // 5. Lock inventory rows.
  const inventoryResult = await client.query(
    `SELECT product_id, on_hand
     FROM inventory
     WHERE product_id = ANY($1::bigint[])
     ORDER BY product_id
     FOR UPDATE`,
    [productIds]
  );

  const inventoryByProduct = new Map(
    inventoryResult.rows.map((row) => [
      Number(row.product_id),
      row,
    ])
  );

  if (inventoryByProduct.size !== productIds.length) {
    throw new Error('INVENTORY_RECORD_NOT_FOUND');
  }

  // 6. Validate aggregate inventory limits.
  for (const productId of productIds) {
    const inventory = inventoryByProduct.get(productId);
    const totalQuantity = quantityByProduct.get(productId);

    if (Number(inventory.on_hand) + totalQuantity > 2147483647) {
      throw new Error('INVENTORY_LIMIT_EXCEEDED');
    }
  }

  // 7. Validate receipt ledger consistency.
  for (const { shipmentItem } of selectedItems) {
    const ledgerResult = await client.query(
      `SELECT COALESCE(SUM(quantity), 0)::bigint AS total_received
       FROM supplier_shipment_receipts
       WHERE shipment_item_id = $1`,
      [shipmentItem.id]
    );

    if (
      Number(ledgerResult.rows[0].total_received) !==
      Number(shipmentItem.received_quantity)
    ) {
      throw new Error('SHIPMENT_RECEIPT_LEDGER_MISMATCH');
    }
  }

  // 8. Record receipts and update shipment item quantities.
  for (const { shipmentItem, quantity } of selectedItems) {
    const receiptResult = await client.query(
      `INSERT INTO supplier_shipment_receipts (
         shipment_item_id,
         quantity,
         received_by
       )
       VALUES ($1, $2, $3)
       RETURNING id`,
      [shipmentItem.id, quantity, receivedBy]
    );

    const itemUpdateResult = await client.query(
      `UPDATE supplier_shipment_items
       SET received_quantity = received_quantity + $1,
           updated_at = NOW()
       WHERE id = $2
         AND received_quantity + $1 <= quantity
       RETURNING id`,
      [quantity, shipmentItem.id]
    );

    if (itemUpdateResult.rowCount !== 1) {
      throw new Error('SHIPMENT_ITEM_RECEIPT_UPDATE_FAILED');
    }

    await client.query(
      `INSERT INTO inventory_movements (
         product_id,
         movement_type,
         quantity,
         reference_type,
         reference_id,
         note
       )
       VALUES (
         $1,
         'supplier_receipt',
         $2,
         'supplier_shipment_receipt',
         $3,
         $4
       )`,
      [
        shipmentItem.product_id,
        quantity,
        receiptResult.rows[0].id,
        `Received from shipment ${shipment.shipment_number}.`,
      ]
    );
  }

  // 9. Increase inventory once per product.
  for (const productId of productIds) {
    const updateResult = await client.query(
      `UPDATE inventory
       SET on_hand = on_hand + $1,
           updated_at = NOW()
       WHERE product_id = $2
         AND on_hand <= 2147483647 - $1
       RETURNING product_id`,
      [quantityByProduct.get(productId), productId]
    );

    if (updateResult.rowCount !== 1) {
      throw new Error('INVENTORY_UPDATE_FAILED');
    }
  }

  // 10. Recalculate shipment status.
  const finalItemsResult = await client.query(
    `SELECT quantity, received_quantity
     FROM supplier_shipment_items
     WHERE shipment_id = $1`,
    [shipmentId]
  );

  const allReceived = finalItemsResult.rows.every(
    (item) => Number(item.quantity) === Number(item.received_quantity)
  );

  const anyReceived = finalItemsResult.rows.some(
    (item) => Number(item.received_quantity) > 0
  );

  const newShipmentStatus = allReceived
    ? 'received'
    : anyReceived
      ? 'partially_received'
      : shipment.status;

  const updatedShipmentResult = await client.query(
    `UPDATE supplier_shipments
     SET status = $1::varchar,
         received_at = CASE
           WHEN $1::varchar = 'received' THEN NOW()
           ELSE NULL
         END,
         updated_at = NOW()
     WHERE id = $2
       AND supplier_id = $3
     RETURNING *`,
    [newShipmentStatus, shipmentId, supplierId]
  );

  // 11. Recalculate purchase order statuses.
  for (const purchaseOrderId of purchaseOrderIds) {
    const orderItemsResult = await client.query(
      `SELECT
         poi.quantity,
         COALESCE(SUM(
           CASE
             WHEN s.status IN (
               'shipped',
               'in_transit',
               'partially_received',
               'received'
             )
             THEN si.received_quantity
             ELSE 0
           END
         ), 0)::bigint AS total_received,
         COALESCE(SUM(
           CASE
             WHEN s.status IN (
               'shipped',
               'in_transit',
               'partially_received',
               'received'
             )
             THEN si.quantity
             ELSE 0
           END
         ), 0)::bigint AS total_shipped
       FROM supplier_purchase_order_items poi
       LEFT JOIN supplier_shipment_items si
         ON si.purchase_order_item_id = poi.id
        AND si.supplier_id = poi.supplier_id
       LEFT JOIN supplier_shipments s
         ON s.id = si.shipment_id
        AND s.supplier_id = si.supplier_id
        AND s.status <> 'cancelled'
       WHERE poi.purchase_order_id = $1
         AND poi.supplier_id = $2
       GROUP BY poi.id, poi.quantity`,
      [purchaseOrderId, supplierId]
    );

    const rows = orderItemsResult.rows;

    const everyItemReceived =
      rows.length > 0 &&
      rows.every(
        (row) => Number(row.total_received) >= Number(row.quantity)
      );

    const anyItemShipped = rows.some(
      (row) => Number(row.total_shipped) > 0
    );

    const newStatus = everyItemReceived
      ? 'completed'
      : anyItemShipped
        ? 'partially_shipped'
        : 'held';

    await client.query(
      `UPDATE supplier_purchase_orders
       SET status = $1,
           updated_at = NOW()
       WHERE id = $2
         AND supplier_id = $3`,
      [newStatus, purchaseOrderId, supplierId]
    );
  }

  return updatedShipmentResult.rows[0];
};


// Get all shipments belonging to one supplier.
const findShipmentsBySupplierId = async (supplierId) => {
  const result = await pool.query(
    `SELECT
       s.id,
       s.supplier_id,
       s.shipment_number,
       s.status,
       s.tracking_number,
       s.shipping_note,
       s.shipped_at,
       s.received_at,
       s.created_at,
       s.updated_at,
       COUNT(si.id)::integer AS item_count,
       COALESCE(
         jsonb_agg(
           jsonb_build_object(
             'shipment_item_id', si.id,
             'purchase_order_item_id', poi.id,
             'purchase_order_number', po.purchase_order_number,
             'product_id', poi.product_id,
             'product_name', p.name,
             'sku', p.sku,
             'quantity', si.quantity,
             'received_quantity', si.received_quantity,
             'remaining_quantity',
               si.quantity - si.received_quantity
           )
           ORDER BY si.id
         ) FILTER (WHERE si.id IS NOT NULL),
         '[]'::jsonb
       ) AS items
     FROM supplier_shipments s
     LEFT JOIN supplier_shipment_items si
       ON si.shipment_id = s.id
      AND si.supplier_id = s.supplier_id
     LEFT JOIN supplier_purchase_order_items poi
       ON poi.id = si.purchase_order_item_id
      AND poi.supplier_id = si.supplier_id
     LEFT JOIN supplier_purchase_orders po
       ON po.id = poi.purchase_order_id
      AND po.supplier_id = poi.supplier_id
     LEFT JOIN products p
       ON p.id = poi.product_id
     WHERE s.supplier_id = $1
     GROUP BY s.id
     ORDER BY s.created_at DESC, s.id DESC`,
    [supplierId]
  );

  return result.rows;
};

// Get shipments that the admin can still receive.
const findReceivableShipments = async () => {
  const result = await pool.query(
    `SELECT
       s.id,
       s.supplier_id,
       s.shipment_number,
       s.status,
       s.tracking_number,
       s.shipping_note,
       s.shipped_at,
       s.received_at,
       s.created_at,
       s.updated_at,
       COUNT(si.id)::integer AS item_count,
       COALESCE(
         jsonb_agg(
           jsonb_build_object(
             'shipment_item_id', si.id,
             'purchase_order_item_id', poi.id,
             'purchase_order_number', po.purchase_order_number,
             'product_id', poi.product_id,
             'product_name', p.name,
             'sku', p.sku,
             'quantity', si.quantity,
             'received_quantity', si.received_quantity,
             'remaining_quantity',
               si.quantity - si.received_quantity
           )
           ORDER BY si.id
         ) FILTER (WHERE si.id IS NOT NULL),
         '[]'::jsonb
       ) AS items
     FROM supplier_shipments s
     LEFT JOIN supplier_shipment_items si
       ON si.shipment_id = s.id
      AND si.supplier_id = s.supplier_id
     LEFT JOIN supplier_purchase_order_items poi
       ON poi.id = si.purchase_order_item_id
      AND poi.supplier_id = si.supplier_id
     LEFT JOIN supplier_purchase_orders po
       ON po.id = poi.purchase_order_id
      AND po.supplier_id = poi.supplier_id
     LEFT JOIN products p
       ON p.id = poi.product_id
     WHERE s.status IN (
       'shipped',
       'in_transit',
       'partially_received'
     )
     GROUP BY s.id
     ORDER BY s.shipped_at DESC NULLS LAST, s.id DESC`
  );

  return result.rows;
};




module.exports = {
  findAvailablePurchaseOrderItems,
  createShipmentTransaction,
  createShipment,
  shipShipment,
  receiveShipment,
  findShipmentsBySupplierId,
  findReceivableShipments,
};
