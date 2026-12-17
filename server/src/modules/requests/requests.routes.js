import { Router } from 'express';
import { submitWinRequestSchema } from '@chitmanager/shared';
import { requireAuth, requireChitMembership } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as requestsController from './requests.controller.js';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireChitMembership('chitId'));

router.post('/', validate(submitWinRequestSchema), requestsController.submit);
router.get('/', requestsController.list);

export default router;
