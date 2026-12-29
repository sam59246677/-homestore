
const express = require('express');
const crypto = require('crypto');
const pool = require('../config/db');

const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');

const router = express.Router();

// Only authenticated customers can checkout.
router.use(authMiddleware, authorizeRoles(2));

// POST /api/orders/checkout
router.post('/checkout', async (req, res) => {
    const userId = req.session.user.id;
    const addressId = Number(req.body.address_id);
    const customerNote = req.body.customer_note ?? null;

    // Validate address ID.
    if (!Number.isSafeInteger(addressId) || addressId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'A valid address_id is required',
        });
    }

    // Validate optional customer note.
    if (
        customerNote !== null &&
        (typeof customerNote !== 'string' || customerNote.length > 1000)
    ) {
        return res.status(400).json({
            success: false,
            message: 'customer_note must be a string with at most 1000 characters',
        });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        // 1. Lock the customer's active cart.
        const cartResult = await client.query(
            `
            SELECT id, user_id, status
            FROM carts
            WHERE user_id = $1
              AND status = 'active'
            FOR UPDATE
            `,
            [userId]
        );

        if (cartResult.rowCount === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: 'No active cart found',
            });
        }

        const cart = cartResult.rows[0];

        // 2. Verify that the address belongs to this customer.
        const addressResult = await client.query(
            `
            SELECT
                id,
                recipient_name,
                recipient_phone,
                province,
                city,
                postal_code,
                street_address,
                plaque,
                unit
            FROM addresses
            WHERE id = $1
              AND user_id = $2
            FOR SHARE
            `,
            [addressId, userId]
        );

        if (addressResult.rowCount === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: 'Address not found',
            });
        }

        const address = addressResult.rows[0];

        // 3. Lock cart items, inventory and products.
        // Select the lowest active supplier_products.id.
        const itemsResult = await client.query(
            `
            SELECT
                ci.id AS cart_item_id,
                ci.product_id,
                ci.quantity,

                p.name AS product_name,
                p.is_active,
                p.status,

                i.on_hand,
                i.reserved,
                (i.on_hand - i.reserved) AS available_stock,

                selected_supplier.supplier_id,
                selected_supplier.supplier_product_id,
                selected_supplier.purchase_price,
                selected_supplier.margin_percent,
                selected_supplier.currency,

                ROUND(
                    selected_supplier.purchase_price *
                    (1 + selected_supplier.margin_percent / 100.0),
                    2
                ) AS unit_price,

                ROUND(
                    selected_supplier.purchase_price *
                    (1 + selected_supplier.margin_percent / 100.0) *
                    ci.quantity,
                    2
                ) AS line_total

            FROM cart_items ci

            JOIN products p
              ON p.id = ci.product_id

            JOIN inventory i
              ON i.product_id = ci.product_id

            JOIN LATERAL (
                SELECT
                    sp.id AS supplier_product_id,
                    sp.supplier_id,
                    sp.purchase_price,
                    sp.margin_percent,
                    sp.currency

                FROM supplier_products sp

                JOIN suppliers s
                  ON s.id = sp.supplier_id
                 AND s.is_active = TRUE

                WHERE sp.product_id = ci.product_id
                  AND sp.is_active = TRUE
                  AND sp.currency = 'TOMAN'

                ORDER BY sp.id
                LIMIT 1
                FOR SHARE OF sp, s
            ) selected_supplier ON TRUE

            WHERE ci.cart_id = $1

            ORDER BY ci.product_id
            FOR UPDATE OF ci, i, p
            `,
            [cart.id]
        );

        // Count all cart items.
        const cartItemCountResult = await client.query(
            `
            SELECT COUNT(*)::int AS total
            FROM cart_items
            WHERE cart_id = $1
            `,
            [cart.id]
        );

        const expectedItemCount = cartItemCountResult.rows[0].total;
        const items = itemsResult.rows;

        if (expectedItemCount === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: 'Your cart is empty',
            });
        }

        // Detect missing products, inventory or supplier pricing.
        if (items.length !== expectedItemCount) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(409).json({
                success: false,
                message: 'One or more cart products are no longer available',
            });
        }

        // 4. Validate products and available stock.
        for (const item of items) {

            // Check whether the product is active.
            if (!item.is_active || item.status !== 'active') {
                await client.query('ROLLBACK');
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: 'A product in your cart is no longer active',
                    product_id: item.product_id,
                });
            }

            const quantity = Number(item.quantity);
            const availableStock = Number(item.available_stock);

            if (
                !Number.isSafeInteger(quantity) ||
                quantity <= 0 ||
                availableStock < quantity
            ) {
                await client.query('ROLLBACK');
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: 'Insufficient available stock',
                    product_id: item.product_id,
                    available_stock: availableStock,
                    requested_quantity: quantity,
                });
            }

            if (
                !Number.isFinite(Number(item.purchase_price)) ||
                Number(item.purchase_price) <= 0 ||
                !Number.isFinite(Number(item.unit_price)) ||
                Number(item.unit_price) <= 0
            ) {
                await client.query('ROLLBACK');
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: 'A product has invalid supplier pricing',
                    product_id: item.product_id,
                });
            }

            if (item.currency !== 'TOMAN') {
                await client.query('ROLLBACK');
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: 'Product currency is not supported',
                    product_id: item.product_id,
                });
            }
        }

        // Calculate subtotal using PostgreSQL NUMERIC.
        const subtotalResult = await client.query(
            `
            SELECT
                COALESCE(SUM(amount), 0)::numeric AS subtotal
            FROM unnest($1::numeric[]) AS t(amount)
            `,
            [items.map((item) => item.line_total)]
        );

        const subtotal = subtotalResult.rows[0].subtotal;

        if (!subtotal || Number(subtotal) <= 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(409).json({
                success: false,
                message: 'Order total must be greater than zero',
            });
        }

        // MVP shipping policy: no shipping charge yet.
        const discountAmount = '0';
        const shippingCost = '0';
        const totalAmount = subtotal;

        // 5. Generate a unique order number.
        const orderNumber =
            `HS-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        // 6. Create the order and snapshot the shipping address.
        const orderResult = await client.query(
            `
            INSERT INTO orders (
                user_id,
                order_number,
                status,
                subtotal,
                discount_amount,
                shipping_cost,
                total_amount,
                currency,
                customer_note,
                address_id,
                shipping_recipient_name,
                shipping_recipient_phone,
                shipping_province,
                shipping_city,
                shipping_postal_code,
                shipping_street_address,
                shipping_plaque,
                shipping_unit
            )
            VALUES (
                $1, $2, 'pending',
                $3, $4, $5, $6, 'TOMAN',
                $7, $8, $9, $10, $11, $12,
                $13, $14, $15, $16
            )
            RETURNING
                id,
                order_number,
                status,
                total_amount,
                currency,
                created_at
            `,
            [
                userId,
                orderNumber,
                subtotal,
                discountAmount,
                shippingCost,
                totalAmount,
                customerNote,
                address.id,
                address.recipient_name,
                address.recipient_phone,
                address.province,
                address.city,
                address.postal_code,
                address.street_address,
                address.plaque,
                address.unit,
            ]
        );

        const order = orderResult.rows[0];

        // 7. Create order items with supplier and price snapshots.
        for (const item of items) {
            await client.query(
                `
                INSERT INTO order_items (
                    order_id,
                    product_id,
                    quantity,
                    unit_price,
                    supplier_purchase_price,
                    margin_percent,
                    line_total,
                    supplier_id,
                    supplier_product_id
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                `,
                [
                    order.id,
                    item.product_id,
                    item.quantity,
                    item.unit_price,
                    item.purchase_price,
                    item.margin_percent,
                    item.line_total,
                    item.supplier_id,
                    item.supplier_product_id,
                ]
            );
        }


        // 8. Reserve stock and record each reservation.
        for (const item of items) {
            const reserveResult = await client.query(
                `
        UPDATE inventory
        SET
            reserved = reserved + $1,
            updated_at = NOW()
        WHERE product_id = $2
          AND on_hand - reserved >= $1
        RETURNING product_id
        `,
                [item.quantity, item.product_id]
            );

            if (reserveResult.rowCount !== 1) {
                await client.query('ROLLBACK');
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: 'Stock changed during checkout. Please try again.',
                    product_id: item.product_id,
                });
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
        VALUES ($1, 'reservation', $2, 'order', $3, $4)
        `,
                [
                    item.product_id,
                    item.quantity,
                    order.id,
                    `Stock reserved for pending order ${order.order_number}.`,
                ]
            );
        }


        // 9. Create a pending mock payment.
        const paymentResult = await client.query(
            `
            INSERT INTO payments (
                order_id,
                amount,
                currency,
                status,
                payment_method
            )
            VALUES ($1, $2, 'TOMAN', 'pending', 'mock')
            RETURNING
                id,
                order_id,
                amount,
                currency,
                status,
                payment_method,
                created_at
            `,
            [order.id, totalAmount]
        );

        const payment = paymentResult.rows[0];

        // 10. Convert the cart to prevent duplicate checkout.
        await client.query(
            `
            UPDATE carts
            SET status = 'converted',
                updated_at = NOW()
            WHERE id = $1
              AND user_id = $2
              AND status = 'active'
            `,
            [cart.id, userId]
        );

        // Commit transaction.
        await client.query('COMMIT');
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: 'Order created successfully. Payment is pending.',
            order,
            payment,
            summary: {
                item_count: items.length,
                subtotal,
                discount_amount: discountAmount,
                shipping_cost: shippingCost,
                total_amount: totalAmount,
                currency: 'TOMAN',
            },
        });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK');
        }

        console.error('Checkout error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to create order',
        });

    } finally {
        client.release();
    }
});

module.exports = router;
