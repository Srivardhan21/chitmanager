import mongoose from 'mongoose';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '@chitmanager/shared';

const paymentSchema = new mongoose.Schema(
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
    membership: {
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
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'pending',
    },
    method: {
      type: String,
      enum: [...PAYMENT_METHODS, null],
      default: null,
    },
    referenceNumber: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    confirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recordedByManager: {
      type: Boolean,
      default: false,
    },
    coveredByManager: {
      type: Boolean,
      default: false,
    },
    receiptNumber: {
      type: Number,
      default: null,
      min: 1,
    },
  },
  { timestamps: true }
);

paymentSchema.index({ cycle: 1, membership: 1 }, { unique: true });
paymentSchema.index({ chit: 1, status: 1 });
paymentSchema.index({ membership: 1, cycle: 1 });

export const Payment = mongoose.model('Payment', paymentSchema);
