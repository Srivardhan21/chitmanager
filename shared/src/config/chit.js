/**
 * Hardcoded ChitManager domain constants for v1.
 * All monetary amounts are stored as integer paise (1 INR = 100 paise).
 */

export const TOTAL_SEATS = 20;
export const TOTAL_MONTHS = 20;
export const OUTSIDER_SEATS = 19;
export const MANAGER_SEAT_NO = 1;

export const PAISE_PER_RUPEE = 100;

/** Outsider monthly installment up to and including winning month: Rs 2,500 */
export const OUTSIDER_BASE_PAISE = 250_000;
/** Outsider monthly installment after winning month: Rs 3,000 */
export const OUTSIDER_LIFTED_PAISE = 300_000;

/** Manager monthly installment up to and including winning month: Rs 0 */
export const MANAGER_BASE_PAISE = 0;
/** Manager monthly installment after winning month: Rs 500 */
export const MANAGER_LIFTED_PAISE = 50_000;

/** Month 1 payout pot: Rs 47,500 */
export const MONTHLY_PAYOUT_BASE_PAISE = 4_750_000;
/** Monthly payout pot increment per month: Rs 500 */
export const MONTHLY_PAYOUT_INCREMENT_PAISE = 50_000;

/** Total collected and paid out over 20 months: Rs 10,45,000 */
export const TOTAL_CHIT_VALUE_PAISE = 104_500_000;

export const INVITE_EXPIRY_DAYS = 7;

export const DUE_DAY_MIN = 1;
export const DUE_DAY_MAX = 28;

export const REMINDER_DAYS_BEFORE = 2;
export const REMINDER_OVERDUE_INTERVAL_DAYS = 3;

export const ROLES = Object.freeze(['manager', 'member']);

export const INVITE_STATUSES = Object.freeze(['pending', 'accepted', 'revoked']);

export const CYCLE_STATUSES = Object.freeze(['open', 'winner_selected', 'paid_out', 'closed']);

export const PAYMENT_STATUSES = Object.freeze([
  'pending',
  'submitted',
  'confirmed',
  'rejected',
  'covered',
]);

export const PAYMENT_METHODS = Object.freeze(['upi', 'bank', 'cash', 'other']);

/** 10-digit Indian mobile number starting with 6-9 */
export const PHONE_REGEX = /^[6-9]\d{9}$/;
