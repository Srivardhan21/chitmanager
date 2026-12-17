import {
  DUE_DAY_MAX,
  DUE_DAY_MIN,
  REMINDER_DAYS_BEFORE,
  REMINDER_OVERDUE_INTERVAL_DAYS,
} from '../config/chit.js';
import { validateMonth } from './chitMath.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Compute a cycle's due date from the chit's startDate, cycle monthNumber (1..20),
 * and dueDayOfMonth (1..28). Uses UTC calendar dates so timezone offsets never shift days.
 * @param {Date | string} startDate
 * @param {number} monthNumber
 * @param {number} dueDayOfMonth
 * @returns {Date}
 */
export function computeCycleDueDate(startDate, monthNumber, dueDayOfMonth) {
  const base = startDate instanceof Date ? startDate : new Date(startDate);
  if (Number.isNaN(base.getTime())) {
    throw new RangeError('Invalid startDate');
  }
  validateMonth(monthNumber, 'monthNumber');
  if (
    !Number.isInteger(dueDayOfMonth) ||
    dueDayOfMonth < DUE_DAY_MIN ||
    dueDayOfMonth > DUE_DAY_MAX
  ) {
    throw new RangeError(
      `dueDayOfMonth must be an integer between ${DUE_DAY_MIN} and ${DUE_DAY_MAX}, got ${dueDayOfMonth}`
    );
  }
  const year = base.getUTCFullYear();
  const monthIndex = base.getUTCMonth() + (monthNumber - 1);
  return new Date(Date.UTC(year, monthIndex, dueDayOfMonth, 0, 0, 0, 0));
}

/**
 * Return the whole-day difference (dueDate - currentDate) using UTC calendar dates.
 * Positive = days before due date; 0 = due today; negative = days overdue.
 * @param {Date | string} dueDate
 * @param {Date | string} currentDate
 * @returns {number}
 */
export function getCalendarDayDiff(dueDate, currentDate) {
  const due = dueDate instanceof Date ? dueDate : new Date(dueDate);
  const cur = currentDate instanceof Date ? currentDate : new Date(currentDate);
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const curUtc = Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate());
  return Math.round((dueUtc - curUtc) / MS_PER_DAY);
}

/**
 * Determine whether a reminder should be sent for an unpaid installment.
 * Rules:
 * - Only for payments in 'pending' or 'rejected' status.
 * - Never send if already reminded today.
 * - Send 2 days before due date, on due date, and every 3 days while overdue.
 * @param {{ paymentStatus: string, dueDate: Date | string, currentDate: Date | string, alreadyRemindedToday: boolean }} params
 * @returns {{ shouldSend: boolean, reason: 'before_due' | 'due_today' | 'overdue' | null, daysDiff: number }}
 */
export function evaluateReminderEligibility({
  paymentStatus,
  dueDate,
  currentDate,
  alreadyRemindedToday,
}) {
  const daysDiff = getCalendarDayDiff(dueDate, currentDate);
  if (alreadyRemindedToday) {
    return { shouldSend: false, reason: null, daysDiff };
  }
  if (paymentStatus !== 'pending' && paymentStatus !== 'rejected') {
    return { shouldSend: false, reason: null, daysDiff };
  }
  if (daysDiff === REMINDER_DAYS_BEFORE) {
    return { shouldSend: true, reason: 'before_due', daysDiff };
  }
  if (daysDiff === 0) {
    return { shouldSend: true, reason: 'due_today', daysDiff };
  }
  if (daysDiff < 0 && Math.abs(daysDiff) % REMINDER_OVERDUE_INTERVAL_DAYS === 0) {
    return { shouldSend: true, reason: 'overdue', daysDiff };
  }
  return { shouldSend: false, reason: null, daysDiff };
}
