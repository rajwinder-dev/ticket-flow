import type { NextFunction, Request, Response } from 'express';
import {
  expandMessageIdVariants,
  extractThreadingHeaders,
  extractTicketCodeFromSubject,
  parseEmailAddress,
  parseEmailAddresses,
  ResendWebhookService,
} from './resendWebhooks.service.js';
import { resendWebhookController } from './resendWebhooks.controller.js';

const {
  mockGetTenantClient,
  mockPrismaQueryRaw,
  mockPrismaOrgFindUnique,
  mockVerifyWebhook,
  mockGetEmailDetails,
  mockDecrypt,
  mockCreateAndAssign,
  mockCreateCustomerIdentity,
  mockLagActivity,
  mockSendNotification,
  mockInvalidateOrgQuery,
} = vi.hoisted(() => ({
  mockGetTenantClient: vi.fn(),
  mockPrismaQueryRaw: vi.fn(),
  mockPrismaOrgFindUnique: vi.fn(),
  mockVerifyWebhook: vi.fn(),
  mockGetEmailDetails: vi.fn(),
  mockDecrypt: vi.fn(),
  mockCreateAndAssign: vi.fn(),
  mockCreateCustomerIdentity: vi.fn(),
  mockLagActivity: vi.fn(),
  mockSendNotification: vi.fn(),
  mockInvalidateOrgQuery: vi.fn(),
}));

vi.mock('@org/database', () => ({
  getTenantClient: mockGetTenantClient,
  prisma: {
    $queryRaw: mockPrismaQueryRaw,
    organization: {
      findUnique: mockPrismaOrgFindUnique,
    },
  },
}));

vi.mock('@org/email-providers', () => {
  class MockResendService {
    static verifyWebhook = mockVerifyWebhook;
    getEmailDetails = mockGetEmailDetails;
  }
  return {
    ResendService: MockResendService,
  };
});

vi.mock('../../core/utils/crypto.js', () => ({
  crypto: {
    decrypt: mockDecrypt,
  },
}));

vi.mock('../ticket/ticket/ticket.service.js', () => ({
  TicketService: {
    createAndAssign: mockCreateAndAssign,
  },
}));

vi.mock('../customer/customer.service.js', () => ({
  CustomerService: {
    createCustomerIdentity: mockCreateCustomerIdentity,
  },
}));

vi.mock('../activity/activity.service.js', () => ({
  ActivityService: {
    lagActivity: mockLagActivity,
  },
}));

vi.mock('../notification/notification.service.js', () => ({
  NotificationService: {
    sendNotification: mockSendNotification,
  },
}));

vi.mock('../socket/socket.service.js', () => ({
  SocketService: {
    invlidOrganizationQuery: mockInvalidateOrgQuery,
  },
}));

function createMockRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

describe('Resend webhook helpers', () => {
  it('parses RFC 5322 email addresses cleanly', () => {
    expect(parseEmailAddress('Jane Doe <Jane.Doe@Example.COM>')).toEqual({
      email: 'jane.doe@example.com',
      name: 'Jane Doe',
    });
    expect(parseEmailAddress('"Doe, Jane" <JANE@Example.com>')).toEqual({
      email: 'jane@example.com',
      name: 'Doe, Jane',
    });
    expect(parseEmailAddress('<Support@Acme.IO>')).toEqual({
      email: 'support@acme.io',
    });
    expect(parseEmailAddress('  plain@Example.com  ')).toEqual({
      email: 'plain@example.com',
    });
  });

  it('parses recipient address lists and strips empty entries', () => {
    expect(
      parseEmailAddresses([
        'Support Team <Support@Acme.com>',
        '  ',
        'billing@acme.com',
      ]),
    ).toEqual([
      { email: 'support@acme.com', name: 'Support Team' },
      { email: 'billing@acme.com' },
    ]);
  });

  it('extracts case-insensitive In-Reply-To and References headers and normalizes variants', () => {
    const result = extractThreadingHeaders({
      'In-Reply-To': '<msg-1@example.com>',
      References: '<msg-0@example.com> <msg-1@example.com>',
    });

    expect(result.inReplyTo).toBe('<msg-1@example.com>');
    expect(result.references).toBe('<msg-0@example.com> <msg-1@example.com>');
    expect(result.candidateMessageIds).toEqual(
      expect.arrayContaining([
        '<msg-1@example.com>',
        'msg-1@example.com',
        '<msg-0@example.com>',
        'msg-0@example.com',
      ]),
    );
  });

  it('expands bracketed and unbracketed message ID variants', () => {
    expect(expandMessageIdVariants(['abc@test.com'])).toEqual([
      'abc@test.com',
      '<abc@test.com>',
    ]);
  });

  it('extracts [TKT-...] ticket codes from subjects case-insensitively', () => {
    expect(
      extractTicketCodeFromSubject('Re: [TKT-ABC123] Cannot sign in'),
    ).toBe('TKT-ABC123');
    expect(extractTicketCodeFromSubject('Fwd: [tkt-99z8a1] update')).toBe(
      'TKT-99Z8A1',
    );
    expect(extractTicketCodeFromSubject('General question')).toBeNull();
  });
});

