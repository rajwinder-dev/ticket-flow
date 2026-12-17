import { EmailWebhookRow } from './webhook.type.js';
import { getTenantClient, MessageDirection, prisma } from '@org/database';
import { appError } from '../../core/utils/appError.js';
import { ResendConfig, ResendService } from '@org/email-providers';
import { ActivityService } from '../activity/activity.service.js';
import { NotificationService } from '../notification/notification.service.js';
import { SocketService } from '../socket/socket.service.js';

export interface ParsedEmailAddress {
  email: string;
  name?: string;
}

export function parseEmailAddress(raw: string): ParsedEmailAddress {
  const trimmed = raw.trim();
  const angleMatch = trimmed.match(/^(.*?)<([^<>]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1]
      .trim()
      .replace(/^["']|["']$/g, '')
      .trim();
    const email = angleMatch[2].trim().toLowerCase();
    return rawName ? { email, name: rawName } : { email };
  }
  return { email: trimmed.toLowerCase() };
}

export function parseEmailAddresses(rawList: string[]): ParsedEmailAddress[] {
  return rawList
    .map((entry) => parseEmailAddress(entry))
    .filter((parsed) => parsed.email.length > 0);
}

export function getEmailHeader(
  headers: Record<string, string> | null | undefined,
  headerName: string,
): string | undefined {
  if (!headers) return undefined;
  const target = headerName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target && typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
  }
  return undefined;
}

export function expandMessageIdVariants(rawIds: string[]): string[] {
  const variants = new Set<string>();
  for (const raw of rawIds) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    variants.add(trimmed);
    if (
      trimmed.startsWith('<') &&
      trimmed.endsWith('>') &&
      trimmed.length > 2
    ) {
      variants.add(trimmed.slice(1, -1));
    } else {
      variants.add(`<${trimmed}>`);
    }
  }
  return Array.from(variants);
}

export function extractThreadingHeaders(
  headers?: Record<string, string> | null,
): {
  inReplyTo: string | null;
  references: string | null;
  candidateMessageIds: string[];
} {
  const inReplyTo = getEmailHeader(headers, 'in-reply-to') ?? null;
  const references = getEmailHeader(headers, 'references') ?? null;

  const rawIds: string[] = [];
  if (inReplyTo) {
    rawIds.push(...inReplyTo.split(/\s+/).filter(Boolean));
  }
  if (references) {
    rawIds.push(...references.split(/\s+/).filter(Boolean));
  }

  return {
    inReplyTo,
    references,
    candidateMessageIds: expandMessageIdVariants(rawIds),
  };
}

export function extractTicketCodeFromSubject(
  subject?: string | null,
): string | null {
  if (!subject) return null;
  const match = subject.match(/\[(TKT-[A-Z0-9-]+)\]/i);
  return match ? match[1].toUpperCase() : null;
}

class ResendWebhookServiceClass {
  fetchSenderDetails = async ({
    credentials,
    email_id,
  }: {
    credentials: ResendConfig;
    email_id: string;
  }) => {
    const resend = new ResendService(credentials);
    const emailData = await resend.getEmailDetails(email_id);
    return { emailData };
  };

  getOwnerDetails = async (organizationId: string) => {
    const tenantdb = getTenantClient(organizationId);
    const ownerData = await tenantdb.membership.findFirst({
      where: {
        organizationId: organizationId,
        role: {
          name: 'OWNER',
        },
      },
      select: {
        userId: true,
      },
    });
    return ownerData;
  };

  verifyWebhook = async ({
    rawBody,
    headers,
    email,
  }: {
    rawBody: string;
    headers: {
      'svix-id': string;
      'svix-timestamp': string;
      'svix-signature': string;
    };
    email: string[];
  }) => {
    const normalizedEmails = parseEmailAddresses(email).map((a) => a.email);
    if (!normalizedEmails.length) {
      throw new appError(
        'No valid recipient email found',
        400,
        'INVALID_PAYLOAD',
      );
    }

    const rows = await prisma.$queryRaw<
      EmailWebhookRow[]
    >`SELECT * FROM get_email_webhook(${normalizedEmails}, 1)`;
    const provider = rows[0] ?? null;

    if (!provider?.webhookSecret) {
      throw new appError('webhookSecret not found', 404, 'NOT_FOUND');
    }
    try {
      await ResendService.verifyWebhook(
        rawBody,
        provider.webhookSecret,
        headers,
      );
      return { provider };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'An unexpected error occurred';

      throw new appError(message, 400, 'INVALID_WEBHOOK');
    }
  };

  findExistingMessage = async ({
    organizationId,
    messageId,
  }: {
    organizationId: string;
    messageId: string;
  }) => {
    const tenantDb = getTenantClient(organizationId);
    return tenantDb.emailMessage.findFirst({
      where: {
        organizationId,
        messageId: { in: expandMessageIdVariants([messageId]) },
      },
      select: { id: true, ticketId: true },
    });
  };

