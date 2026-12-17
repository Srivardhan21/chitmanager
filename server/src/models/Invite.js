import mongoose from 'mongoose';
import { INVITE_STATUSES } from '@chitmanager/shared';

const inviteSchema = new mongoose.Schema(
  {
    chit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chit',
      required: true,
    },
    token: {
      type: String,
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: INVITE_STATUSES,
      default: 'pending',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

inviteSchema.index({ token: 1 }, { unique: true });
inviteSchema.index({ chit: 1, status: 1, createdAt: -1 });

export const Invite = mongoose.model('Invite', inviteSchema);
