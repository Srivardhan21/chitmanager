import { describe, expect, it } from 'vitest';
import {
  formatINR,
  loginSchema,
  registerSchema,
  submitPaymentSchema,
  submitWinRequestSchema,
} from '@chitmanager/shared';

describe('Client shared validation & formatting', () => {
  it('validates Indian mobile login and registration schemas', () => {
    expect(loginSchema.safeParse({ phone: '9876543210', password: 'secret' }).success).toBe(true);
    expect(loginSchema.safeParse({ phone: '1234567890', password: 'secret' }).success).toBe(false);
    expect(
      registerSchema.safeParse({ name: 'Aarav', phone: '9876543210', password: 'Password1' })
        .success
    ).toBe(true);
  });

  it('validates payment submission and win request schemas', () => {
    expect(
      submitPaymentSchema.safeParse({ method: 'upi', referenceNumber: 'UTR12345' }).success
    ).toBe(true);
    expect(
      submitPaymentSchema.safeParse({ method: 'crypto', referenceNumber: '123' }).success
    ).toBe(false);
    expect(submitWinRequestSchema.safeParse({ reason: 'Medical bill' }).success).toBe(true);
    expect(submitWinRequestSchema.safeParse({ reason: 'Hi' }).success).toBe(false);
    expect(formatINR(250_000)).toBe('₹2,500');
  });
});
