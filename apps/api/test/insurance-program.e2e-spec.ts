import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface IdBody {
  id: string;
}
interface NeedsAssessmentBody {
  id: string;
  status: string;
  recommendedCoverageLines: string[];
}
interface ProgramLineBody {
  id: string;
  insuranceLine: string;
  sumInsuredBasis: string | null;
}
interface ProgramBody {
  id: string;
  status: string;
  riskProfileId: string;
  needsAssessmentId: string | null;
  lines: ProgramLineBody[];
  context: {
    needsAssessmentId: string | null;
    needsAssessmentStatus: string | null;
    recommendedCoverageLines: string[];
    customerId: string | null;
    surveyComplete: boolean;
    sumInsured: { propertySumInsured: string; assetCount: number };
  };
}

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}

async function signupAndLogin(
  app: INestApplication<App>,
  email: string,
): Promise<{ accessToken: string; userId: string }> {
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({
      fullName: 'Insurance Program Test User',
      email,
      password: PASSWORD,
    })
    .expect(201);
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = res.body as IssuedSessionBody;
  return { accessToken: body.accessToken, userId: body.user.id };
}

async function enrollMfa(
  app: INestApplication<App>,
  accessToken: string,
): Promise<void> {
  const enroll = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as MfaEnrollBody;
  const secret = secretFromOtpAuthUri(enrollBody.otpAuthUri);
  await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secret),
    })
    .expect(200);
}

async function grantRole(userId: string, roleName: RoleName): Promise<void> {
  const role = await ensureRole(roleName);
  const activeGrant = await prisma.userRoleAssignment.findFirst({
    where: { userId, roleId: role.id, revokedAt: null },
  });
  if (!activeGrant) {
    await prisma.userRoleAssignment.create({
      data: { userId, roleId: role.id },
    });
  }
}

async function makeUser(
  app: INestApplication<App>,
  label: string,
  ...roles: RoleName[]
): Promise<{ accessToken: string; userId: string }> {
  const email = uniqueEmail(label);
  const { accessToken, userId } = await signupAndLogin(app, email);
  await enrollMfa(app, accessToken);
  for (const role of roles) await grantRole(userId, role);
  return { accessToken, userId };
}

const FULL_ANSWERS: Record<string, boolean | number> = {
  ownsOrLeasesPremises: false,
  holdsPhysicalStock: false,
  revenueDependsOnPremises: false,
  operatesSpecialisedMachinery: false,
  employeeCount: 0,
  publicVisitsPremises: false,
  manufacturesOrSuppliesProducts: false,
  providesProfessionalAdvice: false,
  operatesVehicleFleet: false,
  movesGoodsByTransport: false,
  handlesPersonalOrPaymentData: false,
  wantsStaffMedicalCover: false,
  wantsStaffLifeCover: false,
};

