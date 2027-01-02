import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import { createProviderUser, bearerHeader } from './utils/provider-user';
import { rawPrisma } from './tenant-prisma';

/**
 * MODULE 0-ب ITEM (b) — THE PROVIDER ADMINISTERS ITSELF, AND NO OFFICE.
 *
 * Item (j) left the provider organization holding one code, so it could not add a second operator
 * or change a role — the same shape `office-administrator.e2e-spec.ts` calls a defect in its own
 * failure message. Item (b) gives it `user.manage` and the four role verbs.
 *
 * ## WHAT THIS FILE IS ACTUALLY FOR
 *
 * The permissive half — "the provider can administer itself" — is cheap and would pass on a
 * system with no tenancy at all. The half worth proving is the REFUSAL: that holding `role.update`
 * and `user.manage` gives the provider no reach into an office.
 *
 * And that refusal is not written anywhere. It is a property of `tenantScopeExtension` plus RLS:
 * `Role`, `RolePermission`, `User` and `UserRoleAssignment` all carry `organizationId`, so every
 * query the provider makes is filtered before it reaches the database. Nothing in a service says
 * "a provider may not touch an office's role" — which is exactly why it has to be proven by ASKING
 * for one, by id, over real HTTP, and being told it does not exist.
 *
 * A 404 and not a 403, deliberately and consistently with the rest of this product: a 403 would
 * confirm that the id names something real in another organization.
 *
 * ## 🔴 WHICH OF THOSE TWO LAYERS THIS FILE ACTUALLY PROVES — measured 2026-11-11, and it is one
 *
 * The paragraph above says "`tenantScopeExtension` plus RLS", and this file can only see the
 * first of them. **PLANTED: `OrganizationEmailIntegration`'s `tenant_isolation` policy was
 * replaced with `USING (true) WITH CHECK (true)`, so Postgres refused nothing at all, and all 10
 * tests still passed.** A second plant — DROPPING the policy outright — also left 10/10, for the
 * opposite reason: with RLS enabled and no policy a non-owner sees ZERO rows, so that plant makes
 * the refusal MORE absolute and cannot fail a refusal test by construction.
 *
 * The cause is structural, not a weakness in the assertions. The extension puts `organizationId`
 * into the query before it leaves the application, so the database is never asked a question it
 * could refuse. **An HTTP-level assertion proves layer 1 and is blind to layer 2 by design** —
 * which is fine, because layer 1 is what a clerk's request actually travels through, and layer 2
 * is the backstop for the case where layer 1 is wrong or bypassed.
 *
 * So: this file proves the EXTENSION. RLS is proven where it can be — on a connection the
 * application layer is not in front of — in `tenant-isolation.e2e-spec.ts` and
 * `legal-value.e2e-spec.ts`, both through `asAppRole` on `APP_DATABASE_URL`. Do not "strengthen"
 * the tests below by routing them through a raw client: `rawPrisma` here is the OWNER, which on
 * db-test is a superuser with BYPASSRLS, and the refusal would then be asserted against a
 * connection that cannot refuse. `npm run check:rls-proof-shape` holds this file to that split.
 */

let app: INestApplication<App>;
let operator: { accessToken: string; userId: string; organizationId: string };
/** A role belonging to the DEFAULT BROKERAGE OFFICE — the thing the provider must not reach. */
let officeRoleId: string;
let officeUserId: string;
const createdRoleIds: string[] = [];

