const express = require('express');
const pool = require('../config/db');
const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');

const router = express.Router();
// GET /api/products
// Get active products with filters, search, sorting, and pagination
router.get('/', async (req, res) => {
  try {
    const { category_id, brand_id, search, sort } = req.query;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);

    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const offset = (page - 1) * limit;

    // Validate category and brand IDs
    if (
      (category_id && !/^[1-9]\d*$/.test(category_id)) ||
      (brand_id && !/^[1-9]\d*$/.test(brand_id))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category_id or brand_id',
      });
    }

    // Collect dynamic attribute filters
    const attributeFilters = Object.entries(req.query).filter(([key]) =>
      key.startsWith('attr_')
    );

    const conditions = ['p.is_active = TRUE', "p.status = 'active'"];
    const values = [];

    if (category_id) {
      values.push(category_id);
      conditions.push(`p.category_id = $${values.length}`);
    }

    if (brand_id) {
      values.push(brand_id);
      conditions.push(`p.brand_id = $${values.length}`);
    }

    if (search) {
      values.push(`%${search}%`);
      conditions.push(`p.name ILIKE $${values.length}`);
    }

    // Attribute filters require a category
    if (attributeFilters.length > 0) {
      if (!category_id) {
        return res.status(400).json({
          success: false,
          message: 'category_id is required when using attribute filters',
        });
      }

      const attributeKeys = attributeFilters.map(([key]) =>
        key.substring(5)
      );

      // Validate attribute keys
      if (
        attributeKeys.some(
          (key) => !/^[a-z][a-z0-9_]*$/.test(key)
        )
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid attribute filter key',
        });
      }

      // Get attribute definitions for this category

      const attributesResult = await pool.query(
        `
    SELECT id, attribute_key, data_type
    FROM product_attributes
    WHERE category_id = $1
      AND attribute_key = ANY($2::text[])
      AND is_filterable = TRUE
  `,
        [category_id, attributeKeys]
      );


      const attributesByKey = new Map(
        attributesResult.rows.map((attribute) => [
          attribute.attribute_key,
          attribute,
        ])
      );

      // Reject unknown attributes
      for (const key of attributeKeys) {
        if (!attributesByKey.has(key)) {
          return res.status(400).json({
            success: false,
            message: `Unknown attribute filter: ${key}`,
          });
        }
      }

      // Build one EXISTS condition for each attribute
      for (const [queryKey, rawValue] of attributeFilters) {
        const attributeKey = queryKey.substring(5);
        const attribute = attributesByKey.get(attributeKey);

        if (typeof rawValue !== 'string' || rawValue.trim() === '') {
          return res.status(400).json({
            success: false,
            message: `Invalid value for attribute: ${attributeKey}`,
          });
        }

        const value = rawValue.trim();

        let valueColumn;
        let parameterValue;

        if (attribute.data_type === 'text') {
          valueColumn = 'value_text';
          parameterValue = value;
        } else if (attribute.data_type === 'number') {
          if (!/^-?\d+(\.\d+)?$/.test(value)) {
            return res.status(400).json({
              success: false,
              message: `Attribute ${attributeKey} must be a valid number`,
            });
          }

          parameterValue = Number(value);

          if (!Number.isFinite(parameterValue)) {
            return res.status(400).json({
              success: false,
              message: `Attribute ${attributeKey} must be a valid number`,
            });
          }

          valueColumn = 'value_number';
        } else if (attribute.data_type === 'boolean') {
          if (value !== 'true' && value !== 'false') {
            return res.status(400).json({
              success: false,
              message: `Attribute ${attributeKey} must be true or false`,
            });
          }

          parameterValue = value === 'true';
          valueColumn = 'value_boolean';
        } else {
          return res.status(400).json({
            success: false,
            message: `Unsupported attribute type: ${attributeKey}`,
          });
        }

        values.push(attribute.id);
        const attributeIdParam = `$${values.length}`;

        values.push(parameterValue);
        const attributeValueParam = `$${values.length}`;

        conditions.push(`
          EXISTS (
            SELECT 1
            FROM product_attribute_values pav
            WHERE pav.product_id = p.id
              AND pav.attribute_id = ${attributeIdParam}
              AND pav.${valueColumn} = ${attributeValueParam}
          )
        `);
      }
    }

    const whereClause = conditions.join(' AND ');

    const sortOptions = {
      latest: 'p.created_at DESC',
      oldest: 'p.created_at ASC',
      name_asc: 'p.name ASC',
      name_desc: 'p.name DESC',
    };

    const orderBy = sortOptions[sort] || sortOptions.latest;

    // Count matching products
    const countResult = await pool.query(
      `
        SELECT COUNT(*) AS total
        FROM products p
        WHERE ${whereClause}
      `,
      values
    );

    const totalProducts = Number(countResult.rows[0].total);
    const totalPages = Math.ceil(totalProducts / limit);

    // Get paginated products
    const productValues = [...values, limit, offset];

    const result = await pool.query(
      `
        SELECT
          p.id,
          p.category_id,
          p.brand_id,
          p.sku,
          p.slug,
          p.name,
          p.model_number,
          p.description,
          p.warranty_months,
          p.is_active,
          p.status,
          p.created_at,
          p.updated_at
        FROM products p
        WHERE ${whereClause}
        ORDER BY ${orderBy}, p.id ASC
        LIMIT $${productValues.length - 1}
        OFFSET $${productValues.length}
      `,
      productValues
    );

    return res.status(200).json({
      success: true,
      pagination: {
        currentPage: page,
        perPage: limit,
        totalProducts,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      count: result.rows.length,
      products: result.rows,
    });
  } catch (error) {
    console.error('Get products error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve products',
    });
  }
});



