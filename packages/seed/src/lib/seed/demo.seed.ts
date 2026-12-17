import crypto from 'node:crypto';
import {
  ActorType,
  EntryType,
  LogSeverity,
  type Prisma,
  Priority,
  Sentiment,
  TicketAction,
  TicketStatus,
} from '@org/database';
import { permissions, type ticketCategory } from '@org/constants';
import { log } from '@org/utils';
import { hashCredentialPassword } from '../password.js';
import { prismSeed } from '../prismaSeedClient.js';

export const DEMO_PASSWORD = 'Demo@1234';

type TicketCategoryValue = (typeof ticketCategory)[number];
type DemoUserKey = 'owner' | 'lead' | 'agent1' | 'viewer';

interface DemoUserSpec {
  key: DemoUserKey;
  code: string;
  name: string;
  email: string;
  phoneNo: string;
  location: string;
  avatar: string;
  roleName: 'OWNER' | 'Support Lead' | 'Support Agent' | 'Viewer';
}

interface DemoCommentSpec {
  author: DemoUserKey;
  isInternal: boolean;
  offsetHours: number;
  comment: string;
}

interface DemoTicketSpec {
  code: string;
  subject: string;
  description: string;
  category: TicketCategoryValue;
  status: TicketStatus;
  priority: Priority;
  sentiment: Sentiment;
  confidence: number;
  summary: string;
  keywords: string[];
  customerEmail: string;
  queueKey: string;
  assignedTo: DemoUserKey;
  assignedBy: DemoUserKey;
  daysAgo: number;
  hoursOffset?: number;
  escalatedFromQueueKey?: string;
  escalationReason?: string;
  previousPriority?: Priority;
  comments: DemoCommentSpec[];
}

export const DEMO_USERS: readonly DemoUserSpec[] = [
  {
    key: 'owner',
    code: 'USR-0001',
    name: 'Elena Vance',
    email: 'owner@ticketflow.dev',
    phoneNo: '+14155550101',
    location: 'San Francisco, CA',
    avatar: 'https://api.dicebear.com/9.x/initials/svg?seed=Elena+Vance',
    roleName: 'OWNER',
  },
  {
    key: 'lead',
    code: 'USR-0002',
    name: 'Marcus Chen',
    email: 'lead@ticketflow.dev',
    phoneNo: '+15125550102',
    location: 'Austin, TX',
    avatar: 'https://api.dicebear.com/9.x/initials/svg?seed=Marcus+Chen',
    roleName: 'Support Lead',
  },
  {
    key: 'agent1',
    code: 'USR-0003',
    name: 'Priya Nair',
    email: 'agent1@ticketflow.dev',
    phoneNo: '+12065550103',
    location: 'Seattle, WA',
    avatar: 'https://api.dicebear.com/9.x/initials/svg?seed=Priya+Nair',
    roleName: 'Support Agent',
  },
  {
    key: 'viewer',
    code: 'USR-0004',
    name: "Liam O'Connor",
    email: 'viewer@ticketflow.dev',
    phoneNo: '+12125550104',
    location: 'New York, NY',
    avatar: 'https://api.dicebear.com/9.x/initials/svg?seed=Liam+OConnor',
    roleName: 'Viewer',
  },
] as const;

const ROLE_PERMISSIONS = {
  OWNER: {
    ticket: [...permissions.ticket],
    comment: [...permissions.comment],
    group: [...permissions.group],
    queue: [...permissions.queue],
    activity: [...permissions.activity],
    customer: [...permissions.customer],
    member: [...permissions.member],
  },
  'Support Lead': {
    ticket: [
      'create',
      'view_own',
      'view_all',
      'edit',
      'assign',
      'change_status',
      'change_priority',
      'escalate',
      'transition_history',
      'close',
      'reopen',
      'summary',
      'details',
    ],
    comment: ['create', 'edit_own', 'delete_own', 'delete_any'],
    group: ['create', 'edit', 'view_all', 'set_default'],
    queue: ['create', 'edit', 'view_all', 'details', 'summary'],
    activity: ['view'],
    customer: ['create', 'edit', 'view_all'],
    member: ['view_all', 'assign_queue', 'unassign_queue'],
  },
  'Support Agent': {
    ticket: [
      'create',
      'view_own',
      'view_all',
      'edit',
      'change_status',
      'change_priority',
      'escalate',
      'transition_history',
      'close',
      'reopen',
      'summary',
      'details',
    ],
    comment: ['create', 'edit_own', 'delete_own'],
    group: ['view_all'],
    queue: ['view_all', 'details', 'summary'],
    activity: ['view'],
    customer: ['create', 'view_all'],
    member: ['view_all'],
  },
  Viewer: {
    ticket: ['view_all', 'transition_history', 'summary', 'details'],
    group: ['view_all'],
    queue: ['view_all', 'details', 'summary'],
    activity: ['view'],
    customer: ['view_all'],
    member: ['view_all'],
  },
} as const;

const ACME_CUSTOMERS = [
  {
    name: 'Hannah Abbott',
    email: 'hannah.abbott@northstarlogistics.io',
    phone: '+13125550111',
    metadata: { company: 'Northstar Logistics', plan: 'Enterprise', region: 'us-east' },
  },
  {
    name: 'Devon Brooks',
    email: 'devon.brooks@verdanthealth.com',
    phone: '+16175550112',
    metadata: { company: 'Verdant Health', plan: 'Enterprise', region: 'us-east' },
  },
  {
    name: 'Kenji Takahashi',
    email: 'kenji@helixrobotics.ai',
    phone: '+14085550113',
    metadata: { company: 'Helix Robotics', plan: 'Scale', region: 'us-west' },
  },
  {
    name: 'Sofia Lindqvist',
    email: 'sofia.lindqvist@cobaltanalytics.eu',
    phone: '+46705550114',
    metadata: { company: 'Cobalt Analytics', plan: 'Enterprise', region: 'eu-central' },
  },
  {
    name: 'Carlos Mendez',
    email: 'cmendez@meridianretail.com',
    phone: '+13055550115',
    metadata: { company: 'Meridian Retail', plan: 'Growth', region: 'us-east' },
  },
  {
    name: 'Aisha Patel',
    email: 'aisha.patel@nimbuslabs.dev',
    phone: '+12065550116',
    metadata: { company: 'Nimbus Labs', plan: 'Scale', region: 'us-west' },
  },
  {
    name: 'Owen Gallagher',
    email: 'owen@stratabio.org',
    phone: '+18585550117',
    metadata: { company: 'Strata Bio', plan: 'Enterprise', region: 'us-west' },
  },
  {
    name: 'Chloe Moreau',
    email: 'chloe.moreau@kestrelmedia.co',
    phone: '+3365550118',
    metadata: { company: 'Kestrel Media', plan: 'Growth', region: 'eu-west' },
  },
  {
    name: 'Noah Zimmerman',
    email: 'nzimmerman@redwooddata.io',
    phone: '+15035550119',
    metadata: { company: 'Redwood Data', plan: 'Scale', region: 'us-west' },
  },
  {
    name: 'Fatima Al-Mansoor',
    email: 'fatima@orbitfreight.com',
    phone: '+19725550120',
    metadata: { company: 'Orbit Freight', plan: 'Enterprise', region: 'us-central' },
  },
  {
    name: 'Lucas Meyer',
    email: 'lucas.meyer@alpinecloud.ch',
    phone: '+41795550121',
    metadata: { company: 'Alpine Cloud', plan: 'Scale', region: 'eu-central' },
  },
  {
    name: 'Grace Kim',
    email: 'grace.kim@harborgrid.io',
    phone: '+14155550122',
    metadata: { company: 'Harbor Grid', plan: 'Growth', region: 'us-west' },
  },
] as const;

const FINEDGE_CUSTOMERS = [
  {
    name: 'Mateo Silva',
    email: 'mateo@harborcoffee.shop',
    phone: '+14155550201',
    metadata: { company: 'Harbor Coffee Roasters', plan: 'Merchant Pro', region: 'us-west' },
  },
  {
    name: 'Rachel Greenwald',
    email: 'rachel@atlasfitness.co',
    phone: '+16465550202',
    metadata: { company: 'Atlas Fitness Co', plan: 'Enterprise', region: 'us-east' },
  },
  {
    name: 'Tariq Hassan',
    email: 'tariq@luminaapparel.com',
    phone: '+13105550203',
    metadata: { company: 'Lumina Apparel', plan: 'Merchant Pro', region: 'us-west' },
  },
  {
    name: 'Claire Bennett',
    email: 'claire@summitoutdoor.store',
    phone: '+13035550204',
    metadata: { company: 'Summit Outdoor Gear', plan: 'Enterprise', region: 'us-central' },
  },
] as const;

