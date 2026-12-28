import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

/**
 * A PICKER'S SEARCH ROUTE IS REACHABLE BY EVERY ROLE THAT NEEDS IT — asserted through real HTTP.
 *
 * The owner's rule, and the two cases below are the ones that were SHIPPED WRONG and are what the rule
 * was written from. They are tested by ROLE and not by permission code, because the defect was never
 * visible in a decorator: the code was right for the flow the route was built for and wrong for the
 * screens that came to need it, and only the seeded grid can say which.
 *
 *   1. AN EXECUTIVE COULD NOT FIND AN EMPLOYEE. `GET /employees/search` was gated on
 *      `employee.national-id.reveal`, held by COMPLIANCE_OFFICER alone, while `/employee-performance`
 *      and `/dashboards/insurer-employee-performance` — the two screens that type an `employeeId` —
 *      are gated on codes held by BRANCH_DEPARTMENT_MANAGER and EXECUTIVE_MANAGEMENT.
 *   2. THE DPO COULD NOT FIND A CUSTOMER. `GET /customers/search` was gated on `customer.read`, which
 *      the DATA_PROTECTION_OFFICER does not hold — and `/dsr` is their screen.
 *   4. FOUR OF THE FIVE ROLES THAT MAY REQUEST A DATA SHARE COULD NOT FIND THE VENDOR IT IS
 *      REQUESTED WITH — message 60 §2, and the clearest non-no-op of the nine picker routes.
 *      `/data-sharing-approvals` is gated on `data-sharing.request`, and CLAIMS_OFFICER,
 *      FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER and SALES_RELATIONSHIP_OFFICER all
 *      hold it and NOT `vendor.read` — so the register the field asked them to copy a uuid out of
 *      was closed to them. Admitted set 5 → 9; the result is bounded to the name and the type by
 *      ruling 3, and ⛔ never `riskTier`, the office's own risk assessment of a counterparty.
 *   3. A COMPLIANCE OFFICER COULD NOT FIND THE CLAIM A COMPLAINT DISPUTES — the first case tested
 *      here under the rule as a RATIFIED standing one (**OWNER DECISION 170**, 28 November 2026)
 *      rather than as a defect found after shipping. `/complaints` is gated on `complaint.log`, and
 *      COMPLIANCE_OFFICER and FINANCE_COLLECTIONS_OFFICER hold that code and NEITHER claim read
 *      code, so a `GET /claims/search` built from the claim codes alone would have admitted four of
 *      the six roles that need it. Measured off the seeded grid and pinned by name in
 *      `src/modules/rbac/route-role-reach.spec.ts`; asserted through real HTTP here.
 *
 * ## Why a 200 is not enough on its own, and what else each case asserts
 *
 * A route that admits everybody would satisfy every positive assertion here. So each picker also
 * asserts a role that must STILL be refused, and the refusals are chosen to be meaningful rather than
 * convenient, so a 403 for them is the evidence that the widening is a widening and not a hole.
 *
 * ⚠️ AND THE WITNESS IS NOT ONE ROLE FOR ALL OF THEM ANY MORE. This paragraph said
 * `EXTERNAL_AUDITOR` «is read-only by construction and holds none of the codes any of these routes
 * accept» — true when written, and message 71 item 6 made it false for TWO of them:
 * `POLICY_SEARCH_CODES` and `CLAIM_SEARCH_CODES` gained `workflow-history.read`, which is
 * `/audit-trail`'s own permission and which the auditor holds, under decision 170 ruling 1. Those
 * two routes now take `DATA_PROTECTION_OFFICER`, measured off the seeded grid as holding none of
 * either route's codes; the others keep the auditor. CI is what found this, both tests reading
 * «expected 403 "Forbidden", got 200 "OK"» — the fact had moved and the witness had not.
 *
 * And the FLOOR is asserted per route, because the floor is the condition that stops a search field
 * being a directory listing — a route admitting an empty term returns a page of the register to
 * everybody the widened gate just let in.
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';

let sharedApp: INestApplication<App> | undefined;
async function boot(): Promise<INestApplication<App>> {
  if (!sharedApp) sharedApp = await createTestApp();
  return sharedApp;
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function runId(): string {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`;
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}

async function makeUser(
  label: string,
  ...roles: RoleName[]
): Promise<{ accessToken: string; userId: string }> {
  const app = await boot();
  const email = `${label}-${runId()}@ibms.test`;
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'Picker gate e2e', email, password: PASSWORD })
    .expect(201);
  const login = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const { accessToken, user } = login.body as {
    accessToken: string;
    user: { id: string };
  };

  const enroll = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secretFromOtpAuthUri(enrollBody.otpAuthUri)),
    })
    .expect(200);

  for (const roleName of roles) {
    const role = await ensureRole(roleName);
    const active = await prisma.userRoleAssignment.findFirst({
      where: { userId: user.id, roleId: role.id, revokedAt: null },
    });
    if (!active) {
      await prisma.userRoleAssignment.create({
        data: { userId: user.id, roleId: role.id },
      });
    }
  }
  return { accessToken, userId: user.id };
}

describe('Picker search gates (e2e) — any of the using screens permissions', () => {
  afterAll(async () => {
    await sharedApp?.close();
    sharedApp = undefined;
  });

  it('AN EXECUTIVE CAN NOW FIND AN EMPLOYEE — the defect the rule came from', async () => {
    const app = await boot();
    // EXECUTIVE_MANAGEMENT holds `employee-performance.view` and NOT `employee.national-id.reveal`.
    // Before 2026-10-02 this request was a 403 on the screen built for this role.
    const exec = await makeUser('picker-exec', 'EXECUTIVE_MANAGEMENT');

    /*
     * A ROW COMES BACK — added 2026-10-28, and this test used to assert a 200 alone.
     *
     * Its sibling two tests down asserted the same way and WAS hollow: the DPO's customer
     * search returned 200 with an EMPTY ARRAY for the whole period it was broken, because the
     * OWNER FILTER sits below the gate. Measured here before adding this: the employee search
     * is a plain `contains` with NO owner filter (employees have no owner), office-scoped by
     * `tenantScopeExtension` with RLS behind it — so this test was weak rather than hollow, and
     * nothing was hiding behind it. (CORRECTED 2026-11-11: this said "office-scoped by RLS". The
     * scoping a request actually meets is the extension's; RLS is the backstop underneath and is
     * not what this assertion travels through. The test is unaffected — it asserts a row COMES
     * BACK, which is a presence assertion and the opposite of a refusal.) The
     * assertion is added anyway, because *weak* was indistinguishable from *hollow* until
     * somebody read the body.
     *
     * `contains`, not a tsquery — unlike the customer search one test below, where a sliced
     * term matches nothing. A substring of the name is the right query HERE and the wrong one
     * THERE, which is why each is written against its own repository.
     */
    /*
     * Written with the tenant-scoped client rather than through `POST /employees`, which
     * would need an admin holding `employee.create`, a department and a branch — none of
     * which this test is about. `nationalIdEnc` is NOT NULL and is encrypted at the SERVICE
     * layer rather than by a Prisma extension, so a raw write stores the string given and
     * nothing here ever reads it back — the shape `conflict-of-interest.e2e-spec.ts`
     * documents and uses. The compiler is what said so: my first version omitted it.
     */
    const employee = await prisma.employee.create({
      data: {
        fullName: `Pickeremp ${runId()}`,
        nationalIdEnc: `not-a-real-national-id-${runId()}`,
      },
      select: { id: true },
    });
    const found = await request(app.getHttpServer())
      .get('/employees/search')
      .query({ q: 'Pickeremp' })
      .set(bearer(exec.accessToken))
      .expect(200);
    expect(
      (found.body as { id: string }[]).map((r) => r.id),
      'the Executive searched for an employee that exists and got nothing back — a 200 proves only that the ROUTE admitted them',
    ).toContain(employee.id);

    await request(app.getHttpServer())
      .get('/employees/search')
      .query({ q: 'ah' })
      .set(bearer(exec.accessToken))
      .expect(200);

    // The other screen's role, separately — one 200 does not establish both, and the two screens are
    // gated on different codes.
    const manager = await makeUser('picker-mgr', 'BRANCH_DEPARTMENT_MANAGER');
    await request(app.getHttpServer())
      .get('/employees/search')
      .query({ q: 'ah' })
      .set(bearer(manager.accessToken))
      .expect(200);

    // STILL REFUSED. Without this the test would pass on a route with no gate at all.
    const auditor = await makeUser('picker-auditor-emp', 'EXTERNAL_AUDITOR');
    await request(app.getHttpServer())
      .get('/employees/search')
      .query({ q: 'ah' })
      .set(bearer(auditor.accessToken))
      .expect(403);

    // THE FLOOR SURVIVED THE WIDENING. Two characters for an employee; one is refused.
    await request(app.getHttpServer())
      .get('/employees/search')
      .query({ q: 'a' })
      .set(bearer(exec.accessToken))
      .expect(400);
  });

  it('A COMPLIANCE OFFICER CAN FIND THE CLAIM A COMPLAINT DISPUTES — decision 170', async () => {
    const app = await boot();
    /*
     * COMPLIANCE_OFFICER holds `complaint.log` and NEITHER `claim.read` NOR `claim.all-owners.read`.
     * `/complaints` is their screen for this act, and the field that names the disputed claim asked
     * for a uuid — so this role had no way to fill it and no way to search for what to fill it with.
     *
     * ⚠️ AND THE OWNER FILTER IS WHY A 200 WOULD NOT BE ENOUGH HERE, which is the lesson the DPO
     *   test below records paying for: its sibling asserted a 200 alone and was HOLLOW for the whole
     *   period it was broken, because the owner filter sits BENEATH the gate and returned an empty
     *   array. A Compliance Officer owns no customers, so a claim picker scoped on
     *   `canReadAllClaimOwners` alone would have done exactly that — admitted them and answered
     *   nothing. That is why `ClaimService.searchForPicker` scopes on the claim book predicate OR
     *   the CUSTOMER book one, and why the assertion below is that a ROW COMES BACK.
     */
    const compliance = await makeUser(
      'picker-claim-comp',
      'COMPLIANCE_OFFICER',
    );

    const marker = `Pickerclaim${runId()}`;
    // Written with the tenant-scoped client rather than through the HTTP routes: a claim needs a
    // placed policy, which needs an accepted recommendation on an opportunity, none of which this
    // test is about. The `crm.e2e-spec.ts` fixture establishes this shape.
    const insurer = await prisma.insurer.create({
      data: { legalName: `${marker} Insurance` },
      select: { id: true },
    });
    /*
     * 🔴 THE CUSTOMER IS OWNED BY SOMEBODY ELSE, AND THAT IS THE WHOLE TEST.
     *
     * `Customer.ownerUserId` is NOT NULL, so it has to be somebody — and the compiler asking the
     * question is what makes the answer load-bearing. Setting it to `compliance.userId` would make
     * every assertion below pass through the OWNER branch of the filter, and the test would prove
     * only that a Compliance Officer can find a claim on a customer they own. They own none: that is
     * the measured fact this route exists to survive.
     *
     * So it is owned by a SALES officer, and the Compliance Officer reaching the row is then
     * evidence about the predicate rather than about the fixture.
     */
    const owner = await makeUser(
      'picker-claim-owner',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: `${marker} Trading`,
        ownerUserId: owner.userId,
      },
      select: { id: true },
    });
    const opportunity = await prisma.opportunity.create({
      data: { customerId: customer.id },
      select: { id: true },
    });
    const policy = await prisma.policy.create({
      data: {
        placedByUserId: owner.userId,
        opportunityId: opportunity.id,
        customerId: customer.id,
        insurerId: insurer.id,
        insuranceLine: 'Property All Risks',
        requestedPremium: '1200.000',
        status: 'ACTIVE',
        inceptionDate: new Date('2026-01-01T00:00:00Z'),
      },
      select: { id: true },
    });
    const claim = await prisma.claim.create({
      data: {
        policyId: policy.id,
        customerId: customer.id,
        lossDate: new Date('2026-03-15T00:00:00Z'),
        lossLocation: 'Zarqa warehouse',
        // The field this picker must NEVER return. Written so the key-set assertion below has
        // something real to refuse rather than a null that would pass either way.
        causeOfLoss: 'Fire in the warehouse — CONFIDENTIAL detail',
        estimatedLoss: '45000.000',
        isLargeClaim: true,
        status: 'NOTIFIED',
      },
      select: { id: true },
    });

    let rows: Record<string, unknown>[];
    try {
      const found = await request(app.getHttpServer())
        .get('/claims/search')
        .query({ q: marker })
        .set(bearer(compliance.accessToken))
        .expect(200);
      rows = found.body as Record<string, unknown>[];
    } finally {
      // Removed BY ID, in dependency order. db-test is CUMULATIVE, so a row left behind is a row
      // every later run of every other spec has to be correct in spite of.
      await prisma.claim.delete({ where: { id: claim.id } });
      await prisma.policy.delete({ where: { id: policy.id } });
      await prisma.opportunity.delete({ where: { id: opportunity.id } });
      await prisma.customer.delete({ where: { id: customer.id } });
      await prisma.insurer.delete({ where: { id: insurer.id } });
    }

    expect(
      rows.map((r) => r.id),
      'the Compliance Officer searched for a claim that exists, by its customer name, and got ' +
        'nothing back — a 200 proves only that the ROUTE admitted them, and the owner filter sits ' +
        'beneath the gate',
    ).toContain(claim.id);

    const row = rows.find((r) => r.id === claim.id);
    if (!row)
      throw new Error(
        'the claim this test just created was not found by its own unique marker — the shape ' +
          'assertions below would be vacuous',
      );
    /*
     * AN EXACT KEY SET — decision 170 ruling 3, and the only assertion that catches the real risk.
     *
     * A disclosure leak on this route arrives as an ADDITION, and every `not.toHaveProperty` keeps
     * passing while a new field appears beside it. This is the route where that matters most: a
     * `Claim` carries the cause of loss, the adjuster findings, the settlement figures and a third
     * party encrypted contact details, and on a medical line the loss description IS medical
     * detail — and the reader here holds no claim read code at all.
     */
    expect(Object.keys(row).sort()).toEqual([
      'claimNumber',
      'customerLegalName',
      'id',
      'lossDate',
    ]);
    for (const withheld of [
      'causeOfLoss',
      'lossLocation',
      'estimatedLoss',
      'status',
      'policyId',
      'customerId',
      'isLargeClaim',
    ]) {
      expect(row).not.toHaveProperty(withheld);
    }

    // THE OTHER NEWLY ADMITTED ROLE, separately. One 200 does not establish both, and they arrive
    // through the same code for different reasons — Finance chases the money on a delayed claim.
    const finance = await makeUser(
      'picker-claim-fin',
      'FINANCE_COLLECTIONS_OFFICER',
    );
    await request(app.getHttpServer())
      .get('/claims/search')
      .query({ q: 'abc' })
      .set(bearer(finance.accessToken))
      .expect(200);

    // AND THE ROLE THE CLAIM CODES ALREADY ADMITTED still does, so the widening did not displace it.
    const claimsOfficer = await makeUser('picker-claim-off', 'CLAIMS_OFFICER');
    await request(app.getHttpServer())
      .get('/claims/search')
      .query({ q: 'abc' })
      .set(bearer(claimsOfficer.accessToken))
      .expect(200);

    /*
     * AND THE EXTERNAL AUDITOR IS ADMITTED NOW, which is decision 170 ruling 1 arriving rather
     * than a gate coming loose -- message 71 item 6. `CLAIM_SEARCH_CODES` gained
     * `workflow-history.read`, which is `/audit-trail`'s OWN permission, and the ruling is that a
     * screen's own permission opens the search that screen needs. The auditor stands on that
     * screen and could not fill its claim field.
     *
     * This assertion used to read 403 and was right when it was written. It is INVERTED rather
     * than deleted: the fact is now the other way round and the test should say so.
     */
    const auditor = await makeUser('picker-auditor-claim', 'EXTERNAL_AUDITOR');
    await request(app.getHttpServer())
      .get('/claims/search')
      .query({ q: 'abc' })
      .set(bearer(auditor.accessToken))
      .expect(200);

    /*
     * STILL REFUSED, and the role is chosen by MEASUREMENT rather than convenience. Without a
     * refusal here the test would pass against a route with no gate at all. Measured off the
     * seeded grid: the claim picker still refuses DATA_PROTECTION_OFFICER, OFFICE_ADMINISTRATOR,
     * PLACEMENT_TECHNICAL_OFFICER, POLICY_CHECKING_OFFICER and SYSTEM_SECURITY_ADMINISTRATOR.
     * The DPO is the meaningful one: a privacy officer has no business listing the office's
     * claims, and it holds none of this route's four codes.
     */
    const dpo = await makeUser('picker-dpo-claim', 'DATA_PROTECTION_OFFICER');
    await request(app.getHttpServer())
      .get('/claims/search')
      .query({ q: 'abc' })
      .set(bearer(dpo.accessToken))
      .expect(403);

    // THE FLOOR SURVIVED THE WIDENING. Three characters for a claim; two is refused — and so is a
    // whitespace-only term, which is the trap the DTO decorator ORDER exists to close.
    await request(app.getHttpServer())
      .get('/claims/search')
      .query({ q: 'ab' })
      .set(bearer(compliance.accessToken))
      .expect(400);
    await request(app.getHttpServer())
      .get('/claims/search')
      .query({ q: '   ' })
      .set(bearer(compliance.accessToken))
      .expect(400);
  });

  it('A SALES OFFICER CAN NOW FIND THE VENDOR A DATA SHARE IS REQUESTED WITH — message 60 §2', async () => {
    const app = await boot();
    /*
     * SALES_RELATIONSHIP_OFFICER holds `data-sharing.request` and NOT `vendor.read`, and
     * `/data-sharing-approvals` is a screen they work. This was the LAST typed entity identifier in
     * the product: the field asked for a vendor's uuid, and the only place to get one is the vendor
     * register, which this role cannot open.
     *
     * Measured off the seeded grid and pinned by name in `src/modules/rbac/route-role-reach.spec.ts`:
     * `vendor.read` alone refuses FOUR of the five `data-sharing.request` holders, so the admitted
     * set goes 5 → 9. ⛔ A ROUTE widening and never a grant (decision 170 ruling 2).
     */
    const sales = await makeUser(
      'picker-vendor-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const marker = `PickerVendor${runId()}`;
    const vendor = await prisma.vendor.create({
      data: {
        name: `${marker} Archiving LLC`,
        vendorType: 'printing_archiving',
        // SET ON PURPOSE, so the exact-key-set assertion below has something REAL to refuse rather
        // than a null that would pass either way. This is the office's own risk assessment of a
        // counterparty, and four of the nine roles that reach this route cannot read the register
        // it lives in.
        riskTier: 'high',
        annualReviewDueAt: new Date('2027-01-31T00:00:00.000Z'),
      },
      select: { id: true },
    });

    let rows: Record<string, unknown>[];
    try {
      const found = await request(app.getHttpServer())
        .get('/vendors/search')
        .query({ q: marker })
        .set(bearer(sales.accessToken))
        .expect(200);
      rows = found.body as Record<string, unknown>[];
    } finally {
      // Removed BY ID. db-test is CUMULATIVE, so a row left behind is a row every later run of
      // every other spec has to be correct in spite of.
      await prisma.vendor.delete({ where: { id: vendor.id } });
    }

    expect(
      rows.map((r) => r.id),
      'the Sales officer searched for a vendor that exists, by its own name, and got nothing back ' +
        '— a 200 proves only that the ROUTE admitted them',
    ).toContain(vendor.id);

    const row = rows.find((r) => r.id === vendor.id);
    if (!row)
      throw new Error(
        'the vendor this test just created was not found by its own unique marker — the shape ' +
          'assertions below would be vacuous',
      );
    /*
     * AN EXACT KEY SET — decision 170 ruling 3, and the only assertion that catches the real risk.
     *
     * A disclosure leak on this route arrives as an ADDITION, and every `not.toHaveProperty` keeps
     * passing while a new field appears beside it. Here the field that must not arrive is
     * `riskTier`: the office's own judgement about a counterparty, assigned before any data is
     * shared, read by somebody who holds no vendor read code at all.
     */
    expect(Object.keys(row).sort()).toEqual(['id', 'name', 'vendorType']);
    for (const withheld of [
      'riskTier',
      'annualReviewDueAt',
      'accessRevokedAt',
      'terminationDataReturnConfirmedAt',
      'createdAt',
      'organizationId',
    ]) {
      expect(row).not.toHaveProperty(withheld);
    }

    // THE OTHER THREE NEWLY ADMITTED ROLES, separately. One 200 does not establish four, and they
    // arrive through the same code for different reasons — a claim shared with a loss adjuster, a
    // debt shared with a collections agent, a placement shared with a reinsurer.
    for (const [label, role] of [
      ['picker-vendor-claims', 'CLAIMS_OFFICER'],
      ['picker-vendor-fin', 'FINANCE_COLLECTIONS_OFFICER'],
      ['picker-vendor-plc', 'PLACEMENT_TECHNICAL_OFFICER'],
    ] as const) {
      const actor = await makeUser(label, role);
      await request(app.getHttpServer())
        .get('/vendors/search')
        .query({ q: 'abc' })
        .set(bearer(actor.accessToken))
        .expect(200);
    }

    // AND THE ROLE THE REGISTER'S OWN READ CODE ALREADY ADMITTED still does, so the widening did
    // not displace it. COMPLIANCE_OFFICER is the one role holding BOTH codes.
    const compliance = await makeUser(
      'picker-vendor-comp',
      'COMPLIANCE_OFFICER',
    );
    await request(app.getHttpServer())
      .get('/vendors/search')
      .query({ q: 'abc' })
      .set(bearer(compliance.accessToken))
      .expect(200);

    // STILL REFUSED. Without this the test would pass on a route with no gate at all.
    const auditor = await makeUser('picker-auditor-vendor', 'EXTERNAL_AUDITOR');
    await request(app.getHttpServer())
      .get('/vendors/search')
      .query({ q: 'abc' })
      .set(bearer(auditor.accessToken))
      .expect(403);

    // THE FLOOR. Two characters for a vendor; one is refused — and so is a whitespace-only term,
    // which is the trap the DTO decorator ORDER exists to close.
    await request(app.getHttpServer())
      .get('/vendors/search')
      .query({ q: 'a' })
      .set(bearer(sales.accessToken))
      .expect(400);
    await request(app.getHttpServer())
      .get('/vendors/search')
      .query({ q: '  ' })
      .set(bearer(sales.accessToken))
      .expect(400);

    // ⛔ AND `search` IS NOT PARSED AS A VENDOR ID. With `@Get(':id')` declared first this route
    // would reach `get('search')` and answer 404 on `vendor.read` — refusing the four roles it
    // exists for, with a message about a vendor that does not exist. The 200 above is the proof for
    // a holder of the new code; this is the proof that the ROUTE ORDER, not the gate, is what makes
    // it so.
    await request(app.getHttpServer())
      .get('/vendors/search')
      .query({ q: marker })
      .set(bearer(compliance.accessToken))
      .expect(200);
  });

  it('THE DPO CAN NOW FIND A CUSTOMER — their own screen', async () => {
    const app = await boot();
    // DATA_PROTECTION_OFFICER holds `dsr.log` and NOT `customer.read`. `/dsr` is their screen, and the
    // field built to replace a search-box-plus-select was unusable by them the day after it shipped.
    const dpo = await makeUser('picker-dpo', 'DATA_PROTECTION_OFFICER');

    /*
     * A ROW COMES BACK, AND THIS ASSERTION WAS MISSING UNTIL 2026-10-28.
     *
     * This test asserted a 200 and nothing about the body — so it passed for the whole period the
     * DPO could find NOTHING, while its own title said the opposite. The gate was open (`dsr.log`
     * is in `CUSTOMER_SEARCH_CODES`, which is what this test was written for); the OWNER FILTER
     * one line below it in `customer.service.ts#search` returned zero rows for every word, because
     * the DPO can never own a customer. Register row 2.2 in the owner's own words:
     * «في حقل صاحب البيانات لما أبحث عن عميل موجود بيحكيلي إنه غير متوفر».
     *
     * The customer is owned by somebody ELSE, deliberately — that is the whole property. A
     * customer the DPO owned would come back through the filter rather than past it, and this
     * role cannot own one anyway (`customer.create` is SALES alone).
     */
    const owner = await makeUser(
      'picker-dpo-owner',
      'SALES_RELATIONSHIP_OFFICER',
    );
    /*
     * A WHOLE TOKEN, and my first attempt at this test proved why it matters.
     *
     * The name search is `"searchVector" @@ websearch_to_tsquery(...)`, which matches TOKENS
     * and does NOT prefix-match. I first queried `legalName.slice(0, 12)`, which cut the random
     * suffix in half — so the term tokenised to `… & 1` against a row holding `… & 1792…` and
     * matched NOTHING. The assertion failed with `expected [] to include <id>`, which is
     * exactly what the real defect looks like: I nearly reported the grant as not having
     * worked. So the distinctive part is its own token and the query is that token entire.
     */
    const token = `Dpopicker${runId()}`;
    const legalName = `${token} Subject`;
    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName,
        ownerUserId: owner.userId,
      },
    });
    const found = await request(app.getHttpServer())
      .get('/customers/search')
      .query({ q: token })
      .set(bearer(dpo.accessToken))
      .expect(200);
    expect(
      (found.body as { id: string }[]).map((r) => r.id),
      'the DPO searched for a customer that exists and got nothing back — register row 2.2, which is the OWNER FILTER and not the gate',
    ).toContain(customer.id);

    await request(app.getHttpServer())
      .get('/customers/search')
      .query({ q: 'ahm' })
      .set(bearer(dpo.accessToken))
      .expect(200);

    // The three-character floor is the owner's own condition and is not relaxed by the widening.
    await request(app.getHttpServer())
      .get('/customers/search')
      .query({ q: 'ah' })
      .set(bearer(dpo.accessToken))
      .expect(400);
    // Whitespace trims to empty and fails the floor rather than matching everything.
    await request(app.getHttpServer())
      .get('/customers/search')
      .query({ q: '   ' })
      .set(bearer(dpo.accessToken))
      .expect(400);
  });

  it('the four new pickers admit a role whose screen needs them, and refuse a read-only auditor', async () => {
    const app = await boot();
    // One role per picker, each chosen because it holds a SCREEN's code and not the entity's own read:
    //
    //   insurer — EXECUTIVE_MANAGEMENT via `dashboard.financial.view`
    //   policy  — via `document.read`, which is what `/documents` is gated on
    //   user    — via `dashboard.sales.view`, which is `/sales-performance`
    //   branch  — via `dashboard.executive.view`
    //
    // EXECUTIVE_MANAGEMENT holds all four of those, so one actor exercises every picker and the
    // assertion is about the GATE rather than about one role's grid row.
    const exec = await makeUser('picker-four', 'EXECUTIVE_MANAGEMENT');

    /**
     * THE REFUSAL WITNESS IS PER ROUTE, and the first version of this test got it wrong in the
     * instructive direction: it used EXTERNAL_AUDITOR for all four and went red on the insurer picker
     * with `expected 403, got 200`.
     *
     * That 200 is CORRECT. The auditor holds `insurer.read`, which is in `INSURER_SEARCH_CODES`
     * because each list opens with the entity's own read code — a role that may read a register may
     * obviously search it, and leaving that code out would create the inverse defect. So the test was
     * asserting a refusal the design does not want.
     *
     * Each witness below holds NONE of its route's codes, measured on the seeded grid rather than
     * guessed. Recorded here because the fix was to the test and the measurement is what decided it.
     */
    const witnesses: Record<string, RoleName> = {
      '/insurers/search': 'DATA_PROTECTION_OFFICER',
      // ⚠️ NOT `EXTERNAL_AUDITOR` any more: message 71 item 6 put `workflow-history.read` in
      // `POLICY_SEARCH_CODES` (decision 170 ruling 1), which the auditor holds, so it is admitted
      // here BY DESIGN. Measured replacement — the policy picker still refuses
      // DATA_PROTECTION_OFFICER, OFFICE_ADMINISTRATOR and SYSTEM_SECURITY_ADMINISTRATOR.
      '/policies/search': 'DATA_PROTECTION_OFFICER',
      '/admin/users/search': 'POLICY_CHECKING_OFFICER',
      '/admin/branches/search': 'EXTERNAL_AUDITOR',
    };

    const routes: { path: string; q: string; shortQ?: string }[] = [
      { path: '/insurers/search', q: 'a' },
      { path: '/policies/search', q: 'abc', shortQ: 'ab' },
      { path: '/admin/users/search', q: 'a' },
      { path: '/admin/branches/search', q: 'a' },
    ];

    for (const route of routes) {
      await request(app.getHttpServer())
        .get(route.path)
        .query({ q: route.q })
        .set(bearer(exec.accessToken))
        .expect(200);

      // Asserted PER ROUTE rather than once: four routes with four decorator lists is four chances to
      // spread the wrong constant, and a single 403 somewhere would not catch it.
      const refused = await makeUser(
        `picker-403${route.path.replace(/\W+/g, '-')}`,
        witnesses[route.path],
      );
      await request(app.getHttpServer())
        .get(route.path)
        .query({ q: route.q })
        .set(bearer(refused.accessToken))
        .expect(403);

      // No unfiltered mode anywhere.
      await request(app.getHttpServer())
        .get(route.path)
        .set(bearer(exec.accessToken))
        .expect(400);

      if (route.shortQ) {
        await request(app.getHttpServer())
          .get(route.path)
          .query({ q: route.shortQ })
          .set(bearer(exec.accessToken))
          .expect(400);
      }
    }
  });

  it('the user picker returns a name and an id, and NEVER an email', async () => {
    const app = await boot();
    const exec = await makeUser('picker-user-shape', 'EXECUTIVE_MANAGEMENT');
    // A term that matches the actor themselves, so the result is guaranteed non-empty — an empty array
    // satisfies every `not.toHaveProperty` assertion and would prove nothing.
    const res = await request(app.getHttpServer())
      .get('/admin/users/search')
      .query({ q: 'Picker' })
      .set(bearer(exec.accessToken))
      .expect(200);

    const rows = res.body as { id: string; name: string }[];
    expect(rows.length).toBeGreaterThan(0);
    const row = rows[0];
    if (!row)
      throw new Error('empty result — the assertions below would be vacuous');
    expect(typeof row.id).toBe('string');
    expect(typeof row.name).toBe('string');

    /**
     * AN EXACT KEY SET, not a list of fields I thought to name.
     *
     * The first version of this assertion listed four withheld fields — email, roles, lastLoginAt,
     * mfaEnabled — and a plant that spread the whole repository row into the response left it GREEN,
     * because the row carries `isActive` and `employee` and neither was on my list. A withheld-field
     * list can only refuse what its author anticipated; an exact key set refuses everything else,
     * including the field nobody thought of.
     *
     * Same form as the insurer assertion below, for the same reason and after the same plant.
     */
    expect(Object.keys(row).sort()).toEqual(['id', 'name']);
    // Kept BESIDE the key set rather than replaced by it: these four name what is actually sensitive
    // here, so a future reader widening the set has to delete an assertion that says why.
    expect(row).not.toHaveProperty('email');
    expect(row).not.toHaveProperty('roles');
    expect(row).not.toHaveProperty('lastLoginAt');
    expect(row).not.toHaveProperty('mfaEnabled');
  });

  it('the insurer picker never returns this office RELATIONSHIP contacts', async () => {
    // This is what makes the widened gate safe: ten roles can now find an insurer by name, and the
    // named people who answer THIS office stay inside the two roles that hold
    // `insurer.relationship.manage`. Asserted on the row, because the repository's select is the only
    // thing standing between the two.
    const app = await boot();
    const exec = await makeUser('picker-insurer-shape', 'EXECUTIVE_MANAGEMENT');
    const res = await request(app.getHttpServer())
      .get('/insurers/search')
      .query({ q: 'a' })
      .set(bearer(exec.accessToken))
      .expect(200);

    const rows = res.body as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(0);
    const row = rows[0];
    if (!row)
      throw new Error('empty result — the assertions below would be vacuous');
    expect(Object.keys(row).sort()).toEqual(['id', 'name', 'nameAr']);
    for (const withheld of [
      'rfqContactName',
      'rfqContactEmail',
      'rfqContactPhone',
      'claimsContactName',
      'claimsContactEmail',
      'claimsContactPhone',
    ]) {
      expect(row).not.toHaveProperty(withheld);
    }
  });

  /**
   * A4 — BOTH READERS OF `/audit-trail` CAN ALREADY REACH THE CUSTOMER SEARCH, WHICH IS WHY OWNER
   * DECISION 41 NEEDED NO NEW ROUTE FOR IT.
   *
   * The sibling test above names the DATA_PROTECTION_OFFICER, because that is the role the customer
   * picker's widening was built for. It says nothing about the two roles that stand on `/audit-trail`,
   * and A4 rests entirely on them: `customer.read` is in `CUSTOMER_SEARCH_CODES` and is held by
   * COMPLIANCE_OFFICER and EXTERNAL_AUDITOR alike (measured off the seeded grid), so the chooser that
   * fills `wfEntityId` when the chosen type is `Customer` needed wiring and not a route.
   *
   * Asserted BY ROLE rather than by code, for the same reason the whole file is: the decision was
   * "which of the eighteen entities can both these roles already search", and only the grid answers it.
   * If this ever goes red, the chooser on that screen is dead for the role it went red for — and
   * nothing on the screen would say so, because an unreachable search just returns no matches.
   */
  it('A4 — COMPLIANCE_OFFICER and EXTERNAL_AUDITOR can both reach the customer search', async () => {
    const app = await boot();
    /*
     * A ROW COMES BACK FOR BOTH — added 2026-10-28; this asserted a 200 alone.
     *
     * Its sibling in this file WAS hollow that way: the DPO's search returned 200 with an
     * EMPTY ARRAY for the whole period it was broken, because the OWNER FILTER sits below the
     * gate. Measured before adding this: both these roles hold `customer.all-owners.read`, so
     * neither was hiding a defect — and a 200 could not have told the difference, which is
     * the whole reason the assertion is here.
     *
     * The customer is owned by a THIRD person, which is what the cross-owner read is about.
     * A WHOLE token: the name search is a tsquery and does not prefix-match, so a sliced term
     * matches nothing and looks exactly like the defect.
     */
    const owner = await makeUser(
      'picker-a4-owner',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const token = `Pickera4${runId()}`;
    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `${token} Subject`,
        ownerUserId: owner.userId,
      },
      select: { id: true },
    });
    for (const role of ['COMPLIANCE_OFFICER', 'EXTERNAL_AUDITOR'] as const) {
      const actor = await makeUser(`picker-cust-${role.toLowerCase()}`, role);
      const found = await request(app.getHttpServer())
        .get('/customers/search')
        .query({ q: token })
        .set(bearer(actor.accessToken))
        .expect(200);
      expect(
        (found.body as { id: string }[]).map((r) => r.id),
        `${role} searched for a customer that exists, owned by somebody else, and got nothing back`,
      ).toContain(customer.id);
      await request(app.getHttpServer())
        .get('/customers/search')
        .query({ q: 'ahm' })
        .set(bearer(actor.accessToken))
        .expect(200);
      // The floor is not relaxed for either of them.
      await request(app.getHttpServer())
        .get('/customers/search')
        .query({ q: 'ah' })
        .set(bearer(actor.accessToken))
        .expect(400);
    }
  });

  /**
   * THE DOCUMENT PICKER, AND ITS ABSENCE FOR THE EXTERNAL AUDITOR IS HALF THE ASSERTION.
   *
   * Owner decision 41 gates `GET /documents/search` on `document.read` ALONE, which is a DELIBERATE
   * departure from the rule this whole file exists to enforce: the screen that types a `documentId` is
   * `/audit-trail`, whose document-history section is gated on `document-history.read`, so the rule as
   * written would add that code here.
   *
   * `picker-route-reachability.mjs` will NOT flag it, and I asserted the opposite before measuring:
   * run today that script prints SIX picker sections and no DOCUMENT one, reporting `0 stuck`,
   * because its SCREEN side (`picker-route-permissions.py`) carries no `documentId` field for
   * `/audit-trail` — so the pair that would be reported does not exist. **THIS TEST IS THEREFORE
   * WHAT DEFENDS THE NARROWNESS. There is no measurement standing behind it.**
   *
   * It is overruled because the remedy is worse than the fault. Measured on the seeded grid,
   * `document-history.read` is held by COMPLIANCE_OFFICER and EXTERNAL_AUDITOR; adding it would hand a
   * READ-ONLY AUDITOR a name search over every document in the office — every KYC pack, every incident
   * report, every disposal batch's evidence — when what that role is entitled to is the history of a
   * document it already has the id of. A chooser is a directory; an id lookup is not.
   *
   * So BOTH halves are asserted, and the second is what makes the absence a decision rather than a
   * capability regression: the auditor is refused the chooser AND still reaches document history by id.
   * Without that second half this test would be indistinguishable from having broken the auditor's own
   * screen.
   */
  it('the document picker admits COMPLIANCE_OFFICER and refuses the EXTERNAL_AUDITOR, who keeps document history by id', async () => {
    const app = await boot();

    // COMPLIANCE_OFFICER holds `document.read` AND `document-history.read`, so this is the role the
    // chooser exists for — the one reader of `/audit-trail` who can use it.
    const compliance = await makeUser('picker-doc-co', 'COMPLIANCE_OFFICER');
    await request(app.getHttpServer())
      .get('/documents/search')
      .query({ q: 'pol' })
      .set(bearer(compliance.accessToken))
      .expect(200);

    const auditor = await makeUser('picker-doc-auditor', 'EXTERNAL_AUDITOR');

    // THE ABSENCE, ASSERTED. A 403 here is the decision, not a defect to be widened away.
    await request(app.getHttpServer())
      .get('/documents/search')
      .query({ q: 'pol' })
      .set(bearer(auditor.accessToken))
      .expect(403);

    // AND THE OTHER HALF — the capability the auditor keeps. 404 rather than 403 on an id that does
    // not exist is exactly the discriminator: it proves the permission gate ADMITTED this role and the
    // route then failed to find the record, so nothing was taken away by the refusal above. A fixture
    // document is not needed for that, and would only weaken what the status code already says.
    const unknownDocumentId = '00000000-0000-4000-8000-000000000000';
    await request(app.getHttpServer())
      .get(`/audit-trail/documents/${unknownDocumentId}/history`)
      .set(bearer(auditor.accessToken))
      .expect(404);

    // THE FLOOR. Three characters for a document, the largest of the seven registers, and whitespace
    // trims to empty rather than matching everything.
    await request(app.getHttpServer())
      .get('/documents/search')
      .query({ q: 'po' })
      .set(bearer(compliance.accessToken))
      .expect(400);
    await request(app.getHttpServer())
      .get('/documents/search')
      .query({ q: '   ' })
      .set(bearer(compliance.accessToken))
      .expect(400);
  });

  it('the document picker returns a name and what tells two files apart, and nothing else', async () => {
    // `storageRef` is an internal object-storage key and the uploader is a person; neither belongs in a
    // dropdown. `fileName` DOES cross, and that is consistent with `documentAuditSnapshot` deliberately
    // withholding it: that snapshot's reason is that a filename can name an insured person or describe a
    // medical event, so it must not be copied into the append-only audit table — while this view goes
    // only to a holder of `document.read`, which is the permission that already returns every filename
    // through `GET /documents`.
    const app = await boot();
    const compliance = await makeUser('picker-doc-shape', 'COMPLIANCE_OFFICER');

    /**
     * THE FIXTURE CREATES WHAT IT NEEDS — it does not hunt for it.
     *
     * The first version searched for `'pol'` on the assumption that a cumulative db-test holds a
     * "policy.pdf", and the non-vacuity guard below caught it: nothing matched, so every shape
     * assertion would have been skipped while the test reported green. That is the recorded
     * `makeCommissionFreePolicy` lesson — a fixture that FINDS is a fixture whose result depends on
     * what earlier specs happened to leave behind, and a from-nothing database holds none of it.
     *
     * The name is run-unique, so the term cannot match anything but this row and the assertion is
     * about the SHAPE rather than about a count. `policyId` and `customerId` are both left null —
     * nullable by design, and attaching the document to either would add FK teardown for nothing.
     */
    const marker = `zzpickerdoc${runId()}`;
    const doc = await prisma.document.create({
      data: {
        category: 'CORRESPONDENCE',
        classification: 'INTERNAL',
        fileName: `${marker}.pdf`,
        storageRef: `s3://ibms/picker-gate-e2e/${marker}.pdf`,
        uploadedByUserId: compliance.userId,
      },
    });

    let rows: Record<string, unknown>[];
    try {
      const res = await request(app.getHttpServer())
        .get('/documents/search')
        .query({ q: marker })
        .set(bearer(compliance.accessToken))
        .expect(200);
      rows = res.body as Record<string, unknown>[];
    } finally {
      await prisma.document.delete({ where: { id: doc.id } });
    }

    const row = rows[0];
    if (!row)
      throw new Error(
        'the document this test just created was not found by its own unique name — the matcher stopped matching, and the shape assertions below would be vacuous',
      );
    // An EXACT key set, because a disclosure leak arrives as an ADDITION and every `not.toHaveProperty`
    // keeps passing while a new field appears beside it.
    expect(Object.keys(row).sort()).toEqual([
      'category',
      'fileName',
      'id',
      'versionNumber',
    ]);
    for (const withheld of [
      'storageRef',
      'uploadedByUserId',
      'classification',
      'customerId',
      'policyId',
    ]) {
      expect(row).not.toHaveProperty(withheld);
    }
  });
});
