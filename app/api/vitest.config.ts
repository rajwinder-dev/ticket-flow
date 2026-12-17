import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@org/auth': path.resolve(currentDir, '../../packages/auth/src/index.ts'),
      '@org/constants': path.resolve(
        currentDir,
        '../../packages/constants/src/index.ts',
      ),
      '@org/database': path.resolve(
        currentDir,
        '../../packages/database/src/index.ts',
      ),
      '@org/email-providers': path.resolve(
        currentDir,
        '../../packages/email-providers/src/index.ts',
      ),
      '@org/queues': path.resolve(
        currentDir,
        '../../packages/queues/src/index.ts',
      ),
      '@org/utils': path.resolve(
        currentDir,
        '../../packages/utils/src/index.ts',
      ),
      '@org/zod': path.resolve(currentDir, '../../packages/zod/src/index.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    setupFiles: './src/test/setup.ts',
    exclude: ['node_modules', 'dist'],
  },
});
