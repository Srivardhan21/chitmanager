import mongoose from 'mongoose';

const winRequestSchema = new mongoose.Schema(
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
    reason: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ['pending', 'selected', 'declined'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

winRequestSchema.index({ cycle: 1, membership: 1 }, { unique: true });
winRequestSchema.index({ chit: 1, cycle: 1 });

export const WinRequest = mongoose.model('WinRequest', winRequestSchema);
