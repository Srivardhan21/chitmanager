import {
  MANAGER_BASE_PAISE,
  MANAGER_LIFTED_PAISE,
  MONTHLY_PAYOUT_BASE_PAISE,
  MONTHLY_PAYOUT_INCREMENT_PAISE,
  OUTSIDER_BASE_PAISE,
  OUTSIDER_LIFTED_PAISE,
  TOTAL_MONTHS,
} from '../config/chit.js';
import { assertIntegerPaise } from './money.js';

/**
 * Validate that a month number is an integer between 1 and TOTAL_MONTHS (20).
 * @param {number} month
 * @param {string} [label='month']
 * @returns {number}
 */
export function validateMonth(month, label = 'month') {
  if (!Number.isInteger(month) || month < 1 || month > TOTAL_MONTHS) {
    throw new RangeError(`${label} must be an integer between 1 and ${TOTAL_MONTHS}, got ${month}`);
  }
  return month;
}

/**
 * Validate liftedMonth (null/undefined if not yet lifted, or integer 1..20).
 * @param {number | null | undefined} liftedMonth
 * @returns {number | null}
 */
export function validateLiftedMonth(liftedMonth) {
  if (liftedMonth === null || liftedMonth === undefined) {
    return null;
  }
  return validateMonth(liftedMonth, 'liftedMonth');
}

/**
 * A member counts as "lifted" for month m ONLY if liftedMonth is not null
 * AND liftedMonth < m (strictly less). The winning month uses the old rate.
 * @param {number | null | undefined} liftedMonth
 * @param {number} month
 * @returns {boolean}
 */
export function isMemberLifted(liftedMonth, month) {
  const normalizedLift = validateLiftedMonth(liftedMonth);
  validateMonth(month);
  return normalizedLift !== null && normalizedLift < month;
}

/**
 * Calculate a member's installment in integer paise for a given month.
 * @param {{ isManager: boolean, liftedMonth: number | null | undefined, month: number }} params
 * @returns {number}
 */
export function calculateInstallmentPaise({ isManager, liftedMonth, month }) {
  if (typeof isManager !== 'boolean') {
    throw new TypeError(`isManager must be a boolean, got ${typeof isManager}`);
  }
  const lifted = isMemberLifted(liftedMonth, month);
  if (isManager) {
    return lifted ? MANAGER_LIFTED_PAISE : MANAGER_BASE_PAISE;
  }
  return lifted ? OUTSIDER_LIFTED_PAISE : OUTSIDER_BASE_PAISE;
}

/**
 * Compute the monthly payout pot in integer paise for month m (1..20).
 * Formula: 47,500 + 500 * (m - 1) INR (independent of when the manager lifts).
 * @param {number} month
 * @returns {number}
 */
export function calculateMonthlyPayoutPaise(month) {
  validateMonth(month);
  return MONTHLY_PAYOUT_BASE_PAISE + MONTHLY_PAYOUT_INCREMENT_PAISE * (month - 1);
}

/**
 * Compute monthly payout by summing all member installments for a cycle.
 * @param {number[]} installmentAmountsPaise
 * @returns {number}
 */
export function sumInstallmentsPaise(installmentAmountsPaise) {
  if (!Array.isArray(installmentAmountsPaise)) {
    throw new TypeError('installmentAmountsPaise must be an array');
  }
  return installmentAmountsPaise.reduce(
    (sum, amount, idx) => sum + assertIntegerPaise(amount, `installment[${idx}]`),
    0
  );
}

/**
 * Calculate total paid, payout received, and net gain (all in paise) for an
 * outsider who wins in winMonth (1..20).
 * Paid = 60,000 - 500m INR; Received = 47,000 + 500m INR; Breakeven at m = 13.
 * @param {number} winMonth
 * @returns {{ winMonth: number, totalPaidPaise: number, payoutReceivedPaise: number, netGainPaise: number }}
 */
export function calculateOutsiderSummary(winMonth) {
  validateMonth(winMonth, 'winMonth');
  let totalPaidPaise = 0;
  for (let m = 1; m <= TOTAL_MONTHS; m += 1) {
    totalPaidPaise += calculateInstallmentPaise({
      isManager: false,
      liftedMonth: winMonth,
      month: m,
    });
  }
  const payoutReceivedPaise = calculateMonthlyPayoutPaise(winMonth);
  return {
    winMonth,
    totalPaidPaise,
    payoutReceivedPaise,
    netGainPaise: payoutReceivedPaise - totalPaidPaise,
  };
}

/**
 * Calculate total paid, payout received, and net gain (all in paise) for the
 * manager who wins in winMonth (1..20).
 * Paid = 500 * (20 - k) INR; Received = 47,000 + 500k INR.
 * @param {number} winMonth
 * @returns {{ winMonth: number, totalPaidPaise: number, payoutReceivedPaise: number, netGainPaise: number }}
 */
export function calculateManagerSummary(winMonth) {
  validateMonth(winMonth, 'winMonth');
  let totalPaidPaise = 0;
  for (let m = 1; m <= TOTAL_MONTHS; m += 1) {
    totalPaidPaise += calculateInstallmentPaise({
      isManager: true,
      liftedMonth: winMonth,
      month: m,
    });
  }
  const payoutReceivedPaise = calculateMonthlyPayoutPaise(winMonth);
  return {
    winMonth,
    totalPaidPaise,
    payoutReceivedPaise,
    netGainPaise: payoutReceivedPaise - totalPaidPaise,
  };
}

/**
 * Generate the full 20-month schedule for a member (or prospective win month).
 * @param {{ isManager: boolean, liftedMonth: number | null | undefined }} params
 * @returns {Array<{ month: number, installmentPaise: number, isLifted: boolean, isWinMonth: boolean, payoutPaise: number }>}
 */
export function generateMemberSchedule({ isManager, liftedMonth }) {
  const normalizedLift = validateLiftedMonth(liftedMonth);
  const schedule = [];
  for (let month = 1; month <= TOTAL_MONTHS; month += 1) {
    schedule.push({
      month,
      installmentPaise: calculateInstallmentPaise({
        isManager,
        liftedMonth: normalizedLift,
        month,
      }),
      isLifted: isMemberLifted(normalizedLift, month),
      isWinMonth: normalizedLift === month,
      payoutPaise: calculateMonthlyPayoutPaise(month),
    });
  }
  return schedule;
}
