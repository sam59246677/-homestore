
const express = require('express');
const pool = require('../config/db');
const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');

const router = express.Router();

// GET /api/product-attribute-values/product/:productId
router.get('/product/:productId', async (req, res) => {
  try {
    const { productId } = req.params;

    if (!/^[1-9]\d*$/.test(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      });
    }

    const productResult = await pool.query(
      `SELECT id, name, category_id, is_active, status
       FROM products
       WHERE id = $1
       AND is_active = TRUE
       AND status = 'active'`,
      [productId]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    const result = await pool.query(
      `SELECT
         pav.id,
         pav.product_id,
         pav.attribute_id,
         pa.name AS attribute_name,
         pa.attribute_key,
         pa.data_type,
         pa.unit,
         pav.value_text,
         pav.value_number,
         pav.value_boolean
       FROM product_attribute_values pav
       JOIN product_attributes pa
         ON pa.id = pav.attribute_id
       WHERE pav.product_id = $1
       ORDER BY pa.sort_order ASC, pa.id ASC`,
      [productId]
    );

    return res.status(200).json({
      success: true,
      product: productResult.rows[0],
      count: result.rows.length,
      attributes: result.rows,
    });
  } catch (error) {
    console.error('Get product attribute values error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

// POST /api/product-attribute-values
// Create or update a product attribute value
router.post(
  '/',
  authMiddleware,
  authorizeRoles(1),
  async (req, res) => {
    const { product_id, attribute_id, value } = req.body;

    if (
      !/^[1-9]\d*$/.test(String(product_id ?? '')) ||
      !/^[1-9]\d*$/.test(String(attribute_id ?? ''))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid product_id and attribute_id are required',
      });
    }

    if (value === undefined || value === null) {
      return res.status(400).json({
        success: false,
        message: 'Value is required',
      });
    }

    let client;

    try {
      client = await pool.connect();

      await client.query('BEGIN');

      const productResult = await client.query(
        `SELECT id, category_id, is_active, status
       FROM products
       WHERE id = $1
       FOR UPDATE`,
        [product_id]
      );

      if (productResult.rows.length === 0) {
        await client.query('ROLLBACK');

        return res.status(404).json({
          success: false,
          message: 'Product not found',
        });
      }

      const product = productResult.rows[0];

      // Inactive products cannot be edited.
      if (product.status === 'inactive') {
        await client.query('ROLLBACK');

        return res.status(409).json({
          success: false,
          message: 'Inactive products cannot be edited',
        });
      }

      const attributeResult = await client.query(
        `SELECT id, category_id, name, data_type
       FROM product_attributes
       WHERE id = $1`,
        [attribute_id]
      );

      if (attributeResult.rows.length === 0) {
        await client.query('ROLLBACK');

        return res.status(404).json({
          success: false,
          message: 'Attribute not found',
        });
      }

      const attribute = attributeResult.rows[0];

      if (Number(product.category_id) !== Number(attribute.category_id)) {
        await client.query('ROLLBACK');

        return res.status(400).json({
          success: false,
          message: 'Attribute does not belong to product category',
        });
      }

      let valueText = null;
      let valueNumber = null;
      let valueBoolean = null;

      if (attribute.data_type === 'text') {
        if (typeof value !== 'string' || !value.trim()) {
          await client.query('ROLLBACK');

          return res.status(400).json({
            success: false,
            message: 'Value must be a non-empty string',
          });
        }

        valueText = value.trim();
      } else if (attribute.data_type === 'number') {
        if (
          typeof value !== 'number' ||
          !Number.isFinite(value)
        ) {
          await client.query('ROLLBACK');

          return res.status(400).json({
            success: false,
            message: 'Value must be a valid number',
          });
        }

        valueNumber = value;
      } else if (attribute.data_type === 'boolean') {
        if (typeof value !== 'boolean') {
          await client.query('ROLLBACK');

          return res.status(400).json({
            success: false,
            message: 'Value must be true or false',
          });
        }

        valueBoolean = value;
      } else {
        await client.query('ROLLBACK');

        return res.status(400).json({
          success: false,
          message: 'Unsupported attribute data type',
        });
      }

      const result = await client.query(
        `INSERT INTO product_attribute_values (
         product_id,
         attribute_id,
         value_text,
         value_number,
         value_boolean
       )
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (product_id, attribute_id)
       DO UPDATE SET
         value_text = EXCLUDED.value_text,
         value_number = EXCLUDED.value_number,
         value_boolean = EXCLUDED.value_boolean,
         updated_at = NOW()
       RETURNING *`,
        [
          product_id,
          attribute_id,
          valueText,
          valueNumber,
          valueBoolean,
        ]
      );

      await client.query('COMMIT');

      return res.status(200).json({
        success: true,
        message: 'Product attribute value saved successfully',
        attribute: attribute.name,
        result: result.rows[0],
      });
    } catch (error) {
      if (client) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          console.error('Rollback error:', rollbackError.message);
        }
      }

      console.error('Save product attribute value error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    } finally {
      if (client) {
        client.release();
      }
    }
  });

module.exports = router;
