
const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// Get all attributes belonging to active categories
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          pa.id,
          pa.category_id,
          c.name AS category_name,
          pa.name,
          pa.attribute_key,
          pa.data_type,
          pa.unit,
          pa.is_required,
          pa.is_filterable,
          pa.sort_order,
          pa.created_at,
          pa.updated_at
        FROM product_attributes pa
        JOIN categories c
          ON c.id = pa.category_id
        WHERE c.is_active = TRUE
        ORDER BY
          pa.category_id ASC,
          pa.sort_order ASC,
          pa.id ASC
      `
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      attributes: result.rows,
    });
  } catch (error) {
    console.error('Get product attributes error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve product attributes',
    });
  }
});

// Get attributes by category
router.get('/category/:categoryId', async (req, res) => {
  try {
    const { categoryId } = req.params;

    if (!/^[1-9]\d*$/.test(categoryId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category ID',
      });
    }

    const categoryResult = await pool.query(
      `
        SELECT id
        FROM categories
        WHERE id = $1
          AND is_active = TRUE
      `,
      [categoryId]
    );

    if (categoryResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Active category not found',
      });
    }

    const result = await pool.query(
      `
        SELECT
          pa.id,
          pa.category_id,
          c.name AS category_name,
          pa.name,
          pa.attribute_key,
          pa.data_type,
          pa.unit,
          pa.is_required,
          pa.is_filterable,
          pa.sort_order
        FROM product_attributes pa
        JOIN categories c
          ON c.id = pa.category_id
        WHERE pa.category_id = $1
          AND c.is_active = TRUE
        ORDER BY
          pa.sort_order ASC,
          pa.id ASC
      `,
      [categoryId]
    );

    return res.status(200).json({
      success: true,
      categoryId,
      count: result.rows.length,
      attributes: result.rows,
    });
  } catch (error) {
    console.error('Get category attributes error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve category attributes',
    });
  }
});

// Get filterable attributes by category
router.get('/category/:categoryId/filters', async (req, res) => {
  try {
    const { categoryId } = req.params;

    if (!/^[1-9]\d*$/.test(categoryId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category ID',
      });
    }

    const categoryResult = await pool.query(
      `
        SELECT id
        FROM categories
        WHERE id = $1
          AND is_active = TRUE
      `,
      [categoryId]
    );

    if (categoryResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Active category not found',
      });
    }

    const result = await pool.query(
      `
        SELECT
          pa.id,
          pa.category_id,
          c.name AS category_name,
          pa.name,
          pa.attribute_key,
          pa.data_type,
          pa.unit,
          pa.is_required,
          pa.sort_order
        FROM product_attributes pa
        JOIN categories c
          ON c.id = pa.category_id
        WHERE pa.category_id = $1
          AND pa.is_filterable = TRUE
          AND c.is_active = TRUE
        ORDER BY
          pa.sort_order ASC,
          pa.id ASC
      `,
      [categoryId]
    );

    return res.status(200).json({
      success: true,
      categoryId,
      count: result.rows.length,
      filters: result.rows,
    });
  } catch (error) {
    console.error('Get filterable attributes error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve filterable attributes',
    });
  }
});

// Get a single product attribute
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!/^[1-9]\d*$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid attribute ID',
      });
    }

    const result = await pool.query(
      `
        SELECT
          pa.id,
          pa.category_id,
          c.name AS category_name,
          pa.name,
          pa.attribute_key,
          pa.data_type,
          pa.unit,
          pa.is_required,
          pa.is_filterable,
          pa.sort_order,
          pa.created_at,
          pa.updated_at
        FROM product_attributes pa
        JOIN categories c
          ON c.id = pa.category_id
        WHERE pa.id = $1
          AND c.is_active = TRUE
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product attribute not found',
      });
    }

    return res.status(200).json({
      success: true,
      attribute: result.rows[0],
    });
  } catch (error) {
    console.error('Get product attribute error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve product attribute',
    });
  }
});

module.exports = router;