// GET /api/products/slug/:slug
// Get complete details of an active product by slug
router.get('/slug/:slug', async (req, res) => {
  const { slug } = req.params;

  if (
    typeof slug !== 'string' ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product slug',
    });
  }

  try {
    // 1. Get the main product information
    const productResult = await pool.query(
      `
        SELECT
          p.id,
          p.category_id,
          p.brand_id,
          p.sku,
          p.slug,
          p.name,
          p.model_number,
          p.description,
          p.warranty_months,
          p.created_at,
          p.updated_at,

          json_build_object(
            'id', c.id,
            'name', c.name,
            'slug', c.slug
          ) AS category,

          CASE
            WHEN b.id IS NULL THEN NULL
            ELSE json_build_object(
              'id', b.id,
              'name', b.name,
              'slug', b.slug,
              'logo_url', b.logo_url
            )
          END AS brand

        FROM products p
        JOIN categories c ON c.id = p.category_id
        LEFT JOIN brands b ON b.id = p.brand_id

        WHERE p.slug = $1
          AND p.status = 'active'
          AND p.is_active = TRUE
      `,
      [slug]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    const product = productResult.rows[0];

    // 2. Get product images
    const imagesResult = await pool.query(
      `
        SELECT
          id,
          image_url,
          alt_text,
          is_primary,
          sort_order
        FROM product_images
        WHERE product_id = $1
        ORDER BY is_primary DESC, sort_order ASC, id ASC
      `,
      [product.id]
    );

    // 3. Get product technical attributes
    const attributesResult = await pool.query(
      `
        SELECT
          pa.id,
          pa.name,
          pa.attribute_key,
          pa.data_type,
          pa.unit,
          pa.is_required,
          CASE
            WHEN pa.data_type = 'text'
              THEN to_jsonb(pav.value_text)
            WHEN pa.data_type = 'number'
              THEN to_jsonb(pav.value_number)
            WHEN pa.data_type = 'boolean'
              THEN to_jsonb(pav.value_boolean)
          END AS value
        FROM product_attribute_values pav
        JOIN product_attributes pa
          ON pa.id = pav.attribute_id
        WHERE pav.product_id = $1
        ORDER BY pa.sort_order ASC, pa.id ASC
      `,
      [product.id]
    );

    return res.status(200).json({
      success: true,
      product: {
        ...product,
        images: imagesResult.rows,
        attributes: attributesResult.rows,
      },
    });
  } catch (error) {
    console.error('Get product by slug error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve product',
    });
  }
});


