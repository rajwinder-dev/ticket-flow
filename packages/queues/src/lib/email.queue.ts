import { Queue } from 'bullmq';
import { EmailQueueInput } from '@org/zod';

const parsedPort = Number(process.env.REDIS_PORT);
const redisPort =
  Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort < 65536
    ? parsedPort
    : 6379;

export const emailQueue = new Queue('email-queue', {
  connection: {
    host: process.env.REDIS_HOST || 'localhost',
    port: redisPort,
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    connectTimeout: 5000,
    tls: process.env.REDIS_TLS ? {} : undefined,
    retryStrategy: (times) => Math.min(times * 200, 2000),
    reconnectOnError: () => true,
    keepAlive: 10000,
  },
});

emailQueue.on('error', (error) => {
  console.error(`[email-queue] Redis/BullMQ error: ${error.message}`);
});

export async function emailQueuePush(data: EmailQueueInput) {
  try {
    const job = await emailQueue.add(data.jobType, data, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
    });
    return job.id;
  } catch (error) {
    console.error(`Failed to push job to BullMQ: ${error}`);
    throw error;
  }
}
