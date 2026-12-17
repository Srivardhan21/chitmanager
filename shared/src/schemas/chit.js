import { z } from 'zod';
import { DUE_DAY_MAX, DUE_DAY_MIN } from '../config/chit.js';

export const createChitSchema = z.object({
  name: z
    .string({ required_error: 'Chit name is required' })
    .trim()
    .min(2, 'Chit name must be at least 2 characters')
    .max(100, 'Chit name must be at most 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .default(''),
  startDate: z.coerce.date({
    required_error: 'Start date is required',
    invalid_type_error: 'Invalid start date',
  }),
  dueDayOfMonth: z.coerce
    .number({ required_error: 'Due day of month is required' })
    .int('Due day must be a whole number')
    .min(DUE_DAY_MIN, `Due day must be at least ${DUE_DAY_MIN}`)
    .max(DUE_DAY_MAX, `Due day must be at most ${DUE_DAY_MAX}`),
});
