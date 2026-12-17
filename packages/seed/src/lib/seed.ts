import './env.js';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { prisma } from '@org/database';
import { log } from '@org/utils';
import {
  type BulkSeedProfile,
  type SeedProfile,
  VALID_SEED_PROFILES,
  generateSeedConfig,
  isSeedProfile,
} from './config.js';
import { prismSeed } from './prismaSeedClient.js';
import { seedActivityLog } from './seed/activityLog.seed.js';
import { seedAgents } from './seed/agent.seed.js';
import { seedCustomers } from './seed/customers.seed.js';
import { seedDemoData } from './seed/demo.seed.js';
import { seedEmailProviders } from './seed/emailProvider.seed.js';
import { seedInvites } from './seed/invite.seed.js';
import { seedMembers } from './seed/membership.seed.js';
import { seedOrganizations } from './seed/organization.seed.js';
import { seedQueueGroups } from './seed/queue.seed.js';
import { seedTickets } from './seed/ticket.seed.js';
import { seedTicketComments } from './seed/ticketComments.seed.js';
import { seedTicketTransitions } from './seed/ticketTransitions.seed.js';
import { seedUsers } from './seed/users.seed.js';

export class seedData {
  static async seedDemo() {
    await this.clearData();
    await seedDemoData();
  }

  static async updateFakeData(profile: BulkSeedProfile = 'medium') {
    const config = generateSeedConfig(profile);
    log.info(`Running bulk seed profile "${profile}"...`);
    await this.clearData();
    const users = await seedUsers({ count: config.USER_COUNT });
    await seedOrganizations({
      owners: users.splice(0, config.OWNER_COUNT),
    });
    await seedMembers({
      users: users.splice(config.OWNER_COUNT + 1, config.USER_COUNT),
      membershipCount: config.MEMBERS_COUNT,
    });
    await seedQueueGroups(config.GROUP_COUNT, config.QUEUES_COUNT);
    await seedAgents();
    await seedCustomers(config.CUSTOMER_COUNT);
    await seedTickets({ ticketCount: config.TICKET_COUNT });
    await seedTicketComments({ countPerTicket: config.COMMENT_COUNT });
    await seedTicketTransitions();
    await seedInvites();
    await seedEmailProviders();
    await seedActivityLog();
    log.success(`Bulk profile "${profile}" seeded successfully`);
  }

  static async createOnlyAdmin() {
    await this.seedDemo();
  }

  static async clearData() {
    log.info('Clearing existing database tables...');
    const targetTables = [
      'Notification',
      'NotificationPreference',
      'EmailMessage',
      'Attachment',
      'TicketComment',
      'TicketTransition',
      'ActivityLog',
      'Ticket',
      'QueueAgent',
      'Queue',
      'QueueGroup',
      'Customer',
      'CustomerIdentity',
      'EmailProvider',
      'Token',
      'Membership',
      'Role',
      'Organization',
      'account',
      'session',
      'verification',
      'user',
    ];

    const existingRows = await prismSeed.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public';
    `;
    const existingSet = new Set(existingRows.map((r) => r.tablename));

    const requiredCoreTables = [
      'user',
      'account',
      'Organization',
      'Role',
      'Membership',
      'QueueGroup',
      'Queue',
      'QueueAgent',
      'CustomerIdentity',
      'Customer',
      'Ticket',
      'TicketComment',
      'TicketTransition',
      'ActivityLog',
    ];
    const missingCoreTables = requiredCoreTables.filter(
      (t) => !existingSet.has(t),
    );
    if (missingCoreTables.length > 0) {
      throw new Error(
        `Database schema is not migrated yet (missing tables: ${missingCoreTables.join(', ')}). Run "pnpm exec nx run @org/database:deploy" and "pnpm exec nx run @org/database:setup-role" first.`,
      );
    }

    const tablesToTruncate = targetTables.filter((t) => existingSet.has(t));
    if (tablesToTruncate.length > 0) {
      const quotedList = tablesToTruncate.map((t) => `"${t}"`).join(', ');
      await prismSeed.$executeRawUnsafe(
        `TRUNCATE TABLE ${quotedList} RESTART IDENTITY CASCADE;`,
      );
    }
    log.success('Database cleared');
  }
}

export function parseProfileArg(args: string[]): SeedProfile {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--profile=')) {
      const value = arg.slice('--profile='.length).trim();
      if (!isSeedProfile(value)) {
        throw new Error(
          `Unknown seed profile "${value}". Valid profiles: ${VALID_SEED_PROFILES.join(', ')}`,
        );
      }
      return value;
    }
    if (arg === '--profile' && i + 1 < args.length) {
      const value = args[i + 1].trim();
      if (!isSeedProfile(value)) {
        throw new Error(
          `Unknown seed profile "${value}". Valid profiles: ${VALID_SEED_PROFILES.join(', ')}`,
        );
      }
      return value;
    }
  }
  return 'demo';
}

export async function disconnectSeedClients() {
  await Promise.allSettled([prismSeed.$disconnect(), prisma.$disconnect()]);
}

export async function runSeed(args: string[] = process.argv.slice(2)) {
  try {
    if (args.includes('--clear')) {
      await seedData.clearData();
      return;
    }
    if (args.includes('--admin')) {
      await seedData.createOnlyAdmin();
      return;
    }

    const profile = parseProfileArg(args);
    if (profile === 'demo') {
      await seedData.seedDemo();
    } else {
      await seedData.updateFakeData(profile);
    }
  } finally {
    await disconnectSeedClients();
  }
}

function isExecutedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(fs.realpathSync(entry)).href;
  } catch {
    return false;
  }
}

if (isExecutedDirectly()) {
  runSeed(process.argv.slice(2)).catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  });
}
