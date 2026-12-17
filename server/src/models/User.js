import mongoose from 'mongoose';
import { PHONE_REGEX } from '@chitmanager/shared';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      match: PHONE_REGEX,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
  },
  { timestamps: true }
);

userSchema.index({ phone: 1 }, { unique: true });

export const User = mongoose.model('User', userSchema);
