
const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// Get all active categories
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        parent_id,
        name,
        slug,
        description,
        is_active,
        created_at,
        updated_at
      FROM categories
      WHERE is_active = TRUE
      ORDER BY name ASC, id ASC
    `);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      categories: result.rows,
    });
  } catch (error) {
    console.error('Get categories error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to retrieve categories',
    });
  }
});

// Get a single active category by ID
router.get('/:id', async (req, res) => {
  try {
const categoryId = req.params.id;

if (!/^[1-9]\d*$/.test(categoryId)) {
  return res.status(400).json({
    success: false,
    message: 'Invalid category ID',
  });
}
    const result = await pool.query(
      `
        SELECT
          id,
          parent_id,
          name,
          slug,
          description,
          is_active,
          created_at,
          updated_at
        FROM categories
        WHERE id = $1
          AND is_active = TRUE
      `,
      [categoryId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    res.status(200).json({
      success: true,
      category: result.rows[0],
    });
  } catch (error) {
    console.error('Get category error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to retrieve category',
    });
  }
});
module.exports = router;