import mongoose from 'mongoose';
import { MANAGER_SEAT_NO, TOTAL_SEATS, generateMemberSchedule } from '@chitmanager/shared';
import { Chit, Membership } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

export async function createChit({ userId, name, description, startDate, dueDayOfMonth }) {
  const session = await mongoose.startSession();
  let createdChit;
  let createdMembership;

  try {
    await session.withTransaction(async () => {
      const [chit] = await Chit.create(
        [
          {
            name,
            description: description || '',
            startDate,
            dueDayOfMonth,
            createdBy: userId,
          },
        ],
        { session }
      );

      const [membership] = await Membership.create(
        [
          {
            chit: chit._id,
            user: userId,
            role: 'manager',
            isManager: true,
            seatNo: MANAGER_SEAT_NO,
            liftedMonth: null,
          },
        ],
        { session }
      );

      createdChit = chit;
      createdMembership = membership;
    });
  } finally {
    await session.endSession();
  }

  return {
    chit: {
      id: createdChit._id.toString(),
      name: createdChit.name,
      description: createdChit.description,
      startDate: createdChit.startDate,
      dueDayOfMonth: createdChit.dueDayOfMonth,
      status: createdChit.status,
      receiptCounter: createdChit.receiptCounter,
      memberCount: 1,
      totalSeats: TOTAL_SEATS,
    },
    membership: {
      id: createdMembership._id.toString(),
      role: createdMembership.role,
      isManager: createdMembership.isManager,
      seatNo: createdMembership.seatNo,
      liftedMonth: createdMembership.liftedMonth,
    },
  };
}

export async function listUserChits(userId) {
  const memberships = await Membership.find({ user: userId })
    .populate('chit')
    .sort({ createdAt: -1 })
    .lean();

  const chitIds = memberships.map((m) => m.chit?._id).filter(Boolean);
  const counts = await Membership.aggregate([
    { $match: { chit: { $in: chitIds } } },
    { $group: { _id: '$chit', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

  return memberships
    .filter((m) => m.chit)
    .map((m) => ({
      chit: {
        id: m.chit._id.toString(),
        name: m.chit.name,
        description: m.chit.description,
        startDate: m.chit.startDate,
        dueDayOfMonth: m.chit.dueDayOfMonth,
        status: m.chit.status,
        memberCount: countMap.get(m.chit._id.toString()) || 0,
        totalSeats: TOTAL_SEATS,
      },
      membership: {
        id: m._id.toString(),
        role: m.role,
        isManager: m.isManager,
        seatNo: m.seatNo,
        liftedMonth: m.liftedMonth,
      },
    }));
}

export async function getChitDetail(chitId, membership) {
  const chit = await Chit.findById(chitId).lean();
  if (!chit) {
    throw new AppError(404, 'CHIT_NOT_FOUND', 'Chit not found');
  }

  const memberCount = await Membership.countDocuments({ chit: chitId });

  return {
    chit: {
      id: chit._id.toString(),
      name: chit.name,
      description: chit.description,
      startDate: chit.startDate,
      dueDayOfMonth: chit.dueDayOfMonth,
      status: chit.status,
      receiptCounter: chit.receiptCounter,
      memberCount,
      totalSeats: TOTAL_SEATS,
    },
    membership,
  };
}

export async function listChitMembers(chitId) {
  const memberships = await Membership.find({ chit: chitId })
    .populate('user', 'name phone')
    .sort({ seatNo: 1 })
    .lean();

  return memberships.map((m) => ({
    id: m._id.toString(),
    seatNo: m.seatNo,
    role: m.role,
    isManager: m.isManager,
    liftedMonth: m.liftedMonth,
    user: m.user
      ? {
          id: m.user._id.toString(),
          name: m.user.name,
          phone: m.user.phone,
        }
      : null,
  }));
}

export async function getMemberSchedule(membership) {
  return generateMemberSchedule({
    isManager: membership.isManager,
    liftedMonth: membership.liftedMonth,
  });
}
