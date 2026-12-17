import { Router } from 'express';
import { requireAuth, requireChitMembership } from '../../middleware/auth.js';
import * as receiptsController from './receipts.controller.js';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireChitMembership('chitId'));

router.get('/', receiptsController.list);
router.get('/payment/:paymentId/pdf', receiptsController.downloadPaymentPdf);
router.get('/payout/:payoutId/pdf', receiptsController.downloadPayoutPdf);

export default router;
