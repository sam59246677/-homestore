
const { z } = require('zod');

const createShipmentSchema = z.object({
  items: z.array(
    z.object({
      purchase_order_item_id: z.coerce
        .number()
        .int()
        .positive(),

      quantity: z.coerce
        .number()
        .int()
        .positive('Shipment quantity must be greater than zero'),
    }).strict()
  )
    .min(1, 'At least one shipment item is required')
    .max(100, 'A shipment cannot contain more than 100 items')
    .superRefine((items, ctx) => {
      const ids = new Set();

      items.forEach((item, index) => {
        if (ids.has(item.purchase_order_item_id)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'purchase_order_item_id'],
            message: 'Duplicate purchase order item',
          });
        }

        ids.add(item.purchase_order_item_id);
      });
    }),

  tracking_number: z.string().trim().max(100).optional(),

  shipping_note: z.string().trim().max(2000).optional(),
}).strict();

module.exports = {
  createShipmentSchema,
};
