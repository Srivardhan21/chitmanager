import cron from 'node-cron';
import { evaluateReminderEligibility } from '@chitmanager/shared';
import { env } from '../../config/env.js';
import { AuditLog, Cycle, Payment } from '../../models/index.js';
import {
  buildReminderMessage,
  sendPaymentReminder,
} from '../notifications/notifications.service.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Compute IST calendar date key (YYYY-MM-DD) for `date`.
 */
function getIstDateKey(date) {
  const istDate = new Date(date.getTime() + IST_OFFSET_MS);
  return istDate.toISOString().slice(0, 10);
}

/**
 * Run daily payment reminders for all active cycles (open or winner_selected).
 * Can be triggered by node-cron or manually in tests/admin tasks.
 * @param {Date} [now=new Date()]
 * @returns {Promise<{ checked: number, sent: number, skipped: number }>}
 */
export async function runDailyReminders(now = new Date()) {
  const reminderDateKey = getIstDateKey(now);

  const activeCycles = await Cycle.find({
    status: { $in: ['open', 'winner_selected'] },
  })
    .populate('chit', 'name')
    .lean();

  let checked = 0;
  let sent = 0;
  let skipped = 0;

  for (const cycle of activeCycles) {
    if (!cycle.chit) continue;

    const unpaidPayments = await Payment.find({
      cycle: cycle._id,
      status: { $in: ['pending', 'rejected'] },
    })
      .populate({
        path: 'membership',
        populate: { path: 'user', select: 'name phone' },
      })
      .lean();

    if (unpaidPayments.length === 0) continue;

    const alreadyRemindedLogs = await AuditLog.find({
      cycle: cycle._id,
      type: 'reminder_sent',
      'metadata.reminderDateKey': reminderDateKey,
    })
      .select('entityId')
      .lean();

    const remindedPaymentIds = new Set(alreadyRemindedLogs.map((l) => l.entityId.toString()));

    for (const payment of unpaidPayments) {
      checked += 1;
      const user = payment.membership?.user;
      if (!user) {
        skipped += 1;
        continue;
      }

      const alreadyRemindedToday = remindedPaymentIds.has(payment._id.toString());
      const decision = evaluateReminderEligibility({
        paymentStatus: payment.status,
        dueDate: cycle.dueDate,
        currentDate: now,
        alreadyRemindedToday,
      });

      if (!decision.shouldSend) {
        skipped += 1;
        continue;
      }

      const body = buildReminderMessage({
        chitName: cycle.chit.name,
        monthNumber: cycle.monthNumber,
        amountPaise: payment.amountPaise,
        dueDate: cycle.dueDate,
        reason: decision.reason,
      });

      await sendPaymentReminder({
        chitId: cycle.chit._id,
        cycleId: cycle._id,
        paymentId: payment._id,
        recipientUserId: user._id,
        phone: user.phone,
        body,
        actorUserId: null,
        reason: decision.reason,
        reminderDateKey,
      });

      remindedPaymentIds.add(payment._id.toString());
      sent += 1;
    }
  }

  return { checked, sent, skipped };
}

export function startReminderCron() {
  const task = cron.schedule(
    env.reminderCron,
    () => {
      runDailyReminders().catch((err) => {
        console.error('[ReminderCron] Failed:', err);
      });
    },
    {
      timezone: env.reminderTimezone,
    }
  );
  return task;
}
