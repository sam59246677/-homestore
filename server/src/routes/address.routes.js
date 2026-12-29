
const express = require('express');
const pool = require('../config/db');

const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');
const validate = require('../middlewares/validate.middleware');

const { addressSchema, updateAddressSchema,} = require('../validators/address.validator');

const router = express.Router();

router.use(authMiddleware, authorizeRoles(2));

// GET /api/addresses
router.get('/', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
               id, title,recipient_name,recipient_phone,province, city,
               postal_code,street_address, plaque, unit,is_default,created_at, updated_at
            FROM addresses
            WHERE user_id = $1
            ORDER BY is_default DESC, created_at DESC`,
            [req.session.user.id]
        );

        return res.status(200).json({
            success: true,
            addresses: result.rows,
        });
    } catch (error) {
        console.error('Get addresses error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve addresses',
        });
    }
});

// POST /api/addresses
router.post('/', validate(addressSchema), async (req, res) => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const userId = req.session.user.id;

        // Serialize address operations for this user.
        const userResult = await client.query(
            'SELECT id FROM users WHERE id = $1 FOR UPDATE',
            [userId]
        );

        if (userResult.rowCount === 0) {
            await client.query('ROLLBACK');

            return res.status(401).json({
                success: false,
                message: 'User not found',
            });
        }

        const {
            title,
            recipient_name,
            recipient_phone,
            province,
            city,
            postal_code,
            street_address,
            plaque,
            unit,
            is_default,
        } = req.body;

        const countResult = await client.query(
            'SELECT COUNT(*)::int AS total FROM addresses WHERE user_id = $1',
            [userId]
        );

        const shouldBeDefault =
            is_default === true || countResult.rows[0].total === 0;

        if (shouldBeDefault) {
            await client.query(
                'UPDATE addresses SET is_default = FALSE WHERE user_id = $1',
                [userId]
            );
        }

        const result = await client.query(
            `INSERT INTO addresses (
         user_id,
         title,
         recipient_name,
         recipient_phone,
         province,
         city,
         postal_code,
         street_address,
         plaque,
         unit,
         is_default
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
            [
                userId,
                title ?? null,
                recipient_name,
                recipient_phone,
                province,
                city,
                postal_code ?? null,
                street_address,
                plaque ?? null,
                unit ?? null,
                shouldBeDefault,
            ]
        );

        await client.query('COMMIT');

        return res.status(201).json({
            success: true,
            message: 'Address created successfully',
            address: result.rows[0],
        });
    } catch (error) {
        await client.query('ROLLBACK');

        console.error('Create address error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to create address',
        });
    } finally {
        client.release();
    }
});

// PATCH /api/addresses/:id
router.patch(
    '/:id',
    validate(updateAddressSchema),
    async (req, res) => {
        const addressId = Number(req.params.id);

        if (!Number.isSafeInteger(addressId) || addressId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid address ID',
            });
        }

        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            const userId = req.session.user.id;

            // Lock the user row to serialize address changes.
            await client.query(
                'SELECT id FROM users WHERE id = $1 FOR UPDATE',
                [userId]
            );

            const addressResult = await client.query(
                `SELECT id
         FROM addresses
         WHERE id = $1 AND user_id = $2`,
                [addressId, userId]
            );

            if (addressResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    success: false,
                    message: 'Address not found',
                });
            }

            const fields = Object.keys(req.body);

            if (fields.length === 0) {
                await client.query('ROLLBACK');

                return res.status(400).json({
                    success: false,
                    message: 'No changes provided',
                });
            }

            const values = [];
            const updates = [];

            fields.forEach((field, index) => {
                values.push(req.body[field]);
                updates.push(`${field} = $${index + 1}`);
            });

            if (req.body.is_default === true) {
                await client.query(
                    `UPDATE addresses
           SET is_default = FALSE
           WHERE user_id = $1`,
                    [userId]
                );
            }

            values.push(addressId, userId);

            const result = await client.query(
                `UPDATE addresses
         SET ${updates.join(', ')},
             updated_at = NOW()
         WHERE id = $${values.length - 1}
           AND user_id = $${values.length}
         RETURNING *`,
                values
            );

            await client.query('COMMIT');

            return res.status(200).json({
                success: true,
                message: 'Address updated successfully',
                address: result.rows[0],
            });
        } catch (error) {
            await client.query('ROLLBACK');

            console.error('Update address error:', error.message);

            return res.status(500).json({
                success: false,
                message: 'Failed to update address',
            });
        } finally {
            client.release();
        }
    }
);

// DELETE /api/addresses/:id
router.delete('/:id', async (req, res) => {
    const addressId = Number(req.params.id);

    if (!Number.isSafeInteger(addressId) || addressId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid address ID',
        });
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const userId = req.session.user.id;

        await client.query(
            'SELECT id FROM users WHERE id = $1 FOR UPDATE',
            [userId]
        );

        const addressResult = await client.query(
            `SELECT id, is_default
       FROM addresses
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
            [addressId, userId]
        );

        if (addressResult.rowCount === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                success: false,
                message: 'Address not found',
            });
        }

        const wasDefault = addressResult.rows[0].is_default;

        const deleteResult = await client.query(
            `DELETE FROM addresses
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
            [addressId, userId]
        );

        let newDefaultAddressId = null;

        // If the default address was deleted,
        // promote the newest remaining address.
        if (wasDefault) {
            const remainingResult = await client.query(
                `SELECT id
         FROM addresses
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 1
         FOR UPDATE`,
                [userId]
            );

            if (remainingResult.rowCount > 0) {
                newDefaultAddressId = remainingResult.rows[0].id;

                await client.query(
                    `UPDATE addresses
           SET is_default = TRUE,
               updated_at = NOW()
           WHERE id = $1 AND user_id = $2`,
                    [newDefaultAddressId, userId]
                );
            }
        }

        await client.query('COMMIT');

        return res.status(200).json({
            success: true,
            message: 'Address deleted successfully',
            address_id: deleteResult.rows[0].id,
            new_default_address_id: newDefaultAddressId,
        });
    } catch (error) {
        await client.query('ROLLBACK');

        console.error('Delete address error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to delete address',
        });
    } finally {
        client.release();
    }
});

module.exports = router;
