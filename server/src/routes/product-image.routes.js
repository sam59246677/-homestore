
const express = require('express');
const pool = require('../config/db');
const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');

const router = express.Router();

// Get all images of a product
router.get('/product/:productId', async (req, res) => {
  try {
    const productId = req.params.productId;

    if (!/^[1-9]\d*$/.test(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      });
    }
    const productResult = await pool.query(
      `
        SELECT id
        FROM products
        WHERE id = $1 AND is_active = TRUE
      `,
      [productId]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    const result = await pool.query(
      `
        SELECT
          id,
          product_id,
          image_url,
          alt_text,
          is_primary,
          sort_order,
          created_at
        FROM product_images
        WHERE product_id = $1
        ORDER BY is_primary DESC, sort_order ASC, id ASC
      `,
      [productId]
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      images: result.rows,
    });
  } catch (error) {
    console.error('Get product images error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve product images',
    });
  }
});

// Get a single product image
router.get('/:id', async (req, res) => {
  try {
    const imageId = req.params.id;

    if (!/^[1-9]\d*$/.test(imageId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid image ID',
      });
    }
const result = await pool.query(
  `
    SELECT
      pi.id,
      pi.product_id,
      pi.image_url,
      pi.alt_text,
      pi.is_primary,
      pi.sort_order,
      pi.created_at
    FROM product_images pi
    JOIN products p ON p.id = pi.product_id
    WHERE pi.id = $1
      AND p.is_active = TRUE
      AND p.status = 'active'
  `,
  [imageId]
);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product image not found',
      });
    }

    return res.status(200).json({
      success: true,
      image: result.rows[0],
    });
  } catch (error) {
    console.error('Get product image error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve product image',
    });
  }
});

// Create a product image
router.post(
  '/',
  authMiddleware,
  authorizeRoles(1),
  async (req, res) => {
    const {
      product_id,
      image_url,
      alt_text = null,
      is_primary = false,
      sort_order = 0,
    } = req.body;

    if (
      !Number.isSafeInteger(Number(product_id)) ||
      Number(product_id) <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'A valid product_id is required',
      });
    }

    if (
      typeof image_url !== 'string' ||
      image_url.trim() === ''
    ) {
      return res.status(400).json({
        success: false,
        message: 'A valid image_url is required',
      });
    }

    if (
      alt_text !== null &&
      typeof alt_text !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        message: 'alt_text must be a string or null',
      });
    }

    if (typeof is_primary !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'is_primary must be a boolean',
      });
    }

    if (
      !Number.isInteger(sort_order) ||
      sort_order < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'sort_order must be a non-negative integer',
      });
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const productResult = await client.query(
        `
        SELECT id
        FROM products
        WHERE id = $1 AND is_active = TRUE
        FOR UPDATE
      `,
        [product_id]
      );

      if (productResult.rows.length === 0) {
        await client.query('ROLLBACK');

        return res.status(404).json({
          success: false,
          message: 'Product not found',
        });
      }

      const primaryResult = await client.query(
        `
        SELECT id
        FROM product_images
        WHERE product_id = $1
          AND is_primary = TRUE
        LIMIT 1
      `,
        [product_id]
      );

      const shouldBePrimary =
        is_primary || primaryResult.rows.length === 0;

      if (shouldBePrimary) {
        await client.query(
          `
          UPDATE product_images
          SET is_primary = FALSE
          WHERE product_id = $1
            AND is_primary = TRUE
        `,
          [product_id]
        );
      }

      const result = await client.query(
        `
        INSERT INTO product_images (
          product_id,
          image_url,
          alt_text,
          is_primary,
          sort_order
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING
          id,
          product_id,
          image_url,
          alt_text,
          is_primary,
          sort_order,
          created_at
      `,
        [
          product_id,
          image_url.trim(),
          alt_text === null ? null : alt_text.trim(),
          shouldBePrimary,
          sort_order,
        ]
      );

      await client.query('COMMIT');

      return res.status(201).json({
        success: true,
        message: 'Product image created successfully',
        image: result.rows[0],
      });
    } catch (error) {
      await client.query('ROLLBACK');

      console.error('Create product image error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to create product image',
      });
    } finally {
      client.release();
    }
  });

