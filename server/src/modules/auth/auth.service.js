import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { Membership, User } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

const SALT_ROUNDS = 10;

function signAuthToken(userId) {
  return jwt.sign({ sub: userId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export async function registerUser({ name, phone, password }) {
  const existing = await User.findOne({ phone }).lean();
  if (existing) {
    throw new AppError(409, 'PHONE_EXISTS', 'An account with this phone number already exists');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({
    name,
    phone,
    passwordHash,
  });

  const token = signAuthToken(user._id.toString());
  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      phone: user.phone,
    },
    token,
  };
}

export async function loginUser({ phone, password }) {
  const user = await User.findOne({ phone }).select('+passwordHash');
  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid phone number or password');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid phone number or password');
  }

  const token = signAuthToken(user._id.toString());
  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      phone: user.phone,
    },
    token,
  };
}

export async function getUserProfile(userId) {
  const user = await User.findById(userId).select('_id name phone createdAt').lean();
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const memberships = await Membership.find({ user: userId })
    .populate('chit', 'name status startDate dueDayOfMonth')
    .lean();

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      phone: user.phone,
    },
    memberships: memberships.map((m) => ({
      id: m._id.toString(),
      role: m.role,
      isManager: m.isManager,
      seatNo: m.seatNo,
      liftedMonth: m.liftedMonth,
      chit: m.chit
        ? {
            id: m.chit._id.toString(),
            name: m.chit.name,
            status: m.chit.status,
            startDate: m.chit.startDate,
            dueDayOfMonth: m.chit.dueDayOfMonth,
          }
        : null,
    })),
  };
}
