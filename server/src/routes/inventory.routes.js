
const express = require('express');
const pool = require('../config/db');

const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');

const supplierShipmentService = require('../services/supplier-shipment.service');
const { receiveShipmentSchema } = require('../validators/shipment-receipt.validator');

const router = express.Router();

// Protect all inventory endpoints.
// Only authenticated admins can access inventory routes.
router.use(authMiddleware, authorizeRoles(1));


// GET /api/inventory
// Get inventory for all active products,
// including products without an inventory record.
router.get('/', async (req, res) => {
    try {
        const result = await pool.query(
            `
            SELECT
                i.id,
                p.id AS product_id,
                p.name AS product_name,
                p.sku,
                i.target_stock,
                i.on_hand,
                i.reserved,
                CASE
                    WHEN i.id IS NOT NULL
                    THEN i.on_hand - i.reserved
                    ELSE NULL
                END AS available_stock,
                i.updated_at
            FROM products p
            LEFT JOIN inventory i
                ON i.product_id = p.id
            WHERE p.is_active = TRUE
            ORDER BY
                i.updated_at DESC NULLS LAST,
                p.id ASC
            `
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            inventory: result.rows,
        });
    } catch (error) {
        console.error('Get inventory error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve inventory',
        });
    }
});


// POST /api/inventory
// Create inventory record for a product.
// Initial stock is also used as target stock.
router.post('/', async (req, res) => {
    const { product_id, initial_stock, note } = req.body;

    if (
        !Number.isSafeInteger(product_id) ||
        product_id < 1
    ) {
        return res.status(400).json({
            success: false,
            message: 'Product ID must be a positive integer',
        });
    }

    // Zero initial stock is allowed.
    if (
        !Number.isSafeInteger(initial_stock) ||
        initial_stock < 1 ||
        initial_stock > 2147483647
    ) {
        return res.status(400).json({
            success: false,
            message: 'Initial stock must be a non-negative integer',
        });
    }

    if (
        note !== undefined &&
        (typeof note !== 'string' || note.length > 1000)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Note must be a string with a maximum of 1000 characters',
        });
    }

    let client;
    let transactionStarted = false;

    try {
        client = await pool.connect();

        await client.query('BEGIN');
        transactionStarted = true;

        const productResult = await client.query(
            `
            SELECT id, name, sku
            FROM products
            WHERE id = $1
              AND is_active = TRUE
            FOR SHARE
            `,
            [product_id]
        );

        if (productResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: 'Active product not found',
            });
        }

        // Both stock values are initialized from initial_stock.
        const inventoryResult = await client.query(
            `
            INSERT INTO inventory (
                product_id,
                target_stock,
                on_hand,
                reserved
            )
            VALUES ($1, $2, $2, 0)
            RETURNING
                id,
                product_id,
                target_stock,
                on_hand,
                reserved,
                (on_hand - reserved) AS available_stock,
                updated_at
            `,
            [product_id, initial_stock]
        );

        let movement = null;

        // The movement table requires quantity > 0.
        // Therefore, zero initial stock is not recorded as a movement.
        if (initial_stock > 0) {
            const movementResult = await client.query(
                `
                INSERT INTO inventory_movements (
                    product_id,
                    movement_type,
                    quantity,
                    reference_type,
                    note
                )
                VALUES ($1, 'initial_stock', $2, 'manual', $3)
                RETURNING *
                `,
                [
                    product_id,
                    initial_stock,
                    note || 'Initial inventory created',
                ]
            );

            movement = movementResult.rows[0];
        }

        await client.query('COMMIT');
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: 'Inventory created successfully',
            product: productResult.rows[0],
            inventory: inventoryResult.rows[0],
            movement,
        });

    } catch (error) {
        if (client && transactionStarted) {
            await client.query('ROLLBACK');
        }

        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'Inventory record already exists for this product',
            });
        }

        console.error('Create inventory error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to create inventory',
        });

    } finally {
        if (client) {
            client.release();
        }
    }
});


