
const pool = require('../config/db');

// Get all active products of the supplier
const findAllBySupplierId = async (supplierId) => {
  const result = await pool.query(
    `SELECT
       sp.id,
       sp.product_id,
       p.name,
       p.sku,
       p.model_number,
       sp.purchase_price,
       sp.supplier_stock,
       sp.currency,
       sp.is_active
     FROM supplier_products sp
     INNER JOIN products p
       ON p.id = sp.product_id
     WHERE sp.supplier_id = $1
       AND sp.is_active = TRUE
       AND p.is_active = TRUE
     ORDER BY sp.id DESC`,
    [supplierId]
  );

  return result.rows;
};

// Find one supplier product
const findByIdAndSupplierId = async (id, supplierId) => {
  const result = await pool.query(
    `SELECT
       id,
       supplier_id,
       product_id,
       purchase_price,
       supplier_stock,
       currency,
       is_active
     FROM supplier_products
     WHERE id = $1
       AND supplier_id = $2
       AND is_active = TRUE
     LIMIT 1`,
    [id, supplierId]
  );

  return result.rows[0] || null;
};

// Update supplier product and record price history
const updateSupplierProduct = async ( id,  supplierId, purchasePrice,  supplierStock) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock the supplier product while updating it
    const currentResult = await client.query(
      `SELECT
         sp.id,
         sp.purchase_price,
         sp.is_active,
         p.is_active AS product_is_active
       FROM supplier_products sp
       INNER JOIN products p
         ON p.id = sp.product_id
       WHERE sp.id = $1
         AND sp.supplier_id = $2
       FOR UPDATE OF sp`,
      [id, supplierId]
    );

    const currentProduct = currentResult.rows[0];

    if (
      !currentProduct ||
      !currentProduct.is_active ||
      !currentProduct.product_is_active
    ) {
      throw new Error('SUPPLIER_PRODUCT_NOT_FOUND');
    }

    // Update supplier-editable fields only
    const updateResult = await client.query(
      `UPDATE supplier_products
       SET purchase_price = $1,
           supplier_stock = $2,
           updated_at = NOW()
       WHERE id = $3
         AND supplier_id = $4
         AND is_active = TRUE
       RETURNING
         id,
         supplier_id,
         product_id,
         purchase_price,
         supplier_stock,
         currency,
         is_active`,
      [purchasePrice, supplierStock, id, supplierId]
    );

    const updatedProduct = updateResult.rows[0];

    // Record history only when the purchase price actually changes
    await client.query(
      `INSERT INTO supplier_price_history (
         supplier_product_id,
         purchase_price,
         margin_percent,
         currency,
         changed_at
       )
       SELECT
         id,
         purchase_price,
         margin_percent,
         currency,
         NOW()
       FROM supplier_products
       WHERE id = $1
         AND purchase_price IS DISTINCT FROM $2::numeric`,
      [id, currentProduct.purchase_price]
    );

    await client.query('COMMIT');

    return updatedProduct;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  findAllBySupplierId,
  findByIdAndSupplierId,
  updateSupplierProduct,
};