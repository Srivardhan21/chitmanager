import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { INVITE_EXPIRY_DAYS, TOTAL_SEATS } from '@chitmanager/shared';
import { Invite, Membership } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function formatInvite(invite) {
  return {
    id: invite._id.toString(),
    chit: invite.chit.toString(),
    token: invite.token,
    status: invite.status,
    expiresAt: invite.expiresAt,
    acceptedBy: invite.acceptedBy ? invite.acceptedBy.toString() : null,
    acceptedAt: invite.acceptedAt,
    createdAt: invite.createdAt,
  };
}

export async function createInvite({ chitId, userId }) {
  const memberCount = await Membership.countDocuments({ chit: chitId });
  if (memberCount >= TOTAL_SEATS) {
    throw new AppError(409, 'CHIT_FULL', `All ${TOTAL_SEATS} seats are already filled`);
  }

  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + INVITE_EXPIRY_DAYS * MS_PER_DAY);

  const invite = await Invite.create({
    chit: chitId,
    token,
    createdBy: userId,
    status: 'pending',
    expiresAt,
  });

  return formatInvite(invite);
}

export async function listChitInvites(chitId) {
  const invites = await Invite.find({ chit: chitId })
    .populate('acceptedBy', 'name phone')
    .sort({ createdAt: -1 })
    .lean();

  return invites.map((inv) => ({
    id: inv._id.toString(),
    token: inv.token,
    status: inv.status,
    expiresAt: inv.expiresAt,
    acceptedAt: inv.acceptedAt,
    acceptedBy: inv.acceptedBy
      ? {
          id: inv.acceptedBy._id.toString(),
          name: inv.acceptedBy.name,
          phone: inv.acceptedBy.phone,
        }
      : null,
    createdAt: inv.createdAt,
  }));
}

export async function revokeInvite({ chitId, inviteId }) {
  const invite = await Invite.findOne({ _id: inviteId, chit: chitId });
  if (!invite) {
    throw new AppError(404, 'INVITE_NOT_FOUND', 'Invite not found');
  }
  if (invite.status !== 'pending') {
    throw new AppError(
      409,
      'INVITE_NOT_PENDING',
      `Cannot revoke an invite with status ${invite.status}`
    );
  }

  invite.status = 'revoked';
  await invite.save();
  return formatInvite(invite);
}

export async function previewInvite(token) {
  const invite = await Invite.findOne({ token })
    .populate('chit', 'name description startDate dueDayOfMonth')
    .lean();
  if (!invite || !invite.chit) {
    throw new AppError(404, 'INVITE_NOT_FOUND', 'Invite link is invalid');
  }

  const isExpired = new Date(invite.expiresAt).getTime() <= Date.now();
  return {
    status: invite.status,
    isExpired,
    expiresAt: invite.expiresAt,
    chit: {
      id: invite.chit._id.toString(),
      name: invite.chit.name,
      description: invite.chit.description,
      startDate: invite.chit.startDate,
      dueDayOfMonth: invite.chit.dueDayOfMonth,
    },
  };
}

export async function acceptInvite({ token, userId }) {
  const session = await mongoose.startSession();
  let membership;

  try {
    await session.withTransaction(async () => {
      const invite = await Invite.findOne({ token }).session(session);
      if (!invite) {
        throw new AppError(404, 'INVITE_NOT_FOUND', 'Invite link is invalid');
      }
      if (invite.status === 'accepted') {
        throw new AppError(409, 'INVITE_ALREADY_USED', 'This invite link has already been used');
      }
      if (invite.status === 'revoked') {
        throw new AppError(410, 'INVITE_REVOKED', 'This invite link has been revoked');
      }
      if (new Date(invite.expiresAt).getTime() <= Date.now()) {
        throw new AppError(410, 'INVITE_EXPIRED', 'This invite link has expired');
      }

      const existingMembership = await Membership.findOne({
        chit: invite.chit,
        user: userId,
      }).session(session);
      if (existingMembership) {
        throw new AppError(409, 'ALREADY_MEMBER', 'You are already a member of this chit');
      }

      const currentMembers = await Membership.find({ chit: invite.chit })
        .sort({ seatNo: -1 })
        .select('seatNo')
        .session(session)
        .lean();

      if (currentMembers.length >= TOTAL_SEATS) {
        throw new AppError(
          409,
          'CHIT_FULL',
          `This chit already has all ${TOTAL_SEATS} seats filled`
        );
      }

      const maxSeatNo = currentMembers.length > 0 ? currentMembers[0].seatNo : 0;
      const nextSeatNo = maxSeatNo + 1;

      const [created] = await Membership.create(
        [
          {
            chit: invite.chit,
            user: userId,
            role: 'member',
            isManager: false,
            seatNo: nextSeatNo,
            liftedMonth: null,
          },
        ],
        { session }
      );

      invite.status = 'accepted';
      invite.acceptedBy = userId;
      invite.acceptedAt = new Date();
      await invite.save({ session });

      membership = created;
    });
  } finally {
    await session.endSession();
  }

  return {
    membership: {
      id: membership._id.toString(),
      chit: membership.chit.toString(),
      user: membership.user.toString(),
      role: membership.role,
      isManager: membership.isManager,
      seatNo: membership.seatNo,
      liftedMonth: membership.liftedMonth,
    },
  };
}
