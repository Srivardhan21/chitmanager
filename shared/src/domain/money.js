import { PAISE_PER_RUPEE } from '../config/chit.js';

/**
 * Assert that a monetary value is a non-negative safe integer in paise.
 * @param {number} amountPaise
 * @param {string} [label='amountPaise']
 * @returns {number}
 */
export function assertIntegerPaise(amountPaise, label = 'amountPaise') {
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) {
    throw new RangeError(
      `${label} must be a non-negative safe integer in paise, got ${amountPaise}`
    );
  }
  return amountPaise;
}

/**
 * Convert a rupee amount (integer or up to 2 decimal places) into integer paise.
 * @param {number} rupees
 * @returns {number}
 */
export function rupeesToPaise(rupees) {
  if (typeof rupees !== 'number' || !Number.isFinite(rupees) || rupees < 0) {
    throw new RangeError(`rupees must be a non-negative finite number, got ${rupees}`);
  }
  const paise = Math.round(rupees * PAISE_PER_RUPEE);
  if (Math.abs(rupees * PAISE_PER_RUPEE - paise) > 1e-6) {
    throw new RangeError(`rupees cannot have sub-paise precision, got ${rupees}`);
  }
  return assertIntegerPaise(paise, 'rupeesToPaise');
}

/**
 * Convert integer paise to rupees.
 * @param {number} amountPaise
 * @returns {number}
 */
export function paiseToRupees(amountPaise) {
  assertIntegerPaise(amountPaise);
  return amountPaise / PAISE_PER_RUPEE;
}

/**
 * Format integer paise as Indian Rupee currency string (e.g. "₹47,500").
 * @param {number} amountPaise
 * @returns {string}
 */
export function formatINR(amountPaise) {
  assertIntegerPaise(amountPaise);
  const rupees = amountPaise / PAISE_PER_RUPEE;
  const hasPaise = amountPaise % PAISE_PER_RUPEE !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(rupees);
}
