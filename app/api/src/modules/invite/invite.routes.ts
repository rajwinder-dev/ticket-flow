import { Router } from 'express';
import { authMiddleware } from '../auth/auth.middleware';
import { InviteController } from './invite.controller';
import { validationMiddleware } from '../../core/middleware/validationMiddleware';
import { inviteUserOrganizationInput, validUuidParams } from '@org/zod';

const inviteRouter: Router = Router();
inviteRouter.get(
  '/',
  authMiddleware.protectedRoute,
  authMiddleware.tenant,
  authMiddleware.verifyPermission('member', 'view_all'),
  InviteController.getPendingInvites,
);
inviteRouter.get('/:token', InviteController.InviteDetails);
inviteRouter.use(authMiddleware.protectedRoute);
inviteRouter.post('/:token', InviteController.acceptInvite);
inviteRouter.use(authMiddleware.tenant);
inviteRouter.post(
  '/',
  authMiddleware.verifyPermission('member', 'invite'),
  validationMiddleware(inviteUserOrganizationInput),
  InviteController.sendInvite,
);
inviteRouter.delete(
  '/:id',
  authMiddleware.verifyPermission('member', 'invite'),
  validationMiddleware(validUuidParams),
  InviteController.revokeInvite,
);
inviteRouter.post(
  '/:id/resend',
  authMiddleware.verifyPermission('member', 'invite'),
  validationMiddleware(validUuidParams),
  InviteController.resendInvite,
);

export default inviteRouter;
