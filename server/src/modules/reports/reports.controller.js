import { asyncHandler } from '../../utils/asyncHandler.js';
import * as reportsService from './reports.service.js';

export const monthlySummary = asyncHandler(async (req, res) => {
  const rows = await reportsService.getMonthlySummaryReport(req.params.chitId);
  res.status(200).json({ summary: rows });
});

export const defaulters = asyncHandler(async (req, res) => {
  const rows = await reportsService.getDefaultersReport(req.params.chitId);
  res.status(200).json({ defaulters: rows });
});
