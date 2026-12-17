import mongoose from 'mongoose';
import {
  TOTAL_MONTHS,
  calculateInstallmentPaise,
  canOpenCycle,
  canTransitionCycle,
  computeCycleDueDate,
  selectLotteryWinner,
  sumInstallmentsPaise,
  validateManualWinnerSelection,
} from '@chitmanager/shared';
import { AuditLog, Chit, Cycle, Membership, Payment, WinRequest } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

function formatCycle(cycle) {
  return {
    id: cycle._id.toString(),
    chit: cycle.chit.toString(),
    monthNumber: cycle.monthNumber,
    dueDate: cycle.dueDate,
    status: cycle.status,
    payoutAmountPaise: cycle.payoutAmountPaise,
    winnerMembership: cycle.winnerMembership
      ? cycle.winnerMembership.seatNo !== undefined
        ? {
            id: cycle.winnerMembership._id.toString(),
            seatNo: cycle.winnerMembership.seatNo,
            isManager: cycle.winnerMembership.isManager,
            user: cycle.winnerMembership.user
              ? {
                  id: cycle.winnerMembership.user._id.toString(),
                  name: cycle.winnerMembership.user.name,
                  phone: cycle.winnerMembership.user.phone,
                }
              : null,
          }
        : cycle.winnerMembership.toString()
      : null,
    selectionMethod: cycle.selectionMethod,
    lotteryEligibleMembers: (cycle.lotteryEligibleMembers || []).map((id) => id.toString()),
    lotteryWinner: cycle.lotteryWinner ? cycle.lotteryWinner.toString() : null,
    openedAt: cycle.openedAt,
    closedAt: cycle.closedAt,
  };
}

export async function openNextCycle({ chitId, actorUserId }) {
  const session = await mongoose.startSession();
  let createdCycle;

  try {
    await session.withTransaction(async () => {
      const chit = await Chit.findById(chitId).session(session);
      if (!chit) {
        throw new AppError(404, 'CHIT_NOT_FOUND', 'Chit not found');
      }

      const memberships = await Membership.find({ chit: chitId })
        .sort({ seatNo: 1 })
        .session(session)
        .lean();

      if (!canOpenCycle(memberships.length)) {
        throw new AppError(
          409,
          'CHIT_NOT_FULL',
          `All 20 seats must be filled before opening a cycle (currently ${memberships.length}/20)`
        );
      }

      const activeCycle = await Cycle.findOne({
        chit: chitId,
        status: { $ne: 'closed' },
      }).session(session);

      if (activeCycle) {
        throw new AppError(
          409,
          'ACTIVE_CYCLE_EXISTS',
          `Month ${activeCycle.monthNumber} is still ${activeCycle.status}; close it before opening the next month`
        );
      }

      const lastCycle = await Cycle.findOne({ chit: chitId })
        .sort({ monthNumber: -1 })
        .session(session)
        .lean();

      const monthNumber = lastCycle ? lastCycle.monthNumber + 1 : 1;
      if (monthNumber > TOTAL_MONTHS) {
        throw new AppError(409, 'CHIT_COMPLETED', 'All 20 monthly cycles have already been opened');
      }

      const dueDate = computeCycleDueDate(chit.startDate, monthNumber, chit.dueDayOfMonth);

      const installmentRows = memberships.map((m) => ({
        membership: m._id,
        amountPaise: calculateInstallmentPaise({
          isManager: m.isManager,
          liftedMonth: m.liftedMonth,
          month: monthNumber,
        }),
      }));

      const payoutAmountPaise = sumInstallmentsPaise(installmentRows.map((r) => r.amountPaise));

      const [cycle] = await Cycle.create(
        [
          {
            chit: chitId,
            monthNumber,
            dueDate,
            status: 'open',
            payoutAmountPaise,
          },
        ],
        { session }
      );

      await Payment.insertMany(
        installmentRows.map((row) => ({
          chit: chitId,
          cycle: cycle._id,
          membership: row.membership,
          amountPaise: row.amountPaise,
          status: 'pending',
        })),
        { session }
      );

      await AuditLog.create(
        [
          {
            chit: chitId,
            cycle: cycle._id,
            actor: actorUserId,
            type: 'cycle_opened',
            entityType: 'Cycle',
            entityId: cycle._id,
            fromState: null,
            toState: 'open',
            amountPaise: payoutAmountPaise,
            metadata: { monthNumber, dueDate },
          },
        ],
        { session }
      );

      createdCycle = cycle;
    });
  } finally {
    await session.endSession();
  }

  return formatCycle(createdCycle);
}