const ACME_TICKETS: readonly DemoTicketSpec[] = [
  // ---- ESCALATED (4) ----
  {
    code: 'ACME-1001',
    subject: 'Production Kubernetes ingress returning 502 in us-east-1',
    description:
      'Starting at 08:14 UTC, roughly 35% of HTTPS requests hitting our managed ingress controller in us-east-1 return 502 Bad Gateway. Backend pods report healthy readiness probes and low CPU. We need SRE assistance immediately as customer checkout traffic is impacted.',
    category: 'BUG',
    status: TicketStatus.ESCALATED,
    priority: Priority.URGENT,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.96,
    summary:
      'Intermittent 502 errors on managed us-east-1 Kubernetes ingress impacting live checkout traffic despite healthy backend pods.',
    keywords: ['kubernetes', 'ingress', '502', 'us-east-1', 'outage'],
    customerEmail: 'hannah.abbott@northstarlogistics.io',
    queueKey: 'infra-sre',
    escalatedFromQueueKey: 'general-triage',
    escalationReason: 'sla-breach',
    previousPriority: Priority.HIGH,
    assignedTo: 'owner',
    assignedBy: 'lead',
    daysAgo: 0,
    hoursOffset: 5,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 0.5,
        comment:
          'Hi Hannah, we have confirmed elevated 502 rates on ingress node pool `ing-use1-b` and paged our SRE lead right away. We will share an update within 15 minutes.',
      },
      {
        author: 'lead',
        isInternal: true,
        offsetHours: 1.2,
        comment:
          'Escalating to Infrastructure & SRE under SLA breach risk. Envoy upstream keep-alive timeout looks misaligned after the overnight proxy patch.',
      },
      {
        author: 'owner',
        isInternal: false,
        offsetHours: 2.0,
        comment:
          'We drained the affected edge nodes and rolled back the Envoy keep-alive config. Error rate has dropped below 0.2%; continuing to monitor closely before closing.',
      },
    ],
  },
  {
    code: 'ACME-1002',
    subject: 'SAML SSO assertion signature rejected after Okta certificate rotation',
    description:
      'We uploaded our rotated Okta X.509 certificate in Security Settings this morning, but all 180 enterprise users are now blocked with `ERR_SAML_INVALID_SIGNATURE`. Reverting to the previous metadata XML still fails validation.',
    category: 'BUG',
    status: TicketStatus.ESCALATED,
    priority: Priority.URGENT,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.95,
    summary:
      'Enterprise tenant locked out of SAML SSO with ERR_SAML_INVALID_SIGNATURE following Okta X.509 certificate rotation.',
    keywords: ['saml', 'sso', 'okta', 'certificate', 'authentication'],
    customerEmail: 'devon.brooks@verdanthealth.com',
    queueKey: 'security-compliance',
    escalatedFromQueueKey: 'account-sso',
    escalationReason: 'security-concern',
    previousPriority: Priority.HIGH,
    assignedTo: 'owner',
    assignedBy: 'lead',
    daysAgo: 1,
    hoursOffset: 6,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 0.5,
        comment:
          'Thanks for flagging this, Devon. We enabled temporary break-glass admin access for your security lead while we inspect the cached IdP metadata.',
      },
      {
        author: 'lead',
        isInternal: true,
        offsetHours: 1.5,
        comment:
          'Confirmed the PEM parser strips trailing newlines inconsistently when dual certificates exist in Okta metadata. Escalating to Security & Compliance.',
      },
    ],
  },
  {
    code: 'ACME-1003',
    subject: 'Duplicate enterprise renewal invoice charged twice on corporate card',
    description:
      'Invoice #INV-2026-4819 for $14,400 was settled via ACH last week, yet our backup Visa corporate card was automatically charged the same amount today. Finance needs an immediate refund and corrected statement before month-end close.',
    category: 'TASK',
    status: TicketStatus.ESCALATED,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.94,
    summary:
      'Customer experienced a duplicate $14,400 enterprise renewal charge on backup card despite prior ACH payment.',
    keywords: ['billing', 'duplicate-charge', 'invoice', 'refund', 'ach'],
    customerEmail: 'fatima@orbitfreight.com',
    queueKey: 'enterprise-licensing',
    escalatedFromQueueKey: 'invoices-payments',
    escalationReason: 'billing-dispute',
    previousPriority: Priority.MEDIUM,
    assignedTo: 'lead',
    assignedBy: 'agent1',
    daysAgo: 2,
    hoursOffset: 8,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Hi Fatima, I confirmed the duplicate card capture against INV-2026-4819 and escalated to Enterprise Licensing for expedited refund approval.',
      },
      {
        author: 'lead',
        isInternal: true,
        offsetHours: 2.5,
        comment:
          'ACH settlement cleared 4 hours after Stripe auto-retry fired. Refund of $14,400 queued for Elena to countersign.',
      },
    ],
  },
  {
    code: 'ACME-1004',
    subject: 'Webhook deliveries stalling with HTTP 429 during peak event bursts',
    description:
      'Our deployment pipeline relies on `ticket.updated` and `alert.fired` webhooks. Whenever event volume exceeds 500/min, deliveries back up for 20+ minutes and arrive out of order even though our endpoint responds in <80ms.',
    category: 'BUG',
    status: TicketStatus.ESCALATED,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.91,
    summary:
      'Outbound webhook dispatcher throttles and reorders events during >500/min bursts despite fast receiver response times.',
    keywords: ['webhooks', 'rate-limit', '429', 'latency', 'events'],
    customerEmail: 'kenji@helixrobotics.ai',
    queueKey: 'api-webhooks',
    escalatedFromQueueKey: 'priority-escalations',
    escalationReason: 'technical-complexity',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 3,
    hoursOffset: 7,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 1.5,
        comment:
          'Hi Kenji, we traced the throttling to a shared per-region egress limiter. Engineering is isolating your tenant onto a dedicated delivery worker.',
      },
      {
        author: 'lead',
        isInternal: true,
        offsetHours: 3,
        comment:
          'Shared bucket key was hashing on region instead of organizationId. Patch PR #412 is in staging validation.',
      },
    ],
  },

  // ---- OPEN (5) ----
  {
    code: 'ACME-1005',
    subject: 'Requesting SOC 2 Type II bridge letter and penetration test summary',
    description:
      'Our annual vendor security review closes this Friday. Could you share Acme Cloud’s latest SOC 2 Type II report, Q3 bridge letter, and executive penetration test attestation under our existing NDA?',
    category: 'DOCS',
    status: TicketStatus.OPEN,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.95,
    summary:
      'Enterprise customer requests latest SOC 2 Type II report, bridge letter, and pen-test summary for vendor review.',
    keywords: ['soc2', 'compliance', 'security', 'attestation', 'nda'],
    customerEmail: 'sofia.lindqvist@cobaltanalytics.eu',
    queueKey: 'security-compliance',
    assignedTo: 'owner',
    assignedBy: 'lead',
    daysAgo: 0,
    hoursOffset: 3,
    comments: [
      {
        author: 'owner',
        isInternal: true,
        offsetHours: 0.5,
        comment:
          'Verified signed NDA on file from Feb 2026. Preparing watermarked Trust Center bundle.',
      },
    ],
  },
  {
    code: 'ACME-1006',
    subject: 'Add 25 additional seats to annual Enterprise subscription',
    description:
      'Our platform engineering org is onboarding a new cohort next Monday. Please send a pro-rated quote to add 25 agent seats to our existing annual Enterprise contract and confirm if PO #PO-88412 can be referenced.',
    category: 'TASK',
    status: TicketStatus.OPEN,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.93,
    summary:
      'Customer wants a pro-rated quote to add 25 seats to their annual Enterprise contract with PO reference.',
    keywords: ['seats', 'upgrade', 'enterprise', 'quote', 'purchase-order'],
    customerEmail: 'owen@stratabio.org',
    queueKey: 'enterprise-licensing',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 0,
    hoursOffset: 4,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Hi Owen, excited to welcome the new team! I am generating the pro-rated quote with PO-88412 attached and will email it over shortly.',
      },
    ],
  },
  {
    code: 'ACME-1007',
    subject: 'Terraform provider v2.4 fails to import existing queue groups',
    description:
      'Running `terraform import acme_queue_group.tier1 <uuid>` exits with `Error: unexpected empty field default_queue_id`. Importing standalone queues succeeds, so this appears specific to the `acme_queue_group` resource.',
    category: 'BUG',
    status: TicketStatus.OPEN,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.92,
    summary:
      'Terraform provider v2.4 throws unexpected empty field error when importing existing acme_queue_group resources.',
    keywords: ['terraform', 'iac', 'import', 'queue-group', 'provider'],
    customerEmail: 'aisha.patel@nimbuslabs.dev',
    queueKey: 'api-webhooks',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 1,
    hoursOffset: 2,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Hi Aisha, thanks for the clear repro command. I reproduced this against provider v2.4.0 and am checking if v2.4.1-rc1 resolves the schema mapping.',
      },
    ],
  },
  {
    code: 'ACME-1008',
    subject: 'Support custom retention windows for audit log exports',
    description:
      'Currently audit logs retain 90 days in the console. For EU financial compliance we would love to configure 365-day retention with scheduled monthly CSV/JSON exports to S3.',
    category: 'FEATURE',
    status: TicketStatus.OPEN,
    priority: Priority.LOW,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.9,
    summary:
      'Feature request for configurable 365-day audit log retention and automated monthly S3 exports.',
    keywords: ['audit-logs', 'retention', 's3-export', 'compliance', 'feature-request'],
    customerEmail: 'lucas.meyer@alpinecloud.ch',
    queueKey: 'general-triage',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 2,
    hoursOffset: 3,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Thanks Lucas! I logged this with our Product team under roadmap item #RM-219 and linked your account so you get early-access updates.',
      },
    ],
  },
  {
    code: 'ACME-1009',
    subject: 'Clarify API rate limit headers in developer documentation',
    description:
      'The REST API docs mention `X-RateLimit-Reset` returns epoch seconds, but live responses from `/v2/tickets` return milliseconds. Could you confirm the canonical format and update the reference guide?',
    category: 'DOCS',
    status: TicketStatus.OPEN,
    priority: Priority.LOW,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.89,
    summary:
      'Customer spotted mismatch between documented epoch seconds and actual millisecond values in X-RateLimit-Reset header.',
    keywords: ['documentation', 'rate-limit', 'api', 'headers'],
    customerEmail: 'grace.kim@harborgrid.io',
    queueKey: 'general-triage',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 2,
    hoursOffset: 5,
    comments: [
      {
        author: 'agent1',
        isInternal: true,
        offsetHours: 1,
        comment:
          'Confirmed gateway emits Unix epoch seconds on v1 and milliseconds on v2. Drafting doc PR to clarify both.',
      },
    ],
  },

  // ---- IN_PROGRESS (6) ----
  {
    code: 'ACME-1010',
    subject: 'PostgreSQL read replica lag spiking during nightly analytics jobs',
    description:
      'Between 02:00 and 03:30 UTC our managed Postgres read replica falls behind primary by 45–90 seconds, causing stale dashboard reads for APAC teams. Primary CPU stays under 40% during the window.',
    category: 'BUG',
    status: TicketStatus.IN_PROGRESS,
    priority: Priority.URGENT,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.94,
    summary:
      'Managed Postgres read replica experiences 45–90s replication lag during nightly analytics windows.',
    keywords: ['postgres', 'replication-lag', 'database', 'performance', 'analytics'],
    customerEmail: 'nzimmerman@redwooddata.io',
    queueKey: 'infra-sre',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 1,
    hoursOffset: 9,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 1.5,
        comment:
          'Hi Noah, we analyzed WAL replay metrics and found long-running analytical queries on the replica triggering hot_standby_feedback conflicts.',
      },
      {
        author: 'owner',
        isInternal: true,
        offsetHours: 3.5,
        comment:
          'Recommend bumping max_standby_streaming_delay to 120s or spinning up a dedicated analytics replica. Preparing config proposal.',
      },
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 5,
        comment:
          'We applied a tuned WAL receiver buffer on staging and are verifying tonight’s batch window before rolling out to production.',
      },
    ],
  },
  {
    code: 'ACME-1011',
    subject: 'Configure SCIM directory sync with Microsoft Entra ID',
    description:
      'We are migrating from manual user provisioning to automated SCIM 2.0 with Microsoft Entra ID. Group-to-role mapping works for Support Agents, but deactivated users are not immediately revoked from active queues.',
    category: 'TASK',
    status: TicketStatus.IN_PROGRESS,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.91,
    summary:
      'Setting up Entra ID SCIM 2.0 provisioning; user deactivation is not automatically clearing active queue assignments.',
    keywords: ['scim', 'entra-id', 'provisioning', 'sso', 'queues'],
    customerEmail: 'devon.brooks@verdanthealth.com',
    queueKey: 'account-sso',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 2,
    hoursOffset: 10,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Devon, we reviewed the Entra ID PATCH payload (`active: false`) and confirmed the queue cleanup hook needs to be enabled on your SCIM connector.',
      },
      {
        author: 'lead',
        isInternal: true,
        offsetHours: 4,
        comment:
          'Enabled feature flag `scim_deprovision_queue_cleanup` on Verdant Health tenant. Waiting for Devon to trigger a test deprovision.',
      },
    ],
  },
  {
    code: 'ACME-1012',
    subject: 'CSV export truncates ticket descriptions containing commas and newlines',
    description:
      'When exporting filtered tickets from the Analytics tab, rows whose descriptions contain embedded newlines or quotes shift columns in Excel and Google Sheets.',
    category: 'BUG',
    status: TicketStatus.IN_PROGRESS,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.93,
    summary:
      'Analytics CSV export does not properly escape quotes and embedded newlines, shifting spreadsheet columns.',
    keywords: ['csv', 'export', 'analytics', 'formatting', 'bug'],
    customerEmail: 'chloe.moreau@kestrelmedia.co',
    queueKey: 'api-webhooks',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 3,
    hoursOffset: 6,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Good catch, Chloe! We reproduced the RFC-4180 escaping issue with double quotes and have a fix currently in code review.',
      },
    ],
  },
  {
    code: 'ACME-1013',
    subject: 'Update VAT ID and EU billing entity on monthly invoices',
    description:
      'Cobalt Analytics recently completed a corporate restructuring in Sweden. Please update our billing entity name to Cobalt Analytics AB and attach VAT ID SE556912345601 to all future invoices.',
    category: 'TASK',
    status: TicketStatus.IN_PROGRESS,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.95,
    summary:
      'Customer requests updating legal entity name and Swedish VAT ID on future monthly invoices.',
    keywords: ['vat', 'billing', 'invoice', 'tax', 'eu'],
    customerEmail: 'sofia.lindqvist@cobaltanalytics.eu',
    queueKey: 'invoices-payments',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 4,
    hoursOffset: 5,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 1.5,
        comment:
          'Hi Sofia, we validated VAT ID SE556912345601 through VIES and updated your Stripe tax profile. Regenerating this month’s draft invoice now for your confirmation.',
      },
    ],
  },
  {
    code: 'ACME-1014',
    subject: 'Custom SLA policy per priority tier in Tier 1 Support',
    description:
      'We would like URGENT tickets to trigger an alert after 15 minutes without first response, while LOW priority tickets have a 24-hour SLA target. Can you help us configure separate queue rules?',
    category: 'FEATURE',
    status: TicketStatus.IN_PROGRESS,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.88,
    summary:
      'Customer setting up differentiated SLA first-response thresholds by priority level across Tier 1 Support queues.',
    keywords: ['sla', 'priority', 'queues', 'alerts', 'configuration'],
    customerEmail: 'cmendez@meridianretail.com',
    queueKey: 'priority-escalations',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 5,
    hoursOffset: 7,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Carlos, I drafted a recommended queue routing matrix separating Urgent/High escalations from standard triage. Let us know if these thresholds match your ops handbook.',
      },
    ],
  },
  {
    code: 'ACME-1015',
    subject: 'Node.js SDK retries non-idempotent POST requests on socket timeout',
    description:
      'Using `@acme/sdk@3.1.2`, when a network hiccup causes a 10s socket timeout on `tickets.create()`, the SDK automatically retries and creates duplicate tickets. Retries should only fire when an `Idempotency-Key` header is supplied.',
    category: 'BUG',
    status: TicketStatus.IN_PROGRESS,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.92,
    summary:
      'Node.js SDK v3.1.2 retries POST /tickets on socket timeout without an Idempotency-Key, creating duplicates.',
    keywords: ['sdk', 'nodejs', 'idempotency', 'retries', 'duplicates'],
    customerEmail: 'aisha.patel@nimbuslabs.dev',
    queueKey: 'api-webhooks',
    assignedTo: 'lead',
    assignedBy: 'agent1',
    daysAgo: 5,
    hoursOffset: 8,
    comments: [
      {
        author: 'agent1',
        isInternal: true,
        offsetHours: 1,
        comment:
          'Confirmed in retry interceptor: POST is included in default retryable methods when ETIMEDOUT is raised.',
      },
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 3,
        comment:
          'Hi Aisha, thanks for the detailed report. We are shipping `@acme/sdk@3.1.3` with automatic UUID idempotency keys on `tickets.create()` and disabling blind POST retries.',
      },
    ],
  },

  // ---- ON_HOLD (3) ----
  {
    code: 'ACME-1016',
    subject: 'Custom domain DKIM verification stuck in pending state',
    description:
      'We added the two CNAME records for `support.meridianretail.com` in Cloudflare yesterday, but the Email Providers page still shows DKIM status as Pending.',
    category: 'TASK',
    status: TicketStatus.ON_HOLD,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.94,
    summary:
      'Email domain DKIM verification remains pending; awaiting customer to disable Cloudflare proxy on CNAME records.',
    keywords: ['dkim', 'dns', 'cloudflare', 'email-provider', 'domain'],
    customerEmail: 'cmendez@meridianretail.com',
    queueKey: 'general-triage',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 4,
    hoursOffset: 9,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 1.5,
        comment:
          'Hi Carlos, `dig` shows the CNAME records are currently proxied (orange cloud) in Cloudflare, which hides the target from DKIM verification. Could you switch them to DNS-only (gray cloud) and let us know?',
      },
      {
        author: 'agent1',
        isInternal: true,
        offsetHours: 6,
        comment:
          'Placed on hold awaiting customer IT team to update Cloudflare DNS settings.',
      },
    ],
  },
  {
    code: 'ACME-1017',
    subject: 'Migrate historical Zendesk tickets (45k records) into Acme Cloud',
    description:
      'We are consolidating our support tools and need to import 45,000 historical Zendesk tickets along with attachments and internal comments. Can we schedule a bulk migration window?',
    category: 'TASK',
    status: TicketStatus.ON_HOLD,
    priority: Priority.HIGH,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.91,
    summary:
      'Enterprise customer requesting bulk migration of 45k Zendesk tickets; on hold pending exported JSON archive.',
    keywords: ['migration', 'zendesk', 'import', 'onboarding', 'enterprise'],
    customerEmail: 'owen@stratabio.org',
    queueKey: 'priority-escalations',
    assignedTo: 'owner',
    assignedBy: 'lead',
    daysAgo: 6,
    hoursOffset: 11,
    comments: [
      {
        author: 'owner',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Owen, we provisioned a dedicated encrypted S3 drop bucket for your Zendesk JSON export. Once your team uploads the archive, we will run a dry-run mapping pass.',
      },
      {
        author: 'owner',
        isInternal: true,
        offsetHours: 5,
        comment:
          'Holding ticket until Strata Bio finishes scrubbing PHI fields from their Zendesk dump.',
      },
    ],
  },
  {
    code: 'ACME-1018',
    subject: 'Whitelist static outbound IP addresses for private webhook receiver',
    description:
      'Our internal ERP sits behind a strict firewall and only permits traffic from allowlisted CIDRs. Please confirm the complete list of static egress IPs for eu-central-1 webhook workers.',
    category: 'DOCS',
    status: TicketStatus.ON_HOLD,
    priority: Priority.LOW,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.9,
    summary:
      'Customer requested static eu-central-1 webhook egress IP ranges; waiting on firewall confirmation.',
    keywords: ['firewall', 'egress-ip', 'webhooks', 'eu-central', 'networking'],
    customerEmail: 'lucas.meyer@alpinecloud.ch',
    queueKey: 'infra-sre',
    assignedTo: 'owner',
    assignedBy: 'lead',
    daysAgo: 7,
    hoursOffset: 8,
    comments: [
      {
        author: 'owner',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Lucas, the eu-central-1 static egress CIDRs are `198.51.100.16/29` and `203.0.113.32/29`. Let us know once your network team confirms test webhook delivery.',
      },
    ],
  },

  // ---- REOPENED (2) ----
  {
    code: 'ACME-1019',
    subject: 'Inbound email attachments over 5MB dropped silently',
    description:
      'Earlier this week we were told the attachment size cap was increased to 25MB, but customers emailing 8MB PDFs still arrive with the body text only and no attachment listed on the ticket.',
    category: 'BUG',
    status: TicketStatus.REOPENED,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.93,
    summary:
      'Reopened: inbound emails with >5MB PDF attachments are still stripped despite previous 25MB limit change.',
    keywords: ['email', 'attachments', 'pdf', 'inbound', 'regression'],
    customerEmail: 'hannah.abbott@northstarlogistics.io',
    queueKey: 'api-webhooks',
    previousPriority: Priority.MEDIUM,
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 6,
    hoursOffset: 10,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 3,
        comment:
          'We updated the Express body limit to 25MB and verified with a 10MB test upload. Marking resolved — please reply if you see any recurrence.',
      },
      {
        author: 'lead',
        isInternal: true,
        offsetHours: 48,
        comment:
          'Reopened after customer reported 8MB inbound email attachment dropped. Nginx reverse proxy still has client_max_body_size 5m on the webhook route!',
      },
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 49,
        comment:
          'Sorry about that, Hannah — we found a separate 5MB cap on our ingress proxy for inbound email webhooks. Rolling out the 25MB ingress patch now.',
      },
    ],
  },
  {
    code: 'ACME-1020',
    subject: 'Mobile Safari freezes when scrolling long ticket activity timelines',
    description:
      'On iOS 18 Safari, opening any ticket with more than 25 transitions and comments causes scrolling to lock up for several seconds. This seemed better last week but returned after Monday’s UI release.',
    category: 'BUG',
    status: TicketStatus.REOPENED,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.87,
    summary:
      'Reopened: iOS Safari scroll freeze returned on tickets with 25+ timeline entries after recent frontend release.',
    keywords: ['safari', 'ios', 'performance', 'timeline', 'ui'],
    customerEmail: 'chloe.moreau@kestrelmedia.co',
    queueKey: 'general-triage',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 7,
    hoursOffset: 6,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 5,
        comment:
          'Hi Chloe, we deployed a backdrop-blur optimization for mobile Safari and verified smooth scrolling on iOS 18. Marking as resolved.',
      },
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 72,
        comment:
          'Reopening this ticket — we traced the regression to sticky header repaints introduced in Monday’s release and assigned it to frontend engineering.',
      },
    ],
  },

  // ---- RESOLVED (4) ----
  {
    code: 'ACME-1021',
    subject: 'MFA recovery codes rejected after time-zone travel',
    description:
      'One of our admins lost their hardware key while traveling in Tokyo and none of the printed recovery codes are accepted on the MFA prompt.',
    category: 'BUG',
    status: TicketStatus.RESOLVED,
    priority: Priority.HIGH,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.95,
    summary:
      'Admin locked out of MFA due to hyphenated recovery code input; resolved by verifying identity and resetting MFA.',
    keywords: ['mfa', 'recovery-codes', 'authentication', 'account-access'],
    customerEmail: 'kenji@helixrobotics.ai',
    queueKey: 'account-sso',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 5,
    hoursOffset: 4,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Hi Kenji, after verifying out-of-band with your org owner we reset the MFA factor and issued fresh recovery codes. We also noted that hyphens should be stripped automatically.',
      },
    ],
  },
  {
    code: 'ACME-1022',
    subject: 'Provide W-9 and updated ACH remittance details for annual renewal',
    description:
      'Our accounts payable team requires a signed 2026 W-9 and bank verification letter before releasing payment on our upcoming annual invoice.',
    category: 'DOCS',
    status: TicketStatus.RESOLVED,
    priority: Priority.LOW,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.97,
    summary:
      'Delivered signed 2026 W-9 and ACH remittance bank verification letter to customer AP team.',
    keywords: ['w9', 'ach', 'billing', 'accounts-payable', 'renewal'],
    customerEmail: 'fatima@orbitfreight.com',
    queueKey: 'invoices-payments',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 8,
    hoursOffset: 5,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Fatima, I have attached our signed 2026 W-9 and ACH remittance confirmation letter. Please let AP know if they need anything else!',
      },
    ],
  },
  {
    code: 'ACME-1023',
    subject: 'Role permission matrix preventing Support Agents from reopening tickets',
    description:
      'Our custom Support Agent role has `change_status` enabled, yet agents receive 403 Forbidden whenever they try to reopen a resolved ticket.',
    category: 'TASK',
    status: TicketStatus.RESOLVED,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.94,
    summary:
      'Resolved 403 error on ticket reopen by adding the explicit ticket.reopen permission to customer custom role.',
    keywords: ['rbac', 'permissions', 'reopen', '403', 'roles'],
    customerEmail: 'nzimmerman@redwooddata.io',
    queueKey: 'account-sso',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 9,
    hoursOffset: 7,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Hi Noah, reopening is gated by the dedicated `ticket.reopen` permission separate from `change_status`. Once you enable `reopen` in Roles & Permissions, agents can reopen immediately.',
      },
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 3,
        comment:
          'Confirmed with Noah that agents can now reopen resolved tickets as expected. Marking resolved.',
      },
    ],
  },
  {
    code: 'ACME-1024',
    subject: 'TLS 1.3 handshake failures from legacy Java 11 microservice clients',
    description:
      'After switching our API endpoint to `api.acmecloud.io`, two legacy Java 11 services fail TLS negotiation with `SSLHandshakeException: No appropriate protocol`.',
    category: 'BUG',
    status: TicketStatus.RESOLVED,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.92,
    summary:
      'Resolved TLS handshake failures for Java 11 clients by enabling TLS 1.2 ECDHE cipher compatibility on edge gateway.',
    keywords: ['tls', 'ssl', 'java', 'handshake', 'api'],
    customerEmail: 'grace.kim@harborgrid.io',
    queueKey: 'infra-sre',
    assignedTo: 'owner',
    assignedBy: 'lead',
    daysAgo: 10,
    hoursOffset: 6,
    comments: [
      {
        author: 'owner',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Grace, Java 11.0.2 requires an explicit TLS 1.2 ECDHE cipher suite. We enabled the modern TLS 1.2+ compatibility profile on your custom endpoint and confirmed successful handshakes.',
      },
    ],
  },

  // ---- CLOSED (4) ----
  {
    code: 'ACME-1025',
    subject: 'Enable automated AI triage summaries for Tier 1 Support',
    description:
      'We upgraded to the Scale plan this morning and would like to enable AI ticket summarization, sentiment tagging, and keyword extraction for our workspace.',
    category: 'FEATURE',
    status: TicketStatus.CLOSED,
    priority: Priority.LOW,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.98,
    summary:
      'Activated AI triage summarization, sentiment detection, and keyword extraction after Scale plan upgrade.',
    keywords: ['ai-triage', 'summary', 'sentiment', 'onboarding', 'scale-plan'],
    customerEmail: 'aisha.patel@nimbuslabs.dev',
    queueKey: 'general-triage',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 11,
    hoursOffset: 4,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Welcome to the Scale plan, Aisha! AI triage is now active on your workspace — all newly created tickets will populate summary, sentiment, and keywords automatically.',
      },
    ],
  },
  {
    code: 'ACME-1026',
    subject: 'Refund prorated balance for removed staging seats',
    description:
      'We consolidated our staging environment and removed 6 temporary seats mid-cycle. Could you apply the prorated credit to next month’s invoice?',
    category: 'TASK',
    status: TicketStatus.CLOSED,
    priority: Priority.LOW,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.96,
    summary:
      'Applied $294 prorated credit for 6 removed staging seats to next billing cycle and closed ticket.',
    keywords: ['refund', 'credit', 'seats', 'proration', 'billing'],
    customerEmail: 'cmendez@meridianretail.com',
    queueKey: 'invoices-payments',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 12,
    hoursOffset: 5,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Carlos, a $294.00 prorated credit has been applied to your account balance and will automatically offset next month’s invoice.',
      },
    ],
  },
  {
    code: 'ACME-1027',
    subject: 'High memory usage alert on managed Redis cache cluster',
    description:
      'Memory utilization hit 92% on our managed Redis cluster `cache-prod-eu1` with frequent key evictions affecting session lookups.',
    category: 'BUG',
    status: TicketStatus.CLOSED,
    priority: Priority.URGENT,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.95,
    summary:
      'Mitigated 92% Redis memory pressure by resizing cluster tier and fixing unbounded session TTL keys.',
    keywords: ['redis', 'memory', 'eviction', 'cache', 'sre'],
    customerEmail: 'sofia.lindqvist@cobaltanalytics.eu',
    queueKey: 'infra-sre',
    assignedTo: 'owner',
    assignedBy: 'lead',
    daysAgo: 13,
    hoursOffset: 8,
    comments: [
      {
        author: 'owner',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Scaled `cache-prod-eu1` zero-downtime to 16GB and identified keys under prefix `report:tmp:*` missing TTLs. Evictions dropped to zero.',
      },
      {
        author: 'owner',
        isInternal: false,
        offsetHours: 6,
        comment:
          'Customer confirmed memory is stable at 38% after deploying TTL fix. Closing out.',
      },
    ],
  },
  {
    code: 'ACME-1028',
    subject: 'Audit log API returns 400 when filtering by date range in UTC+2',
    description:
      'Passing URL-encoded `+02:00` offsets in `startDate` query parameter fails validation unless converted to `Z` UTC timestamps.',
    category: 'DOCS',
    status: TicketStatus.CLOSED,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.91,
    summary:
      'Resolved UTC offset query parsing issue in audit log API and updated ISO-8601 encoding documentation.',
    keywords: ['audit-log', 'api', 'timezone', 'iso8601', 'validation'],
    customerEmail: 'lucas.meyer@alpinecloud.ch',
    queueKey: 'api-webhooks',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 14,
    hoursOffset: 6,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Lucas, unencoded `+` signs in query strings are decoded as spaces by HTTP parsers. Using `%2B02:00` or UTC `Z` works cleanly; we also added a note to the API docs.',
      },
    ],
  },
];