// POST /api/inventory/:productId/restock
// Increase physical inventory.
router.post('/:productId/restock', async (req, res) => {
    const { productId } = req.params;
    const { quantity, note } = req.body;

    if (!/^[1-9]\d*$/.test(productId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid product ID',
        });
    }

    if (
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        quantity > 2147483647
    ) {
        return res.status(400).json({
            success: false,
            message: 'Quantity must be a positive integer',
        });
    }

    if (
        note !== undefined &&
        (typeof note !== 'string' || note.length > 1000)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Note must be a string with at most 1000 characters',
        });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        const inventoryResult = await client.query(
            `
            SELECT *
            FROM inventory
            WHERE product_id = $1
            FOR UPDATE
            `,
            [productId]
        );

        if (inventoryResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: 'Inventory record not found',
            });
        }

        const currentInventory = inventoryResult.rows[0];

        if (currentInventory.on_hand + quantity > 2147483647) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: 'Inventory quantity exceeds the maximum allowed value',
            });
        }

        const updateResult = await client.query(
            `
            UPDATE inventory
            SET
                on_hand = on_hand + $1,
                updated_at = NOW()
            WHERE product_id = $2
            RETURNING
                id,
                product_id,
                target_stock,
                on_hand,
                reserved,
                (on_hand - reserved) AS available_stock,
                updated_at
            `,
            [quantity, productId]
        );

        const movementResult = await client.query(
            `
            INSERT INTO inventory_movements (
                product_id,
                movement_type,
                quantity,
                reference_type,
                note
            )
            VALUES ($1, 'restock', $2, 'manual', $3)
            RETURNING *
            `,
            [productId, quantity, note || null]
        );

        await client.query('COMMIT');
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: 'Inventory restocked successfully',
            inventory: updateResult.rows[0],
            movement: movementResult.rows[0],
        });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK');
        }

        console.error('Restock inventory error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to restock inventory',
        });

    } finally {
        client.release();
    }
});


// POST /api/inventory/:productId/damage
// Reduce inventory due to damaged products.
router.post('/:productId/damage', async (req, res) => {
    const { productId } = req.params;
    const { quantity, note } = req.body;

    if (!/^[1-9]\d*$/.test(productId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid product ID',
        });
    }

    if (
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        quantity > 2147483647
    ) {
        return res.status(400).json({
            success: false,
            message: 'Quantity must be a positive integer',
        });
    }

    if (
        note !== undefined &&
        (typeof note !== 'string' || note.length > 1000)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Note must be a string with at most 1000 characters',
        });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        const inventoryResult = await client.query(
            `
            SELECT *
            FROM inventory
            WHERE product_id = $1
            FOR UPDATE
            `,
            [productId]
        );

        if (inventoryResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: 'Inventory record not found',
            });
        }

        const currentInventory = inventoryResult.rows[0];
        const availableStock =
            currentInventory.on_hand - currentInventory.reserved;

        if (quantity > availableStock) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: 'Insufficient available stock',
            });
        }

        const updateResult = await client.query(
            `
            UPDATE inventory
            SET
                on_hand = on_hand - $1,
                updated_at = NOW()
            WHERE product_id = $2
            RETURNING
                id,
                product_id,
                target_stock,
                on_hand,
                reserved,
                (on_hand - reserved) AS available_stock,
                updated_at
            `,
            [quantity, productId]
        );

        const movementResult = await client.query(
            `
            INSERT INTO inventory_movements (
                product_id,
                movement_type,
                quantity,
                reference_type,
                note
            )
            VALUES ($1, 'damage', $2, 'manual', $3)
            RETURNING *
            `,
            [productId, quantity, note || null]
        );

        await client.query('COMMIT');
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: 'Damaged inventory recorded successfully',
            inventory: updateResult.rows[0],
            movement: movementResult.rows[0],
        });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK');
        }

        console.error('Damage inventory error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to record damaged inventory',
        });

    } finally {
        client.release();
    }
});


// POST /api/inventory/:productId/loss
// Reduce inventory due to lost products.
router.post('/:productId/loss', async (req, res) => {
    const { productId } = req.params;
    const { quantity, note } = req.body;

    if (!/^[1-9]\d*$/.test(productId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid product ID',
        });
    }

    if (
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        quantity > 2147483647
    ) {
        return res.status(400).json({
            success: false,
            message: 'Quantity must be a positive integer',
        });
    }

    if (
        note !== undefined &&
        (typeof note !== 'string' || note.length > 1000)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Note must be a string with at most 1000 characters',
        });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        const inventoryResult = await client.query(
            `
            SELECT *
            FROM inventory
            WHERE product_id = $1
            FOR UPDATE
            `,
            [productId]
        );

        if (inventoryResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: 'Inventory record not found',
            });
        }

        const currentInventory = inventoryResult.rows[0];
        const availableStock =
            currentInventory.on_hand - currentInventory.reserved;

        if (quantity > availableStock) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: 'Insufficient available stock',
            });
        }

        const updateResult = await client.query(
            `
            UPDATE inventory
            SET
                on_hand = on_hand - $1,
                updated_at = NOW()
            WHERE product_id = $2
            RETURNING
                id,
                product_id,
                target_stock,
                on_hand,
                reserved,
                (on_hand - reserved) AS available_stock,
                updated_at
            `,
            [quantity, productId]
        );

        const movementResult = await client.query(
            `
            INSERT INTO inventory_movements (
                product_id,
                movement_type,
                quantity,
                reference_type,
                note
            )
            VALUES ($1, 'loss', $2, 'manual', $3)
            RETURNING *
            `,
            [productId, quantity, note || null]
        );

        await client.query('COMMIT');
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: 'Lost inventory recorded successfully',
            inventory: updateResult.rows[0],
            movement: movementResult.rows[0],
        });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK');
        }

        console.error('Loss inventory error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to record lost inventory',
        });

    } finally {
        client.release();
    }
});