describe('Product Recommendation / Program Design (e2e) — backlog Part C #7', () => {
  let app: INestApplication<App>;

  async function boot(): Promise<INestApplication<App>> {
    if (!app) app = await createTestApp();
    return app;
  }

  afterAll(async () => {
    if (app) await app.close();
  });

  async function createCustomer(salesToken: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/customers')
      .set(bearer(salesToken))
      .send({
        // The thirteen questions these tests answer are a business's (module 3 item 0).
        customerType: 'CORPORATE',
        legalName: 'Program Subject Co',
        registrationNumber: `IP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        registeredAddress: 'Amman',
        natureOfBusiness: 'Trading',
        contactPhone: '+962-7-9000-4321',
        contactEmail: 'ip-subject@example.test',
        languagePreference: 'EN',
        nationality: 'JO',
      })
      .expect(201);
    return (res.body as IdBody).id;
  }

  async function createRiskProfile(
    salesToken: string,
    customerId: string,
  ): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/risk-profiles')
      .set(bearer(salesToken))
      .send({ customerId, siteLabel: 'Head office' })
      .expect(201);
    return (res.body as IdBody).id;
  }

  /*
   * 🔴 THE APPROVER IS A SECOND MANAGER, PROVISIONED HERE — OWNER DECISION 193 RULING 1.
   *
   * This helper reviewed AND approved with `managerToken`, and the eighteenth maker/checker pair
   * refuses exactly that: one person may not approve a review they recorded. `assertDifferentActors`
   * answers 403, so all seven tests that reach an APPROVED assessment through this helper fell.
   *
   * ⛔ The second token is NOT threaded through the seven call sites. None of those tests is about
   * who approved — they are about assembling, finalising, reopening and visibility — so putting the
   * ruling's mechanics into their signatures would spread one rule across seven places that do not
   * care. ⚠️ It is provisioned ONCE and memoised: a new user per call would be seven signups, seven
   * logins and seven MFA enrolments for nothing.
   */
  let sharedApproverToken: string | null = null;
  async function approverToken(): Promise<string> {
    if (sharedApproverToken === null) {
      sharedApproverToken = (
        await makeUser(app, 'ip-approver', 'BRANCH_DEPARTMENT_MANAGER')
      ).accessToken;
    }
    return sharedApproverToken;
  }

  /** A DRAFT needs assessment with the given answers, submitted and reviewed by `managerToken`,
   * then approved by a SECOND manager (decision 193/1). Returns the APPROVED assessment id. */
  async function approvedNeedsAssessment(
    salesToken: string,
    managerToken: string,
    riskProfileId: string,
    answers: Record<string, boolean | number>,
  ): Promise<string> {
    const created = await request(app.getHttpServer())
      .post('/needs-assessments')
      .set(bearer(salesToken))
      .send({ riskProfileId, questionnaireAnswers: answers })
      .expect(201);
    const id = (created.body as NeedsAssessmentBody).id;
    await request(app.getHttpServer())
      .post(`/needs-assessments/${id}/submit`)
      .set(bearer(salesToken))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/needs-assessments/${id}/review`)
      .set(bearer(managerToken))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/needs-assessments/${id}/approve`)
      .set(bearer(await approverToken()))
      .expect(201);
    return id;
  }

  describe('permissions', () => {
    it('rejects assembling a program without program.assemble (a Sales Officer)', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'ip-perm-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'ip-perm-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const customerId = await createCustomer(sales.accessToken);
      const rpId = await createRiskProfile(sales.accessToken, customerId);
      const naId = await approvedNeedsAssessment(
        sales.accessToken,
        manager.accessToken,
        rpId,
        { ...FULL_ANSWERS, ownsOrLeasesPremises: true },
      );

      await request(app.getHttpServer())
        .post('/insurance-programs')
        .set(bearer(sales.accessToken))
        .send({ needsAssessmentId: naId })
        .expect(403);
    });
  });

  describe('assembly', () => {
    it('assembles a multi-line program, seeding Property All Risks from the survey', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'ip-asm-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'ip-asm-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const placement = await makeUser(
        app,
        'ip-asm-plc',
        'PLACEMENT_TECHNICAL_OFFICER',
      );
      const customerId = await createCustomer(sales.accessToken);
      const rpId = await createRiskProfile(sales.accessToken, customerId);

      await request(app.getHttpServer())
        .post(`/risk-profiles/${rpId}/assets`)
        .set(bearer(sales.accessToken))
        .send({ assetType: 'building', declaredValue: '500000' })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/risk-profiles/${rpId}/assets`)
        .set(bearer(sales.accessToken))
        .send({ assetType: 'stock', declaredValue: '120000.500' })
        .expect(201);

      const naId = await approvedNeedsAssessment(
        sales.accessToken,
        manager.accessToken,
        rpId,
        {
          ...FULL_ANSWERS,
          ownsOrLeasesPremises: true, // Property All Risks (Fire)
          holdsPhysicalStock: true, // + Burglary
          publicVisitsPremises: true, // Public Liability
        },
      );

      const res = await request(app.getHttpServer())
        .post('/insurance-programs')
        .set(bearer(placement.accessToken))
        .send({ needsAssessmentId: naId })
        .expect(201);
      const body = res.body as ProgramBody;

      expect(body.status).toBe('DRAFT');
      expect(body.riskProfileId).toBe(rpId);
      expect(body.context.customerId).toBe(customerId);
      expect(body.context.surveyComplete).toBe(true);
      expect(body.lines.map((l) => l.insuranceLine).sort()).toEqual(
        ['Burglary', 'Property All Risks', 'Public Liability'].sort(),
      );
      const property = body.lines.find(
        (l) => l.insuranceLine === 'Property All Risks',
      );
      // Prisma.Decimal's JSON serialization normalizes trailing zeros.
      expect(Number(property?.sumInsuredBasis)).toBe(620000.5);
      const publicLiability = body.lines.find(
        (l) => l.insuranceLine === 'Public Liability',
      );
      expect(publicLiability?.sumInsuredBasis).toBeNull();

      // Every assembled line carries the MANAGED line FK, read from the stored rows rather than
      // the response — a view could resolve a line for display while the column stays null,
      // which is exactly what happened for three days after migration `20261019100000` added
      // the column and changed no writer (IMPROVEMENTS.md § 1.40).
      const stored = await prisma.insuranceProgramLine.findMany({
        where: { insuranceProgramId: body.id },
        select: {
          insuranceLine: true,
          insuranceLineId: true,
          insuranceLine_managed: { select: { code: true } },
        },
      });
      expect(stored).toHaveLength(3);
      expect(stored.every((l) => l.insuranceLineId !== null)).toBe(true);
      // And the FK is the RIGHT line, not merely a populated one: asserted as the pairing the
      // coverage mapping declares, so a mapping pointing at the wrong catalogue entry fails here.
      expect(
        stored
          .map(
            (l) =>
              `${l.insuranceLine}=${l.insuranceLine_managed?.code ?? 'NONE'}`,
          )
          .sort(),
      ).toEqual(
        [
          'Burglary=BURGLARY_THEFT',
          'Property All Risks=PROPERTY_ALL_RISKS',
          'Public Liability=PUBLIC_GENERAL_LIABILITY',
        ].sort(),
      );
    });

    it('refuses to assemble from a needs assessment that is not APPROVED', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'ip-notappr-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const placement = await makeUser(
        app,
        'ip-notappr-plc',
        'PLACEMENT_TECHNICAL_OFFICER',
      );
      const customerId = await createCustomer(sales.accessToken);
      const rpId = await createRiskProfile(sales.accessToken, customerId);
      const created = await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(sales.accessToken))
        .send({
          riskProfileId: rpId,
          questionnaireAnswers: { ...FULL_ANSWERS, ownsOrLeasesPremises: true },
        })
        .expect(201);
      const naId = (created.body as NeedsAssessmentBody).id;

      await request(app.getHttpServer())
        .post('/insurance-programs')
        .set(bearer(placement.accessToken))
        .send({ needsAssessmentId: naId })
        .expect(422);
    });

    it('refuses a second live program for the same risk profile (409)', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'ip-dup-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'ip-dup-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const placement = await makeUser(
        app,
        'ip-dup-plc',
        'PLACEMENT_TECHNICAL_OFFICER',
      );
      const customerId = await createCustomer(sales.accessToken);
      const rpId = await createRiskProfile(sales.accessToken, customerId);
      const naId = await approvedNeedsAssessment(
        sales.accessToken,
        manager.accessToken,
        rpId,
        { ...FULL_ANSWERS, ownsOrLeasesPremises: true },
      );

      await request(app.getHttpServer())
        .post('/insurance-programs')
        .set(bearer(placement.accessToken))
        .send({ needsAssessmentId: naId })
        .expect(201);
      await request(app.getHttpServer())
        .post('/insurance-programs')
        .set(bearer(placement.accessToken))
        .send({ needsAssessmentId: naId })
        .expect(409);
    });

    it('two concurrent assemblies for one risk profile produce exactly one program (DB unique index)', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'ip-race-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'ip-race-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const placement = await makeUser(
        app,
        'ip-race-plc',
        'PLACEMENT_TECHNICAL_OFFICER',
      );
      const customerId = await createCustomer(sales.accessToken);
      const rpId = await createRiskProfile(sales.accessToken, customerId);
      const naId = await approvedNeedsAssessment(
        sales.accessToken,
        manager.accessToken,
        rpId,
        { ...FULL_ANSWERS, ownsOrLeasesPremises: true },
      );

      const [a, b] = await Promise.all([
        request(app.getHttpServer())
          .post('/insurance-programs')
          .set(bearer(placement.accessToken))
          .send({ needsAssessmentId: naId }),
        request(app.getHttpServer())
          .post('/insurance-programs')
          .set(bearer(placement.accessToken))
          .send({ needsAssessmentId: naId }),
      ]);
      const statuses = [a.status, b.status].sort();
      expect(statuses).toEqual([201, 409]);

      const list = await request(app.getHttpServer())
        .get(`/insurance-programs?customerId=${customerId}`)
        .set(bearer(placement.accessToken))
        .expect(200);
      // 🔴 OWNER DECISION 150 RULING 1 — one envelope per endpoint now, both branches.
      expect((list.body as { items: ProgramBody[] }).items.length).toBe(1);
    });
  });

  describe('lifecycle', () => {
    it('assemble -> finalize -> reopen -> re-assemble', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'ip-life-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'ip-life-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const placement = await makeUser(
        app,
        'ip-life-plc',
        'PLACEMENT_TECHNICAL_OFFICER',
      );
      const customerId = await createCustomer(sales.accessToken);
      const rpId = await createRiskProfile(sales.accessToken, customerId);
      const naId = await approvedNeedsAssessment(
        sales.accessToken,
        manager.accessToken,
        rpId,
        { ...FULL_ANSWERS, ownsOrLeasesPremises: true },
      );

      const assembled = await request(app.getHttpServer())
        .post('/insurance-programs')
        .set(bearer(placement.accessToken))
        .send({ needsAssessmentId: naId })
        .expect(201);
      const programId = (assembled.body as ProgramBody).id;

      await request(app.getHttpServer())
        .post(`/insurance-programs/${programId}/finalize`)
        .set(bearer(placement.accessToken))
        .expect(201)
        .expect((r) =>
          expect((r.body as ProgramBody).status).toBe('FINALIZED'),
        );

      // A FINALIZED program cannot be re-assembled in place.
      await request(app.getHttpServer())
        .post(`/insurance-programs/${programId}/reassemble`)
        .set(bearer(placement.accessToken))
        .expect(422);

      await request(app.getHttpServer())
        .post(`/insurance-programs/${programId}/reopen`)
        .set(bearer(placement.accessToken))
        .expect(201)
        .expect((r) => expect((r.body as ProgramBody).status).toBe('DRAFT'));

      // After adding an asset, a re-assembly updates the Property basis.
      await request(app.getHttpServer())
        .post(`/risk-profiles/${rpId}/assets`)
        .set(bearer(sales.accessToken))
        .send({ assetType: 'building', declaredValue: '1000000' })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/insurance-programs/${programId}/reassemble`)
        .set(bearer(placement.accessToken))
        .expect(201)
        .expect((r) => {
          const line = (r.body as ProgramBody).lines.find(
            (l) => l.insuranceLine === 'Property All Risks',
          );
          expect(Number(line?.sumInsuredBasis)).toBe(1000000);
        });
    });

    it('a concurrent finalize() vs reassemble() never lets a FINALIZED program have its lines silently rewritten (race-safe-invariants.md)', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'ip-fzrace-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'ip-fzrace-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const placement = await makeUser(
        app,
        'ip-fzrace-plc',
        'PLACEMENT_TECHNICAL_OFFICER',
      );
      const customerId = await createCustomer(sales.accessToken);
      const rpId = await createRiskProfile(sales.accessToken, customerId);
      await request(app.getHttpServer())
        .post(`/risk-profiles/${rpId}/assets`)
        .set(bearer(sales.accessToken))
        .send({ assetType: 'building', declaredValue: '500000' })
        .expect(201);
      const naId = await approvedNeedsAssessment(
        sales.accessToken,
        manager.accessToken,
        rpId,
        { ...FULL_ANSWERS, ownsOrLeasesPremises: true },
      );

      const assembled = await request(app.getHttpServer())
        .post('/insurance-programs')
        .set(bearer(placement.accessToken))
        .send({ needsAssessmentId: naId })
        .expect(201);
      const programId = (assembled.body as ProgramBody).id;

      // A second asset so a reassembly, if it goes through, actually
      // changes the Property basis (500000 -> 9500000) — proof that a
      // "won" reassemble genuinely rewrote lines, not a no-op.
      await request(app.getHttpServer())
        .post(`/risk-profiles/${rpId}/assets`)
        .set(bearer(sales.accessToken))
        .send({ assetType: 'building', declaredValue: '9000000' })
        .expect(201);

      const [finalizeRes, reassembleRes] = await Promise.all([
        request(app.getHttpServer())
          .post(`/insurance-programs/${programId}/finalize`)
          .set(bearer(placement.accessToken)),
        request(app.getHttpServer())
          .post(`/insurance-programs/${programId}/reassemble`)
          .set(bearer(placement.accessToken)),
      ]);

      // finalize() only ever moves DRAFT -> FINALIZED and nothing else in
      // this pair ever changes `status` away from DRAFT concurrently, so it
      // always succeeds regardless of interleaving.
      expect(finalizeRes.status).toBe(201);
      // THREE legitimate outcomes, one per interleaving, and this list used to name only two — which
      // made the test fail in CI on a real run for the one thing it is not about:
      //
      //   201 — reassemble committed its rewrite while the program was still DRAFT.
      //   409 — it reached the status-conditional UPDATE and lost (`reassembleLines` returned null).
      //   422 — finalize committed FIRST, so reassemble's own pre-check (`status !== 'DRAFT'`) saw
      //         FINALIZED and refused before attempting anything.
      //
      // All three PROTECT the invariant; only the moment of refusal differs. What must NEVER happen
      // is a reassemble that "succeeds" after finalize() committed FINALIZED, silently rewriting a
      // finalized program's lines out from under the lock — and that is asserted below, on the
      // stored basis, for every outcome rather than on the status alone.
      expect([201, 409, 422]).toContain(reassembleRes.status);
      if (reassembleRes.status === 422) {
        // Make sure it is THAT 422 — the pre-check refusing a non-DRAFT program — and not some
        // unrelated validation failure that would mean the race never happened at all.
        expect((reassembleRes.body as { message: string }).message).toContain(
          'DRAFT',
        );
      }

      const final = await request(app.getHttpServer())
        .get(`/insurance-programs/${programId}`)
        .set(bearer(placement.accessToken))
        .expect(200);
      const finalBody = final.body as ProgramBody;
      expect(finalBody.status).toBe('FINALIZED');
      const property = finalBody.lines.find(
        (l) => l.insuranceLine === 'Property All Risks',
      );
      if (reassembleRes.status === 201) {
        // reassemble() won: it committed its rewrite while the program was
        // still DRAFT, so finalize() (blocked behind the same row lock)
        // locked in the freshly reassembled basis.
        expect(Number(property?.sumInsuredBasis)).toBe(9500000);
      } else {
        // finalize() won, whether reassemble found out at its pre-check (422) or at the conditional
        // update (409): either way it touched nothing and the original basis survives untouched.
        expect(Number(property?.sumInsuredBasis)).toBe(500000);
      }
    });
  });

  describe('visibility', () => {
    it("hides another Sales Officer's program (404) but the owner and a Placement Officer can read it", async () => {
      const app = await boot();
      const salesA = await makeUser(
        app,
        'ip-vis-a',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const salesB = await makeUser(
        app,
        'ip-vis-b',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'ip-vis-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const placement = await makeUser(
        app,
        'ip-vis-plc',
        'PLACEMENT_TECHNICAL_OFFICER',
      );
      const customerId = await createCustomer(salesA.accessToken);
      const rpId = await createRiskProfile(salesA.accessToken, customerId);
      const naId = await approvedNeedsAssessment(
        salesA.accessToken,
        manager.accessToken,
        rpId,
        { ...FULL_ANSWERS, ownsOrLeasesPremises: true },
      );
      const assembled = await request(app.getHttpServer())
        .post('/insurance-programs')
        .set(bearer(placement.accessToken))
        .send({ needsAssessmentId: naId })
        .expect(201);
      const programId = (assembled.body as ProgramBody).id;

      await request(app.getHttpServer())
        .get(`/insurance-programs/${programId}`)
        .set(bearer(salesB.accessToken))
        .expect(404);
      await request(app.getHttpServer())
        .get(`/insurance-programs/${programId}`)
        .set(bearer(salesA.accessToken))
        .expect(200);
      await request(app.getHttpServer())
        .get(`/insurance-programs?customerId=${customerId}`)
        .set(bearer(placement.accessToken))
        .expect(200)
        .expect((r) =>
          expect((r.body as { items: ProgramBody[] }).items.length).toBe(1),
        );
    });
  });
});