// GET /api/products/:id/availability
// Get public product price and stock availability
router.get('/:id/availability', async (req, res) => {
  const productId = req.params.id;

  if (!/^[1-9]\d*$/.test(productId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID',
    });
  }

  try {
    const result = await pool.query(
      `
        SELECT
          p.id AS product_id,
          p.name AS product_name,

          (i.on_hand - i.reserved) AS available_stock,

          sp.sale_price,
          sp.currency

        FROM products p

        LEFT JOIN inventory i
          ON i.product_id = p.id

        LEFT JOIN LATERAL (
          SELECT
            ROUND(
              sp.purchase_price *
              (1 + sp.margin_percent / 100.0),
              2
            ) AS sale_price,
            sp.currency

          FROM supplier_products sp

          JOIN suppliers s
            ON s.id = sp.supplier_id

         WHERE sp.product_id = p.id
           AND sp.is_active = TRUE
           AND s.is_active = TRUE
           AND sp.purchase_price > 0

          ORDER BY sp.id ASC
          LIMIT 1
        ) sp ON TRUE

        WHERE p.id = $1
          AND p.status = 'active'
          AND p.is_active = TRUE
      `,
      [productId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    const row = result.rows[0];

    return res.status(200).json({
      success: true,

      product: {
        id: row.product_id,
        name: row.product_name,
      },

      inventory: row.available_stock === null
        ? null
        : {
          in_stock: row.available_stock > 0,
        },

      price: row.sale_price === null
        ? null
        : {
          amount: row.sale_price,
          currency: row.currency,
        },
    });
  } catch (error) {
    console.error('Get product availability error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve product availability',
    });
  }
});

