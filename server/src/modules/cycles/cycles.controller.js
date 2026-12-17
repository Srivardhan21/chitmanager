import { asyncHandler } from '../../utils/asyncHandler.js';
import * as cyclesService from './cycles.service.js';

export const open = asyncHandler(async (req, res) => {
  const cycle = await cyclesService.openNextCycle({
    chitId: req.params.chitId,
    actorUserId: req.user.id,
  });
  res.status(201).json({ cycle });
});

export const list = asyncHandler(async (req, res) => {
  const cycles = await cyclesService.listCycles(req.params.chitId);
  res.status(200).json({ cycles });
});

export const detail = asyncHandler(async (req, res) => {
  const result = await cyclesService.getCycleDetail({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    membership: req.membership,
  });
  res.status(200).json(result);
});

export const selectWinner = asyncHandler(async (req, res) => {
  const cycle = await cyclesService.selectManualWinner({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    membershipId: req.body.membershipId,
    actorUserId: req.user.id,
  });
  res.status(200).json({ cycle });
});

export const lottery = asyncHandler(async (req, res) => {
  const cycle = await cyclesService.runCycleLottery({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    actorUserId: req.user.id,
  });
  res.status(200).json({ cycle });
});

export const close = asyncHandler(async (req, res) => {
  const cycle = await cyclesService.closeCycle({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    actorUserId: req.user.id,
  });
  res.status(200).json({ cycle });
});
