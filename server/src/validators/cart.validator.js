
const { z } = require('zod');

const addCartItemSchema = z.object({
  product_id: z.number().int().positive().safe(),
  quantity: z.number().int().positive().max(2147483647),
}).strict();

const updateCartItemSchema = z.object({
  quantity: z.number().int().positive().max(2147483647),
}).strict();

module.exports = {
  addCartItemSchema,
  updateCartItemSchema,
};
