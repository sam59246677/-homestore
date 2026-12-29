
const { z } = require('zod');

const registerSchema = z.object({
  first_name: z
    .string()
    .trim()
    .min(2, 'First name must be at least 2 characters')
    .max(100, 'First name is too long'),

  last_name: z
    .string()
    .trim()
    .min(2, 'Last name must be at least 2 characters')
    .max(100, 'Last name is too long'),

  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .max(255, 'Email is too long')
    .transform((value) => value.toLowerCase()),

  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .refine(
      (value) => Buffer.byteLength(value, 'utf8') <= 72,
      'Password must not exceed 72 bytes'
    ),

  phone: z
    .string()
    .trim()
    .max(30, 'Phone number is too long')
    .optional()
    .nullable(),
}).strict();

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .max(255, 'Email is too long')
    .transform((value) => value.toLowerCase()),

  password: z
    .string()
    .min(1, 'Password is required'),
}).strict();

module.exports = {
  registerSchema,
  loginSchema,
};
