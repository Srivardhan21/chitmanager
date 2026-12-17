import { asyncHandler } from '../../utils/asyncHandler.js';
import * as requestsService from './requests.service.js';

export const submit = asyncHandler(async (req, res) => {
  const winRequest = await requestsService.submitWinRequest({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    membership: req.membership,
    reason: req.body.reason,
  });
  res.status(201).json({ winRequest });
});

export const list = asyncHandler(async (req, res) => {
  const winRequests = await requestsService.listWinRequests({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    membership: req.membership,
  });
  res.status(200).json({ winRequests });
});
