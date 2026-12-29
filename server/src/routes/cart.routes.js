
const express = require('express');
const pool = require('../config/db');

const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');
const validate = require('../middlewares/validate.middleware');

const { addCartItemSchema, updateCartItemSchema} = require('../validators/cart.validator');

const router = express.Router();

// Only authenticated customers can access their cart.
router.use(authMiddleware, authorizeRoles(2));

// GET /api/cart
// Get the current customer's active cart.
router.get('/', async (req, res) => {
  const userId = req.session.user.id;

  try {
    const cartResult = await pool.query(
      `
      SELECT id, user_id, status, created_at, updated_at
      FROM carts
      WHERE user_id = $1
        AND status = 'active'
      `,
      [userId]
    );

    if (cartResult.rows.length === 0) {
      return res.status(200).json({
        success: true,
        cart: null,
        items: [],
        summary: {
          total_items: 0,
          subtotal: 0,
          currency: 'TOMAN',
        },
      });
    }

    const cart = cartResult.rows[0];

    const itemsResult = await pool.query(
      `
      SELECT
        ci.id AS cart_item_id,
        ci.product_id,
        p.name AS product_name,
        p.slug,
        p.sku,
        ci.quantity,

        sp.purchase_price,
        sp.margin_percent,

        ROUND(
          sp.purchase_price * (1 + sp.margin_percent / 100.0),
          2
        ) AS unit_price,

        ROUND(
          sp.purchase_price * (1 + sp.margin_percent / 100.0)
          * ci.quantity,
          2
        ) AS line_total,

        i.on_hand,
        i.reserved,
        (i.on_hand - i.reserved) AS available_stock,

        sp.currency

      FROM cart_items ci

      JOIN products p
        ON p.id = ci.product_id

      JOIN inventory i
        ON i.product_id = p.id

      JOIN supplier_products sp
        ON sp.product_id = p.id
       AND sp.is_active = TRUE

      JOIN suppliers s
        ON s.id = sp.supplier_id
       AND s.is_active = TRUE

      WHERE ci.cart_id = $1
        AND p.is_active = TRUE
        AND p.status = 'active'


      ORDER BY ci.added_at DESC, ci.id DESC
      `,
      [cart.id]
    );

    const items = itemsResult.rows;

    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.line_total),
      0
    );

    const totalItems = items.reduce(
      (sum, item) => sum + Number(item.quantity),
      0
    );

    return res.status(200).json({
      success: true,
      cart,
      items,
      summary: {
        total_items: totalItems,
        subtotal,
        currency: items[0]?.currency || 'TOMAN',
      },
    });

  } catch (error) {
    console.error('Get cart error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve cart',
    });
  }
});

