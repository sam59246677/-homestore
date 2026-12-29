
const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// Get all active brands
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        name,
        slug,
        description,
        logo_url,
        is_active,
        created_at,
        updated_at
      FROM brands
      WHERE is_active = TRUE
      ORDER BY name ASC, id ASC
    `);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      brands: result.rows,
    });
  } catch (error) {
    console.error('Get brands error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to retrieve brands',
    });
  }
});

// Get a single active brand by ID
router.get('/:id', async (req, res) => {
  try {
    const brandId = req.params.id;

    if (!/^[1-9]\d*$/.test(brandId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid brand ID',
      });
    }
    const result = await pool.query(
      `
        SELECT
          id,
          name,
          slug,
          description,
          logo_url,
          is_active,
          created_at,
          updated_at
        FROM brands
        WHERE id = $1
          AND is_active = TRUE
      `,
      [brandId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Brand not found',
      });
    }

    res.status(200).json({
      success: true,
      brand: result.rows[0],
    });
  } catch (error) {
    console.error('Get brand error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to retrieve brand',
    });
  }
});

module.exports = router;
