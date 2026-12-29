const { z } = require('zod');

const createSupplierAccountSchema = z.object({
  first_name: z.string().trim().min(1).max(100),

  last_name: z.string().trim().min(1).max(100),

  email: z.string().trim().email().max(255),

  password: z
    .string()
    .min(8)
    .refine(
      (value) => Buffer.byteLength(value, 'utf8') <= 72,
      'Password must not exceed 72 bytes'
    ),

  phone: z
    .string()
    .trim()
    .max(30)
    .nullable()
    .optional(),
}).strict();

module.exports = {
  createSupplierAccountSchema,
};