// POST /api/inventory/:productId/adjustment
// Set the actual physical stock quantity.
router.post('/:productId/adjustment', async (req, res) => {
    const { productId } = req.params;
    const { new_on_hand, note } = req.body;

    if (!/^[1-9]\d*$/.test(productId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid product ID',
        });
    }

    if (
        !Number.isSafeInteger(new_on_hand) ||
        new_on_hand < 0 ||
        new_on_hand > 2147483647
    ) {
        return res.status(400).json({
            success: false,
            message: 'New on-hand quantity must be a non-negative integer',
        });
    }

    if (
        note !== undefined &&
        (typeof note !== 'string' || note.length > 1000)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Note must be a string with a maximum of 1000 characters',
        });
    }

    let client;
    let transactionStarted = false;

    try {
        client = await pool.connect();

        await client.query('BEGIN');
        transactionStarted = true;

        const inventoryResult = await client.query(
            `
            SELECT *
            FROM inventory
            WHERE product_id = $1
            FOR UPDATE
            `,
            [productId]
        );

        if (inventoryResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: 'Inventory record not found',
            });
        }

        const currentInventory = inventoryResult.rows[0];
        const currentOnHand = currentInventory.on_hand;
        const reserved = currentInventory.reserved;

        if (new_on_hand < reserved) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: 'New stock cannot be lower than reserved stock',
            });
        }

        const difference = Math.abs(new_on_hand - currentOnHand);

        if (difference === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(200).json({
                success: true,
                message: 'Inventory is already at the requested quantity',
                inventory: currentInventory,
                movement: null,
            });
        }

        const updateResult = await client.query(
            `
            UPDATE inventory
            SET
                on_hand = $1,
                updated_at = NOW()
            WHERE product_id = $2
            RETURNING
                id,
                product_id,
                target_stock,
                on_hand,
                reserved,
                (on_hand - reserved) AS available_stock,
                updated_at
            `,
            [new_on_hand, productId]
        );

        const movementNote =
            `Adjusted from ${currentOnHand} to ${new_on_hand}.` +
            (note ? ` ${note}` : '');

        const movementResult = await client.query(
            `
            INSERT INTO inventory_movements (
                product_id,
                movement_type,
                quantity,
                reference_type,
                note
            )
            VALUES ($1, 'adjustment', $2, 'manual', $3)
            RETURNING *
            `,
            [productId, difference, movementNote]
        );

        await client.query('COMMIT');
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: 'Inventory adjusted successfully',
            inventory: updateResult.rows[0],
            movement: movementResult.rows[0],
        });

    } catch (error) {
        if (client && transactionStarted) {
            await client.query('ROLLBACK');
        }

        console.error('Inventory adjustment error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to adjust inventory',
        });

    } finally {
        if (client) {
            client.release();
        }
    }
});


