import { Router } from 'express';
import { validUuidParams } from '@org/zod';
import { validationMiddleware } from '../../../core/middleware/validationMiddleware';
import { TicketAiController } from './ticketAi.controller';
import { authMiddleware } from '../../auth/auth.middleware';

const TicketAiRouter: Router = Router();
TicketAiRouter.use(authMiddleware.protectedRoute, authMiddleware.tenant);
TicketAiRouter.post(
  '/ai/:id/summary',
  authMiddleware.verifyPermission('ticket', 'summary'),
  validationMiddleware(validUuidParams),
  TicketAiController.createTicketSummary,
);

export default TicketAiRouter;
