import { env } from '../../config/env.js';
import { AUTH_COOKIE_NAME } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as authService from './auth.service.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: SEVEN_DAYS_MS,
    path: '/',
  };
}

export const register = asyncHandler(async (req, res) => {
  const { user, token } = await authService.registerUser(req.body);
  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
  res.status(201).json({ user });
});

export const login = asyncHandler(async (req, res) => {
  const { user, token } = await authService.loginUser(req.body);
  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
  res.status(200).json({ user });
});

export const logout = asyncHandler(async (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.status(200).json({ message: 'Logged out' });
});

export const me = asyncHandler(async (req, res) => {
  const profile = await authService.getUserProfile(req.user.id);
  res.status(200).json(profile);
});