export async function listCycles(chitId) {
  const cycles = await Cycle.find({ chit: chitId })
    .populate({
      path: 'winnerMembership',
      populate: { path: 'user', select: 'name phone' },
    })
    .sort({ monthNumber: -1 })
    .lean();

  return cycles.map(formatCycle);
}

export async function getCycleDetail({ chitId, cycleId, membership }) {
  const cycle = await Cycle.findOne({ _id: cycleId, chit: chitId })
    .populate({
      path: 'winnerMembership',
      populate: { path: 'user', select: 'name phone' },
    })
    .lean();

  if (!cycle) {
    throw new AppError(404, 'CYCLE_NOT_FOUND', 'Cycle not found');
  }

  const isManager = membership.role === 'manager';

  const requestFilter = isManager
    ? { cycle: cycleId, chit: chitId }
    : { cycle: cycleId, chit: chitId, membership: membership.id };

  const requests = await WinRequest.find(requestFilter)
    .populate({
      path: 'membership',
      populate: { path: 'user', select: 'name phone' },
    })
    .sort({ createdAt: 1 })
    .lean();

  return {
    cycle: formatCycle(cycle),
    winRequests: requests.map((r) => ({
      id: r._id.toString(),
      reason: r.reason,
      status: r.status,
      createdAt: r.createdAt,
      membership: r.membership
        ? {
            id: r.membership._id.toString(),
            seatNo: r.membership.seatNo,
            isManager: r.membership.isManager,
            user: r.membership.user
              ? {
                  id: r.membership.user._id.toString(),
                  name: r.membership.user.name,
                  phone: r.membership.user.phone,
                }
              : null,
          }
        : null,
    })),
  };
}

export async function selectManualWinner({ chitId, cycleId, membershipId, actorUserId }) {
  const session = await mongoose.startSession();
  let updatedCycle;

  try {
    await session.withTransaction(async () => {
      const cycle = await Cycle.findOne({ _id: cycleId, chit: chitId }).session(session);
      if (!cycle) {
        throw new AppError(404, 'CYCLE_NOT_FOUND', 'Cycle not found');
      }
      if (cycle.status !== 'open' && cycle.status !== 'winner_selected') {
        throw new AppError(
          409,
          'WINNER_LOCKED',
          'Winner cannot be changed after payout is recorded'
        );
      }

      const memberships = await Membership.find({ chit: chitId }).session(session).lean();
      const formattedMemberships = memberships.map((m) => ({
        ...m,
        id: m._id.toString(),
      }));

      const winRequests = await WinRequest.find({ cycle: cycleId, chit: chitId }).session(session);
      if (winRequests.length === 0) {
        throw new AppError(
          409,
          'NO_WIN_REQUESTS',
          'No win requests submitted for this cycle; run the lottery instead'
        );
      }

      let winner;
      try {
        winner = validateManualWinnerSelection(formattedMemberships, winRequests, membershipId);
      } catch (err) {
        throw new AppError(409, 'INVALID_WINNER_SELECTION', err.message);
      }

      const previousWinnerId = cycle.winnerMembership ? cycle.winnerMembership.toString() : null;
      const isChange = cycle.status === 'winner_selected' && previousWinnerId !== winner.id;

      cycle.winnerMembership = winner._id;
      cycle.selectionMethod = 'manual';
      cycle.status = 'winner_selected';
      await cycle.save({ session });

      await WinRequest.updateMany(
        { cycle: cycleId, chit: chitId },
        { $set: { status: 'declined' } },
        { session }
      );
      await WinRequest.updateOne(
        { cycle: cycleId, chit: chitId, membership: winner._id },
        { $set: { status: 'selected' } },
        { session }
      );

      await AuditLog.create(
        [
          {
            chit: chitId,
            cycle: cycle._id,
            actor: actorUserId,
            type: isChange ? 'winner_changed' : 'winner_selected',
            entityType: 'Cycle',
            entityId: cycle._id,
            fromState: previousWinnerId,
            toState: winner.id,
            metadata: { method: 'manual', seatNo: winner.seatNo },
          },
        ],
        { session }
      );

      updatedCycle = cycle;
    });
  } finally {
    await session.endSession();
  }

  return formatCycle(updatedCycle);
}

