
const { z } = require('zod');

const addressSchema = z.object({
  title: z.string().trim().min(1).max(100).nullable().optional(),

  recipient_name: z.string().trim().min(2).max(150),

  recipient_phone: z.string().trim().min(7).max(20),

  province: z.string().trim().min(2).max(100),

  city: z.string().trim().min(2).max(100),

  postal_code: z.string().trim().max(20).nullable().optional(),

  street_address: z.string().trim().min(5).max(1000),

  plaque: z.string().trim().max(20).nullable().optional(),

  unit: z.string().trim().max(20).nullable().optional(),

  is_default: z.boolean().optional(),
}).strict();

const updateAddressSchema = addressSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: 'At least one field must be provided',
    }
  );

module.exports = {
  addressSchema,
  updateAddressSchema,
};
