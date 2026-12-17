import { z } from 'zod';
import { PAYMENT_METHODS } from '../config/chit.js';

export const paymentMethodSchema = z.enum(PAYMENT_METHODS, {
  required_error: 'Payment method is required',
  invalid_type_error: 'Invalid payment method',
});

export const submitPaymentSchema = z.object({
  method: paymentMethodSchema,
  referenceNumber: z
    .string({ required_error: 'Reference number is required' })
    .trim()
    .min(2, 'Reference number must be at least 2 characters')
    .max(100, 'Reference number must be at most 100 characters'),
});

export const rejectPaymentSchema = z.object({
  reason: z
    .string({ required_error: 'Rejection reason is required' })
    .trim()
    .min(3, 'Rejection reason must be at least 3 characters')
    .max(300, 'Rejection reason must be at most 300 characters'),
});

export const recordPaymentOnBehalfSchema = submitPaymentSchema;

export const paymentAdjustmentSchema = z.object({
  note: z
    .string({ required_error: 'Adjustment note is required' })
    .trim()
    .min(3, 'Note must be at least 3 characters')
    .max(500, 'Note must be at most 500 characters'),
  amountPaise: z.number().int('Adjustment amount must be an integer in paise').optional(),
});
