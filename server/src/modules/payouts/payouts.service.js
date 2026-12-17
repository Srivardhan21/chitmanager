import mongoose from 'mongoose';
import { canRecordPayout } from '@chitmanager/shared';
import { AuditLog, Chit, Cycle, Membership, Payment, Payout } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

function formatPayout(payout) {
  return {
    id: payout._id.toString(),
    chit: payout.chit.toString(),
    cycle:
      payout.cycle && payout.cycle.monthNumber !== undefined
        ? {
            id: payout.cycle._id.toString(),
            monthNumber: payout.cycle.monthNumber,
          }
        : payout.cycle.toString(),
    winnerMembership:
      payout.winnerMembership && payout.winnerMembership.seatNo !== undefined
        ? {
            id: payout.winnerMembership._id.toString(),
            seatNo: payout.winnerMembership.seatNo,
            isManager: payout.winnerMembership.isManager,
            user: payout.winnerMembership.user
              ? {
                  id: payout.winnerMembership.user._id.toString(),
                  name: payout.winnerMembership.user.name,
                  phone: payout.winnerMembership.user.phone,
                }
              : null,
          }
        : payout.winnerMembership.toString(),
    amountPaise: payout.amountPaise,
    method: payout.method,
    referenceNumber: payout.referenceNumber,
    paidAt: payout.paidAt,
    isSelfSettlement: payout.isSelfSettlement,
    recordedBy: payout.recordedBy.toString(),
    receiptNumber: payout.receiptNumber,
    createdAt: payout.createdAt,
  };
}

export async function recordPayout({
  chitId,
  cycleId,
  actorUserId,
  method,
  referenceNumber,
  paidAt,
}) {
  const session = await mongoose.startSession();
  let createdPayout;

  try {
    await session.withTransaction(async () => {
      const cycle = await Cycle.findOne({ _id: cycleId, chit: chitId }).session(session);
      if (!cycle) {
        throw new AppError(404, 'CYCLE_NOT_FOUND', 'Cycle not found');
      }

      const payments = await Payment.find({ cycle: cycleId, chit: chitId })
        .select('status')
        .session(session)
        .lean();

      if (
        !canRecordPayout(
          cycle.status,
          payments.map((p) => p.status)
        )
      ) {
        throw new AppError(
          409,
          'PAYOUT_NOT_READY',
          'Payout requires status winner_selected and all 20 payments confirmed or covered'
        );
      }

      const existingPayout = await Payout.findOne({ cycle: cycleId }).session(session).lean();
      if (existingPayout) {
        throw new AppError(409, 'PAYOUT_EXISTS', 'Payout already recorded for this cycle');
      }

      const winnerMembership = await Membership.findOne({
        _id: cycle.winnerMembership,
        chit: chitId,
      }).session(session);

      if (!winnerMembership) {
        throw new AppError(404, 'WINNER_NOT_FOUND', 'Winner membership not found');
      }
      if (winnerMembership.liftedMonth !== null && winnerMembership.liftedMonth !== undefined) {
        throw new AppError(409, 'WINNER_ALREADY_LIFTED', 'Selected winner has already lifted');
      }

      const updatedChit = await Chit.findOneAndUpdate(
        { _id: chitId },
        { $inc: { receiptCounter: 1 } },
        { returnDocument: 'after', session }
      );

      const isSelfSettlement = Boolean(winnerMembership.isManager);
      const payoutDate = paidAt || new Date();

      const [payout] = await Payout.create(
        [
          {
            chit: chitId,
            cycle: cycle._id,
            winnerMembership: winnerMembership._id,
            amountPaise: cycle.payoutAmountPaise,
            method,
            referenceNumber,
            paidAt: payoutDate,
            isSelfSettlement,
            recordedBy: actorUserId,
            receiptNumber: updatedChit.receiptCounter,
          },
        ],
        { session }
      );

      // Atomically set winner's liftedMonth and advance cycle to paid_out
      winnerMembership.liftedMonth = cycle.monthNumber;
      await winnerMembership.save({ session });

      cycle.status = 'paid_out';
      await cycle.save({ session });

      await AuditLog.create(
        [
          {
            chit: chitId,
            cycle: cycle._id,
            actor: actorUserId,
            type: 'payout_recorded',
            entityType: 'Payout',
            entityId: payout._id,
            fromState: 'winner_selected',
            toState: 'paid_out',
            amountPaise: payout.amountPaise,
            metadata: {
              method,
              referenceNumber,
              isSelfSettlement,
              receiptNumber: payout.receiptNumber,
              winnerSeatNo: winnerMembership.seatNo,
              liftedMonth: cycle.monthNumber,
            },
          },
        ],
        { session }
      );

      createdPayout = payout;
    });
  } finally {
    await session.endSession();
  }

  return formatPayout(createdPayout);
}

export async function getCyclePayout({ chitId, cycleId, membership }) {
  const payout = await Payout.findOne({ chit: chitId, cycle: cycleId })
    .populate('cycle', 'monthNumber')
    .populate({
      path: 'winnerMembership',
      populate: { path: 'user', select: 'name phone' },
    })
    .lean();

  if (!payout) {
    throw new AppError(404, 'PAYOUT_NOT_FOUND', 'Payout not recorded for this cycle');
  }

  if (membership.role !== 'manager' && payout.winnerMembership?._id?.toString() !== membership.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only view your own payout record');
  }

  return formatPayout(payout);
}

export async function listChitPayouts(chitId) {
  const payouts = await Payout.find({ chit: chitId })
    .populate('cycle', 'monthNumber')
    .populate({
      path: 'winnerMembership',
      populate: { path: 'user', select: 'name phone' },
    })
    .sort({ createdAt: -1 })
    .lean();

  return payouts.map(formatPayout);
}
