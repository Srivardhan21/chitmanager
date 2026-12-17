import { Router } from 'express';
import { requireAuth, requireChitMembership, requireChitRole } from '../../middleware/auth.js';
import * as invitesController from './invites.controller.js';

export const chitInvitesRouter = Router({ mergeParams: true });
chitInvitesRouter.use(requireAuth, requireChitMembership('chitId'), requireChitRole('manager'));
chitInvitesRouter.post('/', invitesController.create);
chitInvitesRouter.get('/', invitesController.list);
chitInvitesRouter.post('/:inviteId/revoke', invitesController.revoke);

export const publicInvitesRouter = Router();
publicInvitesRouter.get('/:token', invitesController.preview);
publicInvitesRouter.post('/:token/accept', requireAuth, invitesController.accept);
