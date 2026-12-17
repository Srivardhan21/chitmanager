import { Router } from 'express';
import { requireAuth, requireChitMembership, requireChitRole } from '../../middleware/auth.js';
import * as reportsController from './reports.controller.js';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireChitMembership('chitId'));

router.get('/monthly-summary', requireChitRole('manager'), reportsController.monthlySummary);
router.get('/defaulters', requireChitRole('manager'), reportsController.defaulters);

export default router;
