import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Membership, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const AUTH_COOKIE_NAME = 'chitmanager_token';

/**
 * Verify JWT from httpOnly cookie and attach req.user.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired session');
  }

  const user = await User.findById(payload.sub).select('_id name phone').lean();
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User account not found');
  }

  req.user = {
    id: user._id.toString(),
    name: user.name,
    phone: user.phone,
  };
  next();
});

/**
 * Load the authenticated user's Membership for req.params.chitId.
 * Rejects with 403 if the user is not a member of that chit.
 * @param {string} [paramName='chitId']
 */
export function requireChitMembership(paramName = 'chitId') {
  return asyncHandler(async (req, _res, next) => {
    const chitId = req.params[paramName];
    if (!chitId) {
      throw new AppError(400, 'MISSING_CHIT_ID', 'Chit ID is required');
    }

    const membership = await Membership.findOne({
      chit: chitId,
      user: req.user.id,
    }).lean();

    if (!membership) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this chit');
    }

    req.membership = {
      ...membership,
      id: membership._id.toString(),
      chit: membership.chit.toString(),
      user: membership.user.toString(),
    };
    next();
  });
}

/**
 * Enforce a specific per-chit role ('manager' or 'member') on req.membership.
 * Must be used after requireChitMembership().
 * @param {'manager' | 'member'} role
 */
export function requireChitRole(role) {
  return (req, _res, next) => {
    if (!req.membership || req.membership.role !== role) {
      return next(
        new AppError(403, 'FORBIDDEN', `This action requires ${role} access in this chit`)
      );
    }
    return next();
  };
}

/**
 * Ownership check: allows the chit's manager, or a member accessing their own resource.
 * @param {(req: import('express').Request) => Promise<string> | string} getOwnerUserId
 */
export function requireOwnershipOrManager(getOwnerUserId) {
  return asyncHandler(async (req, _res, next) => {
    if (!req.membership) {
      throw new AppError(403, 'FORBIDDEN', 'Chit membership context missing');
    }
    if (req.membership.role === 'manager') {
      return next();
    }
    const ownerUserId = await getOwnerUserId(req);
    if (!ownerUserId || ownerUserId.toString() !== req.user.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only access your own records');
    }
    return next();
  });
}