const FINEDGE_TICKETS: readonly DemoTicketSpec[] = [
  {
    code: 'FIN-2001',
    subject: 'ACH batch payout #B-90412 delayed past 2-business-day SLA',
    description:
      'Our Tuesday settlement batch of $38,920 is still stuck in `PROCESSING` status 52 hours later. Normally funds land in our Silicon Valley Commercial checking account by Wednesday morning.',
    category: 'BUG',
    status: TicketStatus.ESCALATED,
    priority: Priority.URGENT,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.95,
    summary:
      'Merchant $38,920 ACH payout batch delayed beyond 2-day SLA; escalated to engineering to trace NACHA file submission.',
    keywords: ['ach', 'payout', 'settlement', 'sla', 'delay'],
    customerEmail: 'rachel@atlasfitness.co',
    queueKey: 'gateway-api',
    escalatedFromQueueKey: 'payouts-settlements',
    escalationReason: 'sla-breach',
    previousPriority: Priority.HIGH,
    assignedTo: 'owner',
    assignedBy: 'lead',
    daysAgo: 0,
    hoursOffset: 4,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Hi Rachel, we located batch #B-90412 queued behind a clearing bank retry and escalated immediately to our Payments Engineering lead.',
      },
      {
        author: 'owner',
        isInternal: true,
        offsetHours: 2,
        comment:
          'Clearing bank confirmed manual release on the 16:00 ET FedACH window. Monitoring settlement confirmation.',
      },
    ],
  },
  {
    code: 'FIN-2002',
    subject: '3DS2 challenge modal fails to render inside iOS WebView checkout',
    description:
      'European cardholders checking out in our iOS app see a blank white frame during 3D Secure 2 verification, causing a 22% drop in EU conversion since yesterday.',
    category: 'BUG',
    status: TicketStatus.IN_PROGRESS,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEGATIVE,
    confidence: 0.94,
    summary:
      '3DS2 authentication iframe renders blank inside iOS WKWebView, impacting European checkout conversion.',
    keywords: ['3ds2', 'ios', 'webview', 'checkout', 'payments'],
    customerEmail: 'tariq@luminaapparel.com',
    queueKey: 'gateway-api',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 1,
    hoursOffset: 6,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 1.5,
        comment:
          'Hi Tariq, we traced this to a Content-Security-Policy `frame-ancestors` header update on our ACS redirect domain. Testing the fix in sandbox now.',
      },
    ],
  },
  {
    code: 'FIN-2003',
    subject: 'Submit evidence package for Visa dispute #DP-4418',
    description:
      'A customer filed a "merchandise not received" chargeback for order #ORD-78211 ($412.00), but FedEx signed proof-of-delivery shows delivery 4 days prior. Where do we upload the signed manifest?',
    category: 'TASK',
    status: TicketStatus.OPEN,
    priority: Priority.HIGH,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.92,
    summary:
      'Merchant needs guidance uploading signed FedEx proof-of-delivery evidence for $412 Visa chargeback dispute.',
    keywords: ['chargeback', 'dispute', 'visa', 'evidence', 'merchant'],
    customerEmail: 'claire@summitoutdoor.store',
    queueKey: 'disputes-chargebacks',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 2,
    hoursOffset: 3,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Hi Claire, you can attach the FedEx POD PDF directly under Disputes -> #DP-4418 -> Submit Evidence before Friday 23:59 UTC. Let me know if you want us to review it before submission.',
      },
    ],
  },
  {
    code: 'FIN-2004',
    subject: 'Reconciliation discrepancy between CSV payout report and API totals',
    description:
      'Our accounting export for October shows a $14.20 difference between gross card volume in the Payouts CSV and `/v1/balance_transactions`.',
    category: 'TASK',
    status: TicketStatus.ON_HOLD,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.NEUTRAL,
    confidence: 0.9,
    summary:
      'Investigating $14.20 reconciliation variance between CSV payout report and balance_transactions API.',
    keywords: ['reconciliation', 'payouts', 'csv', 'accounting', 'api'],
    customerEmail: 'mateo@harborcoffee.shop',
    queueKey: 'payouts-settlements',
    assignedTo: 'agent1',
    assignedBy: 'lead',
    daysAgo: 4,
    hoursOffset: 5,
    comments: [
      {
        author: 'agent1',
        isInternal: false,
        offsetHours: 2,
        comment:
          'Hi Mateo, the $14.20 matches two partial refunds captured in UTC vs PST timezone cutoffs. Waiting on your bookkeeper to confirm if UTC alignment resolves the ledger diff.',
      },
    ],
  },
  {
    code: 'FIN-2005',
    subject: 'Enable instant debit payouts for weekend festival pop-up stores',
    description:
      'We are running three pop-up coffee bars this weekend and would like instant debit push-to-card payouts enabled on our merchant profile.',
    category: 'FEATURE',
    status: TicketStatus.RESOLVED,
    priority: Priority.MEDIUM,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.96,
    summary:
      'Enabled instant debit push-to-card payouts on Harbor Coffee Roasters merchant account ahead of weekend event.',
    keywords: ['instant-payouts', 'debit', 'merchant', 'onboarding'],
    customerEmail: 'mateo@harborcoffee.shop',
    queueKey: 'payouts-settlements',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 7,
    hoursOffset: 4,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 1.5,
        comment:
          'Instant payouts are now active on your merchant account with a $10,000 daily limit. Have a great festival weekend!',
      },
    ],
  },
  {
    code: 'FIN-2006',
    subject: 'Rotate live webhook signing secret without dropping events',
    description:
      'We need to rotate our `whsec_` signing secret as part of quarterly key hygiene. Does FinEdge support dual-secret grace windows during rollout?',
    category: 'DOCS',
    status: TicketStatus.CLOSED,
    priority: Priority.LOW,
    sentiment: Sentiment.POSITIVE,
    confidence: 0.97,
    summary:
      'Guided merchant through zero-downtime 24-hour dual-secret webhook signing key rotation.',
    keywords: ['webhooks', 'security', 'secret-rotation', 'docs'],
    customerEmail: 'rachel@atlasfitness.co',
    queueKey: 'gateway-api',
    assignedTo: 'lead',
    assignedBy: 'owner',
    daysAgo: 11,
    hoursOffset: 5,
    comments: [
      {
        author: 'lead',
        isInternal: false,
        offsetHours: 1,
        comment:
          'Yes! Generating a new secret in Developer Settings keeps the previous secret valid for 24 hours so you can roll servers with zero dropped events.',
      },
    ],
  },
];