// GET /api/inventory/:productId/movements
// Get paginated inventory movement history with optional filtering.
router.get('/:productId/movements', async (req, res) => {
    const { productId } = req.params;
    const { movement_type } = req.query;

    if (!/^[1-9]\d*$/.test(productId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid product ID',
        });
    }

    const page = Math.max(
        1,
        Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Number.parseInt(req.query.limit, 10) || 10;

    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        return res.status(400).json({
            success: false,
            message: 'Limit must be between 1 and 100',
        });
    }

    if (!Number.isSafeInteger(page) || page > 2147483647) {
        return res.status(400).json({
            success: false,
            message: 'Invalid page number',
        });
    }

    const allowedMovementTypes = [
        'initial_stock',
        'reservation',
        'reservation_release',
        'sale',
        'restock',
        'supplier_receipt',
        'adjustment',
        'damage',
        'loss',
    ];

    if (
        movement_type !== undefined &&
        !allowedMovementTypes.includes(movement_type)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid movement type',
            allowedMovementTypes,
        });
    }

    try {
        const inventoryResult = await pool.query(
            `
            SELECT
                i.product_id,
                p.name AS product_name,
                p.sku
            FROM inventory i
            JOIN products p ON p.id = i.product_id
            WHERE i.product_id = $1
            `,
            [productId]
        );

        if (inventoryResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Inventory record not found',
            });
        }

        const queryParams = [productId];
        let filterCondition = '';

        if (movement_type) {
            queryParams.push(movement_type);
            filterCondition = 'AND movement_type = $2';
        }

        const countResult = await pool.query(
            `
            SELECT COUNT(*) AS total
            FROM inventory_movements
            WHERE product_id = $1
            ${filterCondition}
            `,
            queryParams
        );

        const totalMovements = Number(countResult.rows[0].total);
        const totalPages = Math.ceil(totalMovements / limit);
        const offset = (page - 1) * limit;

        const dataParams = [...queryParams, limit, offset];

        const movementsResult = await pool.query(
            `
            SELECT
                id,
                product_id,
                movement_type,
                quantity,
                reference_type,
                reference_id,
                note,
                created_at
            FROM inventory_movements
            WHERE product_id = $1
            ${filterCondition}
            ORDER BY created_at DESC, id DESC
            LIMIT $${dataParams.length - 1}
            OFFSET $${dataParams.length}
            `,
            dataParams
        );

        return res.status(200).json({
            success: true,
            product: inventoryResult.rows[0],
            pagination: {
                currentPage: page,
                perPage: limit,
                totalMovements,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1,
            },
            count: movementsResult.rows.length,
            movements: movementsResult.rows,
        });

    } catch (error) {
        console.error('Get inventory movements error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve inventory movements',
        });
    }
});



// POST /api/inventory/shipments/:shipmentId/receive
// Admin confirms the actual receipt of shipment items.
router.post('/shipments/:shipmentId/receive', async (req, res) => {
    const { shipmentId } = req.params;

    if (!/^[1-9]\d*$/.test(shipmentId) ||
        !Number.isSafeInteger(Number(shipmentId))) {
        return res.status(400).json({
            success: false,
            message: 'Invalid shipment ID',
        });
    }

    const validation = receiveShipmentSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: 'Invalid receipt data',
            errors: validation.error.flatten().fieldErrors,
        });
    }

    try {
        const shipment = await supplierShipmentService.receiveShipment(
            Number(shipmentId),
            req.session.user.id,
            validation.data.items
        );

        return res.status(200).json({
            success: true,
            message: 'Shipment receipt recorded successfully',
            shipment,
        });

    } catch (error) {
        const statusCodes = {
            SHIPMENT_NOT_FOUND: 404,
            SHIPMENT_ITEM_NOT_FOUND: 404,
            SHIPMENT_NOT_RECEIVABLE: 409,
            SHIPMENT_HAS_NO_ITEMS: 409,
            RECEIVED_QUANTITY_EXCEEDS_REMAINING: 409,
            SHIPMENT_RECEIPT_LEDGER_MISMATCH: 409,
            INVENTORY_RECORD_NOT_FOUND: 409,
            INVENTORY_LIMIT_EXCEEDED: 409,
            INVENTORY_UPDATE_FAILED: 409,
            SHIPMENT_ITEM_RECEIPT_UPDATE_FAILED: 409,
            DUPLICATE_SHIPMENT_ITEM: 400,
            NO_RECEIPT_ITEMS: 400,
        };

        const statusCode = statusCodes[error.message];

        if (statusCode) {
            return res.status(statusCode).json({
                success: false,
                message: error.message,
            });
        }

        console.error('Receive shipment error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to receive shipment',
        });
    }
});


// GET /api/inventory/shipments/receivable
// Get shipments waiting for admin receipt.
router.get('/shipments/receivable', async (req, res) => {
    try {
        const shipments =
            await supplierShipmentService.getReceivableShipments();

        return res.status(200).json({
            success: true,
            count: shipments.length,
            data: shipments,
        });
    } catch (error) {
        console.error('Get receivable shipments error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve receivable shipments',
        });
    }
});

module.exports = router;
