import { ResentEmailWebhookSchema } from '@org/zod';
import { appError } from '../../core/utils/appError.js';
import { catchAsync } from '../../core/utils/catchAsync.js';
import response from '../../core/utils/response.js';
import { CustomerService } from '../customer/customer.service.js';
import { TicketService } from '../ticket/ticket/ticket.service.js';
import {
  extractThreadingHeaders,
  parseEmailAddress,
  parseEmailAddresses,
  ResendWebhookService,
} from './resendWebhooks.service.js';
import { crypto } from '../../core/utils/crypto.js';
import { EncryptionType } from '@org/utils';
import { ResendConfig } from '@org/email-providers';
import { parseJson } from '../../core/helper/generalHelper.js';
import sanitizeHtml from 'sanitize-html';

const SUPPORTED_EVENTS = ['email.received'];

type ResendWebhookPayload = ResentEmailWebhookSchema & {
  data?: ResentEmailWebhookSchema['data'] & {
    headers?: Record<string, string> | null;
  };
};

export class resendWebhookController {
  static events = catchAsync(async (req, res, _next) => {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body ?? {});

    const headers = {
      'svix-id': req.headers['svix-id'] as string,
      'svix-timestamp': req.headers['svix-timestamp'] as string,
      'svix-signature': req.headers['svix-signature'] as string,
    };

    const payload = parseJson<ResendWebhookPayload>(rawBody);

    if (!SUPPORTED_EVENTS.includes(payload.type)) {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    if (
      !payload.data?.to ||
      !Array.isArray(payload.data.to) ||
      !payload.data.to.length ||
      !payload.data.from
    ) {
      throw new appError('Invalid payload structure', 400, 'INVALID_PAYLOAD');
    }

    const parsedFrom = parseEmailAddress(payload.data.from);
    const parsedRecipients = parseEmailAddresses(payload.data.to);
    if (!parsedFrom.email || !parsedRecipients.length) {
      throw new appError(
        'Invalid email address in payload',
        400,
        'INVALID_PAYLOAD',
      );
    }

    // verifyWebhook using parsed lowercase recipient emails
    const { provider } = await ResendWebhookService.verifyWebhook({
      rawBody,
      headers,
      email: parsedRecipients.map((recipient) => recipient.email),
    });

    // decrypt credentials
    const credentialString = crypto.decrypt(
      provider.credentials as EncryptionType,
    );
    const credentials = parseJson<ResendConfig>(credentialString);

    // fetch sender & email details
    const { emailData } = await ResendWebhookService.fetchSenderDetails({
      credentials,
      email_id: payload.data.email_id,
    });

    const messageId = (
      payload.data.message_id ||
      emailData.messageId ||
      payload.data.email_id
    ).trim();

    // Idempotency guard against duplicate webhook deliveries
    const existingMessage = await ResendWebhookService.findExistingMessage({
      organizationId: provider.organizationId,
      messageId,
    });
    if (existingMessage) {
      res.status(200).json({
        received: true,
        duplicate: true,
        ticketId: existingMessage.ticketId,
      });
      return;
    }

    const mergedHeaders: Record<string, string> = {
      ...(payload.data.headers ?? {}),
      ...(emailData.headers ?? {}),
    };
    const { inReplyTo, references, candidateMessageIds } =
      extractThreadingHeaders(mergedHeaders);

    const subject = payload.data.subject || 'No subject';
    const sanitizedHtml = emailData.html ? sanitizeHtml(emailData.html) : null;
    const sanitizedBody = sanitizeHtml(emailData.html || emailData.text || '');
    const matchedToEmail = (
      provider.fromEmail || parsedRecipients[0].email
    ).toLowerCase();

    // get owner
    const ownerData = await ResendWebhookService.getOwnerDetails(
      provider.organizationId,
    );

    // Check if this inbound email threads onto an existing ticket
    const existingTicket = await ResendWebhookService.findThreadedTicket({
      organizationId: provider.organizationId,
      candidateMessageIds,
      subject,
    });

    if (existingTicket) {
      const authorId = await ResendWebhookService.resolveReplyAuthorId({
        organizationId: provider.organizationId,
        ownerUserId: ownerData?.userId,
        assignedTo: existingTicket.assignedTo,
      });

      await ResendWebhookService.appendEmailReplyToTicket({
        organizationId: provider.organizationId,
        ticket: existingTicket,
        authorId,
        comment: sanitizedBody || subject,
        emailMessage: {
          fromEmail: parsedFrom.email,
          toEmail: matchedToEmail,
          subject,
          bodyHtml: sanitizedHtml,
          bodyText: emailData.text ?? null,
          messageId,
          inReplyTo,
          references,
        },
      });

      response(res, 'Ticket Reply Recorded', 200);
      return;
    }

    // Preserve display name on newly created customer identity when provided
    if (parsedFrom.name) {
      await CustomerService.createCustomerIdentity(
        parsedFrom.email,
        provider.organizationId,
        parsedFrom.name,
      );
    }

    // Create new ticket & record inbound EmailMessage
    const createdTicket = await TicketService.createAndAssign({
      organizationId: provider.organizationId,
      ownerId: ownerData?.userId,
      input: {
        subject,
        email: parsedFrom.email,
        description: sanitizedBody,
        priority: 'MEDIUM',
        category: 'GENERAL',
      },
    });

    await ResendWebhookService.recordEmailMessage({
      organizationId: provider.organizationId,
      ticketId: createdTicket.id,
      direction: 'INBOUND',
      fromEmail: parsedFrom.email,
      toEmail: matchedToEmail,
      subject,
      bodyHtml: sanitizedHtml,
      bodyText: emailData.text ?? null,
      messageId,
      inReplyTo,
      references,
    });

    response(res, 'Ticket Created Success', 200);
  });
}
