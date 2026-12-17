import mongoose from 'mongoose';
import { ROLES, TOTAL_MONTHS, TOTAL_SEATS } from '@chitmanager/shared';

const membershipSchema = new mongoose.Schema(
  {
    chit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chit',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ROLES,
      required: true,
    },
    isManager: {
      type: Boolean,
      required: true,
      default: false,
    },
    seatNo: {
      type: Number,
      required: true,
      min: 1,
      max: TOTAL_SEATS,
      validate: {
        validator: Number.isInteger,
        message: 'seatNo must be an integer',
      },
    },
    liftedMonth: {
      type: Number,
      default: null,
      validate: {
        validator: (v) => v === null || (Number.isInteger(v) && v >= 1 && v <= TOTAL_MONTHS),
        message: 'liftedMonth must be null or an integer between 1 and 20',
      },
    },
  },
  { timestamps: true }
);

membershipSchema.index({ chit: 1, user: 1 }, { unique: true });
membershipSchema.index({ chit: 1, seatNo: 1 }, { unique: true });
membershipSchema.index({ user: 1 });

export const Membership = mongoose.model('Membership', membershipSchema);
