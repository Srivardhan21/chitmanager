import mongoose from 'mongoose';
import { PAYMENT_METHODS } from '@chitmanager/shared';

const payoutSchema = new mongoose.Schema(
  {
    chit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chit',
      required: true,
    },
    cycle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cycle',
      required: true,
    },
    winnerMembership: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Membership',
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'amountPaise must be a safe integer',
      },
    },
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
    },
    referenceNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    paidAt: {
      type: Date,
      required: true,
    },
    isSelfSettlement: {
      type: Boolean,
      required: true,
      default: false,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    receiptNumber: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { timestamps: true }
);

payoutSchema.index({ cycle: 1 }, { unique: true });
payoutSchema.index({ chit: 1, createdAt: -1 });

export const Payout = mongoose.model('Payout', payoutSchema);
