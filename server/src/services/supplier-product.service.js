
const supplierService = require('./supplier.service');

const supplierProductRepository = require( '../repositories/supplier-product.repository');

// Get products belonging to the logged-in supplier
const getSupplierProducts = async (userId) => {
  // Find the supplier linked to this user account
  const supplier = await supplierService.getSupplierForUser(userId);

  // Get supplier products
  const products =
    await supplierProductRepository.findAllBySupplierId(supplier.id);

  return products;
};

// Update supplier product information
const updateSupplierProduct = async (
  userId,
  supplierProductId,
  productData
) => {
  // Find the supplier linked to this user account
  const supplier = await supplierService.getSupplierForUser(userId);

  const { purchase_price, supplier_stock } = productData;

  // Update only the supplier's own product
  const updatedProduct =
    await supplierProductRepository.updateSupplierProduct(
      supplierProductId,
      supplier.id,
      purchase_price,
      supplier_stock
    );

  if (!updatedProduct) {
    throw new Error('SUPPLIER_PRODUCT_NOT_FOUND');
  }

  return updatedProduct;
};

module.exports = {
  getSupplierProducts,
  updateSupplierProduct,
};