beforeAll(async () => {
  app = await createTestApp();
  operator = await createProviderUser(app, 'provider-selfadmin');

  const office = await rawPrisma.organization.findFirstOrThrow({
    where: { type: 'BROKERAGE_OFFICE' },
  });
  /*
   * A SEEDED, ACTIVE role, in a TOTAL order — and all three parts are a fix, not decoration.
   *
   * This read was `findFirstOrThrow({ where: { organizationId } })`: no `status` filter, no
   * `isSystem` filter and NO `orderBy`, so which role it returned was decided by the query plan.
   * `cannot RETIRE a brokerage office's role` then asserts `status === 'ACTIVE'` after the refused
   * request — so the moment the plan handed it a role that was already INACTIVE, the test failed
   * with `expected 'INACTIVE' to be 'ACTIVE'` without the route having written anything.
   *
   * MEASURED 2026-10-28: db-test held 14 ACTIVE roles and **15 INACTIVE** ones, every INACTIVE one a
   * leaked `E2E_PLATFORM_GRANT_*` fixture, plus one leaked ACTIVE `E2E_SCOPED_*`. So the failing
   * state was not hypothetical — it was the majority of the table. Proven pre-existing by running
   * this file at HEAD with everything else stashed: it fails identically there.
   *
   * `isSystem` is what keeps it pointing at a real seeded role rather than whatever a sibling spec
   * left behind — the same filter `generate-role-permissions-fixture.mjs` already carries for the
   * same reason — and the ordering is total so two runs cannot disagree about which role this is.
   *
   * THE LEAK ITSELF IS NOT FIXED HERE. Sixteen roles are owed a teardown by whichever spec creates
   * them, and finding which is its own measurement; this makes the test immune to it rather than
   * pretending the table is clean.
   */
  const role = await rawPrisma.role.findFirstOrThrow({
    where: { organizationId: office.id, isSystem: true, status: 'ACTIVE' },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  officeRoleId = role.id;
  // Same three reasons, one axis fewer: a `User` has no `isSystem`, and `isActive` is the field the
  // sibling assertions below read back.
  const user = await rawPrisma.user.findFirstOrThrow({
    where: { organizationId: office.id, isActive: true },
    orderBy: [{ email: 'asc' }, { id: 'asc' }],
  });
  officeUserId = user.id;
}, 300_000);

afterAll(async () => {
  // db-test is cumulative: a role this file created and left behind would be counted by every
  // later spec that asserts something about the SET of roles — which is how four guards broke in
  // the last module.
  if (createdRoleIds.length > 0) {
    await rawPrisma.rolePermission.deleteMany({
      where: { roleId: { in: createdRoleIds } },
    });
    await rawPrisma.role.deleteMany({ where: { id: { in: createdRoleIds } } });
  }
  await app?.close();
}, 300_000);

describe('the provider administers its OWN organization', () => {
  it('lists its own roles, and the list is its own only', async () => {
    const body = (
      await request(app.getHttpServer())
        .get('/rbac/roles')
        .set(...bearerHeader(operator.accessToken))
        .expect(200)
    ).body as { id: string; name: string }[];

    // It sees PLATFORM_OPERATOR...
    expect(body.some((r) => r.name === 'PLATFORM_OPERATOR')).toBe(true);
    // ...and NOT the office's role, which it holds `role.read` for in its own organization only.
    expect(
      body.some((r) => r.id === officeRoleId),
      "the provider can see a brokerage office's role",
    ).toBe(false);
  }, 300_000);

  it('CREATES a role inside itself — the capability item (j) left it without', async () => {
    const name = `Provider Desk ${Date.now()}`;
    const created = (
      await request(app.getHttpServer())
        .post('/rbac/roles')
        .set(...bearerHeader(operator.accessToken))
        // `permissionCodes` is REQUIRED by `CreateRoleDto` — an empty array is the "a role that
        // grants nothing yet" case, and omitting the field is a 400. Read off the refusal rather
        // than guessed.
        .send({
          name,
          nameEn: name,
          nameAr: `مكتب ${name}`,
          permissionCodes: [],
        })
        .expect(201)
    ).body as { id: string };
    createdRoleIds.push(created.id);

    // Written into the PROVIDER organization and nowhere else — asserted on the stored row rather
    // than on the response, because the response would say the same thing either way.
    const stored = await rawPrisma.role.findUniqueOrThrow({
      where: { id: created.id },
      select: { organizationId: true },
    });
    expect(stored.organizationId).toBe(operator.organizationId);
  }, 300_000);
});

describe('and reaches NO office, though it holds the codes that would', () => {
  it("cannot read a brokerage office's role BY ID — 404, not 403", async () => {
    /*
     * The central assertion of item (b). The provider holds `role.read`; what stops it here is
     * tenancy, not permission. A 403 would confirm the id names a real role in another
     * organization, which is the disclosure this product's 404-not-403 convention exists to avoid.
     */
    await request(app.getHttpServer())
      .get(`/rbac/roles/${officeRoleId}`)
      .set(...bearerHeader(operator.accessToken))
      .expect(404);
  }, 300_000);

  it("cannot RETIRE a brokerage office's role, holding role.deactivate", async () => {
    await request(app.getHttpServer())
      .patch(`/rbac/roles/${officeRoleId}/status`)
      .set(...bearerHeader(operator.accessToken))
      .send({ status: 'INACTIVE' })
      .expect(404);

    // And the office's role is untouched — a 404 that had nevertheless written would be the worst
    // of both, so the state is read back rather than inferred from the status code.
    const after = await rawPrisma.role.findUniqueOrThrow({
      where: { id: officeRoleId },
      select: { status: true },
    });
    expect(after.status).toBe('ACTIVE');
  }, 300_000);

  it("cannot see a brokerage office's users, holding user.manage", async () => {
    const body =
      // `{ users, total }` — the shape `UserAdminService.list` actually returns. Neither an array
      // nor `{ items }`, both of which I guessed first; the TypeError that produced is the reason
      // this comment names the real one.
      (
        await request(app.getHttpServer())
          .get('/admin/users')
          .set(...bearerHeader(operator.accessToken))
          .expect(200)
      ).body as { users: { id: string }[]; total: number };

    const rows = body.users;
    expect(
      rows.some((u) => u.id === officeUserId),
      "the provider can see a brokerage office's user",
    ).toBe(false);
    // Non-vacuity: an empty list would satisfy the absence while proving nothing. The provider has
    // at least this operator.
    expect(rows.some((u) => u.id === operator.userId)).toBe(true);
  }, 300_000);
});

/* =============================================================================================
 * THE AUTHORISED MAILBOX WIDENING (batch 5, decision 25).
 *
 * ## WHY IT WAS AUTHORISED, MEASURED
 *
 * The invitation that is the only door into a brand-new organization leaves from the PROVIDER's own
 * connected mailbox, because the invited organization has none and cannot connect one until
 * somebody is inside it. And the provider held NEITHER email code — `PROVIDER_CODES` was eleven and
 * both email codes are office-role grants — so it could not connect a mailbox at all. The channel
 * was real in tests, where an integration row can be seeded, and unreachable in life.
 *
 * ## THE ACCEPTANCE CRITERION IS THE SETS, NOT "THE PROVIDER CAN SEE THE SCREEN"
 *
 * Asserted BY NAME and EXACTLY, in both directions, because a widening is specified by the set it
 * produces. Two existing codes reach one more role; the catalogue total is unchanged.
 *
 * ## WHY `isSystem` IS THE FILTER, AND IT IS NOT A CONVENIENCE
 *
 * These are the SEEDED sets. An office — or the provider — defining its own role at
 * `/settings/roles` and granting it a code is the Role screen working as designed, and such a role
 * is DATA on one database rather than an outcome of the seed. Measured while writing this: dev
 * carries a hand-created `GO_GLOBAL` role in the provider organization, `isSystem = false`, ACTIVE,
 * **0 holders and 74 codes**, which already held both email codes before this change — so an
 * unfiltered read of dev answers 6 and 4 while db-test answers 5 and 3. Filtering on `isSystem`
 * asks the question the decision is about. The custom role is reported, not absorbed.
 * ============================================================================================= */

const SEEDED_EMAIL_READ_ROLES = [
  'BRANCH_DEPARTMENT_MANAGER',
  'EXECUTIVE_MANAGEMENT',
  'OFFICE_ADMINISTRATOR',
  'PLATFORM_OPERATOR',
  'SYSTEM_SECURITY_ADMINISTRATOR',
];

const SEEDED_EMAIL_MANAGE_ROLES = [
  'OFFICE_ADMINISTRATOR',
  'PLATFORM_OPERATOR',
  'SYSTEM_SECURITY_ADMINISTRATOR',
];

async function seededRolesHolding(code: string): Promise<string[]> {
  const grants = await rawPrisma.rolePermission.findMany({
    where: { permission: { code }, role: { isSystem: true } },
    select: { role: { select: { name: true } } },
  });
  return [...new Set(grants.map((g) => g.role.name))].sort();
}

describe('the authorised mailbox widening — the sets, by name', () => {
  it('email.integration.read reaches exactly FIVE seeded roles', async () => {
    const roles = await seededRolesHolding('email.integration.read');
    // Printed so the evidence is the set rather than a green tick.
    console.log(
      `email.integration.read  -> ${roles.length} seeded role(s): ${roles.join(', ')}`,
    );
    expect(roles).toEqual(SEEDED_EMAIL_READ_ROLES);
  });

  it('email.integration.manage reaches exactly THREE seeded roles', async () => {
    const roles = await seededRolesHolding('email.integration.manage');
    console.log(
      `email.integration.manage -> ${roles.length} seeded role(s): ${roles.join(', ')}`,
    );
    expect(roles).toEqual(SEEDED_EMAIL_MANAGE_ROLES);
  });

  it('THE WIDENING mints nothing — and the catalogue total moves only when a batch deliberately mints', async () => {
    /*
     * THE CLAIM THIS TEST IS ACTUALLY ABOUT IS UNCHANGED: the authorised mailbox widening granted
     * two EXISTING codes to one more role and added nothing to the catalogue. That is still asserted
     * — by the two role-set assertions above, which name both codes and every holder.
     *
     * WHAT MOVED IS THE TOTAL, AND IT MOVED BY DECISION. Batch 5 group 7b minted exactly one code,
     * `retention.extend`, granted to the template default the owner measured (COMPLIANCE_OFFICER
     * and DATA_PROTECTION_OFFICER — the pair that already holds both retention-period codes). The
     * catalogue went 227 -> 228 for the first time in eleven commits, and 7c minted one more
     * (`retention.archive.retrieve`), so it reads 229. The SIXTH place a new permission touches,
     * which is now recorded in `CLAUDE.md` — it was found by CI rather than by the five
     * regenerations, because none of those asks which specs assert the TOTAL.
     *
     * SO THE PIN IS RE-POINTED RATHER THAN RELAXED. It still fails on an unexplained move, which is
     * the whole reason it exists; what it no longer does is fail on a recorded one. A floor
     * (`toBeGreaterThanOrEqual`) would have been the easy edit and the wrong one: it would stop
     * catching the thing the brief said to stop on.
     *
     * MODULE 0-ب, DECISION 36 — the catalogue went from 229 to 230. ONE code minted,
     * `conflict-of-interest.register.read`, and it reaches BRANCH_DEPARTMENT_MANAGER alone: the
     * owner's words were "the OFFICE MANAGER as the shipped TEMPLATE DEFAULT", and MEASURED against
     * the seeded grid there is no role of that name, so the manager role in this product is what
     * ships and the office may grant it elsewhere (decision 80 — the template is not a lock).
     *
     * THE OFFICE-ADMINISTRATOR COUNTS BELOW DID NOT MOVE, because the code does not reach that role
     * — the same situation the two entries above describe, and checked rather than assumed.
     *
     * AND NO CODE WAS MINTED FOR DECLARING a conflict. The discloser is the SUBJECT, which is the
     * reasoning that leaves `AccessRecertificationItem`'s maker permission empty; a code an office
     * could withhold would leave the person who HAS the conflict unable to say so. So decision 36
     * moves this total by exactly one and not by two.
     *
     * AND CI IS HOW THIS WAS FOUND, not a local run: the catalogue total is pinned in an api E2E,
     * and I had run one e2e FILE plus the full unit suite. `CLAUDE.md`'s five regenerations for a
     * new permission are all done — the office-administrator counts did not move, because this code
     * goes to Compliance and the DPO — but "which specs assert the catalogue TOTAL" is a different
     * question from "which specs assert the office administrator's count", and it is the one that
     * mattered.
     */
    const total = await rawPrisma.permission.count();
    console.log(`permission catalogue total: ${total}`);
    /*
     * 230 -> 232, MODULE 1's legal-values table (OWNER DECISION 123): `legal-value.read` and
     * `legal-value.declare`. The test's own name is the rule — *the catalogue total moves only
     * when a batch deliberately mints* — and this batch deliberately minted two.
     *
     * 🔴 AND CI FOUND IT AGAIN, FOR THE SECOND TIME, IN EXACTLY THE WAY THE PARAGRAPH ABOVE
     * DESCRIBES. That paragraph was written by somebody who had just run "one e2e FILE plus the
     * full unit suite" and been caught by this pin. I ran `legal-value.e2e-spec.ts` plus the full
     * unit suites and was caught by the same pin. **A warning written in the voice of the person
     * who just made the mistake did not stop the next person making it**, which is an argument for
     * the gate and not for the comment: `npm run test:e2e` takes ~22 minutes and that is the price
     * of knowing. The question "which specs assert the catalogue TOTAL" is answerable in one line
     * and is now in `CLAUDE.md`'s action column:
     *
     *     git grep -ln 'PERMISSION\|Permission' -- apps/api/test | xargs git grep -ln 'toBe(2[0-9][0-9])'
     *
     * 🔴 AND 234 -> 237 ON 2026-11-30, BY THREE OWNER RULINGS MINTING ONE CODE EACH — AND CI FOUND
     * IT A THIRD TIME, IN THE SAME WAY BOTH PARAGRAPHS ABOVE DESCRIBE.
     *
     * The three, each a deliberate mint with its ruling beside it:
     *
     *   `commission-rate.read`               167/7 — «الالتزام يرى النسب ولا يغيّرها» was
     *                                        unexpressible while ONE code gated the POST and both
     *                                        GETs of `/commission/agreements`. ⛔ Granted to NO
     *                                        role, by the standing rule.
     *   `retention-schedule.read`            167/9 — the manager's ready-made role reads the
     *                                        schedule. ⚠️ The ONE code this batch grants, and the
     *                                        owner's explicit single exception: «لهذه الحالة
     *                                        وحدها، ولا يُقاس عليه».
     *   `provider.organization.deactivate`   168 + 180 ruling 7 — «تعطيل» / «إعادة تفعيل» for an
     *                                        office or an insurance company, held by the
     *                                        PLATFORM-OPERATOR role and by no office role.
     *
     * ⚠️ AND THE THIRD ONE MOVES THE PROVIDER'S OWN COUNT TOO, which the two paragraphs above both
     * note is a DIFFERENT question — 13 -> 14, pinned in `office-administrator.e2e-spec.ts` and in
     * `route-role-reach.spec.ts`, whose own sentence had predicted that a fourteenth code «is a
     * capability decision and must fail here until somebody records it».
     *
     * ⚠️ AND 237 -> 238 ON 2026-12-02 — ONE code, owner decisions 185/187's
     * `customer.owner.transfer` («نقل العميل لموظف آخر»). ⛔ It does NOT move the provider's own
     * count: it is an OFFICE code and reaches BRANCH_DEPARTMENT_MANAGER in the demo seed alone,
     * so `route-role-reach`'s provider pin stays at 14 — which is the distinction the paragraph
     * above draws, checked rather than assumed.
     *
     * ⚠️ AND 238 -> 239 THE SAME DAY, IN THE SECOND BATCH — owner decision 135's
     * `provider.legal-value.declare` («صلاحية منصّة خاصة بالإضافة، مخفية عن مصفوفة المكاتب»).
     * ⟶ AND THIS ONE **DOES** MOVE THE PROVIDER'S OWN COUNT, 14 -> 15, which is exactly the
     * distinction the paragraph above draws arriving in the opposite direction one commit later:
     * it is a PLATFORM code whose effect leaves the granting office entirely — the row it writes
     * carries `organizationId IS NULL` and every office reads it — so `route-role-reach`'s pin
     * moved with it and its own sentence had predicted that («a FIFTEENTH must fail here too»).
     *
     * ⛔ So the two codes of 2026-12-02 are a matched pair for this pin's purpose: one OFFICE code
     * that moves this figure alone, and one PLATFORM code that moves this figure AND the
     * provider's. A single total could not have told them apart, which is why there are two.
     *
     * ⚠️ AND 239 -> 240 ON 2026-12-03 — ONE code, owner decision 189 ruling 4's
     * `consent-text.publish` («نصّ الموافقة يكتبه كل مكتب»). ⛔ An OFFICE code, held by NO role
     * anywhere — so it moves THIS figure and ⛔ not `route-role-reach`'s provider pin, which stays
     * at 15: the same OFFICE/PLATFORM distinction the two paragraphs above draw, arriving a third
     * time and checked rather than assumed.
     *
     * 🔴 AND CI STEP 29 IS WHY THIS LINE IS CORRECT RATHER THAN THE BRANCH BEING RED TWICE.
     * `scripts/from-empty.sh`'s own catalogue pin was moved 239 -> 240 in the commit that minted
     * the code, and THIS one was not — the recorded «fixing the pin that failed is how a second
     * red run happens» lesson, which this file's own paragraphs had already described. The two
     * pins ask different questions (that one reads what a database reaches FROM NOTHING, this one
     * reads the seeded catalogue), so moving one says nothing about the other.
     *
     * 🔴 240 -> 241 ON 2026-12-15 (message 73 row 9), AND THE PARAGRAPH ABOVE PREDICTED THIS
     * EXACT FAILURE, WORD FOR WORD.
     *
     * The code is `calendar.working-week.declare`, owner decision 200 ruling 1's — an OFFICE code
     * held by NO role anywhere (decision 131, and the message's own «permission, no roles»), so it
     * moves THIS figure and ⛔ not `route-role-reach`'s provider pin, which stays at 15. That is
     * the same OFFICE/PLATFORM distinction the paragraphs above draw, arriving a fourth time.
     *
     * ⚠️ AND THE LESSON ABOVE WAS REPEATED RATHER THAN LEARNT: `scripts/from-empty.sh`'s
     * catalogue pin was moved 240 -> 241 in message 73-b's RLS commit, and this one was not — so
     * CI went red a second time on the same mint, which is precisely what the previous paragraph
     * says happens. The two pins ask different questions (that one reads what a database reaches
     * FROM NOTHING, this one reads the seeded catalogue), so moving one still says nothing about
     * the other. ⛔ The remedy is not a shared constant: a single figure could not tell an
     * OFFICE code from a PLATFORM one, which is why there are two.
     */
    /*
     * ⚠️ 241 -> 242 ON 2026-12-22 (message 77 row 7, walk finding S7): `user.mfa.reset`. AND THE
     * LESSON THAT PARAGRAPH RECORDS WAS REPEATED A THIRD TIME — `from-empty.sh`'s pin was moved in
     * the commit that minted the code and THIS one was not, so CI went red on the same mint again.
     * ⟶ The two pins are now both at 242 and the third reader of this story is reading it here.
     */
    /*
     * ⚠️ 242 -> 244 ON 2026-12-24 (module 5, owner decision 211 answer 6): `insurer-agreement.read`
     * and `insurer-agreement.manage`. AND THE SAME LESSON A FOURTH TIME — `from-empty.sh`'s pin was
     * moved with the mint and this one was found by the full e2e run, not by memory. Both are
     * OFFICE codes; the platform operator holds neither, which the next test still asserts.
     */
    // ⚠️ 244 -> 249 ON 2026-12-24 (module 6): the data-transfer register, the insurance
    // application pair and the cover note pair, demo offices only.
    // ⚠️ 249 -> 256 ON 2026-12-24 (module 19 part 1): the seven codes of an insurance company.
    // They are scoped INSURANCE_COMPANY — the platform operator holds none of them either.
    // ⚠️ 256 -> 262 ON 2026-12-25 (module 10): six codes for following a claim.
    // ⚠️ 262 -> 268 ON 2026-12-27 (module 13): six codes for customers moving between brokers.
    // ⚠️ 268 -> 269 ON 2026-12-27 (module 3): `customer.disability.manage`.
    // ⚠️ 269 -> 270 the same day: `customer-import.correct`.
    // ⚠️ 270 -> 278 ON 2026-12-28 (module 15): eight codes; two older ones renamed in place.
    // ⚠️ 278 -> 283 (module 4): four mandate codes and `privacy-notice.notify`.
    // ⚠️ 283 -> 294 (module 12): eleven codes, demo offices only.
    // ⚠️ 294 -> 293 (module 16): `kyc.review.schedule` removed, owner decision 236.
    // ⚠️ 293 -> 303 (module 16): ten codes for the staff module, demo offices only.
    // ⚠️ 303 -> 305 (module 7): `invoice.cancel` and `opening-balance.record`.
    // ⚠️ 305 -> 311 (module 11): six codes for records, data protection and the office's copy.
    // ⚠️ 311 -> 314 (module 18): three codes for renewal.
    // ⚠️ 314 -> 323 (module 8): nine codes for the money that is not the office's.
    // ⚠️ 323 -> 328 (module 19 part 2): five codes of an insurance company, demo companies only.
    // ⚠️ 328 -> 329 (module 9): `customer-fee.record`, demo offices only.
    // ⚠️ 329 -> 332 (module 17): the statement of account and the list of messages, demo offices only.
    // ⚠️ 332 -> 340 (module 14): two codes for cancelling a voucher and six for the ledger, demo offices only.
    // ⚠️ 340 -> 342 (module 13 part 2): reading and paying a partner broker's share, demo offices only.
    // ⚠️ 342 -> 345 (closing stage, first message): writing the needs questionnaire, asking for and approving
    // the office's own payment of a carried premium; demo offices only.
    // ⚠️ 345 -> 355 (closing stage 1): ten codes for the forms and the procedures, demo offices only.
    expect(total).toBe(355);
  });

  it("adds no role — PLATFORM_OPERATOR is still the provider organization's only seeded role", async () => {
    const provider = await rawPrisma.organization.findFirstOrThrow({
      where: { type: 'PROVIDER' },
      select: { id: true },
    });
    const roles = await rawPrisma.role.findMany({
      where: { organizationId: provider.id, isSystem: true },
      select: { name: true },
    });
    expect(roles.map((r) => r.name).sort()).toEqual(['PLATFORM_OPERATOR']);
  });

  it("(iv) the provider still cannot read or write ANY other organization's mailbox row", async () => {
    /*
     * BOTH DIRECTIONS, and the office's row has to EXIST or the "cannot read it" half passes
     * because there was nothing there. `OrganizationEmailIntegration` is organization-scoped and
     * carries an RLS policy on top of the tenancy extension; holding the two codes changes who may
     * ASK, never whose row the answer comes from.
     */
    const office = await rawPrisma.organization.findFirstOrThrow({
      where: { type: 'BROKERAGE_OFFICE' },
      select: { id: true },
    });
    const planted = await rawPrisma.organizationEmailIntegration.create({
      data: {
        organizationId: office.id,
        provider: 'GOOGLE_WORKSPACE',
        connectedEmail: `office-mailbox-${Date.now()}@example.test`,
        oauthRefreshTokenEnc: 'v1:not-a-real-credential',
        status: 'ACTIVE',
      },
      select: { id: true, connectedEmail: true },
    });
    try {
      // THE PROVIDER ASKS, holding both codes. It must be told it has no mailbox — not told about
      // the office's.
      const status = await request(app.getHttpServer())
        .get('/admin/email-integration')
        .set(...bearerHeader(operator.accessToken))
        .expect(200);
      const body = JSON.stringify(status.body);
      expect(body).not.toContain(planted.connectedEmail);
      expect(body).not.toContain(planted.id);

      // And the WRITE direction: `POST revoke` is the only mutation reachable without an OAuth
      // round trip, and it must not reach the office's row. The refusal is the route's own — from
      // the provider's tenancy that row does not exist — and what matters is the row afterwards.
      const revoked = await request(app.getHttpServer())
        .post('/admin/email-integration/revoke')
        .set(...bearerHeader(operator.accessToken));
      expect([404, 409, 422]).toContain(revoked.status);
      expect(JSON.stringify(revoked.body)).not.toContain(
        planted.connectedEmail,
      );

      // The office's row is untouched: still there, still ACTIVE.
      const after =
        await rawPrisma.organizationEmailIntegration.findUniqueOrThrow({
          where: { id: planted.id },
          select: { status: true },
        });
      expect(after.status).toBe('ACTIVE');
    } finally {
      await rawPrisma.organizationEmailIntegration.deleteMany({
        where: { id: planted.id },
      });
    }
  });
});
