import './env.js';
import { PrismaClient, PrismaPg } from '@org/database';

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    'Missing DIRECT_URL or DATABASE_URL environment variable for seeding. Ensure root .env is configured.',
  );
}

const adapter = new PrismaPg({
  connectionString,
  max: 10,
});

export const prismSeed: PrismaClient = new PrismaClient({
  adapter,
  log: [
    {
      emit: 'event',
      level: 'error',
    },
  ],
});
