
const { z } = require('zod');

const updateSupplierProductSchema = z.object({
  purchase_price: z.coerce
    .number()
    .positive('Purchase price must be greater than zero')
    .finite(),

  supplier_stock: z.coerce
    .number()
    .int('Supplier stock must be an integer')
    .min(0, 'Supplier stock cannot be negative'),
}).strict();

module.exports = {
  updateSupplierProductSchema,
};
