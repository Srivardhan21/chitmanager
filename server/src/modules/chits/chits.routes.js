import { Router } from 'express';
import { createChitSchema } from '@chitmanager/shared';
import { requireAuth, requireChitMembership, requireChitRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as chitsController from './chits.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate(createChitSchema), chitsController.create);
router.get('/', chitsController.list);
router.get('/:chitId', requireChitMembership('chitId'), chitsController.detail);
router.get(
  '/:chitId/members',
  requireChitMembership('chitId'),
  requireChitRole('manager'),
  chitsController.members
);
router.get('/:chitId/schedule', requireChitMembership('chitId'), chitsController.schedule);

export default router;
