import { Router } from 'express';
import { requireAuth, requireChitMembership, requireChitRole } from '../../middleware/auth.js';
import * as notificationsController from './notifications.controller.js';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireChitMembership('chitId'));

router.get('/outbox', requireChitRole('manager'), notificationsController.listOutbox);
router.post(
  '/payments/:paymentId/remind',
  requireChitRole('manager'),
  notificationsController.remindPayment
);

export default router;
