import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['apps/**/*.test.ts'], testTimeout: 20_000, hookTimeout: 40_000 } });
