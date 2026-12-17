import mongoose from 'mongoose';
import { assertPaymentTransition, canProcessPaymentsInCycle } from '@chitmanager/shared';
import { AuditLog, Chit, Cycle, Payment } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

function formatPayment(payment) {
  return {
    id: payment._id.toString(),
    chit: payment.chit.toString(),
    cycle:
      payment.cycle && payment.cycle.monthNumber !== undefined
        ? {
            id: payment.cycle._id.toString(),
            monthNumber: payment.cycle.monthNumber,
            dueDate: payment.cycle.dueDate,
            status: payment.cycle.status,
          }
        : payment.cycle.toString(),
    membership:
      payment.membership && payment.membership.seatNo !== undefined
        ? {
            id: payment.membership._id.toString(),
            seatNo: payment.membership.seatNo,
            isManager: payment.membership.isManager,
            user: payment.membership.user
              ? {
                  id: payment.membership.user._id.toString(),
                  name: payment.membership.user.name,
                  phone: payment.membership.user.phone,
                }
              : null,
          }
        : payment.membership.toString(),
    amountPaise: payment.amountPaise,
    status: payment.status,
    method: payment.method,
    referenceNumber: payment.referenceNumber,
    rejectionReason: payment.rejectionReason,
    submittedAt: payment.submittedAt,
    confirmedAt: payment.confirmedAt,
    confirmedBy: payment.confirmedBy ? payment.confirmedBy.toString() : null,
    recordedByManager: payment.recordedByManager,
    coveredByManager: payment.coveredByManager,
    receiptNumber: payment.receiptNumber,
  };
}

export async function listCyclePayments({ chitId, cycleId, membership }) {
  const cycle = await Cycle.findOne({ _id: cycleId, chit: chitId }).lean();
  if (!cycle) {
    throw new AppError(404, 'CYCLE_NOT_FOUND', 'Cycle not found');
  }

  const filter =
    membership.role === 'manager'
      ? { chit: chitId, cycle: cycleId }
      : { chit: chitId, cycle: cycleId, membership: membership.id };

  const payments = await Payment.find(filter)
    .populate({
      path: 'membership',
      populate: { path: 'user', select: 'name phone' },
    })
    .lean();

  payments.sort((a, b) => (a.membership?.seatNo || 0) - (b.membership?.seatNo || 0));
  return payments.map(formatPayment);
}

export async function listMyPayments({ chitId, membership }) {
  const payments = await Payment.find({ chit: chitId, membership: membership.id })
    .populate('cycle', 'monthNumber dueDate status')
    .lean();

  payments.sort((a, b) => (b.cycle?.monthNumber || 0) - (a.cycle?.monthNumber || 0));
  return payments.map(formatPayment);
}

export async function listReceivables(chitId) {
  const payments = await Payment.find({
    chit: chitId,
    coveredByManager: true,
  })
    .populate('cycle', 'monthNumber dueDate status')
    .populate({
      path: 'membership',
      populate: { path: 'user', select: 'name phone' },
    })
    .sort({ createdAt: -1 })
    .lean();

  return payments.map(formatPayment);
}

export async function submitPayment({ chitId, paymentId, membership, method, referenceNumber }) {
  const payment = await Payment.findOne({ _id: paymentId, chit: chitId });
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
  }
  if (payment.membership.toString() !== membership.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only submit your own payment');
  }

  const cycle = await Cycle.findById(payment.cycle).lean();
  // Allow clearing a covered receivable even in paid_out/closed? For regular payments, open or winner_selected;
  // for covered receivables, allow member to submit anytime!
  if (!payment.coveredByManager && (!cycle || !canProcessPaymentsInCycle(cycle.status))) {
    throw new AppError(
      409,
      'PAYMENTS_CLOSED',
      'Payments can only be submitted while the cycle is open or winner_selected'
    );
  }

  const fromState = payment.status;
  try {
    assertPaymentTransition(fromState, 'submitted');
  } catch (err) {
    throw new AppError(409, 'INVALID_PAYMENT_TRANSITION', err.message);
  }

  payment.status = 'submitted';
  payment.method = method;
  payment.referenceNumber = referenceNumber;
  payment.rejectionReason = null;
  payment.submittedAt = new Date();
  await payment.save();

  await AuditLog.create({
    chit: chitId,
    cycle: payment.cycle,
    actor: membership.user,
    type: 'payment_status_change',
    entityType: 'Payment',
    entityId: payment._id,
    fromState,
    toState: 'submitted',
    amountPaise: payment.amountPaise,
    metadata: { method, referenceNumber },
  });

  return formatPayment(payment);
}

