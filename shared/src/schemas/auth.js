import { z } from 'zod';
import { PHONE_REGEX } from '../config/chit.js';

/**
 * Normalize a 10-digit Indian mobile number (trim whitespace) and validate format.
 */
export const phoneSchema = z
  .string({ required_error: 'Phone number is required' })
  .trim()
  .regex(PHONE_REGEX, 'Phone number must be a valid 10-digit Indian mobile number');

export const registerSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  phone: phoneSchema,
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string({ required_error: 'Password is required' }).min(1, 'Password is required'),
});