describe('resendWebhookController.events', () => {
  const organizationId = 'org-1111';
  const ownerId = 'user-owner-1';
  const agentId = 'user-agent-1';

  const mockEmailMessageFindFirst = vi.fn();
  const mockEmailMessageCreate = vi.fn();
  const mockTicketFindFirst = vi.fn();
  const mockTicketCommentCreate = vi.fn();
  const mockMembershipFindFirst = vi.fn();
  const mockTransaction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    mockTransaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
      return cb({
        ticketComment: { create: mockTicketCommentCreate },
        emailMessage: { create: mockEmailMessageCreate },
      });
    });

    mockGetTenantClient.mockReturnValue({
      emailMessage: {
        findFirst: mockEmailMessageFindFirst,
        create: mockEmailMessageCreate,
      },
      ticket: {
        findFirst: mockTicketFindFirst,
      },
      ticketComment: {
        create: mockTicketCommentCreate,
      },
      membership: {
        findFirst: mockMembershipFindFirst,
      },
      $transaction: mockTransaction,
    });

    mockPrismaQueryRaw.mockResolvedValue([
      {
        id: 'prov-1',
        organizationId,
        providerType: 'RESEND',
        fromEmail: 'support@acme.com',
        domain: 'acme.com',
        webhookSecret: 'whsec_test',
        credentials: { iv: 'iv', content: 'enc', tag: 'tag' },
        priority: 1,
      },
    ]);

    mockVerifyWebhook.mockResolvedValue(true);
    mockDecrypt.mockReturnValue(JSON.stringify({ apiKey: 're_test_key' }));
    mockMembershipFindFirst.mockResolvedValue({ userId: ownerId });
  });

  it('responds cleanly with 200 { received: true, ignored: true } for non-email.received events', async () => {
    const req = {
      body: Buffer.from(
        JSON.stringify({
          type: 'email.delivered',
          created_at: new Date().toISOString(),
          data: { email_id: 'e1' },
        }),
      ),
      headers: {},
    } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    await resendWebhookController.events(req, res, next);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ received: true, ignored: true });
    expect(next).not.toHaveBeenCalled();
    expect(mockPrismaQueryRaw).not.toHaveBeenCalled();
  });

  it('creates a new ticket and records an INBOUND EmailMessage for a fresh email', async () => {
    mockGetEmailDetails.mockResolvedValue({
      html: '<p>Hello <script>alert(1)</script>world</p>',
      text: 'Hello world',
      attachments: [],
      replyTo: null,
      headers: {},
      messageId: '<msg-new@customer.com>',
    });
    mockEmailMessageFindFirst.mockResolvedValue(null);
    mockTicketFindFirst.mockResolvedValue(null);
    mockCreateAndAssign.mockResolvedValue({
      id: 'ticket-new-1',
      code: 'TKT-NEW001',
    });
    mockEmailMessageCreate.mockResolvedValue({ id: 'em-1' });

    const payload = {
      type: 'email.received',
      created_at: new Date().toISOString(),
      data: {
        email_id: 'email-123',
        created_at: new Date().toISOString(),
        from: 'Alice Smith <Alice.Smith@Customer.COM>',
        to: ['Acme Support <Support@Acme.COM>'],
        cc: [],
        bcc: [],
        message_id: '<msg-new@customer.com>',
        subject: 'Need help with invoice',
        attachments: [],
      },
    };

    const req = {
      body: Buffer.from(JSON.stringify(payload)),
      headers: {
        'svix-id': 'svix-1',
        'svix-timestamp': '12345',
        'svix-signature': 'sig',
      },
    } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    await resendWebhookController.events(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(mockCreateCustomerIdentity).toHaveBeenCalledWith(
      'alice.smith@customer.com',
      organizationId,
      'Alice Smith',
    );
    expect(mockCreateAndAssign).toHaveBeenCalledWith({
      organizationId,
      ownerId,
      input: {
        subject: 'Need help with invoice',
        email: 'alice.smith@customer.com',
        description: '<p>Hello world</p>',
        priority: 'MEDIUM',
        category: 'GENERAL',
      },
    });
    expect(mockEmailMessageCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId,
        ticketId: 'ticket-new-1',
        direction: 'INBOUND',
        fromEmail: 'alice.smith@customer.com',
        toEmail: 'support@acme.com',
        subject: 'Need help with invoice',
        messageId: '<msg-new@customer.com>',
        inReplyTo: null,
        references: null,
      }),
    });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('threads reply via In-Reply-To header into TicketComment + EmailMessage instead of creating a duplicate ticket', async () => {
    mockGetEmailDetails.mockResolvedValue({
      html: '<p>Here is my follow up</p>',
      text: 'Here is my follow up',
      attachments: [],
      replyTo: null,
      headers: {
        'In-Reply-To': '<msg-original@customer.com>',
        References: '<msg-original@customer.com>',
      },
      messageId: '<msg-reply-1@customer.com>',
    });

    // 1st call: idempotency check -> not found
    // 2nd call: threading lookup by In-Reply-To -> matched existing ticket
    mockEmailMessageFindFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        ticket: {
          id: 'ticket-existing-1',
          code: 'TKT-EXIST1',
          assignedTo: agentId,
          organizationId,
        },
      });

    mockTicketCommentCreate.mockResolvedValue({ id: 'comment-1' });
    mockEmailMessageCreate.mockResolvedValue({ id: 'em-reply-1' });

    const payload = {
      type: 'email.received',
      created_at: new Date().toISOString(),
      data: {
        email_id: 'email-reply-1',
        created_at: new Date().toISOString(),
        from: 'Alice <alice@customer.com>',
        to: ['support@acme.com'],
        cc: [],
        bcc: [],
        message_id: '<msg-reply-1@customer.com>',
        subject: 'Re: Need help with invoice',
        attachments: [],
      },
    };

    const req = {
      body: Buffer.from(JSON.stringify(payload)),
      headers: {
        'svix-id': 'svix-2',
        'svix-timestamp': '12346',
        'svix-signature': 'sig',
      },
    } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    await resendWebhookController.events(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(mockCreateAndAssign).not.toHaveBeenCalled();
    expect(mockTicketCommentCreate).toHaveBeenCalledWith({
      data: {
        ticketId: 'ticket-existing-1',
        authorId: ownerId,
        comment: '<p>Here is my follow up</p>',
        isInternal: false,
        organizationId,
      },
    });
    expect(mockEmailMessageCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId,
        ticketId: 'ticket-existing-1',
        direction: 'INBOUND',
        fromEmail: 'alice@customer.com',
        toEmail: 'support@acme.com',
        messageId: '<msg-reply-1@customer.com>',
        inReplyTo: '<msg-original@customer.com>',
        references: '<msg-original@customer.com>',
      }),
    });
    expect(mockSendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: agentId,
        userId: null,
      }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('falls back to [TKT-...] code in subject when headers do not match', async () => {
    mockGetEmailDetails.mockResolvedValue({
      html: null,
      text: 'Checking on status',
      attachments: [],
      replyTo: null,
      headers: {},
      messageId: '<msg-subj-1@customer.com>',
    });

    mockEmailMessageFindFirst.mockResolvedValue(null);
    mockTicketFindFirst.mockResolvedValue({
      id: 'ticket-code-1',
      code: 'TKT-XYZ789',
      assignedTo: agentId,
      organizationId,
    });
    mockTicketCommentCreate.mockResolvedValue({ id: 'comment-2' });
    mockEmailMessageCreate.mockResolvedValue({ id: 'em-subj-1' });

    const payload = {
      type: 'email.received',
      created_at: new Date().toISOString(),
      data: {
        email_id: 'email-subj-1',
        created_at: new Date().toISOString(),
        from: 'bob@customer.com',
        to: ['support@acme.com'],
        cc: [],
        bcc: [],
        message_id: '<msg-subj-1@customer.com>',
        subject: 'Re: [TKT-XYZ789] Broken login',
        attachments: [],
      },
    };

    const req = {
      body: Buffer.from(JSON.stringify(payload)),
      headers: {
        'svix-id': 'svix-3',
        'svix-timestamp': '12347',
        'svix-signature': 'sig',
      },
    } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    await resendWebhookController.events(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(mockCreateAndAssign).not.toHaveBeenCalled();
    expect(mockTicketFindFirst).toHaveBeenCalledWith({
      where: { organizationId, code: 'TKT-XYZ789' },
      select: {
        id: true,
        code: true,
        assignedTo: true,
        organizationId: true,
      },
    });
    expect(mockTicketCommentCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ticketId: 'ticket-code-1',
        comment: 'Checking on status',
        isInternal: false,
      }),
    });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('handles duplicate webhook deliveries idempotently by messageId', async () => {
    mockGetEmailDetails.mockResolvedValue({
      html: '<p>Duplicate</p>',
      text: 'Duplicate',
      attachments: [],
      replyTo: null,
      headers: {},
      messageId: '<msg-dup@customer.com>',
    });
    mockEmailMessageFindFirst.mockResolvedValueOnce({
      id: 'em-existing',
      ticketId: 'ticket-existing-1',
    });

    const payload = {
      type: 'email.received',
      created_at: new Date().toISOString(),
      data: {
        email_id: 'email-dup',
        created_at: new Date().toISOString(),
        from: 'bob@customer.com',
        to: ['support@acme.com'],
        cc: [],
        bcc: [],
        message_id: '<msg-dup@customer.com>',
        subject: 'Duplicate webhook',
        attachments: [],
      },
    };

    const req = {
      body: Buffer.from(JSON.stringify(payload)),
      headers: {
        'svix-id': 'svix-4',
        'svix-timestamp': '12348',
        'svix-signature': 'sig',
      },
    } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    await resendWebhookController.events(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(mockCreateAndAssign).not.toHaveBeenCalled();
    expect(mockTicketCommentCreate).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      received: true,
      duplicate: true,
      ticketId: 'ticket-existing-1',
    });
  });
});

describe('ResendWebhookService.verifyWebhook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes display-name recipient addresses before querying get_email_webhook', async () => {
    mockPrismaQueryRaw.mockResolvedValue([
      {
        id: 'prov-1',
        organizationId: 'org-1',
        providerType: 'RESEND',
        fromEmail: 'support@acme.com',
        domain: 'acme.com',
        webhookSecret: 'whsec_123',
        credentials: { iv: 'a', content: 'b', tag: 'c' },
        priority: 1,
      },
    ]);
    mockVerifyWebhook.mockResolvedValue(true);

    const { provider } = await ResendWebhookService.verifyWebhook({
      rawBody: '{}',
      headers: {
        'svix-id': 'id',
        'svix-timestamp': 'ts',
        'svix-signature': 'sig',
      },
      email: ['Support Desk <Support@Acme.COM>'],
    });

    expect(provider.organizationId).toBe('org-1');
    expect(mockPrismaQueryRaw).toHaveBeenCalledTimes(1);
    const [, passedEmails] = mockPrismaQueryRaw.mock.calls[0];
    expect(passedEmails).toEqual(['support@acme.com']);
  });
});
