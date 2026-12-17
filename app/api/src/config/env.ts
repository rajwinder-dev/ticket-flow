import dotenv from 'dotenv';
import { log } from '@org/utils';
import { z } from 'zod';
dotenv.config();

const envSchema = z.object({
  ENCRYPTION_KEY: z
    .string()
    .regex(
      /^[0-9a-fA-F]{64}$/,
      'ENCRYPTION_KEY must be a 64-character hex string (32 bytes)',
    ),
  BETTER_AUTH_URL: z.string().url('BETTER_AUTH_URL must be a valid URL'),
  FRONTEND_URL: z.string().url().optional(),
  ALLOWED_ORIGINS: z.string().optional(),
  BETTER_AUTH_SECRET: z
    .string()
    .min(16, 'BETTER_AUTH_SECRET must be at least 16 characters'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REFRESH_SECRET: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  NODE_ENV: z.string().optional(),
  BACKEND_PORT: z.string().optional(),
  PORT: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);
if (!parsedEnv.success && process.env.NODE_ENV !== 'test') {
  const details = parsedEnv.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  log.error(`Invalid environment configuration: ${details}`);
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`Invalid environment configuration: ${details}`);
  }
}

const allowedOrigins = Array.from(
  new Set(
    [
      process.env.FRONTEND_URL,
      process.env.BETTER_AUTH_URL,
      ...(process.env.ALLOWED_ORIGINS?.split(',').map((o) => o.trim()) ?? []),
    ].filter((origin): origin is string => Boolean(origin)),
  ),
);

export const env = {
  encryptionKey: process.env.ENCRYPTION_KEY,
  betterAuthUrl: process.env.BETTER_AUTH_URL,
  frontendUrl: process.env.FRONTEND_URL || process.env.BETTER_AUTH_URL,
  allowedOrigins,
  betterAuthSecret: process.env.BETTER_AUTH_SECRET,
  refreshSecret: process.env.REFRESH_SECRET,
  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  nodeEnv: process.env.NODE_ENV,
  port: process.env.BACKEND_PORT || process.env.PORT || 3000,
};
