import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@org/constants': path.resolve(__dirname, '../../packages/constants/src'),
      '@org/zod': path.resolve(__dirname, '../../packages/zod/src'),
      '@org/core': path.resolve(__dirname, '../../packages/core/src'),
      '@org/web-utils': path.resolve(__dirname, '../../packages/web-utils/src'),
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
