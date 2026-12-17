import { faker } from '@faker-js/faker';
import { log } from '@org/utils';
import { prisma } from '@org/database';
import { hashCredentialPassword } from '../password.js';

const SEED_PASSWORD = 'Demo@1234';
export async function seedUsers({ count = 50 }: { count: number }) {
  const current = await prisma.user.count();
  count = count - current;

  if(count <= 0) {
    log.info('No users to seed');
    return await prisma.user.findMany(); 
  }
  log.info(`Seeding ${count} users...`);
  const remaining = Math.max(count - 1, 0);
  const emails = new Set<string>();
  const fakeUsers: { email: string; name: string }[] = [
    {
      email: 'owner@ticketflow.dev',
      name: 'Elena Vance',
    },
  ];

  while (fakeUsers.length < remaining) {
    const email = faker.internet.email().toLowerCase();
    if (emails.has(email)) continue;
    emails.add(email);
    fakeUsers.push({
      email,
      name: faker.internet.userName(),
    });
  }

  const sharedHashedPassword = await hashCredentialPassword(SEED_PASSWORD);

  await prisma.user.createMany({
    data: fakeUsers.map((u, idx) => ({
      email: u.email,
      name: u.name,
      phoneNo: `+1415${String(1000000 + idx).slice(-7)}`,
      location: faker.location.streetAddress(),
      avatar: faker.image.avatar(),
      emailVerified: true,
      isOnboarded: true,
    })),
    skipDuplicates: true,
  });

  const createdUsers = await prisma.user.findMany({
    where: { email: { in: fakeUsers.map((u) => u.email) } },
  });

  await prisma.account.createMany({
    data: createdUsers.map((u) => ({
      id: crypto.randomUUID(),
      userId: u.id,
      providerId: 'credential',
      accountId: u.id,
      password: sharedHashedPassword,
    })),
    skipDuplicates: true,
  });

  log.success(
    `Created ${createdUsers.length} users (shared password: ${SEED_PASSWORD})`,
  );
  return createdUsers;
}
