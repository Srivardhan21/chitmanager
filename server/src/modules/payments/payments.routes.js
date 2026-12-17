import { Router } from 'express';
import {
  paymentAdjustmentSchema,
  recordPaymentOnBehalfSchema,
  rejectPaymentSchema,
  submitPaymentSchema,
} from '@chitmanager/shared';
import { requireAuth, requireChitMembership, requireChitRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as paymentsController from './payments.controller.js';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireChitMembership('chitId'));

router.get('/cycles/:cycleId/payments', paymentsController.listByCycle);
router.get('/my-payments', paymentsController.listMine);
router.get('/receivables', requireChitRole('manager'), paymentsController.receivables);
router.get('/audit-logs', requireChitRole('manager'), paymentsController.auditLogs);

router.post(
  '/payments/:paymentId/submit',
  validate(submitPaymentSchema),
  paymentsController.submit
);
router.post('/payments/:paymentId/confirm', requireChitRole('manager'), paymentsController.confirm);
router.post(
  '/payments/:paymentId/reject',
  requireChitRole('manager'),
  validate(rejectPaymentSchema),
  paymentsController.reject
);
router.post(
  '/payments/:paymentId/record',
  requireChitRole('manager'),
  validate(recordPaymentOnBehalfSchema),
  paymentsController.recordOnBehalf
);
router.post('/payments/:paymentId/cover', requireChitRole('manager'), paymentsController.cover);
router.post(
  '/payments/:paymentId/adjust',
  requireChitRole('manager'),
  validate(paymentAdjustmentSchema),
  paymentsController.adjust
);

export default router;
