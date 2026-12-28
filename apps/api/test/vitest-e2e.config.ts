import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// `root` resolves against the CWD the script is run from (apps/api, whether
// invoked directly or via turbo), not against this config file's own
// directory — so this stays './', matching apps/api/vitest.config.ts.
export default defineConfig({
  test: {
    root: './',
    environment: 'node',
    include: ['test/**/*.e2e-spec.ts'],
    // Owner decision 240: every file is also a test that nothing typed stands in the audit trail.
    setupFiles: ['./test/utils/trail-verdict.setup.ts'],
    // Raised from 30s (2026-09-09). This is a MITIGATION for the cumulative
    // shared test DB (IMPROVEMENTS.md §1.1), NOT a fix for it: every spec
    // shares one db-test with no per-file isolation and no teardown, so each
    // file's `makeUser` rows outlive it and every later file pays for them.
    // At 64 spec files db-test holds ~36,000 users, and the two heaviest
    // tests (rbac's access-recertification cycle, up-sell's nightly sweep)
    // cross 30s on a loaded host while still being CORRECT — verified by
    // re-running them with a longer timeout and watching them pass, not by
    // assuming. A gate that goes red for elapsed time rather than for a
    // defect trains people to ignore it (definition-of-done.md: a flaky gate
    // is no evidence), so the timeout now reflects what the suite actually
    // costs in its current shape.
    //
    // The real fix is §1.1's per-file DB isolation (template DB + CREATE
    // DATABASE ... TEMPLATE, or a per-file schema). Do that, and this can go
    // back to 30s — a test that then takes 3 minutes really is a defect.
    testTimeout: 180_000,
    // Every e2e spec file shares one real Postgres test DB (db-test) — no
    // schema/tenant isolation between files. Vitest's default is to run
    // spec files in parallel worker processes, which was silently safe
    // only because no two files previously touched shared, order-sensitive
    // state at the same time. Backlog Part C #3-4's customer.e2e-spec.ts
    // (~14 signups across 8 tests) was heavy/large enough to expose two
    // real races when run alongside the others: extra COMPLIANCE_OFFICER
    // users shifted AccessRecertificationService's "first eligible
    // reviewer" pick (rbac.e2e-spec.ts — a known ordering-not-round-robin
    // gap, see README § Known gaps, A.2) out from under a concurrently
    // running assertion, and the added CPU load from parallel bcrypt/TOTP
    // work pushed a real-time-based MFA code past its 30-second window in
    // auth.e2e-spec.ts. Confirmed: `--no-file-parallelism` makes all 8
    // files/53 tests pass reliably; the default (parallel) run is flaky at
    // this file count. Slower, but a flaky e2e gate provides no real
    // evidence (ibms-brain/meta/lex/definition-of-done.md) — reliability
    // wins over the ~50s saved.
    //
    // Even serialized, `rbac.e2e-spec.ts`'s access-recertification tests
    // stayed slow-then-timeout by the time the shared test DB had
    // accumulated ~14 files' worth of `makeUser` rows: `startCycle` did 2
    // sequential writes per active subject, and `listItemsForReviewer` did
    // one role-lookup per item. Both are now batched into a single query
    // each (AuditService.recordMany, AccessRecertificationRepository.
    // createManyItems, UserRepository.getRoleNamesByIds), so the endpoints
    // are O(1) round-trips regardless of user count.
    fileParallelism: false,
  },
  plugins: [swc.vite()],
});
