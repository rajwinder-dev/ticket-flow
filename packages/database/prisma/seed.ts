import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(currentDir, '../../../.env') });
dotenv.config();

async function main() {
  const seedEntry = pathToFileURL(
    path.resolve(currentDir, '../../seed/src/lib/seed.ts'),
  ).href;
  const { runSeed } = (await import(seedEntry)) as {
    runSeed: (argv?: string[]) => Promise<void>;
  };
  await runSeed(process.argv.slice(2));
}

main().catch((error) => {
  console.error('❌ Prisma seed failed:', error);
  process.exit(1);
});