// Get all products for admin
router.get(
  '/admin',
  authMiddleware,
  authorizeRoles(1),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT
          p.id,
          p.category_id,
          p.brand_id,
          p.sku,
          p.slug,
          p.name,
          p.model_number,
          p.description,
          p.warranty_months,
          p.is_active,
          p.status,
          p.created_at,
          p.updated_at,
          c.name AS category_name,
          b.name AS brand_name
        FROM products p
        LEFT JOIN categories c
          ON c.id = p.category_id
        LEFT JOIN brands b
          ON b.id = p.brand_id
        ORDER BY p.created_at DESC`
      );

      return res.status(200).json({
        success: true,
        count: result.rows.length,
        products: result.rows,
      });
    } catch (error) {
      next(error);
    }
  }
);



// GET /api/products/:id
// Get complete details of a single active product
router.get('/:id', async (req, res) => {
  const productId = req.params.id;

  if (!/^[1-9]\d*$/.test(productId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID',
    });
  }

  try {
    // 1. Get the main product information
    const productResult = await pool.query(
      `
        SELECT
          p.id,
          p.category_id,
          p.brand_id,
          p.sku,
          p.slug,
          p.name,
          p.model_number,
          p.description,
          p.warranty_months,
          p.created_at,
          p.updated_at,

          json_build_object(
            'id', c.id,
            'name', c.name,
            'slug', c.slug
          ) AS category,

          CASE
            WHEN b.id IS NULL THEN NULL
            ELSE json_build_object(
              'id', b.id,
              'name', b.name,
              'slug', b.slug,
              'logo_url', b.logo_url
            )
          END AS brand

        FROM products p
        JOIN categories c ON c.id = p.category_id
        LEFT JOIN brands b ON b.id = p.brand_id

        WHERE p.id = $1
          AND p.status = 'active'
          AND p.is_active = TRUE
      `,
      [productId]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    const product = productResult.rows[0];

    // 2. Get product images
    const imagesResult = await pool.query(
      `
        SELECT
          id,
          image_url,
          alt_text,
          is_primary,
          sort_order
        FROM product_images
        WHERE product_id = $1
        ORDER BY is_primary DESC, sort_order ASC, id ASC
      `,
      [productId]
    );

    // 3. Get product technical attributes
    const attributesResult = await pool.query(
      `
        SELECT
          pa.id,
          pa.name,
          pa.attribute_key,
          pa.data_type,
          pa.unit,
          pa.is_required,
       CASE
        WHEN pa.data_type = 'text'
         THEN to_jsonb(pav.value_text)
        WHEN pa.data_type = 'number'
         THEN to_jsonb(pav.value_number)
        WHEN pa.data_type = 'boolean'
         THEN to_jsonb(pav.value_boolean)
      END AS value
        FROM product_attribute_values pav
        JOIN product_attributes pa
          ON pa.id = pav.attribute_id
        WHERE pav.product_id = $1
        ORDER BY pa.sort_order ASC, pa.id ASC
      `,
      [productId]
    );

    // 4. Return complete product details
    return res.status(200).json({
      success: true,
      product: {
        ...product,
        images: imagesResult.rows,
        attributes: attributesResult.rows,
      },
    });
  } catch (error) {
    console.error('Get product details error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve product details',
    });
  }
});


// POST /api/products
// Create a new product as a draft
router.post(
  '/',
  authMiddleware,
  authorizeRoles(1),
  async (req, res) => {
    try {
      const {
        category_id,
        brand_id,
        sku,
        slug,
        name,
        model_number,
        description,
        warranty_months,
      } = req.body;

      if (
        category_id == null ||
        category_id === '' ||
        !/^[1-9]\d*$/.test(String(category_id)) ||
        !sku ||
        !slug ||
        !name
      ) {
        return res.status(400).json({
          success: false,
          message: 'Valid category, SKU, slug, and name are required',
        });
      }

      const result = await pool.query(
        `
        INSERT INTO products (
          category_id,
          brand_id,
          sku,
          slug,
          name,
          model_number,
          description,
          warranty_months,
          is_active,
          status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE, 'draft')
        RETURNING *
      `,
        [
          category_id,
          brand_id || null,
          sku,
          slug,
          name,
          model_number || null,
          description || null,
          warranty_months ?? 0,
        ]
      );

      return res.status(201).json({
        success: true,
        message: 'Product created as draft successfully',
        product: result.rows[0],
      });
    } catch (error) {
      console.error('Create product error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to create product',
      });
    }
  });

// PUT /api/products/:id
// Update draft or active products
// Inactive products cannot be edited
router.put(
  '/:id',
  authMiddleware,
  authorizeRoles(1),
  async (req, res) => {
    const productId = req.params.id;

    if (!/^[1-9]\d*$/.test(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      });
    }

    const {
      category_id,
      brand_id,
      sku,
      slug,
      name,
      model_number,
      description,
      warranty_months,
    } = req.body;

    if (
      category_id == null ||
      category_id === '' ||
      !/^[1-9]\d*$/.test(String(category_id)) ||
      !sku ||
      !slug ||
      !name
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid category, SKU, slug, and name are required',
      });
    }

    let client;

    try {
      client = await pool.connect();

      await client.query('BEGIN');

      // Find and lock the product
      const productResult = await client.query(
        `
        SELECT id, category_id, status
        FROM products
        WHERE id = $1
        FOR UPDATE
      `,
        [productId]
      );

      if (productResult.rows.length === 0) {
        await client.query('ROLLBACK');

        return res.status(404).json({
          success: false,
          message: 'Product not found',
        });
      }

      const existingProduct = productResult.rows[0];

      // Inactive products cannot be edited
      if (existingProduct.status === 'inactive') {
        await client.query('ROLLBACK');

        return res.status(409).json({
          success: false,
          message: 'Inactive products cannot be edited',
        });
      }

      const categoryChanged =
        String(existingProduct.category_id) !== String(category_id);

      // Active products cannot change their category
      if (existingProduct.status === 'active' && categoryChanged) {
        await client.query('ROLLBACK');

        return res.status(400).json({
          success: false,
          message: 'Category cannot be changed for an active product',
        });
      }

      // Remove old attribute values when a draft changes category
      if (existingProduct.status === 'draft' && categoryChanged) {
        await client.query(
          `
          DELETE FROM product_attribute_values
          WHERE product_id = $1
        `,
          [productId]
        );
      }

      const result = await client.query(
        `
        UPDATE products
        SET
          category_id = $1,
          brand_id = $2,
          sku = $3,
          slug = $4,
          name = $5,
          model_number = $6,
          description = $7,
          warranty_months = $8,
          updated_at = NOW()
        WHERE id = $9
        RETURNING *
      `,
        [
          category_id,
          brand_id || null,
          sku,
          slug,
          name,
          model_number || null,
          description || null,
          warranty_months ?? 0,
          productId,
        ]
      );

      await client.query('COMMIT');

      return res.status(200).json({
        success: true,
        message: 'Product updated successfully',
        product: result.rows[0],
      });
    } catch (error) {
      if (client) {
        await client.query('ROLLBACK');
      }

      console.error('Update product error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to update product',
      });
    } finally {
      if (client) {
        client.release();
      }
    }
  });

// PATCH /api/products/:id/activate
// Activate a draft product after validating required attributes
router.patch(
  '/:id/activate',
  authMiddleware,
  authorizeRoles(1),
  async (req, res) => {
    const productId = req.params.id;

    if (!/^[1-9]\d*$/.test(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      });
    }

    let client;

    try {
      client = await pool.connect();

      await client.query('BEGIN');

      // Find and lock the product
      const productResult = await client.query(
        `
        SELECT id, name, category_id, is_active, status
        FROM products
        WHERE id = $1
        FOR UPDATE
      `,
        [productId]
      );

      if (productResult.rows.length === 0) {
        await client.query('ROLLBACK');

        return res.status(404).json({
          success: false,
          message: 'Product not found',
        });
      }

      const product = productResult.rows[0];

      if (product.status === 'active' && product.is_active) {
        await client.query('ROLLBACK');

        return res.status(400).json({
          success: false,
          message: 'Product is already active',
        });
      }

      if (!['draft', 'inactive'].includes(product.status)) {
        await client.query('ROLLBACK');

        return res.status(409).json({
          success: false,
          message: 'Only draft or inactive products can be activated',
        });
      }

      // Find required attributes that are missing or empty
      const missingAttributesResult = await client.query(
        `
        SELECT
          pa.id,
          pa.name,
          pa.attribute_key,
          pa.data_type,
          pa.unit
        FROM product_attributes pa
        LEFT JOIN product_attribute_values pav
          ON pav.attribute_id = pa.id
         AND pav.product_id = $1
        WHERE pa.category_id = $2
          AND pa.is_required = TRUE
          AND (
            pav.id IS NULL
            OR (
              pa.data_type = 'text'
              AND NULLIF(BTRIM(pav.value_text), '') IS NULL
            )
          )
        ORDER BY pa.sort_order ASC, pa.id ASC
      `,
        [productId, product.category_id]
      );

      if (missingAttributesResult.rows.length > 0) {
        await client.query('ROLLBACK');

        return res.status(400).json({
          success: false,
          message: 'Product has missing required attributes',
          missingAttributes: missingAttributesResult.rows,
        });
      }

      // Activate the product
      const updateResult = await client.query(
        `
        UPDATE products
        SET
          is_active = TRUE,
          status = 'active',
          updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
        [productId]
      );

      await client.query('COMMIT');

      return res.status(200).json({
        success: true,
        message: 'Product activated successfully',
        product: updateResult.rows[0],
      });
    } catch (error) {
      if (client) {
        await client.query('ROLLBACK');
      }

      console.error('Activate product error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to activate product',
      });
    } finally {
      if (client) {
        client.release();
      }
    }
  });

// DELETE /api/products/:id
// Soft delete an active product by changing its status to inactive
router.delete(
  '/:id',
  authMiddleware,
  authorizeRoles(1),
  async (req, res) => {
    try {
      const productId = req.params.id;

      if (!/^[1-9]\d*$/.test(productId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid product ID',
        });
      }

      const result = await pool.query(
        `
        UPDATE products
        SET
          is_active = FALSE,
          status = 'inactive',
          updated_at = NOW()
        WHERE id = $1
          AND status = 'active'
          AND is_active = TRUE
        RETURNING *
      `,
        [productId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Product not found or already inactive',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Product deactivated successfully',
        product: result.rows[0],
      });
    } catch (error) {
      console.error('Delete product error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to deactivate product',
      });
    }
  });

module.exports = router;
