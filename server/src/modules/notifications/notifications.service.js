import { formatINR } from '@chitmanager/shared';
import { AuditLog, Chit, OutboxMessage, Payment } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';
import { smsProvider } from './mockProvider.js';

export function buildReminderMessage({ chitName, monthNumber, amountPaise, dueDate, reason }) {
  const dueStr = new Date(dueDate).toISOString().slice(0, 10);
  const amountStr = formatINR(amountPaise);
  if (reason === 'overdue') {
    return `ChitManager Reminder: Your ${chitName} Month ${monthNumber} installment of ${amountStr} was due on ${dueStr}. Please pay and submit your reference number.`;
  }
  if (reason === 'due_today') {
    return `ChitManager Reminder: Your ${chitName} Month ${monthNumber} installment of ${amountStr} is due today (${dueStr}). Please pay and submit your reference number.`;
  }
  return `ChitManager Reminder: Your ${chitName} Month ${monthNumber} installment of ${amountStr} is due on ${dueStr}. Please pay on time.`;
}

export async function sendPaymentReminder({
  chitId,
  cycleId,
  paymentId,
  recipientUserId,
  phone,
  body,
  actorUserId = null,
  reason = 'manual',
  reminderDateKey = null,
}) {
  const delivery = await smsProvider.sendSms({
    chitId,
    cycleId,
    recipientUserId,
    phone,
    body,
  });

  await AuditLog.create({
    chit: chitId,
    cycle: cycleId,
    actor: actorUserId,
    type: 'reminder_sent',
    entityType: 'Payment',
    entityId: paymentId,
    fromState: null,
    toState: null,
    metadata: {
      phone,
      reason,
      reminderDateKey,
      outboxMessageId: delivery.id,
      provider: delivery.provider,
    },
  });

  return delivery;
}

export async function triggerManualPaymentReminder({ chitId, paymentId, actorUserId }) {
  const [chit, payment] = await Promise.all([
    Chit.findById(chitId).lean(),
    Payment.findOne({ _id: paymentId, chit: chitId })
      .populate('cycle', 'monthNumber dueDate')
      .populate({ path: 'membership', populate: { path: 'user', select: 'name phone' } })
      .lean(),
  ]);

  if (!chit || !payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
  }

  if (payment.status !== 'pending' && payment.status !== 'rejected') {
    throw new AppError(
      409,
      'REMINDER_NOT_APPLICABLE',
      `Reminders can only be sent for pending or rejected payments (current: ${payment.status})`
    );
  }

  const user = payment.membership?.user;
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Member user not found');
  }

  const body = buildReminderMessage({
    chitName: chit.name,
    monthNumber: payment.cycle?.monthNumber,
    amountPaise: payment.amountPaise,
    dueDate: payment.cycle?.dueDate,
    reason: 'manual',
  });

  const delivery = await sendPaymentReminder({
    chitId,
    cycleId: payment.cycle?._id || payment.cycle,
    paymentId: payment._id,
    recipientUserId: user._id,
    phone: user.phone,
    body,
    actorUserId,
    reason: 'manual',
  });

  return delivery;
}

export async function listOutboxMessages(chitId) {
  const messages = await OutboxMessage.find({ chit: chitId })
    .populate('recipientUser', 'name phone')
    .sort({ sentAt: -1 })
    .limit(200)
    .lean();

  return messages.map((m) => ({
    id: m._id.toString(),
    chit: m.chit.toString(),
    cycle: m.cycle ? m.cycle.toString() : null,
    recipientUser: m.recipientUser
      ? {
          id: m.recipientUser._id.toString(),
          name: m.recipientUser.name,
          phone: m.recipientUser.phone,
        }
      : null,
    phone: m.phone,
    body: m.body,
    provider: m.provider,
    status: m.status,
    sentAt: m.sentAt,
  }));
}
