import mongoose from 'mongoose';

const outboxMessageSchema = new mongoose.Schema(
  {
    chit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chit',
      required: true,
    },
    cycle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cycle',
      default: null,
    },
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    provider: {
      type: String,
      default: 'mock',
    },
    status: {
      type: String,
      enum: ['sent', 'failed'],
      default: 'sent',
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

outboxMessageSchema.index({ chit: 1, sentAt: -1 });

export const OutboxMessage = mongoose.model('OutboxMessage', outboxMessageSchema);
