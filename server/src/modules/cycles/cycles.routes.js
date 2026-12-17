import { Router } from 'express';
import { selectWinnerSchema } from '@chitmanager/shared';
import { requireAuth, requireChitMembership, requireChitRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as cyclesController from './cycles.controller.js';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireChitMembership('chitId'));

router.get('/', cyclesController.list);
router.post('/open', requireChitRole('manager'), cyclesController.open);
router.get('/:cycleId', cyclesController.detail);
router.post(
  '/:cycleId/select-winner',
  requireChitRole('manager'),
  validate(selectWinnerSchema),
  cyclesController.selectWinner
);
router.post('/:cycleId/lottery', requireChitRole('manager'), cyclesController.lottery);
router.post('/:cycleId/close', requireChitRole('manager'), cyclesController.close);

export default router;
