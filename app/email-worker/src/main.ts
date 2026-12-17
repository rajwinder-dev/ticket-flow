import 'dotenv/config';
import { Worker, QueueEvents, type ConnectionOptions } from 'bullmq';
import { EmailQueueInput } from '@org/zod';
import { log } from '@org/utils';
import { EmailQueueService } from './email/email-queue.service.js';
import { selectTemplate } from './template.map.js';
import { providerData } from './email/email-queue.types.js';
import { getTenantClient, prisma } from '@org/database';

const EMAIL_QUEUE_NAME = 'email-queue';

function createRedisConnectionOptions(): ConnectionOptions {
  return {
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT) || 6379,
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
    tls: process.env.REDIS_TLS ? {} : undefined,
    retryStrategy: (times: number) => Math.min(times * 200, 2000),
    reconnectOnError: () => true,
    keepAlive: 10000,
    enableReadyCheck: true,
  };
}

// Worker (uses its own dedicated Redis connection)
const worker = new Worker(
  EMAIL_QUEUE_NAME,
  async (job) => {
    log.info(`Processing email job: ${job.id}`);
    const { isSystemEmail, to, subject, organizationId, data, template } =
      job.data as EmailQueueInput;

    const jsx = selectTemplate(template, data);

    let sendResult: { messageId?: string | null } | undefined;
    if (isSystemEmail) {
      sendResult = await EmailQueueService.sendSystemEmail({
        to,
        subject,
        jsx,
      });
    } else {
      if (!organizationId) throw new Error('organizationId undefined');
      const tenantDb = getTenantClient(organizationId);
      const providers = (await tenantDb.emailProvider.findMany({
        where: { organizationId, active: true },
        orderBy: { priority: 'asc' },
        select: {
          providerType: true,
          credentials: true,
          fromEmail: true,
        },
      })) as providerData[];
      if (!providers.length) throw new Error('No active email providers found');

      sendResult = await EmailQueueService.sendEmail({
        to,
        subject,
        jsx,
        providers,
      });
    }

    return {
      success: true,
      email: to,
      messageId: sendResult?.messageId ?? null,
    };
  },
  {
    connection: createRedisConnectionOptions(),

    limiter: {
      max: 100,
      duration: 1000,
    },

    concurrency: 5,
  },
);

// Worker lifecycle logs
worker.on('ready', () => {
  log.success('email service is ready');
});

worker.on('active', (job) => {
  log.success(`Job ${job.id} is active`);
});

worker.on('completed', (job) => {
  log.success(`Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  log.error(`Job ${job?.id} failed`);
  log.error(err.message);
});

worker.on('stalled', (jobId) => {
  console.warn(`Job ${jobId} stalled`);
});

worker.on('error', (err) => {
  log.error(`Worker error: ${err.message}`);
});

worker.on('closing', () => {
  log.info('Worker is closing');
});

worker.on('closed', () => {
  log.info('Worker closed');
});

// QueueEvents (uses its own separate Redis connection)
const queueEvents = new QueueEvents(EMAIL_QUEUE_NAME, {
  connection: createRedisConnectionOptions(),
});

queueEvents.on('waiting', ({ jobId }) => {
  log.info(`Job ${jobId} waiting in queue`);
});

queueEvents.on('completed', ({ jobId }) => {
  log.info(`Queue event: Job ${jobId} completed`);
});

queueEvents.on('failed', ({ jobId, failedReason }) => {
  log.info(`Queue event: Job ${jobId} failed`);
  log.info(failedReason);
});

queueEvents.on('error', (err) => {
  log.error(`QueueEvents error: ${err.message}`);
});

// Graceful shutdown
let isShuttingDown = false;
async function shutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  log.info(`Received ${signal}. Shutting down email worker...`);

  try {
    await worker.close();
    await queueEvents.close();
    await prisma.$disconnect();
    process.exit(0);
  } catch (err) {
    log.error(
      `Error during shutdown: ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
