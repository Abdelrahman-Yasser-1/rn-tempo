import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    // The API accepts changes only from the address in `PORTAL_ORIGIN`, port included.
    host: 'localhost',
    port: 5173,
    strictPort: true,
    // One address for the website and the API, as in production: the cookie needs no exception.
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
  // The Content-Security-Policy allows files from our own address, and no `data:`.
  // One file of about 160 kB (gzip) is fine for a tool that a small team opens every day.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'test/**/*.test.{ts,tsx}'],
    // The tests use the portal with the real API behind it.
    globalSetup: '../api/test/global-setup.ts',
    setupFiles: './test/setup.ts',
    environment: 'jsdom',
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
