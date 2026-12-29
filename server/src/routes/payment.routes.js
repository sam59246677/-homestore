
const express = require('express');
const pool = require('../config/db');

const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');

const router = express.Router();

// Only authenticated customers can access their own payments.
router.use(authMiddleware, authorizeRoles(2));


// GET /api/payments/:paymentId
// Get payment details for the authenticated customer.
router.get('/:paymentId', async (req, res) => {
    const { paymentId } = req.params;

    if (!/^\d+$/.test(paymentId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid payment ID.',
        });
    }

    try {
        const result = await pool.query(
            `
            SELECT
                p.id,
                p.order_id,
                p.amount,
                p.currency,
                p.status AS payment_status,
                p.payment_method,
                p.created_at AS payment_created_at,
                p.paid_at,

                o.order_number,
                o.status AS order_status,
                o.created_at AS order_created_at

            FROM payments p
            INNER JOIN orders o ON o.id = p.order_id

            WHERE p.id = $1
              AND o.user_id = $2
            `,
            [paymentId, req.session.user.id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                success: false,
                message: 'Payment not found.',
            });
        }

        const row = result.rows[0];

        return res.status(200).json({
            success: true,
            payment: {
                id: row.id,
                order_id: row.order_id,
                amount: row.amount,
                currency: row.currency,
                status: row.payment_status,
                payment_method: row.payment_method,
                created_at: row.payment_created_at,
                paid_at: row.paid_at,
            },
            order: {
                id: row.order_id,
                order_number: row.order_number,
                status: row.order_status,
                created_at: row.order_created_at,
            },
        });
    } catch (error) {
        console.error('Get payment error:', error);

        return res.status(500).json({
            success: false,
            message: 'An error occurred while retrieving payment details.',
        });
    }
});



