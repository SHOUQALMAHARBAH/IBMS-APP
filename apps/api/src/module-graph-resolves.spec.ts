import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';
import { KeyRegistryService } from './modules/security/key-registry.service';
import { CustomerController } from './modules/customer/customer.controller';
import { OpportunityController } from './modules/opportunity/opportunity.controller';
import { RecordFileService } from './modules/customer/record-file.service';
import { LeadService } from './modules/lead/lead.service';
import { OfficeSettingsController } from './modules/office-settings/office-settings.controller';
import { OfficeSettingsService } from './modules/office-settings/office-settings.service';
import { NeedsAssessmentController } from './modules/needs-assessment/needs-assessment.controller';
import { RfqController } from './modules/rfq/rfq.controller';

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
 * ⚠️ TWO PROVIDERS ARE OVERRIDDEN, AND BOTH FOR ONE REASON: THEY READ THE ENVIRONMENT IN A
 *   CONSTRUCTOR, which `compile()` runs. `PrismaService` reads `DATABASE_URL`; `KeyRegistryService`
 *   THROWS without `PII_ENCRYPTION_KEYS`.
 *
 * 🔴 AND THE SECOND ONE IS HERE BECAUSE CI CAUGHT THIS FILE BEING THE DEFECT IT WAS WRITTEN
 *   ABOUT. The first version overrode only Prisma and passed on the authoring machine — because
 *   `AppModule` imports `ConfigModule.forRoot`, which loads `.env`, and a developer HAS one
 *   (`CLAUDE.md` says to copy it). CI's unit step has none, so step 8 failed with
 *   «PII_ENCRYPTION_KEYS and PII_ENCRYPTION_ACTIVE_KEY_ID must be set»: **a guard against
 *   laptop-only green that was itself laptop-only green.**
 *
 * ⚠️ So those two constructors are NOT exercised here, which is stated rather than implied.
 *   Everything else in the graph is. ⛔ And no key or connection string is written into this file:
 *   a spec that carried test key material would be a worse answer than an override.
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
      /* Reads `PII_ENCRYPTION_KEYS` in its constructor and THROWS without it. */
      .overrideProvider(KeyRegistryService)
      .useValue({})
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
      .overrideProvider(KeyRegistryService)
      .useValue({})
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
  it('⚠️ and message 66’s own new pieces resolve, named individually', async () => {
    /*
     * THE SAME NON-VACUITY, FOR THIS MESSAGE'S WORK. Every one of these is a module edit of
     * exactly the shape that stopped the api starting last time:
     *
     *   * `LeadService` grew TWO new constructor arguments (`UserRepository` for «الموظف
     *     المسؤول» by name, `OrganizationRepository` for the «راكد» threshold), and `LeadModule`
     *     had neither. ⛔ Importing `AuthModule` for the first would have left the second
     *     unresolvable — a Nest import is not transitive, and it is not transitive per-provider
     *     either.
     *   * `OfficeSettingsModule` is a brand-new module in `AppModule`'s imports; a module that
     *     is written and not registered is a route that 404s with every test green.
     *   * `TransferService` is reached from THREE modules and must be ONE instance.
     *
     * Resolved BY TOKEN, so a provider that is declared but unreachable from the graph fails
     * here rather than looking present.
     */
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $connect: () => undefined, $disconnect: () => undefined })
      .overrideProvider(KeyRegistryService)
      .useValue({})
      .compile();

    expect(moduleRef.get<LeadService>(LeadService, { strict: false })).toBeDefined();
    expect(
      moduleRef.get<OfficeSettingsService>(OfficeSettingsService, { strict: false }),
    ).toBeDefined();
    expect(
      moduleRef.get<OfficeSettingsController>(OfficeSettingsController, { strict: false }),
    ).toBeDefined();

    /*
     * ⚠️ AND §6's TWO RECORD-FILE CONTROLLERS. Neither module needed an edit — both already
     * import `CustomerModule`, which EXPORTS `RecordFileService` — and that is exactly the kind
     * of claim that is true until it is not: `NeedsAssessmentModule` imports it for
     * `CustomerRepository` and `RfqModule` for its own reasons, so a future tidy-up that dropped
     * the import for being «unused» would break a route and nothing else would say so.
     *
     * ⛔ ONE instance, reached from three modules: a second provider would compile and would give
     * each file its own `PermissionsService`, whose 60-second cache would miss the
     * `invalidateCache()` an administrator's write triggers — message 65 §1's recorded reason.
     */
    expect(
      moduleRef.get<NeedsAssessmentController>(NeedsAssessmentController, { strict: false }),
    ).toBeDefined();
    expect(moduleRef.get<RfqController>(RfqController, { strict: false })).toBeDefined();

    await moduleRef.close();
  }, 60_000);
});