  findThreadedTicket = async ({
    organizationId,
    candidateMessageIds,
    subject,
  }: {
    organizationId: string;
    candidateMessageIds: string[];
    subject?: string | null;
  }) => {
    const tenantDb = getTenantClient(organizationId);

    // 1. Primary: match In-Reply-To / References headers against existing EmailMessage records
    if (candidateMessageIds.length > 0) {
      const matchedMessage = await tenantDb.emailMessage.findFirst({
        where: {
          organizationId,
          messageId: { in: candidateMessageIds },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          ticket: {
            select: {
              id: true,
              code: true,
              assignedTo: true,
              organizationId: true,
            },
          },
        },
      });

      if (matchedMessage?.ticket) {
        return matchedMessage.ticket;
      }
    }

    // 2. Fallback: match [TKT-...] ticket code in subject
    const ticketCode = extractTicketCodeFromSubject(subject);
    if (ticketCode) {
      const matchedTicket = await tenantDb.ticket.findFirst({
        where: {
          organizationId,
          code: ticketCode,
        },
        select: {
          id: true,
          code: true,
          assignedTo: true,
          organizationId: true,
        },
      });
      if (matchedTicket) {
        return matchedTicket;
      }
    }

    return null;
  };

  resolveReplyAuthorId = async ({
    organizationId,
    ownerUserId,
    assignedTo,
  }: {
    organizationId: string;
    ownerUserId?: string | null;
    assignedTo?: string | null;
  }): Promise<string> => {
    if (ownerUserId) return ownerUserId;
    if (assignedTo) return assignedTo;

    const tenantDb = getTenantClient(organizationId);
    const anyMember = await tenantDb.membership.findFirst({
      where: { organizationId },
      select: { userId: true },
    });
    if (anyMember?.userId) return anyMember.userId;

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { createdBy: true },
    });
    if (org?.createdBy) return org.createdBy;

    throw new appError(
      'Unable to resolve author for inbound email reply',
      500,
      'NOT_FOUND',
    );
  };

  recordEmailMessage = async ({
    organizationId,
    ticketId,
    direction,
    fromEmail,
    toEmail,
    subject,
    bodyHtml,
    bodyText,
    messageId,
    inReplyTo,
    references,
  }: {
    organizationId: string;
    ticketId: string;
    direction: MessageDirection;
    fromEmail: string;
    toEmail: string;
    subject: string;
    bodyHtml?: string | null;
    bodyText?: string | null;
    messageId: string;
    inReplyTo?: string | null;
    references?: string | null;
  }) => {
    const tenantDb = getTenantClient(organizationId);
    return tenantDb.emailMessage.create({
      data: {
        organizationId,
        ticketId,
        direction,
        fromEmail: fromEmail.slice(0, 255),
        toEmail: toEmail.slice(0, 255),
        subject: subject.slice(0, 500),
        bodyHtml: bodyHtml ?? null,
        bodyText: bodyText ?? null,
        messageId: messageId.slice(0, 255),
        inReplyTo: inReplyTo ? inReplyTo.slice(0, 255) : null,
        references: references ?? null,
      },
    });
  };

  appendEmailReplyToTicket = async ({
    organizationId,
    ticket,
    authorId,
    comment,
    emailMessage,
  }: {
    organizationId: string;
    ticket: { id: string; code: string; assignedTo: string | null };
    authorId: string;
    comment: string;
    emailMessage: {
      fromEmail: string;
      toEmail: string;
      subject: string;
      bodyHtml?: string | null;
      bodyText?: string | null;
      messageId: string;
      inReplyTo?: string | null;
      references?: string | null;
    };
  }) => {
    const tenantDb = getTenantClient(organizationId);

    const { createdComment, createdEmailMessage } = await tenantDb.$transaction(
      async (tx) => {
        const createdComment = await tx.ticketComment.create({
          data: {
            ticketId: ticket.id,
            authorId,
            comment,
            isInternal: false,
            organizationId,
          },
        });

        const createdEmailMessage = await tx.emailMessage.create({
          data: {
            organizationId,
            ticketId: ticket.id,
            direction: 'INBOUND',
            fromEmail: emailMessage.fromEmail.slice(0, 255),
            toEmail: emailMessage.toEmail.slice(0, 255),
            subject: emailMessage.subject.slice(0, 500),
            bodyHtml: emailMessage.bodyHtml ?? null,
            bodyText: emailMessage.bodyText ?? null,
            messageId: emailMessage.messageId.slice(0, 255),
            inReplyTo: emailMessage.inReplyTo
              ? emailMessage.inReplyTo.slice(0, 255)
              : null,
            references: emailMessage.references ?? null,
          },
        });

        return { createdComment, createdEmailMessage };
      },
    );

    await ActivityService.lagActivity({
      organizationId,
      actorId: authorId,
      actorType: 'SYSTEM',
      message: 'customer replied via email',
      event: 'ticket.comment.created',
      entityId: createdComment.id,
      entityType: 'TICKET',
    });

    const notifyRecipientId = ticket.assignedTo ?? authorId;
    if (notifyRecipientId) {
      await NotificationService.sendNotification({
        recipientId: notifyRecipientId,
        userId: null,
        data: {
          organizationId,
          channel: 'IN_APP',
          title: 'New Email Reply',
          message: `New email reply received on ticket ${ticket.code}`,
          type: 'TICKET',
          ticketId: ticket.id,
        },
      });
    }

    SocketService.invlidOrganizationQuery({
      organizationId,
      keys: ['ticket', 'comment'],
    });

    return { comment: createdComment, emailMessage: createdEmailMessage };
  };
}

export const ResendWebhookService = new ResendWebhookServiceClass();
