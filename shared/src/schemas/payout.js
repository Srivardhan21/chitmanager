import { z } from 'zod';
import { paymentMethodSchema } from './payment.js';

export const recordPayoutSchema = z.object({
  method: paymentMethodSchema,
  referenceNumber: z
    .string({ required_error: 'Reference number is required' })
    .trim()
    .min(2, 'Reference number must be at least 2 characters')
    .max(100, 'Reference number must be at most 100 characters'),
  paidAt: z.coerce.date().optional(),
});
