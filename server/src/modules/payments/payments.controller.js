import { asyncHandler } from '../../utils/asyncHandler.js';
import * as paymentsService from './payments.service.js';

export const listByCycle = asyncHandler(async (req, res) => {
  const payments = await paymentsService.listCyclePayments({
    chitId: req.params.chitId,
    cycleId: req.params.cycleId,
    membership: req.membership,
  });
  res.status(200).json({ payments });
});

export const listMine = asyncHandler(async (req, res) => {
  const payments = await paymentsService.listMyPayments({
    chitId: req.params.chitId,
    membership: req.membership,
  });
  res.status(200).json({ payments });
});

export const receivables = asyncHandler(async (req, res) => {
  const items = await paymentsService.listReceivables(req.params.chitId);
  res.status(200).json({ receivables: items });
});

export const submit = asyncHandler(async (req, res) => {
  const payment = await paymentsService.submitPayment({
    chitId: req.params.chitId,
    paymentId: req.params.paymentId,
    membership: req.membership,
    ...req.body,
  });
  res.status(200).json({ payment });
});

export const confirm = asyncHandler(async (req, res) => {
  const payment = await paymentsService.confirmPayment({
    chitId: req.params.chitId,
    paymentId: req.params.paymentId,
    actorUserId: req.user.id,
  });
  res.status(200).json({ payment });
});

export const reject = asyncHandler(async (req, res) => {
  const payment = await paymentsService.rejectPayment({
    chitId: req.params.chitId,
    paymentId: req.params.paymentId,
    actorUserId: req.user.id,
    reason: req.body.reason,
  });
  res.status(200).json({ payment });
});

export const recordOnBehalf = asyncHandler(async (req, res) => {
  const payment = await paymentsService.recordPaymentOnBehalf({
    chitId: req.params.chitId,
    paymentId: req.params.paymentId,
    actorUserId: req.user.id,
    ...req.body,
  });
  res.status(200).json({ payment });
});

export const cover = asyncHandler(async (req, res) => {
  const payment = await paymentsService.coverPaymentGap({
    chitId: req.params.chitId,
    paymentId: req.params.paymentId,
    actorUserId: req.user.id,
  });
  res.status(200).json({ payment });
});

export const adjust = asyncHandler(async (req, res) => {
  const adjustment = await paymentsService.addPaymentAdjustment({
    chitId: req.params.chitId,
    paymentId: req.params.paymentId,
    actorUserId: req.user.id,
    ...req.body,
  });
  res.status(201).json({ adjustment });
});

export const auditLogs = asyncHandler(async (req, res) => {
  const logs = await paymentsService.listAuditLogs(req.params.chitId);
  res.status(200).json({ auditLogs: logs });
});