export async function confirmPayment({ chitId, paymentId, actorUserId }) {
  const session = await mongoose.startSession();
  let confirmedPayment;

  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findOne({ _id: paymentId, chit: chitId }).session(session);
      if (!payment) {
        throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
      }

      if (payment.status === 'confirmed') {
        throw new AppError(409, 'ALREADY_CONFIRMED', 'Payment is already confirmed');
      }

      const cycle = await Cycle.findById(payment.cycle).session(session).lean();
      if (!payment.coveredByManager && (!cycle || !canProcessPaymentsInCycle(cycle.status))) {
        throw new AppError(
          409,
          'PAYMENTS_CLOSED',
          'Payments can only be confirmed while the cycle is open or winner_selected'
        );
      }

      const fromState = payment.status;
      if (fromState !== 'submitted' && fromState !== 'covered') {
        throw new AppError(
          409,
          'INVALID_PAYMENT_TRANSITION',
          `Cannot confirm payment from status ${fromState}`
        );
      }

      const updatedChit = await Chit.findOneAndUpdate(
        { _id: chitId },
        { $inc: { receiptCounter: 1 } },
        { new: true, session }
      );

      // Atomic status guard against concurrent double-approval
      const updated = await Payment.findOneAndUpdate(
        { _id: paymentId, chit: chitId, status: fromState },
        {
          $set: {
            status: 'confirmed',
            confirmedAt: new Date(),
            confirmedBy: actorUserId,
            receiptNumber: updatedChit.receiptCounter,
          },
        },
        { new: true, session }
      );

      if (!updated) {
        throw new AppError(409, 'CONCURRENT_MODIFICATION', 'Payment status changed concurrently');
      }

      await AuditLog.create(
        [
          {
            chit: chitId,
            cycle: updated.cycle,
            actor: actorUserId,
            type: 'payment_status_change',
            entityType: 'Payment',
            entityId: updated._id,
            fromState,
            toState: 'confirmed',
            amountPaise: updated.amountPaise,
            metadata: {
              receiptNumber: updated.receiptNumber,
              coveredByManager: updated.coveredByManager,
            },
          },
        ],
        { session }
      );

      confirmedPayment = updated;
    });
  } finally {
    await session.endSession();
  }

  return formatPayment(confirmedPayment);
}

export async function rejectPayment({ chitId, paymentId, actorUserId, reason }) {
  const payment = await Payment.findOne({ _id: paymentId, chit: chitId });
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
  }

  const cycle = await Cycle.findById(payment.cycle).lean();
  if (!payment.coveredByManager && (!cycle || !canProcessPaymentsInCycle(cycle.status))) {
    throw new AppError(409, 'PAYMENTS_CLOSED', 'Cycle is not accepting payment updates');
  }

  const fromState = payment.status;
  try {
    assertPaymentTransition(fromState, 'rejected');
  } catch (err) {
    throw new AppError(409, 'INVALID_PAYMENT_TRANSITION', err.message);
  }

  payment.status = 'rejected';
  payment.rejectionReason = reason;
  await payment.save();

  await AuditLog.create({
    chit: chitId,
    cycle: payment.cycle,
    actor: actorUserId,
    type: 'payment_status_change',
    entityType: 'Payment',
    entityId: payment._id,
    fromState,
    toState: 'rejected',
    amountPaise: payment.amountPaise,
    metadata: { reason },
  });

  return formatPayment(payment);
}

