// packages/db/src/index.ts
import 'dotenv/config';
import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/client.js';
import { log } from '@org/utils';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) log.error('DATABASE_URL is undefined');

const adapter = new PrismaPg({ connectionString });

export const prisma = new PrismaClient({
  adapter,
  log: [
    {
      emit: 'event',
      level: 'query',
    },
    {
      emit: 'event',
      level: 'error',
    },
  ],
});

prisma.$on('error', (e) => {
  log.error(e.message);
  log.error(e.target);
});

type InteractiveTxClient = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0];

interface TenantTxContext {
  organizationId: string;
  tx: InteractiveTxClient;
}

const tenantTxStorage = new AsyncLocalStorage<TenantTxContext>();

const MAX_TENANT_CACHE_SIZE = 500;

function toModelDelegateKey(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

function createTenantClient(organizationId: string) {
  if (!organizationId) throw new Error('organizationId tenant undefined');

  const extended = prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const activeTx = tenantTxStorage.getStore();
          if (activeTx && activeTx.organizationId === organizationId && model) {
            const delegate = (
              activeTx.tx as unknown as Record<
                string,
                Record<string, (a: unknown) => Promise<unknown>>
              >
            )[toModelDelegateKey(model)];
            if (delegate && typeof delegate[operation] === 'function') {
              return delegate[operation](args);
            }
          }

          const [, result] = await prisma.$transaction([
            prisma.$executeRaw`SELECT set_config('app.current_organization', ${organizationId}, true);`,
            query(args),
          ]);
          return result;
        },
      },
    },
  });

  // Override $transaction so interactive transactions execute set_config on the
  // SAME transaction connection and propagate the tx via AsyncLocalStorage.
  const tenantTransaction: typeof prisma.$transaction = ((
    arg: unknown,
    options?: unknown,
  ) => {
    if (typeof arg === 'function') {
      return prisma.$transaction(async (rawTx) => {
        await rawTx.$executeRaw`SELECT set_config('app.current_organization', ${organizationId}, true);`;
        return tenantTxStorage.run({ organizationId, tx: rawTx }, () =>
          (arg as (tx: InteractiveTxClient) => Promise<unknown>)(rawTx),
        );
      }, options as Parameters<typeof prisma.$transaction>[1]);
    }
    if (Array.isArray(arg)) {
      return prisma
        .$transaction(
          [
            prisma.$executeRaw`SELECT set_config('app.current_organization', ${organizationId}, true);`,
            ...arg,
          ],
          options as Parameters<typeof prisma.$transaction>[1],
        )
        .then((results) => results.slice(1));
    }
    return (prisma.$transaction as (...a: unknown[]) => unknown)(arg, options);
  }) as typeof prisma.$transaction;

  return new Proxy(extended, {
    get(target, prop, receiver) {
      if (prop === '$transaction') {
        return tenantTransaction;
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

export type TenantClient = ReturnType<typeof createTenantClient>;
const clientCache = new Map<string, TenantClient>();

export const getTenantClient = (organizationId: string): TenantClient => {
  const existing = clientCache.get(organizationId);
  if (existing) {
    // Refresh LRU order
    clientCache.delete(organizationId);
    clientCache.set(organizationId, existing);
    return existing;
  }

  if (clientCache.size >= MAX_TENANT_CACHE_SIZE) {
    const oldestKey = clientCache.keys().next().value;
    if (oldestKey !== undefined) {
      clientCache.delete(oldestKey);
    }
  }

  const client = createTenantClient(organizationId);
  clientCache.set(organizationId, client);
  return client;
};
export { PrismaClient, PrismaPg };