function hoursAgo(daysAgo: number, extraHoursAgo = 0): Date {
  const ms = (daysAgo * 24 + extraHoursAgo) * 60 * 60 * 1000;
  return new Date(Date.now() - ms);
}

function addHours(base: Date, hours: number): Date {
  const result = new Date(base.getTime() + hours * 60 * 60 * 1000);
  const now = new Date();
  return result > now ? now : result;
}

interface OrgSeedContext {
  orgId: string;
  orgName: string;
  slug: string;
  code: string;
  rolePrefix: string;
  description: string;
  teamSize: number;
  logo: string;
  groups: {
    key: string;
    name: string;
    description: string;
    isDefault: boolean;
    queues: {
      key: string;
      name: string;
      description: string;
      order: number;
      agents: DemoUserKey[];
    }[];
  }[];
  customers: readonly {
    name: string;
    email: string;
    phone: string;
    metadata: Record<string, string>;
  }[];
  tickets: readonly DemoTicketSpec[];
}

export async function seedDemoData() {
  const startedAt = Date.now();
  log.info('Seeding showcase demo workspace...');

  // 1. Seed 4 documented demo users + Better Auth credential accounts
  const hashedPasswords = await Promise.all(
    DEMO_USERS.map(() => hashCredentialPassword(DEMO_PASSWORD)),
  );

  const userRows = DEMO_USERS.map((spec) => ({
    id: crypto.randomUUID(),
    code: spec.code,
    name: spec.name,
    email: spec.email,
    phoneNo: spec.phoneNo,
    location: spec.location,
    avatar: spec.avatar,
    image: spec.avatar,
    active: true,
    emailVerified: true,
    isOnboarded: true,
  }));

  await prismSeed.user.createMany({ data: userRows });

  const userIdByKey = new Map<DemoUserKey, string>();
  const userNameByKey = new Map<DemoUserKey, string>();
  DEMO_USERS.forEach((spec, idx) => {
    userIdByKey.set(spec.key, userRows[idx].id);
    userNameByKey.set(spec.key, spec.name);
  });

  await prismSeed.account.createMany({
    data: userRows.map((user, idx) => ({
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: hashedPasswords[idx],
    })),
  });

  const ownerId = userIdByKey.get('owner')!;

  // 2. Define both organizations
  const orgSpecs: OrgSeedContext[] = [
    {
      orgId: crypto.randomUUID(),
      orgName: 'Acme Cloud',
      slug: 'acme-cloud',
      code: 'ORG-ACME01',
      rolePrefix: 'ACME',
      description:
        'Enterprise cloud infrastructure, managed Kubernetes, and real-time observability platform.',
      teamSize: 42,
      logo: 'https://api.dicebear.com/9.x/shapes/svg?seed=AcmeCloud',
      groups: [
        {
          key: 'tier-1',
          name: 'Tier 1 Support',
          description:
            'Frontline customer onboarding, account access, and general product inquiries.',
          isDefault: true,
          queues: [
            {
              key: 'general-triage',
              name: 'General Triage',
              description:
                'Initial intake for new customer tickets and quick resolutions.',
              order: 1,
              agents: ['agent1', 'lead'],
            },
            {
              key: 'account-sso',
              name: 'Account & SSO',
              description:
                'Authentication, SAML/SSO setup, MFA resets, and workspace permissions.',
              order: 2,
              agents: ['agent1', 'lead'],
            },
            {
              key: 'priority-escalations',
              name: 'Priority Escalations',
              description:
                'High-impact frontline issues awaiting lead review or engineering handoff.',
              order: 3,
              agents: ['lead', 'owner'],
            },
          ],
        },
        {
          key: 'billing',
          name: 'Billing & Accounts',
          description:
            'Subscriptions, enterprise invoicing, refunds, and plan upgrades.',
          isDefault: false,
          queues: [
            {
              key: 'invoices-payments',
              name: 'Invoices & Payments',
              description:
                'Failed charges, tax receipts, VAT updates, and refund processing.',
              order: 1,
              agents: ['agent1', 'lead'],
            },
            {
              key: 'enterprise-licensing',
              name: 'Enterprise Licensing',
              description:
                'Seat expansions, annual renewals, and custom enterprise agreements.',
              order: 2,
              agents: ['lead', 'owner'],
            },
          ],
        },
        {
          key: 'engineering',
          name: 'Platform Engineering',
          description:
            'Deep technical incidents, API/SDK bugs, cloud infrastructure, and security.',
          isDefault: false,
          queues: [
            {
              key: 'api-webhooks',
              name: 'API & Webhooks',
              description:
                'SDK issues, webhook delivery retries, and rate-limit investigations.',
              order: 1,
              agents: ['agent1', 'lead'],
            },
            {
              key: 'infra-sre',
              name: 'Infrastructure & SRE',
              description:
                'Cluster latency, regional outages, and managed database performance.',
              order: 2,
              agents: ['lead', 'owner'],
            },
            {
              key: 'security-compliance',
              name: 'Security & Compliance',
              description:
                'SOC 2 attestations, vulnerability disclosures, and SSO security reviews.',
              order: 3,
              agents: ['owner'],
            },
          ],
        },
      ],
      customers: ACME_CUSTOMERS,
      tickets: ACME_TICKETS,
    },
    {
      orgId: crypto.randomUUID(),
      orgName: 'FinEdge Pay',
      slug: 'finedge-pay',
      code: 'ORG-FIN002',
      rolePrefix: 'FIN',
      description:
        'Real-time payment rails, merchant settlement APIs, and automated fraud protection.',
      teamSize: 18,
      logo: 'https://api.dicebear.com/9.x/shapes/svg?seed=FinEdgePay',
      groups: [
        {
          key: 'merchant-support',
          name: 'Merchant Support',
          description:
            'Day-to-day merchant inquiries, payout status, and dispute assistance.',
          isDefault: true,
          queues: [
            {
              key: 'payouts-settlements',
              name: 'Payouts & Settlements',
              description:
                'ACH/wire settlement delays and balance reconciliation questions.',
              order: 1,
              agents: ['agent1', 'lead'],
            },
            {
              key: 'disputes-chargebacks',
              name: 'Disputes & Chargebacks',
              description:
                'Chargeback evidence submissions and card-network escalations.',
              order: 2,
              agents: ['agent1', 'lead'],
            },
          ],
        },
        {
          key: 'payments-eng',
          name: 'Payments Engineering',
          description:
            'Gateway API errors, 3DS2 checkout flows, and webhook integration bugs.',
          isDefault: false,
          queues: [
            {
              key: 'gateway-api',
              name: 'Gateway API',
              description:
                'Payment intent failures, 3DS2 rendering, and webhook signing issues.',
              order: 1,
              agents: ['lead', 'owner'],
            },
          ],
        },
      ],
      customers: FINEDGE_CUSTOMERS,
      tickets: FINEDGE_TICKETS,
    },
  ];

  // Create organizations
  await prismSeed.organization.createMany({
    data: orgSpecs.map((org) => ({
      id: org.orgId,
      name: org.orgName,
      slug: org.slug,
      code: org.code,
      type: 'TEAM',
      teamSize: org.teamSize,
      description: org.description,
      logo: org.logo,
      active: true,
      createdBy: ownerId,
    })),
  });

  // Create all CustomerIdentities upfront
  const allCustomerEmails = Array.from(
    new Set(
      orgSpecs.flatMap((org) => org.customers.map((c) => c.email.toLowerCase())),
    ),
  );
  const identityIdByEmail = new Map<string, string>();
  const identityRows = allCustomerEmails.map((email) => {
    const id = crypto.randomUUID();
    identityIdByEmail.set(email, id);
    return { id, email };
  });
  await prismSeed.customerIdentity.createMany({ data: identityRows });

  // Accumulate batch rows across organizations
  const roleRows: {
    id: string;
    code: string;
    name: string;
    description: string;
    permissions: Record<string, readonly string[]>;
    createdBy: string;
    organizationId: string;
    isSystem: boolean;
    active: boolean;
  }[] = [];

  const membershipRows: {
    id: string;
    organizationId: string;
    userId: string;
    roleId: string;
    isSystem: boolean;
  }[] = [];

  const queueGroupRows: {
    id: string;
    name: string;
    description: string;
    organizationId: string;
    default: boolean;
    active: boolean;
    createdBy: string;
  }[] = [];

  const queueRows: {
    id: string;
    name: string;
    description: string;
    organizationId: string;
    queueGroupId: string;
    order: number;
    active: boolean;
  }[] = [];

  const customerRows: {
    id: string;
    identityId: string;
    organizationId: string;
    name: string;
    phone: string;
    avatarUrl: string;
    metadata: Record<string, string>;
    isActive: boolean;
  }[] = [];

  const ticketRows: {
    id: string;
    code: string;
    subject: string;
    category: string;
    description: string;
    status: TicketStatus;
    sentiment: Sentiment;
    language: string;
    summary: string;
    confidence: number;
    keywords: string[];
    priority: Priority;
    active: boolean;
    version: number;
    createdAt: Date;
    updatedAt: Date;
    organizationId: string;
    queueId: string;
    customerId: string;
    assignedTo: string;
    assignedBy: string;
  }[] = [];

  const commentRows: {
    id: string;
    ticketId: string;
    authorId: string;
    comment: string;
    isInternal: boolean;
    createdAt: Date;
    updatedAt: Date;
    organizationId: string;
  }[] = [];

  const transitionRows: {
    id: string;
    ticketId: string;
    action: TicketAction;
    fromPriority?: Priority;
    toPriority?: Priority;
    fromStatus?: TicketStatus;
    toStatus?: TicketStatus;
    escalationReason?: string;
    note?: string;
    createdAt: Date;
    updatedAt: Date;
    organizationId: string;
    fromQueueId?: string;
    toQueueId?: string;
    fromAgentId?: string;
    toAgentId?: string;
    fromGroupId?: string;
    toGroupId?: string;
    changedById: string;
  }[] = [];

  const activityRows: {
    id: string;
    createdAt: Date;
    actorId: string;
    actorType: ActorType;
    event: string;
    severity: LogSeverity;
    entityType: EntryType;
    entityId: string;
    changes: Prisma.InputJsonValue;
    message: string;
    metadata: Record<string, string>;
    ipAddress: string;
    userAgent: string;
    organizationId: string;
  }[] = [];

  const queueAgentMap = new Map<
    string,
    {
      id: string;
      agentId: string;
      queueId: string;
      organizationId: string;
      ticketCount: number;
      active: boolean;
    }
  >();

  for (const org of orgSpecs) {
    // Roles
    const roleSpecs: {
      name: keyof typeof ROLE_PERMISSIONS;
      suffix: string;
      description: string;
      isSystem: boolean;
    }[] = [
      {
        name: 'OWNER',
        suffix: 'OWN',
        description: 'Full administrative access across workspace settings, billing, and RBAC.',
        isSystem: true,
      },
      {
        name: 'Support Lead',
        suffix: 'LEAD',
        description: 'Manages queues, escalations, agent assignments, and ticket lifecycle.',
        isSystem: false,
      },
      {
        name: 'Support Agent',
        suffix: 'AGT',
        description: 'Handles assigned tickets, customer replies, internal notes, and escalations.',
        isSystem: false,
      },
      {
        name: 'Viewer',
        suffix: 'VIEW',
        description: 'Read-only visibility into tickets, queues, customer records, and audit logs.',
        isSystem: false,
      },
    ];

    const roleIdByName = new Map<string, string>();
    for (const r of roleSpecs) {
      const roleId = crypto.randomUUID();
      roleIdByName.set(r.name, roleId);
      roleRows.push({
        id: roleId,
        code: `ROL-${org.rolePrefix}-${r.suffix}`,
        name: r.name,
        description: r.description,
        permissions: ROLE_PERMISSIONS[r.name],
        createdBy: ownerId,
        organizationId: org.orgId,
        isSystem: r.isSystem,
        active: true,
      });
    }

    // Memberships
    for (const userSpec of DEMO_USERS) {
      const roleId = roleIdByName.get(userSpec.roleName)!;
      membershipRows.push({
        id: crypto.randomUUID(),
        organizationId: org.orgId,
        userId: userIdByKey.get(userSpec.key)!,
        roleId,
        isSystem: userSpec.roleName === 'OWNER',
      });
    }

    // Workspace setup activity logs
    activityRows.push(
      {
        id: crypto.randomUUID(),
        createdAt: hoursAgo(14, 12),
        actorId: ownerId,
        actorType: ActorType.USER,
        event: 'organization.created',
        severity: LogSeverity.INFO,
        entityType: EntryType.ORGANIZATION,
        entityId: org.orgId,
        changes: { name: { from: null, to: org.orgName }, type: { from: null, to: 'TEAM' } },
        message: `Workspace "${org.orgName}" initialized with default RBAC roles`,
        metadata: { source: 'web', slug: org.slug },
        ipAddress: '203.0.113.10',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        organizationId: org.orgId,
      },
      {
        id: crypto.randomUUID(),
        createdAt: hoursAgo(14, 10),
        actorId: ownerId,
        actorType: ActorType.USER,
        event: 'role.created',
        severity: LogSeverity.INFO,
        entityType: EntryType.ROLE,
        entityId: roleIdByName.get('Support Lead')!,
        changes: { name: { from: null, to: 'Support Lead' } },
        message: 'Configured custom RBAC roles: Support Lead, Support Agent, and Viewer',
        metadata: { source: 'web', roleCount: '4' },
        ipAddress: '203.0.113.10',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        organizationId: org.orgId,
      },
    );

    // Queue Groups & Queues & initial QueueAgents
    const queueMetaByKey = new Map<
      string,
      { queueId: string; groupId: string; queueName: string; groupName: string }
    >();

    for (const group of org.groups) {
      const groupId = crypto.randomUUID();
      queueGroupRows.push({
        id: groupId,
        name: group.name,
        description: group.description,
        organizationId: org.orgId,
        default: group.isDefault,
        active: true,
        createdBy: ownerId,
      });

      for (const q of group.queues) {
        const queueId = crypto.randomUUID();
        queueRows.push({
          id: queueId,
          name: q.name,
          description: q.description,
          organizationId: org.orgId,
          queueGroupId: groupId,
          order: q.order,
          active: true,
        });
        queueMetaByKey.set(q.key, {
          queueId,
          groupId,
          queueName: q.name,
          groupName: group.name,
        });

        for (const agentKey of q.agents) {
          const agentId = userIdByKey.get(agentKey)!;
          const qaKey = `${org.orgId}:${queueId}:${agentId}`;
          queueAgentMap.set(qaKey, {
            id: crypto.randomUUID(),
            agentId,
            queueId,
            organizationId: org.orgId,
            ticketCount: 0,
            active: true,
          });
        }
      }
    }

    // Customers
    const customerIdByEmail = new Map<string, string>();
    for (const c of org.customers) {
      const email = c.email.toLowerCase();
      const customerId = crypto.randomUUID();
      customerIdByEmail.set(email, customerId);
      customerRows.push({
        id: customerId,
        identityId: identityIdByEmail.get(email)!,
        organizationId: org.orgId,
        name: c.name,
        phone: c.phone,
        avatarUrl: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(c.name)}`,
        metadata: c.metadata,
        isActive: true,
      });
    }

    // Tickets, Comments, Transitions, ActivityLogs
    for (const spec of org.tickets) {
      const ticketId = crypto.randomUUID();
      const queueMeta = queueMetaByKey.get(spec.queueKey);
      const customerId = customerIdByEmail.get(spec.customerEmail.toLowerCase());
      if (!queueMeta || !customerId) {
        throw new Error(
          `Invalid demo ticket reference on ${spec.code}: queue=${spec.queueKey}, customer=${spec.customerEmail}`,
        );
      }

      const assignedToId = userIdByKey.get(spec.assignedTo)!;
      const assignedById = userIdByKey.get(spec.assignedBy)!;
      const createdAt = hoursAgo(spec.daysAgo, spec.hoursOffset ?? 4);

      let latestActivityAt = createdAt;
      let version = 1;

      // Ensure QueueAgent entry exists for assigned agent + queue
      const qaKey = `${org.orgId}:${queueMeta.queueId}:${assignedToId}`;
      let qaEntry = queueAgentMap.get(qaKey);
      if (!qaEntry) {
        qaEntry = {
          id: crypto.randomUUID(),
          agentId: assignedToId,
          queueId: queueMeta.queueId,
          organizationId: org.orgId,
          ticketCount: 0,
          active: true,
        };
        queueAgentMap.set(qaKey, qaEntry);
      }
      // Active ticketCount matches non-CLOSED tickets assigned to this agent in this queue
      if (spec.status !== TicketStatus.CLOSED) {
        qaEntry.ticketCount += 1;
      }

      // Initial assignment transition
      const assignedAt = addHours(createdAt, 0.15);
      latestActivityAt = assignedAt;
      transitionRows.push({
        id: crypto.randomUUID(),
        ticketId,
        action: TicketAction.ASSIGNED,
        toAgentId: assignedToId,
        toQueueId: queueMeta.queueId,
        toGroupId: queueMeta.groupId,
        changedById: assignedById,
        organizationId: org.orgId,
        createdAt: assignedAt,
        updatedAt: assignedAt,
      });

      // Optional priority escalation transition
      if (spec.previousPriority) {
        const prioAt = addHours(createdAt, 0.75);
        latestActivityAt = prioAt;
        version += 1;
        transitionRows.push({
          id: crypto.randomUUID(),
          ticketId,
          action: TicketAction.PRIORITY_CHANGED,
          fromPriority: spec.previousPriority,
          toPriority: spec.priority,
          changedById: assignedById,
          organizationId: org.orgId,
          createdAt: prioAt,
          updatedAt: prioAt,
        });

        activityRows.push({
          id: crypto.randomUUID(),
          createdAt: prioAt,
          actorId: assignedById,
          actorType: ActorType.USER,
          event: 'ticket.priority_changed',
          severity:
            spec.priority === Priority.URGENT
              ? LogSeverity.WARN
              : LogSeverity.INFO,
          entityType: EntryType.TICKET,
          entityId: ticketId,
          changes: {
            priority: { from: spec.previousPriority, to: spec.priority },
          },
          message: `Ticket ${spec.code} priority raised from ${spec.previousPriority} to ${spec.priority}`,
          metadata: { ticketCode: spec.code, source: 'web' },
          ipAddress: '198.51.100.22',
          userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
          organizationId: org.orgId,
        });
      }

      // Status lifecycle transitions following allowedTransitions
      const pushStatusTransition = (
        fromStatus: TicketStatus,
        toStatus: TicketStatus,
        offsetHrs: number,
        actorId: string,
      ) => {
        const ts = addHours(createdAt, offsetHrs);
        if (ts > latestActivityAt) latestActivityAt = ts;
        version += 1;
        transitionRows.push({
          id: crypto.randomUUID(),
          ticketId,
          action: TicketAction.STATUS_CHANGED,
          fromStatus,
          toStatus,
          changedById: actorId,
          organizationId: org.orgId,
          createdAt: ts,
          updatedAt: ts,
        });
      };

      if (spec.status === TicketStatus.IN_PROGRESS) {
        pushStatusTransition(TicketStatus.OPEN, TicketStatus.IN_PROGRESS, 0.5, assignedToId);
      } else if (spec.status === TicketStatus.ON_HOLD) {
        pushStatusTransition(TicketStatus.OPEN, TicketStatus.IN_PROGRESS, 0.5, assignedToId);
        pushStatusTransition(TicketStatus.IN_PROGRESS, TicketStatus.ON_HOLD, 3.0, assignedToId);
      } else if (spec.status === TicketStatus.RESOLVED) {
        pushStatusTransition(TicketStatus.OPEN, TicketStatus.IN_PROGRESS, 0.5, assignedToId);
        pushStatusTransition(TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED, 4.0, assignedToId);
      } else if (spec.status === TicketStatus.CLOSED) {
        pushStatusTransition(TicketStatus.OPEN, TicketStatus.IN_PROGRESS, 0.5, assignedToId);
        pushStatusTransition(TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED, 3.0, assignedToId);
        pushStatusTransition(TicketStatus.RESOLVED, TicketStatus.CLOSED, 8.0, assignedById);
      } else if (spec.status === TicketStatus.REOPENED) {
        pushStatusTransition(TicketStatus.OPEN, TicketStatus.IN_PROGRESS, 0.5, assignedToId);
        pushStatusTransition(TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED, 4.0, assignedToId);
        pushStatusTransition(TicketStatus.RESOLVED, TicketStatus.REOPENED, 36.0, assignedById);
      } else if (spec.status === TicketStatus.ESCALATED) {
        const fromQueueMeta = spec.escalatedFromQueueKey
          ? queueMetaByKey.get(spec.escalatedFromQueueKey)
          : undefined;
        const escalatedAt = addHours(createdAt, 1.25);
        if (escalatedAt > latestActivityAt) latestActivityAt = escalatedAt;
        version += 1;
        transitionRows.push({
          id: crypto.randomUUID(),
          ticketId,
          action: TicketAction.ESCALATED,
          fromStatus: TicketStatus.OPEN,
          toStatus: TicketStatus.ESCALATED,
          fromQueueId: fromQueueMeta?.queueId,
          toQueueId: queueMeta.queueId,
          fromGroupId: fromQueueMeta?.groupId,
          toGroupId: queueMeta.groupId,
          fromAgentId: userIdByKey.get('agent1')!,
          toAgentId: assignedToId,
          escalationReason: spec.escalationReason ?? 'technical-complexity',
          changedById: assignedById,
          organizationId: org.orgId,
          createdAt: escalatedAt,
          updatedAt: escalatedAt,
        });

        activityRows.push({
          id: crypto.randomUUID(),
          createdAt: escalatedAt,
          actorId: assignedById,
          actorType: ActorType.USER,
          event: 'ticket.escalated',
          severity: LogSeverity.WARN,
          entityType: EntryType.TICKET,
          entityId: ticketId,
          changes: {
            status: { from: 'OPEN', to: 'ESCALATED' },
            queue: {
              from: fromQueueMeta?.queueName ?? 'General Triage',
              to: queueMeta.queueName,
            },
          },
          message: `Ticket ${spec.code} escalated to ${queueMeta.queueName} (${spec.escalationReason ?? 'technical-complexity'})`,
          metadata: {
            ticketCode: spec.code,
            reason: spec.escalationReason ?? 'technical-complexity',
          },
          ipAddress: '203.0.113.45',
          userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
          organizationId: org.orgId,
        });
      }

      // Threaded comments
      for (const c of spec.comments) {
        const commentAt = addHours(createdAt, c.offsetHours);
        if (commentAt > latestActivityAt) latestActivityAt = commentAt;
        const authorId = userIdByKey.get(c.author)!;
        commentRows.push({
          id: crypto.randomUUID(),
          ticketId,
          authorId,
          comment: c.comment,
          isInternal: c.isInternal,
          createdAt: commentAt,
          updatedAt: commentAt,
          organizationId: org.orgId,
        });

        if (c.isInternal) {
          transitionRows.push({
            id: crypto.randomUUID(),
            ticketId,
            action: TicketAction.NOTE_ADDED,
            note: c.comment,
            changedById: authorId,
            organizationId: org.orgId,
            createdAt: commentAt,
            updatedAt: commentAt,
          });
        }
      }

      // Ticket creation / status activity log
      activityRows.push({
        id: crypto.randomUUID(),
        createdAt: latestActivityAt,
        actorId: assignedToId,
        actorType: ActorType.USER,
        event:
          spec.status === TicketStatus.OPEN
            ? 'ticket.created'
            : 'ticket.status_updated',
        severity:
          spec.status === TicketStatus.REOPENED
            ? LogSeverity.WARN
            : LogSeverity.INFO,
        entityType: EntryType.TICKET,
        entityId: ticketId,
        changes: {
          status: {
            from: spec.status === TicketStatus.OPEN ? null : 'OPEN',
            to: spec.status,
          },
          assignedTo: userNameByKey.get(spec.assignedTo) ?? spec.assignedTo,
        },
        message:
          spec.status === TicketStatus.OPEN
            ? `Created ticket ${spec.code}: ${spec.subject}`
            : `Updated ticket ${spec.code} status to ${spec.status}`,
        metadata: {
          ticketCode: spec.code,
          queue: queueMeta.queueName,
          source: 'web',
        },
        ipAddress: '203.0.113.10',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        organizationId: org.orgId,
      });

      ticketRows.push({
        id: ticketId,
        code: spec.code,
        subject: spec.subject,
        category: spec.category,
        description: spec.description,
        status: spec.status,
        sentiment: spec.sentiment,
        language: 'en',
        summary: spec.summary,
        confidence: spec.confidence,
        keywords: spec.keywords,
        priority: spec.priority,
        active: true,
        version,
        createdAt,
        updatedAt: latestActivityAt,
        organizationId: org.orgId,
        queueId: queueMeta.queueId,
        customerId,
        assignedTo: assignedToId,
        assignedBy: assignedById,
      });
    }

    // Add realistic auth & system diagnostic activity logs per org
    activityRows.push(
      {
        id: crypto.randomUUID(),
        createdAt: hoursAgo(2, 1),
        actorId: userIdByKey.get('lead')!,
        actorType: ActorType.USER,
        event: 'auth.session_verified',
        severity: LogSeverity.DEBUG,
        entityType: EntryType.AUTH,
        entityId: userIdByKey.get('lead')!,
        changes: { session: { status: 'active' } },
        message: 'Verified active SSO session for Support Lead',
        metadata: { provider: 'credential', source: 'web' },
        ipAddress: '198.51.100.14',
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
        organizationId: org.orgId,
      },
      {
        id: crypto.randomUUID(),
        createdAt: hoursAgo(1, 2),
        actorId: ownerId,
        actorType: ActorType.SYSTEM,
        event: 'webhook.delivery_failed',
        severity: LogSeverity.ERROR,
        entityType: EntryType.ORGANIZATION,
        entityId: org.orgId,
        changes: { retries: { from: 2, to: 3 } },
        message: 'Outbound webhook endpoint timed out after 3 attempts; queued for retry',
        metadata: { errorCode: 'ETIMEDOUT', source: 'worker' },
        ipAddress: '192.0.2.5',
        userAgent: 'ticketflow-webhook-worker/1.0',
        organizationId: org.orgId,
      },
    );
  }

  // Execute batch inserts in FK-safe order
  await prismSeed.role.createMany({ data: roleRows });
  await prismSeed.membership.createMany({ data: membershipRows });
  await prismSeed.queueGroup.createMany({ data: queueGroupRows });
  await prismSeed.queue.createMany({ data: queueRows });
  await prismSeed.queueAgent.createMany({
    data: Array.from(queueAgentMap.values()),
  });
  await prismSeed.customer.createMany({ data: customerRows });
  await prismSeed.ticket.createMany({ data: ticketRows });
  await prismSeed.ticketComment.createMany({ data: commentRows });
  await prismSeed.ticketTransition.createMany({ data: transitionRows });
  await prismSeed.activityLog.createMany({ data: activityRows });

  const elapsedMs = Date.now() - startedAt;
  log.success(
    `Showcase demo seed complete in ${elapsedMs}ms: ` +
      `${userRows.length} users, ${orgSpecs.length} orgs, ${queueGroupRows.length} queue groups, ` +
      `${queueRows.length} queues, ${customerRows.length} customers, ${ticketRows.length} tickets, ` +
      `${commentRows.length} comments, ${transitionRows.length} transitions, ${activityRows.length} activity logs.`,
  );

  console.log('\nDemo accounts (password: ' + DEMO_PASSWORD + '):');
  for (const u of DEMO_USERS) {
    console.log(`  - ${u.email.padEnd(24)} (${u.roleName}) — ${u.name}`);
  }
  console.log('');
}
