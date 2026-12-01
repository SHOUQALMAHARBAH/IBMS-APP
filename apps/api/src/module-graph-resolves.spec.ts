import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';
import { CustomerController } from './modules/customer/customer.controller';
import { OpportunityController } from './modules/opportunity/opportunity.controller';
import { RecordFileService } from './modules/customer/record-file.service';

/**
 * THE WHOLE Nest DI GRAPH RESOLVES — AND NOTHING IN THIS REPOSITORY ASSERTED THAT BEFORE.
 *
 * ## What happened, which is the only reason this file exists
 *
 * Owner message 65 §5 added `RecordFileService`, which takes `PermissionsService` to resolve the
 * reader's codes. `CustomerModule` provides the service and imports `AuthModule` — and `AuthModule`
 * exports `UserRepository` and NOT `PermissionsService`. Every gate on the authoring machine was
 * green: **`tsc` passes** (a provider list is a runtime fact), **4229 unit tests pass** (the
 * service's own spec constructs it by hand with four stubs), **every `check:*` gate passes**, and
 * the api e2e cannot run on that host at all.
 *
 * CI step 29 then failed with «Nest can't resolve dependencies of the RecordFileService
 * (RecordFileRepository, CustomerRepository, UserRepository, ?)» — and because the failure is at
 * `AppModule` construction, it took roughly SIXTY e2e FILES down with it, each reporting
 * `Cannot read properties of undefined (reading 'close')` from its own `afterAll`. **A sweep that
 * names a teardown and not the cause**, twenty minutes into the slowest job in the build.
 *
 * ## Why it is `.compile()` and NOT `.init()`
 *
 * `compile()` resolves every provider and injects every constructor argument — which is the entire
 * class of defect above — without running a single `onModuleInit`. `init()` would additionally
 * connect `PrismaService` to Postgres and start the schedulers, which makes this a slow
 * integration test that cannot run where the database is absent. The point is to put the DI check
 * in the UNIT suite, where it runs in seconds, on every laptop, and in CI step 8 — **twenty
 * minutes before step 29 would say the same thing less clearly.**
 *
 * ⚠️ `PrismaService` is overridden with a bare object for the same reason: a real one is
 *   constructed even by `compile()`, and its constructor reads `DATABASE_URL`.
 *
 * ## ⛔ What this does NOT prove
 *
 * That a route is gated, that a query is tenant-scoped, or that a service does the right thing. It
 * proves one property: **every provider the application declares can actually be built.** That is
 * a narrow claim and it was unasserted, which is how a two-line module edit stopped the api from
 * starting at all.
 */
describe('the application module graph', () => {
  it('🔴 resolves every provider — the check CI step 29 was doing by accident', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      /*
       * A bare stand-in. Nothing here calls a query — `compile()` only constructs — so the
       * object needs no methods; what it must not do is open a connection or read an env var.
       */
      .overrideProvider(PrismaService)
      .useValue({ $connect: () => undefined, $disconnect: () => undefined })
      .compile();

    expect(moduleRef).toBeDefined();
    await moduleRef.close();
  }, 60_000);

  it('⚠️ and the two record-file routes can be constructed, named individually', async () => {
    /*
     * Non-vacuity for the test above, and the specific regression. If `AppModule` ever stops
     * importing one of these, the first test still passes and says nothing about the screens owner
     * decisions 182/183 are about. Resolved BY TOKEN, so a service that is declared but
     * unreachable from the graph fails here rather than looking present.
     */
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $connect: () => undefined, $disconnect: () => undefined })
      .compile();

    expect(
      moduleRef.get<CustomerController>(CustomerController, { strict: false }),
    ).toBeDefined();
    expect(
      moduleRef.get<OpportunityController>(OpportunityController, {
        strict: false,
      }),
    ).toBeDefined();
    /*
     * ⛔ ONE instance, reached from both modules. `CustomerModule` exports it and
     * `OpportunityModule` imports that module rather than re-providing the service — a second
     * provider would compile and would give the opportunity file its own `PermissionsService`,
     * whose 60-second cache would miss the `invalidateCache()` an administrator's write triggers.
     */
    expect(
      moduleRef.get<RecordFileService>(RecordFileService, { strict: false }),
    ).toBeDefined();

    await moduleRef.close();
  }, 60_000);
});
