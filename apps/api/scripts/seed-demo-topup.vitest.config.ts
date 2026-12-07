import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/**
 * Standalone runner config for `scripts/seed-demo-topup.script.ts` — message 69.
 *
 * A twin of `seed-demo.vitest.config.ts`, and deliberately a SEPARATE file rather than a shared
 * one parameterised by an env var: the `include` glob is the only thing that differs, and it is
 * the one line that decides which script runs against the owner's dev database. A config that
 * picks its target at runtime is a config that can pick the wrong one.
 *
 * ⛔ Not `test/vitest-e2e.config.ts`, for the reason that file's sibling states: this targets the
 * DEV database via `dotenv -e ../../.env` and is demo-data seeding, not a test, so
 * `npm run test:e2e` must never pick it up. The `include` below names one file.
 */
export default defineConfig({
  test: {
    root: './',
    include: ['scripts/seed-demo-topup.script.ts'],
    environment: 'node',
    // Hundreds of real HTTP + Postgres round trips — the same budget the seed itself takes.
    testTimeout: 30 * 60_000,
    hookTimeout: 30 * 60_000,
    fileParallelism: false,
  },
  plugins: [swc.vite()],
});