// POST /api/cart/items
// Add a product to the current customer's cart.
router.post(
  '/items',
  validate(addCartItemSchema),
  async (req, res) => {
    const userId = req.session.user.id;
    const { product_id, quantity } = req.body;

    let client;
    let transactionStarted = false;

    try {
      client = await pool.connect();

      await client.query('BEGIN');
      transactionStarted = true;

      const productResult = await client.query(
        `
        SELECT
          p.id,
          p.name,
          p.status,
          p.is_active,

          i.on_hand,
          i.reserved,
          (i.on_hand - i.reserved) AS available_stock,

          sp.id AS supplier_product_id,
          sp.purchase_price,
          sp.margin_percent,
          (sp.purchase_price > 0) AS pricing_valid,
          sp.currency,

          s.is_active AS supplier_is_active

        FROM products p

        LEFT JOIN inventory i
          ON i.product_id = p.id

        LEFT JOIN supplier_products sp
          ON sp.product_id = p.id
         AND sp.is_active = TRUE

        LEFT JOIN suppliers s
          ON s.id = sp.supplier_id

        WHERE p.id = $1

        ORDER BY sp.id
        LIMIT 1
        `,
        [product_id]
      );

      if (productResult.rows.length === 0) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(404).json({
          success: false,
          message: 'Product not found',
        });
      }

      const product = productResult.rows[0];

      if (!product.is_active || product.status !== 'active') {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(400).json({
          success: false,
          message: 'Product is not available for purchase',
        });
      }

      if (
        product.available_stock === null ||
        product.available_stock < quantity
      ) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(400).json({
          success: false,
          message: 'Insufficient available stock',
        });
      }

      if (
        product.supplier_product_id === null ||
        !product.supplier_is_active ||
        Number(product.purchase_price) <= 0
      ) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(400).json({
          success: false,
          message: 'Product has no valid active supplier pricing',
        });
      }

      const cartResult = await client.query(
        `
        INSERT INTO carts (user_id, status)
        VALUES ($1, 'active')
        ON CONFLICT (user_id) WHERE status = 'active'
        DO UPDATE SET updated_at = NOW()
        RETURNING id
        `,
        [userId]
      );

      const cartId = cartResult.rows[0].id;

      const itemResult = await client.query(
        `
        INSERT INTO cart_items (
          cart_id,
          product_id,
          quantity
        )
        VALUES ($1, $2, $3)

        ON CONFLICT (cart_id, product_id)
        DO UPDATE SET
          quantity = cart_items.quantity + EXCLUDED.quantity,
          updated_at = NOW()

        RETURNING id, cart_id, product_id, quantity, added_at, updated_at
        `,
        [cartId, product_id, quantity]
      );

      const updatedQuantity = Number(itemResult.rows[0].quantity);

      if (updatedQuantity > product.available_stock) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(400).json({
          success: false,
          message: 'Requested quantity exceeds available stock',
          available_stock: product.available_stock,
        });
      }

      await client.query(
        'UPDATE carts SET updated_at = NOW() WHERE id = $1',
        [cartId]
      );

      await client.query('COMMIT');
      transactionStarted = false;

      const unitPrice =
        Number(product.purchase_price) *
        (1 + Number(product.margin_percent) / 100);

      return res.status(200).json({
        success: true,
        message: 'Product added to cart successfully',
        item: itemResult.rows[0],
        pricing: {
          unit_price: unitPrice,
          quantity: updatedQuantity,
          line_total: unitPrice * updatedQuantity,
          currency: product.currency,
        },
        available_stock: product.available_stock,
      });

    } catch (error) {
      if (client && transactionStarted) {
        await client.query('ROLLBACK');
      }

      console.error('Add cart item error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to add product to cart',
      });

    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

// PATCH /api/cart/items/:productId
// Update the quantity of an existing cart item.
router.patch(
  '/items/:productId',
  validate(updateCartItemSchema),
  async (req, res) => {
    const userId = req.session.user.id;
    const productId = Number(req.params.productId);
    const { quantity } = req.body;

    if (!Number.isSafeInteger(productId) || productId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      });
    }

    let client;
    let transactionStarted = false;

    try {
      client = await pool.connect();

      await client.query('BEGIN');
      transactionStarted = true;

      const cartResult = await client.query(
        `
        SELECT id
        FROM carts
        WHERE user_id = $1
          AND status = 'active'
        `,
        [userId]
      );

      if (cartResult.rows.length === 0) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(404).json({
          success: false,
          message: 'Active cart not found',
        });
      }

      const cartId = cartResult.rows[0].id;

      const itemResult = await client.query(
        `
        SELECT id
        FROM cart_items
        WHERE cart_id = $1
          AND product_id = $2
        `,
        [cartId, productId]
      );

      if (itemResult.rows.length === 0) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(404).json({
          success: false,
          message: 'Cart item not found',
        });
      }

      const productResult = await client.query(
        `
        SELECT
          p.is_active,
          p.status,

          i.on_hand,
          i.reserved,
          (i.on_hand - i.reserved) AS available_stock,

          sp.id AS supplier_product_id,
          sp.purchase_price,
          s.is_active AS supplier_is_active

        FROM products p

        LEFT JOIN inventory i
          ON i.product_id = p.id

        LEFT JOIN supplier_products sp
          ON sp.product_id = p.id
         AND sp.is_active = TRUE

        LEFT JOIN suppliers s
          ON s.id = sp.supplier_id

        WHERE p.id = $1

        ORDER BY sp.id
        LIMIT 1
        `,
        [productId]
      );

      const product = productResult.rows[0];

      if (
        !product ||
        !product.is_active ||
        product.status !== 'active'
      ) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(400).json({
          success: false,
          message: 'Product is not available for purchase',
        });
      }

      if (
        product.available_stock === null ||
        product.available_stock < quantity
      ) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(400).json({
          success: false,
          message: 'Requested quantity exceeds available stock',
          available_stock: product.available_stock,
        });
      }

      if (
        product.supplier_product_id === null ||
        !product.supplier_is_active ||
        Number(product.purchase_price) <= 0
      ) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(400).json({
          success: false,
          message: 'Product has no valid active supplier pricing',
        });
      }

      const updateResult = await client.query(
        `
        UPDATE cart_items
        SET quantity = $1,
            updated_at = NOW()
        WHERE cart_id = $2
          AND product_id = $3
        RETURNING id, cart_id, product_id, quantity, added_at, updated_at
        `,
        [quantity, cartId, productId]
      );

      await client.query(
        'UPDATE carts SET updated_at = NOW() WHERE id = $1',
        [cartId]
      );

      await client.query('COMMIT');
      transactionStarted = false;

      return res.status(200).json({
        success: true,
        message: 'Cart item quantity updated successfully',
        item: updateResult.rows[0],
        available_stock: product.available_stock,
      });

    } catch (error) {
      if (client && transactionStarted) {
        await client.query('ROLLBACK');
      }

      console.error('Update cart item error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Failed to update cart item',
      });

    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

