import mongoose from 'mongoose';
import { CYCLE_STATUSES, TOTAL_MONTHS } from '@chitmanager/shared';

const cycleSchema = new mongoose.Schema(
  {
    chit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chit',
      required: true,
    },
    monthNumber: {
      type: Number,
      required: true,
      min: 1,
      max: TOTAL_MONTHS,
      validate: {
        validator: Number.isInteger,
        message: 'monthNumber must be an integer',
      },
    },
    dueDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: CYCLE_STATUSES,
      default: 'open',
    },
    payoutAmountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'payoutAmountPaise must be a safe integer',
      },
    },
    winnerMembership: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Membership',
      default: null,
    },
    selectionMethod: {
      type: String,
      enum: ['manual', 'lottery', null],
      default: null,
    },
    lotteryEligibleMembers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Membership',
      },
    ],
    lotteryWinner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Membership',
      default: null,
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

cycleSchema.index({ chit: 1, monthNumber: 1 }, { unique: true });

export const Cycle = mongoose.model('Cycle', cycleSchema);
