import { TOTAL_SEATS } from '../config/chit.js';

/**
 * Valid payment status transitions.
 * Confirmed payments are strictly immutable.
 * @type {Record<string, readonly string[]>}
 */
export const PAYMENT_TRANSITIONS = Object.freeze({
  pending: Object.freeze(['submitted', 'confirmed', 'covered']),
  rejected: Object.freeze(['submitted', 'confirmed', 'covered', 'pending']),
  submitted: Object.freeze(['confirmed', 'rejected']),
  covered: Object.freeze(['submitted', 'confirmed']),
  confirmed: Object.freeze([]),
});

/**
 * Valid cycle status transitions.
 * @type {Record<string, readonly string[]>}
 */
export const CYCLE_TRANSITIONS = Object.freeze({
  open: Object.freeze(['winner_selected']),
  winner_selected: Object.freeze(['paid_out']),
  paid_out: Object.freeze(['closed']),
  closed: Object.freeze([]),
});

/**
 * Check if a payment status transition is valid.
 * @param {string} fromStatus
 * @param {string} toStatus
 * @returns {boolean}
 */
export function canTransitionPayment(fromStatus, toStatus) {
  const allowed = PAYMENT_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) && allowed.includes(toStatus);
}

/**
 * Assert a payment status transition is valid, throwing an Error otherwise.
 * @param {string} fromStatus
 * @param {string} toStatus
 */
export function assertPaymentTransition(fromStatus, toStatus) {
  if (!canTransitionPayment(fromStatus, toStatus)) {
    throw new Error(`Invalid payment status transition: ${fromStatus} -> ${toStatus}`);
  }
}

/**
 * Check if a cycle status transition is valid.
 * @param {string} fromStatus
 * @param {string} toStatus
 * @returns {boolean}
 */
export function canTransitionCycle(fromStatus, toStatus) {
  const allowed = CYCLE_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) && allowed.includes(toStatus);
}

/**
 * Payments can be submitted/confirmed while cycle is open or winner_selected.
 * @param {string} cycleStatus
 * @returns {boolean}
 */
export function canProcessPaymentsInCycle(cycleStatus) {
  return cycleStatus === 'open' || cycleStatus === 'winner_selected';
}

/**
 * Payout can be recorded only when status is winner_selected and every
 * payment is either confirmed or covered by the manager.
 * @param {string} cycleStatus
 * @param {string[]} paymentStatuses
 * @returns {boolean}
 */
export function canRecordPayout(cycleStatus, paymentStatuses) {
  if (cycleStatus !== 'winner_selected') return false;
  if (!Array.isArray(paymentStatuses) || paymentStatuses.length !== TOTAL_SEATS) {
    return false;
  }
  return paymentStatuses.every((status) => status === 'confirmed' || status === 'covered');
}

/**
 * Cycle can be opened only when all 20 seats are filled.
 * @param {number} seatCount
 * @returns {boolean}
 */
export function canOpenCycle(seatCount) {
  return seatCount === TOTAL_SEATS;
}
