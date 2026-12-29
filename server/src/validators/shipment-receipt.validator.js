
const { z } = require('zod');

const receiveShipmentSchema = z.object({
  items: z
    .array(
      z.object({
        shipment_item_id: z.coerce
          .number()
          .int('Shipment item ID must be an integer')
          .positive('Shipment item ID must be greater than zero'),

        quantity: z.coerce
          .number()
          .int('Received quantity must be an integer')
          .positive('Received quantity must be greater than zero'),
      }).strict()
    )
    .min(1, 'At least one shipment item is required')
    .max(100, 'A request cannot contain more than 100 shipment items')
    .superRefine((items, ctx) => {
      const ids = new Set();

      items.forEach((item, index) => {
        if (ids.has(item.shipment_item_id)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'shipment_item_id'],
            message: 'Duplicate shipment item',
          });
        }

        ids.add(item.shipment_item_id);
      });
    }),
}).strict();

module.exports = {
  receiveShipmentSchema,
};
