import {defineConfig} from 'vitest/config';

export default defineConfig({
  // Local tests must not load the developer's real API configuration.
  envDir: false,
  esbuild: {jsx: 'automatic'},
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
      VITE_YANDEX_MAPS_API_KEY: '',
    },
  },
});