export async function recordPaymentOnBehalf({
  chitId,
  paymentId,
  actorUserId,
  method,
  referenceNumber,
}) {
  const session = await mongoose.startSession();
  let confirmedPayment;

  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findOne({ _id: paymentId, chit: chitId }).session(session);
      if (!payment) {
        throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
      }

      if (payment.status === 'confirmed') {
        throw new AppError(409, 'ALREADY_CONFIRMED', 'Payment is already confirmed');
      }

      const cycle = await Cycle.findById(payment.cycle).session(session).lean();
      if (!payment.coveredByManager && (!cycle || !canProcessPaymentsInCycle(cycle.status))) {
        throw new AppError(409, 'PAYMENTS_CLOSED', 'Cycle is not accepting payment updates');
      }

      const fromState = payment.status;
      try {
        assertPaymentTransition(fromState, 'confirmed');
      } catch (err) {
        throw new AppError(409, 'INVALID_PAYMENT_TRANSITION', err.message);
      }

      const updatedChit = await Chit.findOneAndUpdate(
        { _id: chitId },
        { $inc: { receiptCounter: 1 } },
        { new: true, session }
      );

      const now = new Date();
      const updated = await Payment.findOneAndUpdate(
        { _id: paymentId, chit: chitId, status: fromState },
        {
          $set: {
            status: 'confirmed',
            method,
            referenceNumber,
            rejectionReason: null,
            submittedAt: payment.submittedAt || now,
            confirmedAt: now,
            confirmedBy: actorUserId,
            recordedByManager: true,
            receiptNumber: updatedChit.receiptCounter,
          },
        },
        { new: true, session }
      );

      if (!updated) {
        throw new AppError(409, 'CONCURRENT_MODIFICATION', 'Payment status changed concurrently');
      }

      await AuditLog.create(
        [
          {
            chit: chitId,
            cycle: updated.cycle,
            actor: actorUserId,
            type: 'payment_status_change',
            entityType: 'Payment',
            entityId: updated._id,
            fromState,
            toState: 'confirmed',
            amountPaise: updated.amountPaise,
            metadata: {
              recordedByManager: true,
              method,
              referenceNumber,
              receiptNumber: updated.receiptNumber,
            },
          },
        ],
        { session }
      );

      confirmedPayment = updated;
    });
  } finally {
    await session.endSession();
  }

  return formatPayment(confirmedPayment);
}

export async function coverPaymentGap({ chitId, paymentId, actorUserId }) {
  const payment = await Payment.findOne({ _id: paymentId, chit: chitId });
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
  }

  const cycle = await Cycle.findById(payment.cycle).lean();
  if (!cycle || !canProcessPaymentsInCycle(cycle.status)) {
    throw new AppError(409, 'PAYMENTS_CLOSED', 'Cycle is not accepting payment updates');
  }

  const fromState = payment.status;
  try {
    assertPaymentTransition(fromState, 'covered');
  } catch (err) {
    throw new AppError(409, 'INVALID_PAYMENT_TRANSITION', err.message);
  }

  payment.status = 'covered';
  payment.coveredByManager = true;
  await payment.save();

  await AuditLog.create({
    chit: chitId,
    cycle: payment.cycle,
    actor: actorUserId,
    type: 'payment_status_change',
    entityType: 'Payment',
    entityId: payment._id,
    fromState,
    toState: 'covered',
    amountPaise: payment.amountPaise,
    metadata: { coveredByManager: true },
  });

  return formatPayment(payment);
}

export async function addPaymentAdjustment({ chitId, paymentId, actorUserId, note, amountPaise }) {
  const payment = await Payment.findOne({ _id: paymentId, chit: chitId }).lean();
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
  }
  if (payment.status !== 'confirmed') {
    throw new AppError(
      409,
      'NOT_CONFIRMED',
      'Adjustments can only be logged for confirmed payments'
    );
  }

  const entry = await AuditLog.create({
    chit: chitId,
    cycle: payment.cycle,
    actor: actorUserId,
    type: 'payment_adjustment',
    entityType: 'Payment',
    entityId: payment._id,
    fromState: 'confirmed',
    toState: 'confirmed',
    amountPaise: amountPaise ?? null,
    metadata: { note },
  });

  return {
    id: entry._id.toString(),
    type: entry.type,
    amountPaise: entry.amountPaise,
    metadata: entry.metadata,
    createdAt: entry.createdAt,
  };
}

export async function listAuditLogs(chitId) {
  const logs = await AuditLog.find({ chit: chitId })
    .populate('actor', 'name phone')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  return logs.map((l) => ({
    id: l._id.toString(),
    type: l.type,
    entityType: l.entityType,
    entityId: l.entityId.toString(),
    fromState: l.fromState,
    toState: l.toState,
    amountPaise: l.amountPaise,
    metadata: l.metadata,
    actor: l.actor
      ? {
          id: l.actor._id.toString(),
          name: l.actor.name,
          phone: l.actor.phone,
        }
      : null,
    createdAt: l.createdAt,
  }));
}