// DELETE /api/cart/items/:productId
// Remove one product from the current customer's cart.
router.delete('/items/:productId', async (req, res) => {
  const userId = req.session.user.id;
  const productId = Number(req.params.productId);

  if (!Number.isSafeInteger(productId) || productId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID',
    });
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query('BEGIN');
    transactionStarted = true;

    const cartResult = await client.query(
      `
      SELECT id
      FROM carts
      WHERE user_id = $1
        AND status = 'active'
      `,
      [userId]
    );

    if (cartResult.rows.length === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: 'Active cart not found',
      });
    }

    const cartId = cartResult.rows[0].id;

    const deleteResult = await client.query(
      `
      DELETE FROM cart_items
      WHERE cart_id = $1
        AND product_id = $2
      RETURNING id, product_id, quantity
      `,
      [cartId, productId]
    );

    if (deleteResult.rows.length === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: 'Cart item not found',
      });
    }

    await client.query(
      'UPDATE carts SET updated_at = NOW() WHERE id = $1',
      [cartId]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return res.status(200).json({
      success: true,
      message: 'Cart item removed successfully',
      deleted_item: deleteResult.rows[0],
    });

  } catch (error) {
    if (client && transactionStarted) {
      await client.query('ROLLBACK');
    }

    console.error('Delete cart item error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to remove cart item',
    });

  } finally {
    if (client) {
      client.release();
    }
  }
});

// DELETE /api/cart
// Remove all items from the current customer's active cart.
router.delete('/', async (req, res) => {
  const userId = req.session.user.id;

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query('BEGIN');
    transactionStarted = true;

    const cartResult = await client.query(
      `
      SELECT id
      FROM carts
      WHERE user_id = $1
        AND status = 'active'
      `,
      [userId]
    );

    if (cartResult.rows.length === 0) {
      await client.query('COMMIT');
      transactionStarted = false;

      return res.status(200).json({
        success: true,
        message: 'Cart is already empty',
        deleted_items: 0,
      });
    }

    const cartId = cartResult.rows[0].id;

    const deleteResult = await client.query(
      `
      DELETE FROM cart_items
      WHERE cart_id = $1
      RETURNING id
      `,
      [cartId]
    );

    await client.query(
      'UPDATE carts SET updated_at = NOW() WHERE id = $1',
      [cartId]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return res.status(200).json({
      success: true,
      message: 'Cart cleared successfully',
      deleted_items: deleteResult.rowCount,
    });

  } catch (error) {
    if (client && transactionStarted) {
      await client.query('ROLLBACK');
    }

    console.error('Clear cart error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Failed to clear cart',
    });

  } finally {
    if (client) {
      client.release();
    }
  }
});

module.exports = router;
