import { betterAuth, BetterAuthOptions } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { emailQueuePush } from '@org/queues';

export { hashPassword } from 'better-auth/crypto';
import { prisma } from '@org/database';

const trustedOrigins = Array.from(
  new Set(
    [
      process.env.FRONTEND_URL,
      process.env.BETTER_AUTH_URL,
      ...(process.env.ALLOWED_ORIGINS?.split(',').map((o) => o.trim()) ?? []),
    ].filter((origin): origin is string => Boolean(origin)),
  ),
);

const options = {
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  plugins: process.env.NODE_ENV === 'test' ? [testUtils()] : [],
  trustedOrigins: trustedOrigins.length > 0 ? trustedOrigins : undefined,
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
  },
  user: {
    additionalFields: {
      avatar: {
        type: 'string',
      },
      active: {
        type: 'boolean',
        defaultValue: true,
        input: false,
      },
    },
  },
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, token }) => {
      const baseFrontendUrl =
        process.env.FRONTEND_URL || process.env.BETTER_AUTH_URL || '';
      const frontendURL = `${baseFrontendUrl.replace(/\/$/, '')}/reset-password/${token}`;
      await emailQueuePush({
        to: user.email,
        subject: 'Reset your password',
        template: 'forgetPassword',
        jobType: 'email',
        isSystemEmail: true,
        data: {
          userName: user.name!,
          resetLink: frontendURL,
        },
      });
    },
    resetPasswordTokenExpiresIn: 3600,
  },
} satisfies BetterAuthOptions;
export const auth = betterAuth(options);

export type Session = typeof auth.$Infer.Session;
export type User = (typeof auth.$Infer.Session)['user'];
