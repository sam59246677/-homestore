
require('dotenv').config({
    path: require('path').resolve(__dirname, '../../.env'),
});

const os = require('os');
const pool = require('../config/db');

const WORKER_ID = `${os.hostname()}-${process.pid}`;
const POLL_INTERVAL = 3000;
const LOCK_DURATION_SECONDS = 120;

let isShuttingDown = false;

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Create supplier purchase orders using historical order snapshots.
 * This function runs inside a database transaction.
 */
async function createSupplierPurchaseOrders(client, payload) {
    const { order_id: orderId, payment_id: paymentId } = payload;

    if (!orderId || !paymentId) {
        throw new Error('Invalid payment event payload.');
    }

    const paymentResult = await client.query(
        `
        SELECT
            o.id AS order_id,
            o.status AS order_status,
            p.id AS payment_id,
            p.status AS payment_status
        FROM orders o
        JOIN payments p ON p.order_id = o.id
        WHERE o.id = $1
          AND p.id = $2
        FOR UPDATE OF o, p
        `,
        [orderId, paymentId]
    );

    if (paymentResult.rowCount !== 1) {
        throw new Error('Order or payment not found.');
    }

    const payment = paymentResult.rows[0];

    if (
        payment.order_status !== 'confirmed' ||
        payment.payment_status !== 'successful'
    ) {
        throw new Error('Order or payment is not successful.');
    }

    const itemsResult = await client.query(
        `
        SELECT
            id AS order_item_id,
            product_id,
            supplier_id,
            supplier_product_id,
            quantity,
            supplier_purchase_price
        FROM order_items
        WHERE order_id = $1
        ORDER BY id
        `,
        [orderId]
    );

    if (itemsResult.rowCount === 0) {
        throw new Error('Order has no items.');
    }

    const supplierGroups = new Map();

    for (const item of itemsResult.rows) {
        if (
            !item.supplier_id ||
            !item.supplier_product_id ||
            !item.product_id ||
            Number(item.quantity) <= 0 ||
            item.supplier_purchase_price === null
        ) {
            throw new Error(
                `Invalid supplier data for order item ${item.order_item_id}.`
            );
        }

        const supplierId = String(item.supplier_id);

        if (!supplierGroups.has(supplierId)) {
            supplierGroups.set(supplierId, []);
        }

        supplierGroups.get(supplierId).push(item);
    }

    for (const [supplierId, items] of supplierGroups) {
        const totalResult = await client.query(
            `
            SELECT
                SUM(quantity * supplier_purchase_price)::numeric(18, 2)
                    AS total_amount
            FROM order_items
            WHERE order_id = $1
              AND supplier_id = $2
            `,
            [orderId, supplierId]
        );

        const totalAmount = totalResult.rows[0].total_amount;
        const purchaseOrderNumber = `HSP-${orderId}-${supplierId}`;

        let poResult = await client.query(
            `
            INSERT INTO supplier_purchase_orders (
                order_id,
                supplier_id,
                purchase_order_number,
                status,
                total_amount,
                currency,
                placed_at
            )
            VALUES ($1, $2, $3, 'held', $4, 'TOMAN', NOW())
            ON CONFLICT (order_id, supplier_id) DO NOTHING
            RETURNING id
            `,
            [
                orderId,
                supplierId,
                purchaseOrderNumber,
                totalAmount,
            ]
        );

        let purchaseOrderId;

        if (poResult.rowCount === 1) {
            purchaseOrderId = poResult.rows[0].id;
        } else {
            poResult = await client.query(
                `
                SELECT id, status
                FROM supplier_purchase_orders
                WHERE order_id = $1
                  AND supplier_id = $2
                FOR UPDATE
                `,
                [orderId, supplierId]
            );

            if (poResult.rowCount !== 1) {
                throw new Error(
                    `Could not retrieve purchase order for supplier ${supplierId}.`
                );
            }

            purchaseOrderId = poResult.rows[0].id;

            if (poResult.rows[0].status === 'cancelled') {
                throw new Error(
                    `Purchase order ${purchaseOrderId} is cancelled.`
                );
            }
        }

        for (const item of items) {
            await client.query(
                `
                INSERT INTO supplier_purchase_order_items (
                    purchase_order_id,
                    order_item_id,
                    supplier_product_id,
                    quantity,
                    unit_purchase_price,
                    line_total,
                    currency,
                    supplier_id,
                    product_id
                )
                VALUES (
                    $1,
                    $2,
                    $3,
                    $4,
                    $5,
                    ($4::integer * $5::numeric),
                    'TOMAN',
                    $6,
                    $7
                )
                ON CONFLICT (order_item_id) DO NOTHING
                `,
                [
                    purchaseOrderId,
                    item.order_item_id,
                    item.supplier_product_id,
                    item.quantity,
                    item.supplier_purchase_price,
                    supplierId,
                    item.product_id,
                ]
            );

            const checkResult = await client.query(
                `
                SELECT purchase_order_id
                FROM supplier_purchase_order_items
                WHERE order_item_id = $1
                `,
                [item.order_item_id]
            );

            if (
                checkResult.rowCount !== 1 ||
                String(checkResult.rows[0].purchase_order_id) !==
                String(purchaseOrderId)
            ) {
                throw new Error(
                    `Purchase order item conflict: ${item.order_item_id}`
                );
            }
        }

        const countResult = await client.query(
            `
            SELECT COUNT(*)::integer AS item_count
            FROM supplier_purchase_order_items
            WHERE purchase_order_id = $1
            `,
            [purchaseOrderId]
        );

        if (countResult.rows[0].item_count !== items.length) {
            throw new Error(
                `Purchase order item count mismatch: ${purchaseOrderId}`
            );
        }

        console.log(
            `Supplier purchase order ready: ${purchaseOrderNumber}`
        );
    }
}



