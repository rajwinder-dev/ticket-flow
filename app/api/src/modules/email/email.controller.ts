import {
  CreateEmailProviderInput,
  CreateSmtpInput,
  emailProviderSchema,
  UpdateEmailProviderInput,
} from '@org/zod';
import { catchAsync } from '../../core/utils/catchAsync.js';
import response from '../../core/utils/response.js';
import { EmailService } from './email.service.js';
import z from 'zod';
export class EmailController {
  static createProvider = catchAsync(async (req, res, _next) => {
    const input = req.body as CreateEmailProviderInput;
    await EmailService.createEmailProvider(req.organization.id, {
      ...input,
      priority: 1,
    });
    response(res, { message: 'Email Provider added successfully' }, 201);
  });
  static createSMTP = catchAsync(async (req, res, _next) => {
    const input = req.body as CreateSmtpInput;
    await EmailService.createEmailProvider(req.organization.id, {
      ...input,
      providerType: 'SMTP',
      priority: 2,
    });
    response(res, { message: 'SMTP Provider added successfully' }, 201);
  });
  static getProviders = catchAsync(async (req, res, _next) => {
    const data = await EmailService.getEmailProviders(req.organization.id);
    response(res, data, 200, { schema: z.array(emailProviderSchema) });
  });
  static updateCredentials = catchAsync(async (req, res, _next) => {
    const id = req.params.id as string;
    const input = req.body as UpdateEmailProviderInput;
    await EmailService.updateEmailProvider(id, req.organization.id, input);
    response(res, { message: 'Email Provider updated successfully' }, 200);
  });
  static deleteCredentials = catchAsync(async (req, res, _next) => {
    const id = req.params.id as string;
    const organizationId = req.organization.id;
    await EmailService.deleteEmailProvider(id, organizationId);
    response(res, null, 204);
  });
  static testEmail = catchAsync(async (req, res, _next) => {
    const recipient = (req.body?.to as string | undefined) || req.user.email;
    await EmailService.queueEmail({
      organizationId: req.organization.id,
      to: recipient,
      subject: 'TicketFlow Email Provider Test',
      template: 'welcome',
      data: { userFirstName: req.user.username || 'User' },
      isSystemEmail: false,
    });

    response(res, { message: `Test email queued for ${recipient}` }, 200);
  });
}
