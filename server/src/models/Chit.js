import mongoose from 'mongoose';
import { DUE_DAY_MAX, DUE_DAY_MIN } from '@chitmanager/shared';

const chitSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    startDate: {
      type: Date,
      required: true,
    },
    dueDayOfMonth: {
      type: Number,
      required: true,
      min: DUE_DAY_MIN,
      max: DUE_DAY_MAX,
      validate: {
        validator: Number.isInteger,
        message: 'dueDayOfMonth must be an integer',
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    receiptCounter: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['active', 'completed'],
      default: 'active',
    },
  },
  { timestamps: true }
);

chitSchema.index({ createdBy: 1, createdAt: -1 });

export const Chit = mongoose.model('Chit', chitSchema);