/**
 * Release one expired pending reservation.
 * All changes are atomic and safe against concurrent payment requests.
 */
async function expireOneReservation() {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // Lock one expired pending order and its payment.
        const result = await client.query(
            `
            SELECT
                o.id AS order_id,
                p.id AS payment_id,
                o.order_number
            FROM orders o
            JOIN payments p ON p.order_id = o.id
            WHERE o.status = 'pending'
              AND p.status = 'pending'
              AND o.created_at + INTERVAL '15 minutes' <= NOW()
            ORDER BY o.created_at, o.id
            LIMIT 1
            FOR UPDATE OF o, p SKIP LOCKED
            `
        );

        if (result.rowCount === 0) {
            await client.query('COMMIT');
            return false;
        }

        const order = result.rows[0];

        // Aggregate quantities by product.
        const itemsResult = await client.query(
            `
            SELECT
                product_id,
                SUM(quantity)::integer AS quantity
            FROM order_items
            WHERE order_id = $1
            GROUP BY product_id
            ORDER BY product_id
            `,
            [order.order_id]
        );

        if (itemsResult.rowCount === 0) {
            throw new Error(
                `Expired order ${order.order_id} has no items.`
            );
        }

        const productIds = itemsResult.rows.map(
            (item) => item.product_id
        );

        // Lock inventory rows in a consistent order.
        const inventoryResult = await client.query(
            `
            SELECT product_id, reserved
            FROM inventory
            WHERE product_id = ANY($1::bigint[])
            ORDER BY product_id
            FOR UPDATE
            `,
            [productIds]
        );

        if (inventoryResult.rowCount !== itemsResult.rowCount) {
            throw new Error(
                `Inventory rows missing for order ${order.order_id}.`
            );
        }

        const inventoryByProduct = new Map(
            inventoryResult.rows.map((row) => [
                String(row.product_id),
                Number(row.reserved),
            ])
        );

        // Validate every reservation before changing anything.
        for (const item of itemsResult.rows) {
            const reserved = inventoryByProduct.get(
                String(item.product_id)
            );

            if (
                reserved === undefined ||
                reserved < Number(item.quantity)
            ) {
                throw new Error(
                    `Insufficient reserved stock for product ${item.product_id}, order ${order.order_id}.`
                );
            }
        }

        // Cancel the payment and order.
        const paymentUpdate = await client.query(
            `
            UPDATE payments
            SET status = 'failed',
                updated_at = NOW()
            WHERE id = $1
              AND status = 'pending'
            RETURNING id
            `,
            [order.payment_id]
        );

        const orderUpdate = await client.query(
            `
            UPDATE orders
            SET status = 'cancelled',
                updated_at = NOW()
            WHERE id = $1
              AND status = 'pending'
            RETURNING id
            `,
            [order.order_id]
        );

        if (
            paymentUpdate.rowCount !== 1 ||
            orderUpdate.rowCount !== 1
        ) {
            throw new Error(
                `Could not cancel expired order ${order.order_id}.`
            );
        }

        // Release reserved stock and record the movement.
        for (const item of itemsResult.rows) {
            await client.query(
                `
                UPDATE inventory
                SET reserved = reserved - $1,
                    updated_at = NOW()
                WHERE product_id = $2
                  AND reserved >= $1
                `,
                [item.quantity, item.product_id]
            );

            await client.query(
                `
                INSERT INTO inventory_movements (
                    product_id,
                    movement_type,
                    quantity,
                    reference_type,
                    reference_id,
                    note
                )
                VALUES (
                    $1,
                    'reservation_release',
                    $2,
                    'order',
                    $3,
                    $4
                )
                `,
                [
                    item.product_id,
                    item.quantity,
                    order.order_id,
                    `Expired reservation released for order ${order.order_number}.`,
                ]
            );
        }

        await client.query('COMMIT');

        console.log(
            `Expired reservation released: ${order.order_number}`
        );

        return true;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}


