import { asyncHandler } from '../../utils/asyncHandler.js';
import * as chitsService from './chits.service.js';

export const create = asyncHandler(async (req, res) => {
  const result = await chitsService.createChit({
    userId: req.user.id,
    ...req.body,
  });
  res.status(201).json(result);
});

export const list = asyncHandler(async (req, res) => {
  const chits = await chitsService.listUserChits(req.user.id);
  res.status(200).json({ chits });
});

export const detail = asyncHandler(async (req, res) => {
  const result = await chitsService.getChitDetail(req.params.chitId, req.membership);
  res.status(200).json(result);
});

export const members = asyncHandler(async (req, res) => {
  const listMembers = await chitsService.listChitMembers(req.params.chitId);
  res.status(200).json({ members: listMembers });
});

export const schedule = asyncHandler(async (req, res) => {
  const rows = await chitsService.getMemberSchedule(req.membership);
  res.status(200).json({ schedule: rows });
});
