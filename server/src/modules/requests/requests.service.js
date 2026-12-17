import { Cycle, WinRequest } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

function formatWinRequest(reqDoc) {
  return {
    id: reqDoc._id.toString(),
    chit: reqDoc.chit.toString(),
    cycle: reqDoc.cycle.toString(),
    membership: reqDoc.membership?._id
      ? {
          id: reqDoc.membership._id.toString(),
          seatNo: reqDoc.membership.seatNo,
          isManager: reqDoc.membership.isManager,
          user: reqDoc.membership.user
            ? {
                id: reqDoc.membership.user._id.toString(),
                name: reqDoc.membership.user.name,
                phone: reqDoc.membership.user.phone,
              }
            : null,
        }
      : reqDoc.membership.toString(),
    reason: reqDoc.reason,
    status: reqDoc.status,
    createdAt: reqDoc.createdAt,
  };
}

export async function submitWinRequest({ chitId, cycleId, membership, reason }) {
  if (membership.liftedMonth !== null && membership.liftedMonth !== undefined) {
    throw new AppError(409, 'ALREADY_WON', 'You have already won a previous cycle in this chit');
  }

  const cycle = await Cycle.findOne({ _id: cycleId, chit: chitId }).lean();
  if (!cycle) {
    throw new AppError(404, 'CYCLE_NOT_FOUND', 'Cycle not found');
  }
  if (cycle.status !== 'open') {
    throw new AppError(
      409,
      'REQUESTS_CLOSED',
      'Win requests can only be submitted while the cycle is open'
    );
  }

  const existing = await WinRequest.findOne({
    cycle: cycleId,
    membership: membership.id,
  }).lean();
  if (existing) {
    throw new AppError(
      409,
      'REQUEST_EXISTS',
      'You have already submitted a win request for this cycle'
    );
  }

  const created = await WinRequest.create({
    chit: chitId,
    cycle: cycleId,
    membership: membership.id,
    reason,
    status: 'pending',
  });

  return formatWinRequest(created);
}

export async function listWinRequests({ chitId, cycleId, membership }) {
  const cycle = await Cycle.findOne({ _id: cycleId, chit: chitId }).lean();
  if (!cycle) {
    throw new AppError(404, 'CYCLE_NOT_FOUND', 'Cycle not found');
  }

  const filter =
    membership.role === 'manager'
      ? { chit: chitId, cycle: cycleId }
      : { chit: chitId, cycle: cycleId, membership: membership.id };

  const docs = await WinRequest.find(filter)
    .populate({
      path: 'membership',
      populate: { path: 'user', select: 'name phone' },
    })
    .sort({ createdAt: 1 })
    .lean();

  return docs.map(formatWinRequest);
}
