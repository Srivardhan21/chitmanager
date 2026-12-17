import { asyncHandler } from '../../utils/asyncHandler.js';
import * as payoutsService from './payouts.service.js';

export const record = asyncHandler(async (req, res) => {
  const payout = await payoutsService.recordPayout({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    actorUserId: req.user.id,
    ...req.body,
  });
  res.status(201).json({ payout });
});

export const getByCycle = asyncHandler(async (req, res) => {
  const payout = await payoutsService.getCyclePayout({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    membership: req.membership,
  });
  res.status(200).json({ payout });
});

export const list = asyncHandler(async (req, res) => {
  const payouts = await payoutsService.listChitPayouts(req.params.chitId);
  res.status(200).json({ payouts });
});
