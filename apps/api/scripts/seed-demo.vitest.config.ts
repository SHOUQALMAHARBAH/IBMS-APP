import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/**
 * Standalone runner config for `scripts/seed-demo.script.ts`.
 *
 * Deliberately NOT `test/vitest-e2e.config.ts`: that config's `include`
 * (`test/**\/*.e2e-spec.ts`) is scoped to the real e2e suite, and this script
 * must never be picked up by `npm run test:e2e` (it targets the DEV database
 * via `npm run seed:demo`'s `dotenv -e ../../.env`, not `.env.test`, and it is
 * demo-data seeding, not a test). Mirrors vitest-e2e.config.ts's shape
 * (same SWC transform for Nest's decorator metadata, `fileParallelism: false`
 * since there is only one file and it must run start-to-finish, a long
 * timeout since this makes hundreds of real HTTP + Postgres round trips)
 * without touching its `include` glob.
 */
export default defineConfig({
  test: {
    root: './',
    environment: 'node',
    include: ['scripts/seed-demo.script.ts'],
    testTimeout: 30 * 60_000,
    hookTimeout: 30 * 60_000,
    fileParallelism: false,
    /*
     * ⚠️ AND A POOL SIZE WAS TRIED HERE AND REMOVED — MEASURED, 23 December.
     *
     * The seeder is the heaviest thing this repository runs and was killed twice without a
     * message on a host down to 226 MB free of 8 GB. `pool: 'forks'` with one fork looked like
     * the fix — and this vitest's `InlineConfig` has no `poolOptions`, which `tsc` said by name,
     * and `--poolOptions.forks.maxForks=1` on the command line is refused as an unknown option.
     *
     * ⛔ AND IT WOULD HAVE BOUGHT NOTHING ANYWAY: `include` names ONE file and
     * `fileParallelism` is already false, so there was never more than one worker to limit. The
     * real protection is `rebuild-walk.sh` refusing to start when the host has no memory to
     * finish — which is a measurement rather than a hope.
     */
  },
  plugins: [swc.vite()],
});
