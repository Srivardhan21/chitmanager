import { asyncHandler } from '../../utils/asyncHandler.js';
import * as invitesService from './invites.service.js';

export const create = asyncHandler(async (req, res) => {
  const invite = await invitesService.createInvite({
    chitId: req.params.chitId,
    userId: req.user.id,
  });
  res.status(201).json({ invite });
});

export const list = asyncHandler(async (req, res) => {
  const invites = await invitesService.listChitInvites(req.params.chitId);
  res.status(200).json({ invites });
});

export const revoke = asyncHandler(async (req, res) => {
  const invite = await invitesService.revokeInvite({
    chitId: req.params.chitId,
    inviteId: req.params.inviteId,
  });
  res.status(200).json({ invite });
});

export const preview = asyncHandler(async (req, res) => {
  const data = await invitesService.previewInvite(req.params.token);
  res.status(200).json(data);
});

export const accept = asyncHandler(async (req, res) => {
  const result = await invitesService.acceptInvite({
    token: req.params.token,
    userId: req.user.id,
  });
  res.status(201).json(result);
});