// POST /api/payments/:paymentId/mock-result
// Development-only endpoint for simulating a payment result.
router.post('/:paymentId/mock-result', async (req, res) => {
    if (
        process.env.NODE_ENV === 'production' &&
        process.env.ENABLE_MOCK_PAYMENT !== 'true'
    ) {
        return res.status(403).json({
            success: false,
            message: 'Mock payment is disabled in production.',
        });
    }

    const { paymentId } = req.params;
    const { status } = req.body;

    if (!/^\d+$/.test(paymentId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid payment ID.',
        });
    }

    if (!['successful', 'failed'].includes(status)) {
        return res.status(400).json({
            success: false,
            message: 'Status must be successful or failed.',
        });
    }

    let client;

    try {
        client = await pool.connect();

        await client.query('BEGIN');

        // Lock payment and order to prevent concurrent processing.
        const paymentResult = await client.query(
            `
            SELECT
                p.id,
                p.order_id,
                p.amount,
                p.currency,
                p.status AS payment_status,
                o.user_id,
                o.status AS order_status,

                (
                    p.amount = o.total_amount
                    AND p.currency = o.currency
                ) AS amount_matches,

                (
                    o.created_at + INTERVAL '15 minutes' <= NOW()
                ) AS reservation_expired

            FROM payments p
            INNER JOIN orders o ON o.id = p.order_id

            WHERE p.id = $1
              AND o.user_id = $2

            FOR UPDATE OF p, o
            `,
            [paymentId, req.session.user.id]
        );

        if (paymentResult.rowCount === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                success: false,
                message: 'Payment not found.',
            });
        }

        const payment = paymentResult.rows[0];

        // Repeated requests with the same result are idempotent.
        if (payment.payment_status === status) {
            await client.query('COMMIT');

            return res.status(200).json({
                success: true,
                message: 'This payment result was already processed.',
                payment_status: payment.payment_status,
                order_status: payment.order_status,
            });
        }

        // Do not change an already finalized payment.
        if (payment.payment_status !== 'pending') {
            await client.query('ROLLBACK');

            return res.status(409).json({
                success: false,
                message: 'This payment has already reached a final status.',
            });
        }

        if (payment.order_status !== 'pending') {
            await client.query('ROLLBACK');

            return res.status(409).json({
                success: false,
                message: 'This order is not awaiting payment.',
            });
        }

        // Verify payment amount and currency.
        if (payment.amount_matches !== true) {
            await client.query('ROLLBACK');

            return res.status(409).json({
                success: false,
                message: 'Payment amount or currency does not match the order.',
            });
        }

        // Aggregate order items by product.
        // This avoids ambiguous UPDATE ... FROM behavior
        // if an order contains multiple rows for the same product.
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
            [payment.order_id]
        );

        const items = itemsResult.rows;

        if (items.length === 0) {
            await client.query('ROLLBACK');

            return res.status(409).json({
                success: false,
                message: 'This order has no items.',
            });
        }

        const productIds = items.map((item) => item.product_id);

        // Lock all inventory rows in a consistent order.
        const inventoryResult = await client.query(
            `
            SELECT
                id,
                product_id,
                on_hand,
                reserved
            FROM inventory
            WHERE product_id = ANY($1::bigint[])
            ORDER BY product_id
            FOR UPDATE
            `,
            [productIds]
        );

        const inventoryByProduct = new Map(
            inventoryResult.rows.map((row) => [
                String(row.product_id),
                row,
            ])
        );

        // Validate that every order item has a matching reservation.
        for (const item of items) {
            const inventory = inventoryByProduct.get(
                String(item.product_id)
            );

            if (
                !inventory ||
                Number(inventory.reserved) < Number(item.quantity)
            ) {
                throw new Error(
                    `Inventory reservation mismatch for product ${item.product_id}.`
                );
            }

            if (
                status === 'successful' &&
                Number(inventory.on_hand) < Number(item.quantity)
            ) {
                throw new Error(
                    `Insufficient physical stock for product ${item.product_id}.`
                );
            }
        }

        // Expired reservations must be cancelled regardless
        // of the requested mock payment result.
        if (payment.reservation_expired) {
            await client.query(
                `
                UPDATE payments
                SET
                    status = 'failed',
                    payment_method = 'mock',
                    gateway_response = $2::jsonb,
                    updated_at = NOW()
                WHERE id = $1
                `,
                [
                    payment.id,
                    JSON.stringify({
                        provider: 'mock',
                        result: 'expired',
                    }),
                ]
            );

            await client.query(
                `
                UPDATE orders
                SET
                    status = 'cancelled',
                    updated_at = NOW()
                WHERE id = $1
                `,
                [payment.order_id]
            );

            // Release reserved stock without changing physical stock.
            for (const item of items) {
                const result = await client.query(
                    `
                    UPDATE inventory
                    SET
                        reserved = reserved - $2,
                        updated_at = NOW()
                    WHERE product_id = $1
                      AND reserved >= $2
                    `,
                    [item.product_id, item.quantity]
                );

                if (result.rowCount !== 1) {
                    throw new Error(
                        `Failed to release reservation for product ${item.product_id}.`
                    );
                }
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
                        payment.order_id,
                        `Reservation released after payment expiration. Payment ID: ${payment.id}.`,
                    ]
                );
            }

            await client.query('COMMIT');

            return res.status(410).json({
                success: false,
                message: 'Payment reservation has expired.',
                payment_status: 'failed',
                order_status: 'cancelled',
            });
        }

        if (status === 'successful') {
            // 1. Mark payment as successful.
            await client.query(
                `
                UPDATE payments
                SET
                    status = 'successful',
                    payment_method = 'mock',
                    transaction_reference = $2,
                    gateway_response = $3::jsonb,
                    paid_at = NOW(),
                    updated_at = NOW()
                WHERE id = $1
                `,
                [
                    payment.id,
                    `MOCK-PAYMENT-${payment.id}`,
                    JSON.stringify({
                        provider: 'mock',
                        result: 'successful',
                    }),
                ]
            );

            // 2. Confirm the order.
            await client.query(
                `
                UPDATE orders
                SET
                    status = 'confirmed',
                    updated_at = NOW()
                WHERE id = $1
                `,
                [payment.order_id]
            );

            // 3. Consume reserved stock and record each sale.
            for (const item of items) {
                const inventoryUpdate = await client.query(
                    `
        UPDATE inventory
        SET
            on_hand = on_hand - $2,
            reserved = reserved - $2,
            updated_at = NOW()
        WHERE product_id = $1
          AND on_hand >= $2
          AND reserved >= $2
        `,
                    [item.product_id, item.quantity]
                );

                if (inventoryUpdate.rowCount !== 1) {
                    throw new Error(
                        `Failed to consume inventory for product ${item.product_id}.`
                    );
                }

                // Record the physical stock movement.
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
                    VALUES ($1, 'sale', $2, 'order', $3, $4)
                    `,
                    [
                        item.product_id,
                        item.quantity,
                        payment.order_id,
                        `Stock consumed after successful payment ${payment.id}.`,
                    ]
                );
            }

            // 4. Create an idempotent outbox event.
            const eventKey = `order:${payment.order_id}:payment:${payment.id}:successful`;

            await client.query(
                `
                INSERT INTO outbox_events (
                    event_key,
                    event_type,
                    aggregate_type,
                    aggregate_id,
                    payload
                )
                VALUES ($1, $2, $3, $4, $5::jsonb)
                ON CONFLICT (event_key) DO NOTHING
                `,
                [
                    eventKey,
                    'order.payment_succeeded',
                    'order',
                    payment.order_id,
                    JSON.stringify({
                        order_id: payment.order_id,
                        payment_id: payment.id,
                    }),
                ]
            );
        } else {
            // 1. Mark payment as failed.
            await client.query(
                `
                UPDATE payments
                SET
                    status = 'failed',
                    payment_method = 'mock',
                    gateway_response = $2::jsonb,
                    updated_at = NOW()
                WHERE id = $1
                `,
                [
                    payment.id,
                    JSON.stringify({
                        provider: 'mock',
                        result: 'failed',
                    }),
                ]
            );

            // 2. Cancel the pending order.
            await client.query(
                `
                UPDATE orders
                SET
                    status = 'cancelled',
                    updated_at = NOW()
                WHERE id = $1
                `,
                [payment.order_id]
            );

            // 3. Release reserved stock without consuming on_hand.
            for (const item of items) {
                const inventoryUpdate = await client.query(
                    `
        UPDATE inventory
        SET
            reserved = reserved - $2,
            updated_at = NOW()
        WHERE product_id = $1
          AND reserved >= $2
        `,
                    [item.product_id, item.quantity]
                );

                if (inventoryUpdate.rowCount !== 1) {
                    throw new Error(
                        `Failed to release reservation for product ${item.product_id}.`
                    );
                }

                // Record the reservation release.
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
        VALUES ($1, 'reservation_release', $2, 'order', $3, $4)
        `,
                    [
                        item.product_id,
                        item.quantity,
                        payment.order_id,
                        `Reservation released after failed payment. Payment ID: ${payment.id}.`,
                    ]
                );
            }
        }

        await client.query('COMMIT');

        return res.status(200).json({
            success: true,
            message:
                status === 'successful'
                    ? 'Payment completed successfully.'
                    : 'Payment failed and reserved stock was released.',
            payment_id: payment.id,
            payment_status: status,
            order_id: payment.order_id,
            order_status:
                status === 'successful' ? 'confirmed' : 'cancelled',
        });
    } catch (error) {
        if (client) {
            await client.query('ROLLBACK').catch(() => { });
        }

        console.error('Mock payment error:', error);

        return res.status(500).json({
            success: false,
            message: 'An error occurred while processing the payment.',
        });
    } finally {
        if (client) {
            client.release();
        }
    }
});

module.exports = router;