export async function runCycleLottery({ chitId, cycleId, actorUserId }) {
  const session = await mongoose.startSession();
  let updatedCycle;

  try {
    await session.withTransaction(async () => {
      const cycle = await Cycle.findOne({ _id: cycleId, chit: chitId }).session(session);
      if (!cycle) {
        throw new AppError(404, 'CYCLE_NOT_FOUND', 'Cycle not found');
      }
      if (cycle.status !== 'open' && cycle.status !== 'winner_selected') {
        throw new AppError(
          409,
          'WINNER_LOCKED',
          'Winner cannot be changed after payout is recorded'
        );
      }

      const winRequests = await WinRequest.find({ cycle: cycleId, chit: chitId })
        .session(session)
        .lean();

      const memberships = await Membership.find({ chit: chitId })
        .sort({ seatNo: 1 })
        .session(session)
        .lean();
      const formattedMemberships = memberships.map((m) => ({
        ...m,
        id: m._id.toString(),
      }));

      let lotteryResult;
      try {
        lotteryResult = selectLotteryWinner(formattedMemberships, winRequests);
      } catch (err) {
        throw new AppError(409, 'LOTTERY_NOT_ALLOWED', err.message);
      }

      const previousWinnerId = cycle.winnerMembership ? cycle.winnerMembership.toString() : null;
      const isChange =
        cycle.status === 'winner_selected' && previousWinnerId !== lotteryResult.winner.id;

      cycle.lotteryEligibleMembers = lotteryResult.eligibleMemberIds;
      cycle.lotteryWinner = lotteryResult.winner._id;
      cycle.winnerMembership = lotteryResult.winner._id;
      cycle.selectionMethod = 'lottery';
      cycle.status = 'winner_selected';
      await cycle.save({ session });

      await AuditLog.create(
        [
          {
            chit: chitId,
            cycle: cycle._id,
            actor: actorUserId,
            type: isChange ? 'winner_changed' : 'winner_selected',
            entityType: 'Cycle',
            entityId: cycle._id,
            fromState: previousWinnerId,
            toState: lotteryResult.winner.id,
            metadata: {
              method: 'lottery',
              eligibleCount: lotteryResult.eligibleMemberIds.length,
              seatNo: lotteryResult.winner.seatNo,
            },
          },
        ],
        { session }
      );

      updatedCycle = cycle;
    });
  } finally {
    await session.endSession();
  }

  return formatCycle(updatedCycle);
}

export async function closeCycle({ chitId, cycleId, actorUserId }) {
  const session = await mongoose.startSession();
  let closedCycle;

  try {
    await session.withTransaction(async () => {
      const cycle = await Cycle.findOne({ _id: cycleId, chit: chitId }).session(session);
      if (!cycle) {
        throw new AppError(404, 'CYCLE_NOT_FOUND', 'Cycle not found');
      }
      if (!canTransitionCycle(cycle.status, 'closed')) {
        throw new AppError(
          409,
          'INVALID_CYCLE_TRANSITION',
          `Cycle can only be closed after payout is recorded (current status: ${cycle.status})`
        );
      }

      cycle.status = 'closed';
      cycle.closedAt = new Date();
      await cycle.save({ session });

      if (cycle.monthNumber === TOTAL_MONTHS) {
        await Chit.updateOne({ _id: chitId }, { $set: { status: 'completed' } }, { session });
      }

      await AuditLog.create(
        [
          {
            chit: chitId,
            cycle: cycle._id,
            actor: actorUserId,
            type: 'cycle_closed',
            entityType: 'Cycle',
            entityId: cycle._id,
            fromState: 'paid_out',
            toState: 'closed',
            metadata: { monthNumber: cycle.monthNumber },
          },
        ],
        { session }
      );

      closedCycle = cycle;
    });
  } finally {
    await session.endSession();
  }

  return formatCycle(closedCycle);
}
