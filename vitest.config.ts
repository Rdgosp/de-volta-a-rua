import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __APP_VERSION__: '"test"', __BUILD_ID__: '"test"', __CHANNEL__: '"stable"' },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
