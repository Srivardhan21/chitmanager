import { Router } from 'express';
import { recordPayoutSchema } from '@chitmanager/shared';
import { requireAuth, requireChitMembership, requireChitRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as payoutsController from './payouts.controller.js';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireChitMembership('chitId'));

router.get('/payouts', requireChitRole('manager'), payoutsController.list);
router.get('/cycles/:cycleId/payout', payoutsController.getByCycle);
router.post(
  '/cycles/:cycleId/payout',
  requireChitRole('manager'),
  validate(recordPayoutSchema),
  payoutsController.record
);

export default router;
