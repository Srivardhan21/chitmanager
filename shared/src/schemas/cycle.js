import { z } from 'zod';

export const submitWinRequestSchema = z.object({
  reason: z
    .string({ required_error: 'Reason is required' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(500, 'Reason must be at most 500 characters'),
});

export const selectWinnerSchema = z.object({
  membershipId: z
    .string({ required_error: 'Membership ID is required' })
    .trim()
    .min(1, 'Membership ID is required'),
});