// Update a product image
router.put(
  '/:id',
  authMiddleware,
  authorizeRoles(1),
  async (req, res) => {

    const imageId = req.params.id;

    if (!/^[1-9]\d*$/.test(imageId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid image ID',
      });
    }
    const {
      image_url,
      alt_text,
      is_primary,
      sort_order,
    } = req.body;

    if (
      image_url !== undefined &&
      (typeof image_url !== 'string' || image_url.trim() === '')
    ) {
      return res.status(400).json({
        success: false,
        message: 'image_url must be a non-empty string',
      });
    }

    if (
      alt_text !== undefined &&
      alt_text !== null &&
      typeof alt_text !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        message: 'alt_text must be a string or null',
      });
    }

    if (
      is_primary !== undefined &&
      typeof is_primary !== 'boolean'
    ) {
      return res.status(400).json({
        success: false,
        message: 'is_primary must be a boolean',
      });
    }

    if (
      sort_order !== undefined &&
      (!Number.isInteger(sort_order) || sort_order < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: 'sort_order must be a non-negative integer',
      });
    }

    if (
      image_url === undefined &&
      alt_text === undefined &&
      is_primary === undefined &&
      sort_order === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: 'At least one field must be provided',
      });
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const imageResult = await client.query(
        `
        SELECT id, product_id, is_primary
        FROM product_images
        WHERE id = $1
      `,
        [imageId]
      );

      if (imageResult.rows.length === 0) {
        await client.query('ROLLBACK');

        return res.status(404).json({
          success: false,
          message: 'Product image not found',
        });
      }

      const currentImage = imageResult.rows[0];
      const productId = currentImage.product_id;

      await client.query(
        `
        SELECT id
        FROM products
        WHERE id = $1
        FOR UPDATE
      `,
        [productId]
      );

      if (is_primary === true) {
        await client.query(
          `
          UPDATE product_images
          SET is_primary = FALSE
          WHERE product_id = $1
            AND is_primary = TRUE
        `,
          [productId]
        );
      }

      const fields = [];
      const values = [];
      let parameterIndex = 1;

      if (image_url !== undefined) {
        fields.push(`image_url = $${parameterIndex++}`);
        values.push(image_url.trim());
      }

      if (alt_text !== undefined) {
        fields.push(`alt_text = $${parameterIndex++}`);
        values.push(alt_text === null ? null : alt_text.trim());
      }

      if (sort_order !== undefined) {
        fields.push(`sort_order = $${parameterIndex++}`);
        values.push(sort_order);
      }

      if (is_primary !== undefined) {
        fields.push(`is_primary = $${parameterIndex++}`);
        values.push(is_primary);
      }

      values.push(req.params.id);

      const result = await client.query(
        `
        UPDATE product_images
        SET ${fields.join(', ')}
        WHERE id = $${parameterIndex}
        RETURNING
          id,
          product_id,
          image_url,
          alt_text,
          is_primary,
          sort_order,
          created_at
      `,
        values
      );

      if (
        is_primary === false &&
        currentImage.is_primary === true
      ) {
        const replacementResult = await client.query(
          `
          SELECT id
          FROM product_images
          WHERE product_id = $1
            AND id <> $2
          ORDER BY sort_order ASC, id ASC
          LIMIT 1
        `,
          [productId, imageId]
        );

        if (replacementResult.rows.length > 0) {
          await client.query(
            `
            UPDATE product_images
            SET is_primary = TRUE
            WHERE id = $1
          `,
            [replacementResult.rows[0].id]
          );
        } else {
          // If this is the only image, keep it as primary.
          await client.query(
            `
            UPDATE product_images
            SET is_primary = TRUE
            WHERE id = $1
          `,
            [imageId]
          );
        }
      }

      await client.query('COMMIT');

      return res.status(200).json({
        success: true,
        message: 'Product image updated successfully',
        image: result.rows[0],
      });
    } catch (error) {
      await client.query('ROLLBACK');

      console.error('Update product image error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to update product image',
      });
    } finally {
      client.release();
    }
  });

// Delete a product image
router.delete(
  '/:id',
  authMiddleware,
  authorizeRoles(1),
  async (req, res) => {
    const imageId = req.params.id;

    if (!/^[1-9]\d*$/.test(imageId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid image ID',
      });
    }
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const imageResult = await client.query(
        `
        SELECT id, product_id, is_primary
        FROM product_images
        WHERE id = $1
      `,
        [imageId]
      );

      if (imageResult.rows.length === 0) {
        await client.query('ROLLBACK');

        return res.status(404).json({
          success: false,
          message: 'Product image not found',
        });
      }

      const image = imageResult.rows[0];
      const productId = image.product_id;

      await client.query(
        `
        SELECT id
        FROM products
        WHERE id = $1
        FOR UPDATE
      `,
        [productId]
      );

      const deleteResult = await client.query(
        `
        DELETE FROM product_images
        WHERE id = $1
        RETURNING
          id,
          product_id,
          image_url,
          is_primary
      `,
        [imageId]
      );

      if (image.is_primary) {
        const replacementResult = await client.query(
          `
          SELECT id
          FROM product_images
          WHERE product_id = $1
          ORDER BY sort_order ASC, id ASC
          LIMIT 1
        `,
          [productId]
        );

        if (replacementResult.rows.length > 0) {
          await client.query(
            `
            UPDATE product_images
            SET is_primary = TRUE
            WHERE id = $1
          `,
            [replacementResult.rows[0].id]
          );
        }
      }

      await client.query('COMMIT');

      return res.status(200).json({
        success: true,
        message: 'Product image deleted successfully',
        image: deleteResult.rows[0],
      });
    } catch (error) {
      await client.query('ROLLBACK');

      console.error('Delete product image error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to delete product image',
      });
    } finally {
      client.release();
    }
  });

module.exports = router;