import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import { nationalNumber } from './utils/national-number';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface CustomerBody {
  id: string;
}
interface RiskProfileBody {
  id: string;
  customerId: string;
}
interface NeedsAssessmentBody {
  id: string;
  status: string;
  riskProfileId: string;
  createdByUserId: string;
  reviewedByUserId: string | null;
  approvedByUserId: string | null;
  // Decision 48's resolved names, asserted ON THE WIRE because that is the layer no
  // typecheck can reach: the web declares its own interface over HTTP, so a field the
  // api stops sending is `undefined` at runtime and nothing fails at compile time.
  reviewedByName: string | null;
  approvedByName: string | null;
  recommendedCoverageLines: string[];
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
    .send({ fullName: 'Needs Assessment Test User', email, password: PASSWORD })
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

/** Every question answered — booleans as given (default false), employeeCount
 * as given (default 0). */
function fullAnswers(
  overrides: Record<string, boolean | number> = {},
): Record<string, boolean | number> {
  const base: Record<string, boolean | number> = {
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
  return { ...base, ...overrides };
}

describe('Needs Assessment (e2e) — backlog Part C #5', () => {
  let app: INestApplication<App>;

  async function boot(): Promise<INestApplication<App>> {
    if (!app) app = await createTestApp();
    return app;
  }

  afterAll(async () => {
    if (app) await app.close();
  });

  async function createCustomerAndRiskProfile(
    salesToken: string,
  ): Promise<{ customerId: string; riskProfileId: string }> {
    const customerRes = await request(app.getHttpServer())
      .post('/customers')
      .set(bearer(salesToken))
      .send({
        // The thirteen questions these tests answer are a business's (module 3 item 0).
        customerType: 'CORPORATE',
        legalName: 'Needs Assessment Subject Co',
        registrationNumber: `NA-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        registeredAddress: 'Amman',
        natureOfBusiness: 'Trading',
        contactPhone: '+962-7-9000-1234',
        contactEmail: 'na-subject@example.test',
        languagePreference: 'EN',
        nationality: 'JO',
      })
      .expect(201);
    const customerId = (customerRes.body as CustomerBody).id;

    const rpRes = await request(app.getHttpServer())
      .post('/risk-profiles')
      .set(bearer(salesToken))
      .send({ customerId, siteLabel: 'Head office' })
      .expect(201);
    return {
      customerId,
      riskProfileId: (rpRes.body as RiskProfileBody).id,
    };
  }

  describe('POST /risk-profiles', () => {
    it('is forbidden without risk-profile.create (e.g. a Claims Officer)', async () => {
      const app = await boot();
      const claims = await makeUser(app, 'na-rp-claims', 'CLAIMS_OFFICER');
      await request(app.getHttpServer())
        .post('/risk-profiles')
        .set(bearer(claims.accessToken))
        .send({ customerId: '00000000-0000-0000-0000-000000000000' })
        .expect(403);
    });
  });

  describe('POST /needs-assessments', () => {
    it('is forbidden for a role without needs-assessment.create (a Manager only approves)', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'na-create-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'na-create-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const { riskProfileId } = await createCustomerAndRiskProfile(
        sales.accessToken,
      );
      await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(manager.accessToken))
        .send({ riskProfileId, questionnaireAnswers: fullAnswers() })
        .expect(403);
    });

    it('rejects an incomplete questionnaire', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'na-create-bad',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const { riskProfileId } = await createCustomerAndRiskProfile(
        sales.accessToken,
      );
      const incomplete = fullAnswers();
      delete incomplete.publicVisitsPremises;
      await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(sales.accessToken))
        .send({ riskProfileId, questionnaireAnswers: incomplete })
        .expect(400);
    });

    it('derives the recommended coverage list from the answers and starts in DRAFT', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'na-create-ok',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const { riskProfileId } = await createCustomerAndRiskProfile(
        sales.accessToken,
      );
      const res = await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(sales.accessToken))
        .send({
          riskProfileId,
          questionnaireAnswers: fullAnswers({
            ownsOrLeasesPremises: true,
            employeeCount: 20,
            operatesVehicleFleet: true,
          }),
        })
        .expect(201);
      const body = res.body as NeedsAssessmentBody;
      expect(body.status).toBe('DRAFT');
      expect(body.createdByUserId).toBe(sales.userId);
      expect(body.recommendedCoverageLines).toEqual([
        'Property All Risks (Fire)',
        'Workers Compensation',
        'Motor Fleet',
      ]);
    });
  });

  describe('review + approval flow', () => {
    it('submit -> review -> approve, stamping the reviewer then the approver', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'na-flow-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'na-flow-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const { riskProfileId } = await createCustomerAndRiskProfile(
        sales.accessToken,
      );
      const created = await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(sales.accessToken))
        .send({
          riskProfileId,
          questionnaireAnswers: fullAnswers({
            providesProfessionalAdvice: true,
          }),
        })
        .expect(201);
      const id = (created.body as NeedsAssessmentBody).id;

      await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/submit`)
        .set(bearer(sales.accessToken))
        .expect(201)
        .expect((r) =>
          expect((r.body as NeedsAssessmentBody).status).toBe('PENDING_REVIEW'),
        );

      // A Sales Officer cannot review — no needs-assessment.approve.
      await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/review`)
        .set(bearer(sales.accessToken))
        .expect(403);

      const reviewed = await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/review`)
        .set(bearer(manager.accessToken))
        .expect(201);
      expect((reviewed.body as NeedsAssessmentBody).status).toBe('REVIEWED');
      expect((reviewed.body as NeedsAssessmentBody).reviewedByUserId).toBe(
        manager.userId,
      );
      /*
       * WHO REVIEWED, BY NAME. The owner read this field's ID under «راجعه» on
       * `/needs-assessments/[id]`, and the screen now renders the NAME — so the name has
       * to be on the wire, and it is asserted as a PAIR with the two things that make it
       * meaningful: it is a real string, and it is NOT the uuid beside it.
       *
       * Asserting only `toBeDefined()` would pass against the `?? uuid` fallback this
       * whole change removes, which is the fallback found live on two other screens.
       */
      const reviewedName = (reviewed.body as NeedsAssessmentBody)
        .reviewedByName;
      expect(typeof reviewedName).toBe('string');
      expect(reviewedName).not.toBe(manager.userId);
      // Not yet approved, so there is no approver to name — and NULL is the honest
      // answer rather than an empty string or the id.
      expect((reviewed.body as NeedsAssessmentBody).approvedByName).toBeNull();

      /*
       * 🔴 THE APPROVER IS A SECOND MANAGER SINCE OWNER DECISION 193 RULING 1.
       *
       * This read `.set(bearer(manager.accessToken))` — the SAME manager who reviewed — and
       * passed for as long as the registry had two needs-assessment pairs. The eighteenth pair
       * (`NeedsAssessment_reviewer_approver_maker_checker_distinct`) is exactly that act, and
       * `assertDifferentActors` answers **403**. ⟶ So the one-manager path is asserted as the
       * REFUSAL it now is, and the flow continues with a second manager — both directions, with
       * every stamp assertion below unchanged.
       */
      await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/approve`)
        .set(bearer(manager.accessToken))
        .expect(403);

      const approver = await makeUser(
        app,
        'na-flow-mgr2',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const approved = await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/approve`)
        .set(bearer(approver.accessToken))
        .expect(201);
      expect((approved.body as NeedsAssessmentBody).status).toBe('APPROVED');
      expect((approved.body as NeedsAssessmentBody).approvedByUserId).toBe(
        approver.userId,
      );
      // ⚠️ AND THE REVIEWER'S STAMP IS STILL THE FIRST MANAGER'S — the two columns hold two
      // different people now, which is the whole content of the ruling.
      expect((approved.body as NeedsAssessmentBody).reviewedByUserId).toBe(
        manager.userId,
      );
      const approvedName = (approved.body as NeedsAssessmentBody)
        .approvedByName;
      expect(typeof approvedName).toBe('string');
      expect(approvedName).not.toBe(approver.userId);

      // APPROVED is terminal — a further move is rejected.
      await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/review`)
        .set(bearer(manager.accessToken))
        .expect(422);
    });

    it('enforces maker/checker: a dual-hatted user cannot review an assessment they captured', async () => {
      const app = await boot();
      const dual = await makeUser(
        app,
        'na-dual',
        'SALES_RELATIONSHIP_OFFICER',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const { riskProfileId } = await createCustomerAndRiskProfile(
        dual.accessToken,
      );
      const created = await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(dual.accessToken))
        .send({ riskProfileId, questionnaireAnswers: fullAnswers() })
        .expect(201);
      const id = (created.body as NeedsAssessmentBody).id;

      await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/submit`)
        .set(bearer(dual.accessToken))
        .expect(201);

      // Holds needs-assessment.approve, so this is not a permission 403 —
      // it is the maker/checker guard rejecting self-review.
      await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/review`)
        .set(bearer(dual.accessToken))
        .expect(403);
    });

    it('returns an assessment to DRAFT with a mandatory reason, then it is editable again', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'na-return-sales',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'na-return-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const { riskProfileId } = await createCustomerAndRiskProfile(
        sales.accessToken,
      );
      const created = await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(sales.accessToken))
        .send({ riskProfileId, questionnaireAnswers: fullAnswers() })
        .expect(201);
      const id = (created.body as NeedsAssessmentBody).id;

      await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/submit`)
        .set(bearer(sales.accessToken))
        .expect(201);

      // No reason -> 400.
      await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/return`)
        .set(bearer(manager.accessToken))
        .send({})
        .expect(400);

      const returned = await request(app.getHttpServer())
        .post(`/needs-assessments/${id}/return`)
        .set(bearer(manager.accessToken))
        .send({
          reason: 'Add the cyber question answer — client stores card data.',
        })
        .expect(201);
      expect((returned.body as NeedsAssessmentBody).status).toBe('DRAFT');
      expect(
        (returned.body as NeedsAssessmentBody).reviewedByUserId,
      ).toBeNull();

      // Editable again now it is back in DRAFT.
      const edited = await request(app.getHttpServer())
        .patch(`/needs-assessments/${id}`)
        .set(bearer(sales.accessToken))
        .send({
          questionnaireAnswers: fullAnswers({
            handlesPersonalOrPaymentData: true,
          }),
        })
        .expect(200);
      expect(
        (edited.body as NeedsAssessmentBody).recommendedCoverageLines,
      ).toEqual(['Cyber']);
    });
  });

  describe('visibility', () => {
    it("hides another Sales Officer's assessment (404) but a Manager sees the whole queue", async () => {
      const app = await boot();
      const salesA = await makeUser(
        app,
        'na-vis-a',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const salesB = await makeUser(
        app,
        'na-vis-b',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const manager = await makeUser(
        app,
        'na-vis-mgr',
        'BRANCH_DEPARTMENT_MANAGER',
      );
      const { riskProfileId } = await createCustomerAndRiskProfile(
        salesA.accessToken,
      );
      const created = await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(salesA.accessToken))
        .send({ riskProfileId, questionnaireAnswers: fullAnswers() })
        .expect(201);
      const id = (created.body as NeedsAssessmentBody).id;

      await request(app.getHttpServer())
        .get(`/needs-assessments/${id}`)
        .set(bearer(salesB.accessToken))
        .expect(404);

      const managerList = await request(app.getHttpServer())
        .get('/needs-assessments')
        .set(bearer(manager.accessToken))
        .expect(200);
      expect(
        (managerList.body as NeedsAssessmentBody[]).some((a) => a.id === id),
      ).toBe(true);
    });
  });

  describe('GET /needs-assessments/questionnaire', () => {
    it('returns the fixed question set', async () => {
      const app = await boot();
      const sales = await makeUser(
        app,
        'na-questionnaire',
        'SALES_RELATIONSHIP_OFFICER',
      );
      const res = await request(app.getHttpServer())
        .get('/needs-assessments/questionnaire')
        .set(bearer(sales.accessToken))
        .expect(200);
      const body = res.body as {
        questions: Array<{
          id: string;
          prompt: string;
          promptAr: string;
          type: string;
        }>;
        coverageLines: string[];
      };
      expect(body.questions.length).toBeGreaterThan(5);
      expect(body.questions.every((q) => q.id && q.prompt && q.type)).toBe(
        true,
      );
      expect(body.coverageLines).toContain('Cyber');

      /*
       * `promptAr` ON THE WIRE — asserted here because no type can.
       *
       * `apps/web/lib/needs-assessment/needs-assessment-api.ts` declares its OWN copy of this
       * question type over HTTP, and nothing checks the two against each other: the api could
       * stop sending this field while the web type still insists it is there, and the form would
       * render a BLANK legend above a Yes/No pair on a questionnaire read aloud to a client.
       * That is not hypothetical — the `the-arabic-prompts-become-optional` plant demonstrates
       * exactly it, failing the api's own spec and leaving the web untouched. The recorded rule
       * is that a view field a screen reads gets a RESPONSE-BODY assertion, and this is it.
       *
       * Asserted per question and NAMING the one that fails, rather than as an `every(...)`
       * boolean: `expected false to be true` would say nothing about which of thirteen.
       */
      for (const q of body.questions) {
        expect(
          (q.promptAr ?? '').trim(),
          `${q.id} arrived with no Arabic prompt`,
        ).not.toBe('');
        // An Arabic letter, not merely non-empty: the English prompt copied across would
        // satisfy a length check and IS the defect this closed.
        expect(
          /[\u0620-\u064A]/.test(q.promptAr ?? ''),
          `${q.id}'s Arabic prompt carries no Arabic letter`,
        ).toBe(true);
        expect(
          q.promptAr,
          `${q.id}'s Arabic prompt is the English one`,
        ).not.toBe(q.prompt);
      }
    });
  });

  describe('module 3 item 0 — an individual answers the eight that are theirs', () => {
    const OWN = {
      wantsToInsure: ['vehicle', 'travel'],
      whoIsCovered: ['customer', 'children'],
      vehicleTypeAndYear: 'كيا سبورتاج، 2019',
      hasCurrentInsurance: true,
      currentInsuranceEndsOn: '2027-05-31',
      claimedInLastThreeYears: false,
      travelsRegularly: true,
      wantsRegularIncome: false,
      annualBudget: '450.500',
    };

    async function individualProfile(token: string): Promise<string> {
      const customer = await request(app.getHttpServer())
        .post('/customers')
        .set(bearer(token))
        .send({
          customerType: 'INDIVIDUAL',
          givenName: 'Eight Questions',
          familyName: 'Person',
          nationalId: nationalNumber('7777'),
          contactPhone: '+962-7-9000-7777',
          contactEmail: 'eight-questions@example.test',
          languagePreference: 'AR',
          dateOfBirth: '1990-01-01',
          nationality: 'JO',
        })
        .expect(201);
      const profile = await request(app.getHttpServer())
        .post('/risk-profiles')
        .set(bearer(token))
        .send({
          customerId: (customer.body as CustomerBody).id,
          siteLabel: 'Home',
        })
        .expect(201);
      return (profile.body as { id: string }).id;
    }

    it('is asked them, saved with them, and recommended a personal line — and a business survey is refused', async () => {
      const app = await boot();
      const sales = await makeUser(app, 'na-own', 'SALES_RELATIONSHIP_OFFICER');
      const riskProfileId = await individualProfile(sales.accessToken);
      const post = (questionnaireAnswers: unknown) =>
        request(app.getHttpServer())
          .post('/needs-assessments')
          .set(bearer(sales.accessToken))
          .send({ riskProfileId, questionnaireAnswers });

      const asked = await request(app.getHttpServer())
        .get(`/needs-assessments/questionnaire?riskProfileId=${riskProfileId}`)
        .set(bearer(sales.accessToken))
        .expect(200);
      const { questions } = asked.body as {
        questions: { appliesTo: string[]; partOf?: string }[];
      };
      // Her eight, and the ninth that leads to a life annuity (owner decision 252 item 10).
      expect(questions.filter((q) => !q.partOf)).toHaveLength(9);
      expect(questions.every((q) => q.appliesTo[0] === 'INDIVIDUAL')).toBe(
        true,
      );

      const refused = await post(fullAnswers()).expect(400);
      expect((refused.body as { code: string }).code).toBe(
        'ANSWERS_HAVE_UNKNOWN_QUESTIONS',
      );

      const saved = (await post(OWN).expect(201)).body as NeedsAssessmentBody;
      expect(saved.recommendedCoverageLines).toEqual([
        'Motor Comprehensive',
        'Travel',
      ]);
      const read = await request(app.getHttpServer())
        .get(`/needs-assessments/${saved.id}`)
        .set(bearer(sales.accessToken))
        .expect(200);
      expect(read.body).toMatchObject({ questionnaireAnswers: OWN });
    });

    it('a draft that holds the old business survey asks the eight, and once approved is read with what it answered', async () => {
      const app = await boot();
      const sales = await makeUser(app, 'na-old', 'SALES_RELATIONSHIP_OFFICER');
      const riskProfileId = await individualProfile(sales.accessToken);
      // Written the way a row stood before this module: the api refuses to make one now.
      const old = await prisma.needsAssessment.create({
        data: {
          riskProfileId,
          questionnaireAnswers: fullAnswers(),
          recommendedCoverageLines: [],
          createdByUserId: sales.userId,
        },
      });
      const askedOf = async () => {
        const res = await request(app.getHttpServer())
          .get(`/needs-assessments/questionnaire?needsAssessmentId=${old.id}`)
          .set(bearer(sales.accessToken))
          .expect(200);
        return (res.body as { questions: { appliesTo: string[] }[] })
          .questions[0]?.appliesTo;
      };
      expect(await askedOf()).toEqual(['INDIVIDUAL']);
      await prisma.needsAssessment.update({
        where: { id: old.id },
        data: { status: 'APPROVED' },
      });
      expect(await askedOf()).toEqual(['CORPORATE']);
    });

    it('does not say which questions somebody else’s assessment asks', async () => {
      const app = await boot();
      const sales = await makeUser(app, 'na-a', 'SALES_RELATIONSHIP_OFFICER');
      const other = await makeUser(app, 'na-b', 'SALES_RELATIONSHIP_OFFICER');
      const riskProfileId = await individualProfile(sales.accessToken);
      const saved = await request(app.getHttpServer())
        .post('/needs-assessments')
        .set(bearer(sales.accessToken))
        .send({ riskProfileId, questionnaireAnswers: OWN })
        .expect(201);
      await request(app.getHttpServer())
        .get(
          `/needs-assessments/questionnaire?needsAssessmentId=${(saved.body as NeedsAssessmentBody).id}`,
        )
        .set(bearer(other.accessToken))
        .expect(404);
    });
  });
});
