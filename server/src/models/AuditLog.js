import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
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
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    type: {
      type: String,
      required: true,
      enum: [
        'cycle_opened',
        'cycle_closed',
        'winner_selected',
        'winner_changed',
        'payment_status_change',
        'payment_adjustment',
        'payout_recorded',
        'reminder_sent',
      ],
    },
    entityType: {
      type: String,
      required: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    fromState: {
      type: String,
      default: null,
    },
    toState: {
      type: String,
      default: null,
    },
    amountPaise: {
      type: Number,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

auditLogSchema.index({ chit: 1, createdAt: -1 });
auditLogSchema.index({ chit: 1, cycle: 1, type: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
