import { asyncHandler } from '../../utils/asyncHandler.js';
import * as notificationsService from './notifications.service.js';

export const listOutbox = asyncHandler(async (req, res) => {
  const messages = await notificationsService.listOutboxMessages(req.params.chitId);
  res.status(200).json({ messages });
});

export const remindPayment = asyncHandler(async (req, res) => {
  const delivery = await notificationsService.triggerManualPaymentReminder({
    chitId: req.params.chitId,
    paymentId: req.params.paymentId,
    actorUserId: req.user.id,
  });
  res.status(201).json({ delivery });
});