/**
 * Claim one available event.
 */
async function claimOneEvent() {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        await client.query(
            `
            UPDATE outbox_events
            SET
                status = 'dead',
                locked_by = NULL,
                locked_until = NULL,
                last_error = COALESCE(
                    last_error,
                    'Maximum attempts reached.'
                )
            WHERE attempts >= max_attempts
              AND (
                    status = 'pending'
                    OR (
                        status = 'processing'
                        AND locked_until <= NOW()
                    )
              )
            `
        );

        const result = await client.query(
            `
            SELECT
                id,
                event_key,
                event_type,
                payload,
                attempts,
                max_attempts
            FROM outbox_events
            WHERE attempts < max_attempts
              AND (
                    (status = 'pending' AND available_at <= NOW())
                    OR
                    (status = 'processing' AND locked_until <= NOW())
              )
            ORDER BY id
            LIMIT 1
            FOR UPDATE SKIP LOCKED
            `
        );

        if (result.rowCount === 0) {
            await client.query('COMMIT');
            return null;
        }

        const event = result.rows[0];

        await client.query(
            `
            UPDATE outbox_events
            SET
                status = 'processing',
                attempts = attempts + 1,
                locked_by = $2,
                locked_until = NOW() + ($3 * INTERVAL '1 second')
            WHERE id = $1
            `,
            [event.id, WORKER_ID, LOCK_DURATION_SECONDS]
        );

        await client.query('COMMIT');

        return event;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Process a claimed event in its own transaction.
 */
async function processClaimedEvent(event) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const lockResult = await client.query(
            `
            SELECT id
            FROM outbox_events
            WHERE id = $1
              AND status = 'processing'
              AND locked_by = $2
            FOR UPDATE
            `,
            [event.id, WORKER_ID]
        );

        if (lockResult.rowCount !== 1) {
            await client.query('ROLLBACK');
            return false;
        }

        if (event.event_type === 'order.payment_succeeded') {
            await createSupplierPurchaseOrders(client, event.payload);
        } else {
            throw new Error(
                `Unsupported event type: ${event.event_type}`
            );
        }

        const updateResult = await client.query(
            `
            UPDATE outbox_events
            SET
                status = 'processed',
                processed_at = NOW(),
                locked_by = NULL,
                locked_until = NULL,
                last_error = NULL
            WHERE id = $1
              AND status = 'processing'
              AND locked_by = $2
            `,
            [event.id, WORKER_ID]
        );

        if (updateResult.rowCount !== 1) {
            throw new Error('Could not complete the claimed event.');
        }

        await client.query('COMMIT');

        console.log(`Outbox event processed: ${event.event_key}`);

        return true;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Record a processing failure.
 */
async function recordFailure(event, error) {
    const result = await pool.query(
        `
        UPDATE outbox_events
        SET
            status = CASE
                WHEN attempts >= max_attempts THEN 'dead'
                ELSE 'pending'
            END,
            available_at = NOW() +
                (
                    LEAST(
                        300,
                        5 * POWER(2, LEAST(attempts - 1, 6))
                    )::integer * INTERVAL '1 second'
                ),
            locked_by = NULL,
            locked_until = NULL,
            last_error = LEFT($3::text, 4000)
        WHERE id = $1
          AND status = 'processing'
          AND locked_by = $2
        RETURNING status, attempts
        `,
        [event.id, WORKER_ID, error.message]
    );

    if (result.rowCount === 1) {
        console.error(
            `Outbox event failed: ${event.event_key}`,
            error.message,
            result.rows[0]
        );
    } else {
        console.error(
            `Could not record failure for event: ${event.event_key}`
        );
    }
}

/**
 * Process one event.
 */
async function processOneEvent() {
    const event = await claimOneEvent();

    if (!event) {
        return false;
    }

    try {
        await processClaimedEvent(event);
    } catch (error) {
        try {
            await recordFailure(event, error);
        } catch (recordError) {
            console.error(
                'Could not save event failure:',
                recordError.message
            );
        }
    }

    return true;
}

/**
 * Main worker loop.
 */
async function startWorker() {
    console.log(`HomeStore Outbox Worker started: ${WORKER_ID}`);

    while (!isShuttingDown) {
        try {
            const expiredReservation = await expireOneReservation();

            const foundEvent = expiredReservation
                ? true
                : await processOneEvent();

            if (!foundEvent && !isShuttingDown) {
                await sleep(POLL_INTERVAL);
            }
        } catch (error) {
            console.error('Worker loop error:', error.message);
            await sleep(POLL_INTERVAL);
        }
    }

    await pool.end();
    console.log('Outbox Worker stopped.');
}

function shutdown() {
    if (isShuttingDown) return;

    console.log('Worker shutdown requested...');
    isShuttingDown = true;
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startWorker().catch(async (error) => {
    console.error('Worker startup failed:', error);
    await pool.end();
    process.exitCode = 1;
});
