import { transferToday } from './utils/transfer';
import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { ISSUANCE_RULES } from './issuance-fixture';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { textsKeptWith } from './utils/history-text';
import { makeInsurer, makeLocalInsurer } from './insurer-fixture';
import { freshTotp } from './utils/totp';
import { jordanDay } from './utils/transfer';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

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
function isoDaysAhead(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface QuotationChainBody {
  current: { id: string };
}
interface PolicyBody {
  id: string;
  status: string;
}
interface InvoiceBody {
  id: string;
  policyId: string | null;
  customerId: string;
  invoiceType: string;
  premiumAmount: string;
  taxAmount: string;
  feesAmount: string;
  commissionAmount: string;
  totalAmount: string;
  currency: string;
  dueDate: string;
  status: string;
  createdAt: string;
  receipt: {
    id: string;
    amount: string;
    method: string | null;
    paymentChannelId: string | null;
  } | null;
  // Process 32 — an invoice may be settled in instalments.
  receipts: {
    id: string;
    amount: string;
    method: string | null;
    paymentChannelId: string | null;
  }[];
  collectedAmount: string;
  outstandingAmount: string;
  fullyCollected: boolean;
  remittance: {
    id: string;
    amount: string;
    insurerId: string;
    paymentChannelId: string | null;
    remittedAt: string | null;
  } | null;
}

interface PaymentChannelBody {
  id: string;
  ownerType: string;
  customerId: string | null;
  insurerId: string | null;
  channelType: string;
  label: string;
  accountLast4: string | null;
  status: string;
  isActive: boolean;
}

interface AgeingRow {
  customerId: string;
  customerLegalName: string;
  currency: string;
  current: string;
  d1_30: string;
  d31_60: string;
  d61_90: string;
  d90_plus: string;
  outstandingTotal: string;
  invoiceCount: number;
  oldestDueDate: string | null;
  oldestDaysOverdue: number;
}
interface AgeingReport {
  asOf: string;
  currency: string;
  rows: AgeingRow[];
  totals: {
    current: string;
    d1_30: string;
    d31_60: string;
    d61_90: string;
    d90_plus: string;
    outstandingTotal: string;
    invoiceCount: number;
    customerCount: number;
  };
}

interface InsurerPayableRow {
  insurerId: string;
  insurerName: string;
  outstandingAmount: string;
  outstandingCount: number;
  oldestCollectedAt: string | null;
  oldestDaysOutstanding: number;
  remittedAmount: string;
  remittedCount: number;
}
interface InsurerPayablesReport {
  asOf: string;
  currency: string;
  rows: InsurerPayableRow[];
  totals: {
    outstandingAmount: string;
    outstandingCount: number;
    remittedAmount: string;
    remittedCount: number;
    insurerCount: number;
  };
}

const ISSUED_SCHEDULE = {
  limits: { buildings: '5000000.000', contents: '1200000.000' },
  sumsInsured: { total: '6200000.000' },
  namedPerils: ['fire', 'flood', 'theft'],
  extensions: ['debris removal'],
};

/*
 * 🔴 SIX READY REASONS, NOT SIX SENTENCES — owner decision 167 ruling 12, built in message 74
 * row 7k: «قائمة جاهزة لكل عامل وملاحظة اختيارية». The obligation to address all six is
 * unchanged; what changed is HOW each is answered.
 *
 * ⚠️ THE CODE IS CHECKED PER FACTOR, which is why this fixture cannot share one. «LOWEST_OFFERED»
 * is the DEDUCTIBLE's reason and is refused under `coverage`, deliberately — a single union over
 * all six would accept it there and relocate the defect a ready list removes.
 *
 * ⛔ No `note`: the optional one is optional, and a fixture that always sent one would stop the
 * suite from ever exercising the shape a broker who picks a reason and says nothing more produces.
 */
const FACTORS = {
  coverage: { code: 'WIDER_COVER' },
  price: { code: 'LOWEST_COMPARABLE' },
  financialStrength: { code: 'RATED_STRONGEST' },
  claimsService: { code: 'SETTLES_PROMPTLY' },
  deductible: { code: 'LOWEST_OFFERED' },
  policyConditions: { code: 'FEWER_WARRANTIES' },
};

let sharedApp: INestApplication<App> | undefined;
async function boot(): Promise<INestApplication<App>> {
  if (!sharedApp) sharedApp = await createTestApp();
  return sharedApp;
}

async function makeUser(
  app: INestApplication<App>,
  label: string,
  ...roles: RoleName[]
): Promise<{ accessToken: string; userId: string }> {
  const email = uniqueEmail(label);
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'Invoice E2E User', email, password: PASSWORD })
    .expect(201);
  const login = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const { accessToken, user } = login.body as IssuedSessionBody;

  const enroll = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as MfaEnrollBody;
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
    // Partial UNIQUE `UserRoleAssignment_one_active_per_user_role` (migration
    // 20260920140000) means a revoked grant is HISTORY and a new grant is a
    // new row — so this creates one only when no active grant exists, rather
    // than resurrecting a revoked one and erasing its audit trail.
    const activeGrant = await prisma.userRoleAssignment.findFirst({
      where: { userId: user.id, roleId: role.id, revokedAt: null },
    });
    if (!activeGrant) {
      await prisma.userRoleAssignment.create({
        data: { userId: user.id, roleId: role.id },
      });
    }
  }
  return { accessToken, userId: user.id };
}

/** Place + issue + check + deliver + acknowledge — an ACTIVE policy whose
 * placed quote carries `commissionRatePercent = 12` and whose `issuedPremium`
 * is `120000.000` (so the #31 invoice nets a `14400.000` commission). */
async function activePolicy(
  app: INestApplication<App>,
  placerToken: string,
  checkerToken: string,
  ownerUserId: string,
  tag: string,
  /** Place the policy with a specific insurer instead of a fresh master-linked
   *  one. Only the office-local payables test needs this — every other caller
   *  wants the default, which is why it is an override rather than a required
   *  argument. */
  insurerOverride?: { id: string },
): Promise<{ policyId: string; customerId: string }> {
  const rand = Math.random().toString(36).slice(2, 8);
  const customer = await prisma.customer.create({
    data: {
      customerType: 'CORPORATE',
      legalName: `Invoice E2E ${tag} ${rand}`,
      ownerUserId,
    },
  });
  const riskProfile = await prisma.riskProfile.create({
    data: { customerId: customer.id, siteLabel: 'HQ' },
  });
  const program = await prisma.insuranceProgram.create({
    data: { riskProfileId: riskProfile.id, status: 'FINALIZED' },
  });
  const opportunity = await prisma.opportunity.create({
    data: {
      customerId: customer.id,
      insuranceProgramId: program.id,
      status: 'COMPARISON_BUILT',
    },
  });
  const rfq = await prisma.rFQ.create({
    data: {
      /* the schema default of nine left this column — module 5, owner decision 211 answer 5 */
      followUpThresholdDays: 9,
      opportunityId: opportunity.id,
      insuranceLine: 'Property All Risks',
    },
  });
  const insurer =
    insurerOverride ?? (await makeInsurer(`Invoice E2E ${tag} ins ${rand}`));
  await prisma.rFQInsurer.create({
    data: {
      rfqId: rfq.id,
      insurerId: insurer.id,
      status: 'SENT',
      // OWNER DECISION 167/11 — a SENT row carries its send time, and
      // `RFQInsurer_sent_carries_its_time` refuses it otherwise. `sentAt` used to come from a
      // column DEFAULT; that default is gone, because the application stamps it when an officer
      // marks the request sent. A fixture naming the status has to name the time too.
      sentAt: new Date(),
    },
  });

  const quote = await request(app.getHttpServer())
    .post('/quotations')
    .set(bearer(placerToken))
    .send({
      rfqId: rfq.id,
      insurerId: insurer.id,
      premium: '120000.000',
      commissionRatePercent: '12',
    })
    .expect(201);
  const drafted = await request(app.getHttpServer())
    .post('/recommendations')
    .set(bearer(placerToken))
    .send({
      opportunityId: opportunity.id,
      recommendedQuotationId: (quote.body as QuotationChainBody).current.id,
      rationale: 'A long enough written summary to pass the length check.',
      rationaleFactors: FACTORS,
    })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/recommendations/${(drafted.body as { id: string }).id}/send`)
    .set(bearer(placerToken))
    .expect(201);
  await request(app.getHttpServer())
    .post('/client-decisions')
    .set(bearer(placerToken))
    .send({
      opportunityId: opportunity.id,
      decision: 'ACCEPT',
      evidenceType: 'e-signature',
      evidenceRef: `inv-${tag}`,
    })
    .expect(201);

  const placed = await request(app.getHttpServer())
    .post('/policies')
    .set(bearer(placerToken))
    .send({
      opportunityId: opportunity.id,
      inceptionDate: '2026-10-01',
      expiryDate: '2027-10-01',
    })
    .expect(201);
  const policyId = (placed.body as PolicyBody).id;
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/issuance`)
    .set(bearer(placerToken))
    .send({
      policyNumber: `POL-INV-${Date.now()}-${rand}`,
      issuedPremium: '120000.000',
      schedule: ISSUED_SCHEDULE,
      documents: [],
      ...ISSUANCE_RULES,
    })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/checking`)
    .set(bearer(checkerToken))
    .send({ requestedCoverage: ISSUED_SCHEDULE })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/delivery`)
    .set(bearer(placerToken))
    .send({ method: 'courier', recipient: 'Acme Risk Dept' })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/policies/${policyId}/delivery/acknowledge-receipt`)
    .set(bearer(placerToken))
    .send({})
    .expect(201);
  return { policyId, customerId: customer.id };
}

describe('Premium Billing / Invoice (e2e) — backlog Part C #31', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  it('raises a premium invoice — premium carried, commission auto-netted, total computed — and reads it back; a non-finance actor is 403', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'inv-fin', 'FINANCE_COLLECTIONS_OFFICER');

    const { policyId, customerId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'raise',
    );

    // the placer (SALES + PLACEMENT, no finance perm) cannot raise or read
    await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(plc.accessToken))
      .send({ policyId, taxAmount: '9600.000', dueDate: isoDaysAhead(30) })
      .expect(403);
    await request(app.getHttpServer())
      .get(`/invoices?policyId=${policyId}`)
      .set(bearer(plc.accessToken))
      .expect(403);

    // a past due date and one more than a year out are both 422 (new-invoice
    // window check) — no invoice exists yet on this policy
    await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({ policyId, taxAmount: '9600.000', dueDate: isoDaysAhead(-2) })
      .expect(422);
    await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({ policyId, taxAmount: '9600.000', dueDate: isoDaysAhead(400) })
      .expect(422);

    // MODULE 9 (241/2, 225): the commission is by the rate written for the day of issue, never by the quotation.
    const rateMgr = await makeUser(
      app,
      'inv-rate-mgr',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const { insurerId, insuranceLine } = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { insurerId: true, insuranceLine: true },
    });
    await request(app.getHttpServer())
      .post('/commission/agreements')
      .set(bearer(rateMgr.accessToken))
      .send({
        insurerId,
        insuranceLine,
        ratePercent: '12',
        effectiveFrom: '2026-01-01',
      })
      .expect(201);

    const raised = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({
        policyId,
        taxAmount: '9600.000',
        feesAmount: '150.000',
        dueDate: isoDaysAhead(30),
      })
      .expect(201);
    const inv = raised.body as InvoiceBody;
    expect(inv.invoiceType).toBe('new_business_premium');
    expect(inv.customerId).toBe(customerId);
    expect(inv.premiumAmount).toBe('120000.000'); // carried from issuedPremium
    expect(inv.commissionAmount).toBe('14400.000'); // 120000 * 12%
    expect(inv.taxAmount).toBe('9600.000');
    expect(inv.feesAmount).toBe('150.000');
    expect(inv.totalAmount).toBe('129750.000'); // 120000 + 9600 + 150
    expect(inv.currency).toBe('JOD');
    expect(inv.status).toBe('INVOICED');

    const got = await request(app.getHttpServer())
      .get(`/invoices/${inv.id}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((got.body as InvoiceBody).id).toBe(inv.id);

    const listed = await request(app.getHttpServer())
      .get(`/invoices?policyId=${policyId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    /*
     * ⚠️ THE ENVELOPE — corrected with decision 167/13. This read
     * `(listed.body as InvoiceBody[]).map(...)` against a bare array; every branch of the route now
     * answers in ONE shape (`/policies`' own rule), so a caller never has to ask which it got. The
     * id asserted is unchanged.
     */
    expect(
      (listed.body as { items: InvoiceBody[] }).items.map((r) => r.id),
    ).toEqual([inv.id]);

    // exactly one CREATE Invoice audit row for this invoice
    const auditRows = await prisma.auditLogEntry.findMany({
      where: {
        entityType: 'Invoice',
        action: 'CREATE',
        entityId: inv.id,
      },
    });
    expect(auditRows).toHaveLength(1);
    expect(JSON.stringify(auditRows[0]?.afterValue)).toContain('129750.000');

    /*
     * 🔴 CORRECTED IN BOTH DIRECTIONS, NOT DELETED — DECISION 167/13.
     *
     * This asserted that a book-wide read is a 400, «that is Process 33's report». It was right
     * about the route as it stood, and measured 2026-11-28 that report is **one row per CUSTOMER**
     * with an invoice COUNT and no invoice id — so it could not be the surface a finance officer
     * uses to find the invoice they are collecting on. The refusal answered a REPORTING question;
     * decision 167/13 asks an OPERATIONAL one, and `/invoices` is the screen it put there.
     *
     * ⟶ So the book-wide read ANSWERS now, with the office's own invoices and the display names
     *   a table needs — and the refusal that REMAINS is the one that was always the real
     *   ambiguity: both scopes at once.
     */
    const bookWide = await request(app.getHttpServer())
      .get('/invoices')
      .set(bearer(fin.accessToken))
      .expect(200);
    const page = bookWide.body as {
      items: (InvoiceBody & {
        customerLegalName?: string;
        policyNumber?: string | null;
        insurerName?: string | null;
      })[];
      total: number;
      page: number;
      pageSize: number;
    };
    expect(page.items.map((r) => r.id)).toContain(inv.id);
    expect(page.total).toBeGreaterThan(0);

    /*
     * ⛔ AND EVERY ROW NAMES ITS CUSTOMER, which is the whole of decision 167/13: no uuid is
     * typed or shown. Asserted ON THE WIRE, because the web interface is hand-copied over HTTP and
     * TypeScript cannot see across it — the lesson #80 paid for twice.
     */
    const mine = page.items.find((r) => r.id === inv.id);
    expect(
      mine?.customerLegalName,
      'the row must NAME its customer',
    ).toBeTruthy();
    expect(mine?.policyNumber, 'the row must NAME its policy').toBeTruthy();
    expect(mine?.insurerName, 'the row must NAME its insurer').toBeTruthy();

    // ⛔ BOTH SCOPES AT ONCE IS STILL REFUSED — two different questions.
    await request(app.getHttpServer())
      .get(`/invoices?policyId=${policyId}&customerId=${customerId}`)
      .set(bearer(fin.accessToken))
      .expect(400);
  });

  it('Part F item #7 — generates a bilingual invoice PDF on demand, gated on the flat client-accounting.read permission (no per-customer scoping)', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'invdoc-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'invdoc-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(
      app,
      'invdoc-fin',
      'FINANCE_COLLECTIONS_OFFICER',
    );
    // client-accounting.read is also granted to MANAGER/EXEC/AUDITOR —
    // exercised here to prove the permission is genuinely book-wide, not
    // owner-scoped (unlike Policy/ComparisonMatrix/Recommendation's own
    // document endpoints).
    const auditor = await makeUser(app, 'invdoc-aud', 'EXTERNAL_AUDITOR');
    const noPerm = await makeUser(
      app,
      'invdoc-none',
      'DATA_PROTECTION_OFFICER',
    );

    const { policyId, customerId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'doc',
    );
    // AR is prisma's own default customer languagePreference — set
    // explicitly so the default-language assertion below is not relying
    // on an unstated default.
    await prisma.customer.update({
      where: { id: customerId },
      data: { languagePreference: 'AR' },
    });

    const raised = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({
        policyId,
        taxAmount: '9600.000',
        feesAmount: '150.000',
        dueDate: isoDaysAhead(30),
      })
      .expect(201);
    const invoiceId = (raised.body as InvoiceBody).id;

    // forbidden without client-accounting.read
    await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}/document`)
      .set(bearer(noPerm.accessToken))
      .expect(403);

    // unknown invoice -> 404
    await request(app.getHttpServer())
      .get('/invoices/11111111-1111-4111-8111-111111111111/document')
      .set(bearer(fin.accessToken))
      .expect(404);

    // default: AR customer -> a real PDF, no explicit language needed
    const arDefault = await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}/document`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect(arDefault.headers['content-type']).toContain('application/pdf');
    const arBuffer = arDefault.body as Buffer;
    expect(arBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');

    // an Auditor (book-wide client-accounting.read, no ownership relation
    // to this customer at all) reaches it too — proving the permission is
    // genuinely flat, not scoped
    const auditorRes = await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}/document`)
      .set(bearer(auditor.accessToken))
      .expect(200);
    expect((auditorRes.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );

    // explicit override: AR customer, ask for EN anyway
    const overridden = await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}/document?language=EN`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((overridden.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );

    // DUAL renders genuinely more content than a single-language document
    const dual = await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}/document?language=DUAL`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const dualBuffer = dual.body as Buffer;
    expect(dualBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(dualBuffer.length).toBeGreaterThan(arBuffer.length);

    // an invalid language value 400s (class-validator @IsIn)
    await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}/document?language=FR`)
      .set(bearer(fin.accessToken))
      .expect(400);

    // collect the invoice, then the receipt appears on the document too
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        method: 'bank_transfer',
        reference: 'E2E-REF-549',
      })
      .expect(201);
    const withReceipt = await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}/document`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((withReceipt.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );
  }, 45000);

  it('is write-once: a byte-identical re-post resumes the same invoice, and any changed figure (or due date) is a 409', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv2-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv2-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'inv2-fin', 'FINANCE_COLLECTIONS_OFFICER');
    const { policyId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'wonce',
    );

    const body = {
      policyId,
      taxAmount: '9600.000',
      feesAmount: '150.000',
      dueDate: isoDaysAhead(30),
    };
    const first = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send(body)
      .expect(201);
    const resumed = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send(body)
      .expect(201);
    expect((resumed.body as InvoiceBody).id).toBe(
      (first.body as InvoiceBody).id,
    );

    await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({ ...body, feesAmount: '999.000' })
      .expect(409);

    // a changed due date on an already-billed policy is also a 409 (the
    // figures-and-date match gate runs before the window check)
    await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({ ...body, dueDate: isoDaysAhead(45) })
      .expect(409);

    // still exactly one invoice on the policy
    const listed = await request(app.getHttpServer())
      .get(`/invoices?policyId=${policyId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    // ⚠️ The ENVELOPE — decision 167/13. CI's first run had not reached this one; a grep over
    // `apps/api/test` for the route found it, which is the check that should have come first.
    expect((listed.body as { items: InvoiceBody[] }).items).toHaveLength(1);
  });

  it('runs the full collection cycle: receipt -> reconcile -> remittance, with a client-funds ledger entry at each money movement (Part C #32)', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv3-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv3-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'inv3-fin', 'FINANCE_COLLECTIONS_OFFICER');
    const { policyId, customerId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'cycle',
    );

    const raised = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({
        policyId,
        taxAmount: '9600.000',
        feesAmount: '150.000',
        dueDate: isoDaysAhead(30),
      })
      .expect(201);
    const invoiceId = (raised.body as InvoiceBody).id;
    // total = 120000 + 9600 + 150
    expect((raised.body as InvoiceBody).totalAmount).toBe('129750.000');

    // the placer (no finance perm) cannot drive any cycle step
    for (const path of ['receipt', 'reconcile', 'remittance']) {
      await request(app.getHttpServer())
        .post(`/invoices/${invoiceId}/${path}`)
        .set(bearer(plc.accessToken))
        .send(path === 'reconcile' ? undefined : { amount: '129750.000' })
        .expect(403);
    }

    // reconcile / remittance are 422 before there is a receipt
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/reconcile`)
      .set(bearer(fin.accessToken))
      .expect(422);
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/remittance`)
      .set(bearer(fin.accessToken))
      .send(transferToday())
      .expect(422);

    // 1a. A SHORT payment is a legitimate instalment (partial payments,
    //     IMPROVEMENTS.md §3.4) — the money is booked but the invoice stays
    //     INVOICED, which is what keeps it on the #33 ageing report for the
    //     remaining balance and off the #34 payables report.
    const partial = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '100000.000',
        method: 'bank_transfer',
        reference: 'E2E-REF-679',
      })
      .expect(201);
    expect((partial.body as InvoiceBody).status).toBe('INVOICED');
    expect((partial.body as InvoiceBody).collectedAmount).toBe('100000.000');
    expect((partial.body as InvoiceBody).outstandingAmount).toBe('29750.000');
    expect((partial.body as InvoiceBody).fullyCollected).toBe(false);

    // An OVER payment is still a 422 — never a silent write-off. 15,350 is
    // outstanding, so 20,000 would overshoot the invoiced total.
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '30000.000',
        method: 'bank_transfer',
        reference: 'E2E-REF-691',
      })
      .expect(422);

    // 1b. the instalment that settles the balance -> COLLECTED. It carries a
    //     payment `reference`, which is what makes a retry of THIS call
    //     idempotent (asserted below).
    const collected = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '29750.000',
        method: 'bank_transfer',
        reference: 'BANK-REF-FINAL',
      })
      .expect(201);
    expect((collected.body as InvoiceBody).status).toBe('COLLECTED');
    expect((collected.body as InvoiceBody).collectedAmount).toBe('129750.000');
    expect((collected.body as InvoiceBody).outstandingAmount).toBe('0.000');
    expect((collected.body as InvoiceBody).fullyCollected).toBe(true);
    expect((collected.body as InvoiceBody).receipts).toHaveLength(2);

    // A further receipt on a settled invoice is an over payment -> 422.
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '1.000',
        method: 'bank_transfer',
        reference: 'E2E-REF-716',
      })
      .expect(422);

    // Idempotent RETRY: the same payment reference resumes the same receipt
    // rather than booking a second instalment. Since an invoice may legitimately
    // take several receipts of the same amount, the reference — not the figures
    // — is what distinguishes a retry from a genuine second payment.
    const collectedAgain = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '29750.000',
        method: 'bank_transfer',
        reference: 'BANK-REF-FINAL',
      })
      .expect(201);
    expect((collectedAgain.body as InvoiceBody).receipts).toHaveLength(2);
    expect((collectedAgain.body as InvoiceBody).receipt?.id).toBe(
      (collected.body as InvoiceBody).receipt?.id,
    );

    // The same reference with a DIFFERENT amount is a 409 — a recorded receipt
    // is never amended.
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        method: 'bank_transfer',
        amount: '99.000',
        reference: 'BANK-REF-FINAL',
      })
      .expect(409);

    // 2. reconcile -> RECONCILED (idempotent)
    const reconciled = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/reconcile`)
      .set(bearer(fin.accessToken))
      .expect(201);
    expect((reconciled.body as InvoiceBody).status).toBe('RECONCILED');
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/reconcile`)
      .set(bearer(fin.accessToken))
      .expect(201);

    // 3. remittance -> REMITTED. What goes is the insurer's whole share: the premium with its tax
    //    and its fees (module 8, owner decision 241/1), on the real day and under its reference.
    const transfer = transferToday();
    const remitted = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/remittance`)
      .set(bearer(fin.accessToken))
      .send(transfer)
      .expect(201);
    expect((remitted.body as InvoiceBody).status).toBe('REMITTED');
    expect((remitted.body as InvoiceBody).remittance?.amount).toBe(
      '129750.000',
    );
    // The same transfer sent again is the same transfer.
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/remittance`)
      .set(bearer(fin.accessToken))
      .send(transfer)
      .expect(201);
    // Another transfer for an instalment that has wholly gone is refused, and says so.
    const again = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/remittance`)
      .set(bearer(fin.accessToken))
      .send(transferToday())
      .expect(409);
    expect((again.body as { code?: string }).code).toBe(
      'REMITTANCE_ALREADY_SENT',
    );

    // exactly three TRANSITION audit rows for this invoice
    const transitions = await prisma.auditLogEntry.findMany({
      where: {
        entityType: 'Invoice',
        action: 'TRANSITION',
        entityId: invoiceId,
      },
    });
    expect(transitions).toHaveLength(3);

    // TWO receipts — the two instalments above — and no more. The retries and
    // the over-payment attempts each booked nothing: with `Receipt.invoiceId`
    // no longer UNIQUE, this count is the real evidence that the serialised
    // write + the reference idempotency key hold the line.
    expect(await prisma.receipt.count({ where: { invoiceId } })).toBe(2);

    // Client money is written exactly once per movement, with its two sides (Part 7.3; module 7).
    const movements = await prisma.moneyMovement.findMany({
      where: { customerId },
      orderBy: { recordedAt: 'asc' },
    });
    expect(
      movements.map((m) => [m.fromSide, m.toSide, m.amount.toFixed(3)]),
    ).toEqual([
      ['CUSTOMER', 'TRUST_ACCOUNT', '100000.000'],
      ['CUSTOMER', 'TRUST_ACCOUNT', '29750.000'],
      ['TRUST_ACCOUNT', 'INSURER', '129750.000'],
    ]);
  });

  it('serves the client accounts-receivable / ageing report — outstanding while unpaid, bucketed by dueDate vs asOf, gone once collected (Part C #33)', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv4-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv4-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'inv4-fin', 'FINANCE_COLLECTIONS_OFFICER');
    const { policyId, customerId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'ageing',
    );

    const raised = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({
        policyId,
        taxAmount: '9600.000',
        feesAmount: '150.000',
        dueDate: isoDaysAhead(30),
      })
      .expect(201);
    const invoiceId = (raised.body as InvoiceBody).id;

    // a non-finance actor cannot read the report
    await request(app.getHttpServer())
      .get('/client-accounting/ageing')
      .set(bearer(plc.accessToken))
      .expect(403);

    // a future asOf is a 422
    await request(app.getHttpServer())
      .get(`/client-accounting/ageing?asOf=${isoDaysAhead(2)}`)
      .set(bearer(fin.accessToken))
      .expect(422);

    // scoped to this customer: one outstanding invoice, due in 30 days -> current
    const current = await request(app.getHttpServer())
      .get(`/client-accounting/ageing?customerId=${customerId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const curBody = current.body as AgeingReport;
    expect(curBody.currency).toBe('JOD');
    expect(curBody.rows).toHaveLength(1);
    expect(curBody.rows[0]).toMatchObject({
      customerId,
      current: '129750.000',
      d1_30: '0.000',
      d31_60: '0.000',
      d61_90: '0.000',
      d90_plus: '0.000',
      outstandingTotal: '129750.000',
      invoiceCount: 1,
    });
    expect(curBody.rows[0]?.oldestDaysOverdue).toBeLessThanOrEqual(0);
    expect(curBody.totals).toMatchObject({
      outstandingTotal: '129750.000',
      invoiceCount: 1,
      customerCount: 1,
    });

    // an asOf before the invoice was raised -> it did not exist yet -> absent
    const beforeItExisted = await request(app.getHttpServer())
      .get(`/client-accounting/ageing?customerId=${customerId}&asOf=2020-01-01`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((beforeItExisted.body as AgeingReport).rows).toHaveLength(0);

    // backdate the due date 45 days -> the same balance now ages into d31_60
    const overdueSince = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        dueDate: overdueSince,
        instalments: {
          updateMany: { where: {}, data: { dueDate: overdueSince } },
        },
      },
    });
    const aged = await request(app.getHttpServer())
      .get(`/client-accounting/ageing?customerId=${customerId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const agedRow = (aged.body as AgeingReport).rows[0];
    expect(agedRow).toMatchObject({
      current: '0.000',
      d1_30: '0.000',
      d31_60: '129750.000',
      d61_90: '0.000',
      d90_plus: '0.000',
      outstandingTotal: '129750.000',
    });
    expect(agedRow?.oldestDaysOverdue).toBeGreaterThanOrEqual(44);
    expect(agedRow?.oldestDaysOverdue).toBeLessThanOrEqual(46);

    // collect it in full -> no longer outstanding
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        method: 'bank_transfer',
        reference: 'E2E-REF-906',
      })
      .expect(201);
    const settled = await request(app.getHttpServer())
      .get(`/client-accounting/ageing?customerId=${customerId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const settledBody = settled.body as AgeingReport;
    expect(settledBody.rows).toHaveLength(0);
    expect(settledBody.totals).toMatchObject({
      outstandingTotal: '0.000',
      invoiceCount: 0,
      customerCount: 0,
    });

    // an unknown customer scope is simply empty
    const unknown = await request(app.getHttpServer())
      .get(
        '/client-accounting/ageing?customerId=00000000-0000-4000-8000-000000000000',
      )
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((unknown.body as AgeingReport).rows).toHaveLength(0);
  });

  it('serves the insurer accounts-payable report — owed once collected & unremitted, moved to remitted once paid (Part C #34)', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv5-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv5-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'inv5-fin', 'FINANCE_COLLECTIONS_OFFICER');
    const { policyId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'payables',
    );
    const policy = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { insurerId: true },
    });
    const insurerId = policy.insurerId;

    const raised = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({
        policyId,
        taxAmount: '9600.000',
        feesAmount: '150.000',
        dueDate: isoDaysAhead(30),
      })
      .expect(201);
    const invoiceId = (raised.body as InvoiceBody).id;

    // a non-finance actor cannot read the report
    await request(app.getHttpServer())
      .get('/insurer-accounting/payables')
      .set(bearer(plc.accessToken))
      .expect(403);
    // a future asOf is a 422
    await request(app.getHttpServer())
      .get(`/insurer-accounting/payables?asOf=${isoDaysAhead(2)}`)
      .set(bearer(fin.accessToken))
      .expect(422);

    // nothing collected yet -> the insurer is not in the report
    const dry = await request(app.getHttpServer())
      .get(`/insurer-accounting/payables?insurerId=${insurerId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((dry.body as InsurerPayablesReport).rows).toHaveLength(0);

    // collect the client's premium (-> COLLECTED) but do not remit yet
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        method: 'bank_transfer',
        reference: 'E2E-REF-987',
      })
      .expect(201);

    const owed = await request(app.getHttpServer())
      .get(`/insurer-accounting/payables?insurerId=${insurerId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const owedBody = owed.body as InsurerPayablesReport;
    expect(owedBody.currency).toBe('JOD');
    expect(owedBody.rows).toHaveLength(1);
    expect(owedBody.rows[0]).toMatchObject({
      insurerId,
      outstandingAmount: '129750.000', // the premium with its tax and its fees
      outstandingCount: 1,
      remittedAmount: '0.000',
      remittedCount: 0,
    });
    expect(owedBody.rows[0]?.oldestDaysOutstanding).toBeGreaterThanOrEqual(0);
    expect(owedBody.rows[0]?.oldestDaysOutstanding).toBeLessThanOrEqual(1);
    expect(owedBody.totals).toMatchObject({
      outstandingAmount: '129750.000',
      outstandingCount: 1,
      remittedAmount: '0.000',
      remittedCount: 0,
      insurerCount: 1,
    });

    // as at a date before the receipt: nothing was collected -> not in the report
    const past = await request(app.getHttpServer())
      .get(
        `/insurer-accounting/payables?insurerId=${insurerId}&asOf=2020-01-01`,
      )
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((past.body as InsurerPayablesReport).rows).toHaveLength(0);

    // reconcile + remit -> the obligation moves from outstanding to remitted
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/reconcile`)
      .set(bearer(fin.accessToken))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/remittance`)
      .set(bearer(fin.accessToken))
      .send(transferToday())
      .expect(201);

    const remitted = await request(app.getHttpServer())
      .get(`/insurer-accounting/payables?insurerId=${insurerId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const remittedBody = remitted.body as InsurerPayablesReport;
    expect(remittedBody.rows[0]).toMatchObject({
      insurerId,
      outstandingAmount: '0.000',
      outstandingCount: 0,
      oldestCollectedAt: null,
      oldestDaysOutstanding: -1,
      remittedAmount: '129750.000',
      remittedCount: 1,
    });
    expect(remittedBody.totals).toMatchObject({
      outstandingAmount: '0.000',
      remittedAmount: '129750.000',
      remittedCount: 1,
      insurerCount: 1,
    });

    // an unknown insurer scope is simply empty
    const unknownIns = await request(app.getHttpServer())
      .get(
        '/insurer-accounting/payables?insurerId=00000000-0000-4000-8000-000000000000',
      )
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((unknownIns.body as InsurerPayablesReport).rows).toHaveLength(0);
  });

  it('Process 34 — an OFFICE-LOCAL insurer appears in the payables report, with its own name', async () => {
    // The regression this test exists for, and the worst failure shape available.
    //
    // The report is raw SQL, and its join to `InsurerMaster` was INNER because
    // every `Insurer` row had a master. Insurer management made that link
    // nullable, so an INNER join now silently DROPS every invoice whose insurer is
    // office-local: a financial report quietly missing rows, with no error and
    // nothing to notice. The fix is a LEFT join with
    // `COALESCE(im."legalName", ins."legalName")`.
    //
    // Both directions are asserted in one walk — a local insurer and a
    // master-linked one, each with a collected invoice — so the COALESCE is proven
    // to pick the right source rather than merely to compile.
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv34l-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv34l-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(
      app,
      'inv34l-fin',
      'FINANCE_COLLECTIONS_OFFICER',
    );

    const rand = Math.random().toString(36).slice(2, 8);
    // NOT torn down, and deliberately so: this insurer ends up under a policy,
    // an invoice and a receipt, and this file leaves its whole fixture chain
    // behind like every other test in it (customers, programmes, policies).
    // Deleting just the insurer is impossible — `Policy_insurerId_fkey` is
    // RESTRICT — and deleting the chain would be inconsistent with the file.
    //
    // Harmless: it is master-linked-shaped in every way that matters to other
    // specs, stays ACTIVE, and the only assertions about picker contents elsewhere
    // are `toContain` / `not.toContain` on their own fixtures rather than exact
    // lists. The insurers created purely to be LISTED are swept, in
    // `insurer-permissions.e2e-spec.ts` and `insurer-deactivation.e2e-spec.ts`.
    const local = await makeLocalInsurer(`Wadi Rum Mutual ${rand}`, {
      legalNameAr: `وادي رم التعاونية ${rand}`,
    });
    const linked = await makeInsurer(`Petra Insurance ${rand}`);

    for (const insurer of [local, linked]) {
      const { policyId } = await activePolicy(
        app,
        plc.accessToken,
        chk.accessToken,
        plc.userId,
        'payables-local',
        insurer,
      );
      const raised = await request(app.getHttpServer())
        .post('/invoices')
        .set(bearer(fin.accessToken))
        .send({
          policyId,
          taxAmount: '9600.000',
          feesAmount: '150.000',
          dueDate: isoDaysAhead(30),
        })
        .expect(201);
      // Collect the premium IN FULL — the report only shows an obligation once
      // the client's money is whole.
      await request(app.getHttpServer())
        .post(`/invoices/${(raised.body as InvoiceBody).id}/receipt`)
        .set(bearer(fin.accessToken))
        .send({
          amount: '129750.000',
          method: 'bank_transfer',
          reference: `E2E-LOCAL-${rand}`,
        })
        .expect(201);
    }

    // The local insurer: present, and named from its OWN row.
    const localRow = await request(app.getHttpServer())
      .get(`/insurer-accounting/payables?insurerId=${local.id}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const localBody = localRow.body as InsurerPayablesReport;
    expect(
      localBody.rows,
      'an office-local insurer must not be dropped from a financial report',
    ).toHaveLength(1);
    expect(localBody.rows[0]).toMatchObject({
      insurerId: local.id,
      insurerName: local.name,
      outstandingAmount: '129750.000',
      outstandingCount: 1,
    });

    // The master-linked insurer: still present, still named from the GLOBAL
    // catalogue. Proves the COALESCE picks the master when there is one.
    const linkedRow = await request(app.getHttpServer())
      .get(`/insurer-accounting/payables?insurerId=${linked.id}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const linkedBody = linkedRow.body as InsurerPayablesReport;
    expect(linkedBody.rows).toHaveLength(1);
    expect(linkedBody.rows[0]).toMatchObject({
      insurerId: linked.id,
      insurerName: linked.name,
    });

    // And unscoped, both are in the same report with distinct names — the case an
    // INNER join would silently halve.
    const all = await request(app.getHttpServer())
      .get('/insurer-accounting/payables')
      .set(bearer(fin.accessToken))
      .expect(200);
    const names = (all.body as InsurerPayablesReport).rows
      .filter((r) => r.insurerId === local.id || r.insurerId === linked.id)
      .map((r) => r.insurerName)
      .sort();
    expect(names).toEqual([local.name, linked.name].sort());
  });

  it('Process 38 — records approved payment channels and threads them through the collection cycle', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv38-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv38-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'inv38-fin', 'FINANCE_COLLECTIONS_OFFICER');
    const { policyId, customerId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'chan',
    );
    const policyRow = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { insurerId: true },
    });
    const insurerId = policyRow.insurerId;

    // a non-Finance actor cannot maintain the channel list
    await request(app.getHttpServer())
      .post('/payment-channels')
      .set(bearer(plc.accessToken))
      .send({
        ownerType: 'customer',
        customerId,
        channelType: 'bank_transfer',
        label: 'x',
      })
      .expect(403);

    // a full account/card number in the free-text label or bankName -> 400
    // (the shared DTO guard — accountLast4 is the only governed bank fragment)
    await request(app.getHttpServer())
      .post('/payment-channels')
      .set(bearer(fin.accessToken))
      .send({
        ownerType: 'customer',
        customerId,
        channelType: 'bank_transfer',
        // 16 digits — see the guard's 12-digit floor (ISO/IEC 7812).
        label: 'Client account 0123456789012345',
      })
      .expect(400);
    await request(app.getHttpServer())
      .post('/payment-channels')
      .set(bearer(fin.accessToken))
      .send({
        ownerType: 'customer',
        customerId,
        channelType: 'bank_transfer',
        label: 'Client — Cairo Amman JOD',
        bankName: 'Cairo Amman Bank IBAN JO94CBJO0010000000000131000302',
      })
      .expect(400);

    // Finance adds an approved customer channel + an insurer channel
    const custChan = await request(app.getHttpServer())
      .post('/payment-channels')
      .set(bearer(fin.accessToken))
      .send({
        ownerType: 'customer',
        customerId,
        channelType: 'bank_transfer',
        label: 'Client — Cairo Amman JOD',
        bankName: 'Cairo Amman Bank',
        accountLast4: '4321',
      })
      .expect(201);
    const custChanId = (custChan.body as PaymentChannelBody).id;
    expect((custChan.body as PaymentChannelBody).isActive).toBe(true);
    expect((custChan.body as PaymentChannelBody).accountLast4).toBe('4321');

    const insChan = await request(app.getHttpServer())
      .post('/payment-channels')
      .set(bearer(fin.accessToken))
      .send({
        ownerType: 'insurer',
        insurerId,
        channelType: 'bank_transfer',
        label: 'Insurer settlement',
      })
      .expect(201);
    const insChanId = (insChan.body as PaymentChannelBody).id;

    // a disabled channel is rejected — make one, disable it, try to use it
    const deadChan = await request(app.getHttpServer())
      .post('/payment-channels')
      .set(bearer(fin.accessToken))
      .send({
        ownerType: 'customer',
        customerId,
        channelType: 'cash',
        label: 'Old petty-cash route',
      })
      .expect(201);
    const deadChanId = (deadChan.body as PaymentChannelBody).id;
    const disabled = await request(app.getHttpServer())
      .post(`/payment-channels/${deadChanId}/disable`)
      .set(bearer(fin.accessToken))
      .expect(201);
    expect((disabled.body as PaymentChannelBody).status).toBe('disabled');
    // disable is idempotent
    await request(app.getHttpServer())
      .post(`/payment-channels/${deadChanId}/disable`)
      .set(bearer(fin.accessToken))
      .expect(201);

    // raise the invoice
    const raised = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({
        policyId,
        taxAmount: '9600.000',
        feesAmount: '150.000',
        dueDate: isoDaysAhead(30),
      })
      .expect(201);
    const invoiceId = (raised.body as InvoiceBody).id;

    // a receipt against a disabled channel -> 422
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        paymentChannelId: deadChanId,
        reference: 'E2E-REF-1193',
      })
      .expect(422);
    // a receipt against the INSURER channel (wrong owner) -> 422
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        paymentChannelId: insChanId,
        reference: 'E2E-REF-1199',
      })
      .expect(422);
    /*
     * ROW 23 — THE FOURTH CHECK, which was the only one of the four with no test.
     * Added 2026-11-06 (module 0-c batch 6b).
     *
     * `assertReceiptChannelUsable` makes four refusals: wrong owner, disabled, **wrong currency**,
     * and a caller `method` contradicting the channel's type. The other three are asserted above
     * and below; the currency one had never run.
     *
     * AND IT IS REACHABLE ONLY THROUGH THE ONE DOOR ROW 20 DELIBERATELY LEFT OPEN. Batch 6 closed
     * non-JOD at the quotation, so every Policy and Invoice is JOD — but
     * `PaymentChannel.currency` was explicitly NOT closed, because a channel describes a BANK
     * ACCOUNT the office receives into rather than an amount that is ever summed into a premium
     * total, and an office may legitimately hold a foreign-currency account. That decision is what
     * makes this check both meaningful and testable: a USD account cannot settle a JOD invoice.
     */
    const usdChan = await request(app.getHttpServer())
      .post('/payment-channels')
      .set(bearer(fin.accessToken))
      .send({
        ownerType: 'customer',
        customerId,
        channelType: 'bank_transfer',
        label: 'Foreign-currency account',
        currency: 'USD',
      })
      .expect(201);
    const usdChanId = (usdChan.body as PaymentChannelBody).id;
    const currencyRefusal = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        paymentChannelId: usdChanId,
        reference: 'E2E-REF-USD-1',
      })
      .expect(422);
    // The MESSAGE, not just the status: three of these four refusals are 422, so a status alone
    // cannot say which control refused — the same reasoning `retention-disposal.e2e-spec.ts`
    // records about its own 403 collision.
    expect(JSON.stringify(currencyRefusal.body)).toContain('USD channel');

    // an explicit method conflicting with the channel type -> 422
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        method: 'cheque',
        paymentChannelId: custChanId,
        reference: 'E2E-REF-1205',
      })
      .expect(422);

    // a clean receipt against the approved customer channel: method derived
    const collected = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        paymentChannelId: custChanId,
        reference: 'BANK-REF-1',
      })
      .expect(201);
    expect((collected.body as InvoiceBody).receipt?.paymentChannelId).toBe(
      custChanId,
    );
    expect((collected.body as InvoiceBody).receipt?.method).toBe(
      'bank_transfer',
    );

    // Since partial payments landed, the figures alone can no longer tell a
    // retry from a genuine second instalment, so the client's payment
    // `reference` is the idempotency key. Same reference + DIFFERENT channel
    // -> 409 (a recorded receipt is not amended).
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        method: 'bank_transfer',
        amount: '129750.000',
        reference: 'BANK-REF-1',
      })
      .expect(409);
    // byte-identical re-post on the same reference -> idempotent resume
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        amount: '129750.000',
        paymentChannelId: custChanId,
        reference: 'BANK-REF-1',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/reconcile`)
      .set(bearer(fin.accessToken))
      .expect(201);

    // a remittance against the CUSTOMER channel (wrong owner) -> 422
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/remittance`)
      .set(bearer(fin.accessToken))
      .send({ ...transferToday(), paymentChannelId: custChanId })
      .expect(422);

    // a clean remittance against the approved insurer channel
    const remitted = await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/remittance`)
      .set(bearer(fin.accessToken))
      .send({ ...transferToday(), paymentChannelId: insChanId })
      .expect(201);
    expect((remitted.body as InvoiceBody).status).toBe('REMITTED');
    expect((remitted.body as InvoiceBody).remittance?.paymentChannelId).toBe(
      insChanId,
    );

    // the channel list read is Finance-scoped, filterable, and never leaks a
    // full account number (only the last-4 fragment exists)
    const list = await request(app.getHttpServer())
      .get(`/payment-channels?customerId=${customerId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    const rows = list.body as PaymentChannelBody[];
    /*
     * `usdChanId` ADDED 2026-11-06 (row 23). This is an EXACT SET over the customer's channels and
     * it caught an INTENDED addition as the shape change the set exists to catch — the same
     * mechanism this repository recorded when `setByUserId` was projected onto the retention view.
     * The set stays exact rather than being loosened to a `toContain`: a channel appearing here
     * that nobody created is precisely what it is for, and the currency-refusal channel above is a
     * real member of this customer's list.
     */
    expect(rows.map((r) => r.id).sort()).toEqual(
      [custChanId, deadChanId, usdChanId].sort(),
    );
    for (const r of rows) {
      if (r.accountLast4) expect(r.accountLast4.length).toBeLessThanOrEqual(4);
    }

    // audit: a CREATE PaymentChannel row exists and carries no account fragment
    const chanAudit = await prisma.auditLogEntry.findMany({
      where: { entityType: 'PaymentChannel', entityId: custChanId },
    });
    const chanCreate = chanAudit.find((r) => r.action === 'CREATE');
    expect(chanCreate).toBeDefined();

    // THE PROPERTY IS ASSERTED ON THE SNAPSHOT'S OWN KEYS, which is both stronger and not a coin
    // toss. `expect(JSON.stringify(chanAudit)).not.toContain('4321')` went RED IN CI on
    // 2026-10-30 against a correct implementation: an `AuditLogEntry` carries its own `id` plus
    // `entityId`, `userId` and `organizationId` — four uuids, ~125 hex offsets — and every digit
    // of a four-digit needle is hex-valid, so it matched `8b610228-27c1-4321-9c6a-…`. That is the
    // recorded base64-`'99'` class with a longer needle and a bigger haystack.
    //
    // An EXACT KEY SET is the right shape because a leak arrives as an ADDITION: `accountLast4`
    // appearing in the snapshot fails here by name, and so does anything else nobody decided on.
    // ⚠️ `bankName` and `label` are typed, so the row names them and keeps their text beside the trail
    // (owner decision 240): the same eight, counted across the two.
    const { changedFields, ...kept } = chanCreate?.afterValue as {
      changedFields: string[];
    };
    expect(changedFields.sort()).toEqual(['bankName', 'label']);
    expect([...Object.keys(kept), ...changedFields].sort()).toEqual(
      [
        'bankName',
        'channelId',
        'channelType',
        'customerId',
        'insurerId',
        'label',
        'ownerType',
        'status',
      ].sort(),
    );
    const typed = await textsKeptWith(app, [chanCreate!]);
    expect(typed.map((t) => t.field).sort()).toEqual(['bankName', 'label']);
    expect(JSON.stringify(typed)).not.toContain('4321');

    // AND THE FRAGMENT ITSELF, kept rather than traded away — it catches the fragment reaching a
    // field that IS in the set (a label somebody pastes it into). Uuids are stripped first,
    // because they are the only thing in here that can match by accident.
    expect(
      JSON.stringify(chanCreate?.afterValue).replace(
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
        '<uuid>',
      ),
    ).not.toContain('4321');
  });

  it('Process 39 — bank reconciliation: a variance ALWAYS raises an exception, then the investigate/resolve path returns the invoice to the cycle', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv39-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv39-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'inv39-fin', 'FINANCE_COLLECTIONS_OFFICER');
    const mgr = await makeUser(app, 'inv39-mgr', 'BRANCH_DEPARTMENT_MANAGER');
    const { policyId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'recon',
    );

    const raised = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({
        policyId,
        taxAmount: '9600.000',
        feesAmount: '150.000',
        dueDate: isoDaysAhead(30),
      })
      .expect(201);
    const invoiceId = (raised.body as InvoiceBody).id;
    // broker record for reconciliation = the insurer's whole share: premium, tax and fees
    const BROKER_RECORD = '129750.000';

    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        method: 'bank_transfer',
        amount: '129750.000',
        reference: 'E2E-REF-1330',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/reconcile`)
      .set(bearer(fin.accessToken))
      .expect(201);

    // a non-Finance actor cannot run detection
    await request(app.getHttpServer())
      .post('/reconciliation-exceptions/detect')
      .set(bearer(plc.accessToken))
      .send({ lines: [{ invoiceId, insurerStatementAmount: BROKER_RECORD }] })
      .expect(403);

    // a matching statement line reconciles silently — no exception
    const matched = await request(app.getHttpServer())
      .post('/reconciliation-exceptions/detect')
      .set(bearer(fin.accessToken))
      .send({ lines: [{ invoiceId, insurerStatementAmount: BROKER_RECORD }] })
      .expect(201);
    expect((matched.body as { reconciled: number }).reconciled).toBe(1);
    expect(
      (matched.body as { exceptionsRaised: number }).exceptionsRaised,
    ).toBe(0);

    // a variance ALWAYS raises an exception with the EXACT amount, and drives
    // the invoice to EXCEPTION_RAISED
    const detected = await request(app.getHttpServer())
      .post('/reconciliation-exceptions/detect')
      .set(bearer(fin.accessToken))
      .send({
        lines: [{ invoiceId, insurerStatementAmount: '134750.000' }], // +5000
      })
      .expect(201);
    const dBody = detected.body as {
      exceptionsRaised: number;
      results: {
        outcome: string;
        exceptionId?: string;
        varianceAmount?: string;
      }[];
    };
    expect(dBody.exceptionsRaised).toBe(1);
    expect(dBody.results[0]?.outcome).toBe('exception_raised');
    expect(dBody.results[0]?.varianceAmount).toBe('5000.000');
    const exceptionId = dBody.results[0]?.exceptionId as string;

    const invAfterDetect = await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((invAfterDetect.body as InvoiceBody).status).toBe(
      'EXCEPTION_RAISED',
    );

    // re-detect → the same open exception (idempotent), no second row
    const reDetect = await request(app.getHttpServer())
      .post('/reconciliation-exceptions/detect')
      .set(bearer(fin.accessToken))
      .send({ lines: [{ invoiceId, insurerStatementAmount: '134750.000' }] })
      .expect(201);
    expect(
      (reDetect.body as { results: { outcome: string }[] }).results[0]?.outcome,
    ).toBe('exception_exists');

    const listed = await request(app.getHttpServer())
      .get(`/reconciliation-exceptions?invoiceId=${invoiceId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((listed.body as { id: string }[]).map((e) => e.id)).toEqual([
      exceptionId,
    ]);

    // investigate → investigating
    const investigated = await request(app.getHttpServer())
      .post(`/reconciliation-exceptions/${exceptionId}/investigate`)
      .set(bearer(fin.accessToken))
      .expect(201);
    expect((investigated.body as { status: string }).status).toBe(
      'investigating',
    );

    // resolve without resumeInvoiceAs is a 422 while the invoice is EXCEPTION_RAISED
    await request(app.getHttpServer())
      .post(`/reconciliation-exceptions/${exceptionId}/resolve`)
      .set(bearer(mgr.accessToken))
      .send({
        resolutionNote: 'Insurer statement applied an unbilled endorsement.',
      })
      .expect(422);

    // resolve (Manager holds reconciliation-exception.resolve) → resolved, and
    // the invoice returns to RECONCILED (NO figure adjusted — the variance
    // stays recorded on the exception)
    const NOTE =
      'Insurer statement double-counted a prior part-remittance; broker record stands.';
    const resolved = await request(app.getHttpServer())
      .post(`/reconciliation-exceptions/${exceptionId}/resolve`)
      .set(bearer(mgr.accessToken))
      .send({ resolutionNote: NOTE, resumeInvoiceAs: 'RECONCILED' })
      .expect(201);
    const rBody = resolved.body as {
      status: string;
      varianceAmount: string;
      resolutionNote: string;
    };
    expect(rBody.status).toBe('resolved');
    expect(rBody.varianceAmount).toBe('5000.000'); // unchanged
    expect(rBody.resolutionNote).toBe(NOTE);

    const invAfterResolve = await request(app.getHttpServer())
      .get(`/invoices/${invoiceId}`)
      .set(bearer(fin.accessToken))
      .expect(200);
    expect((invAfterResolve.body as InvoiceBody).status).toBe('RECONCILED');

    // the cycle is usable again: the remittance now goes through
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/remittance`)
      .set(bearer(fin.accessToken))
      .send(transferToday())
      .expect(201);

    // idempotent re-resolve
    await request(app.getHttpServer())
      .post(`/reconciliation-exceptions/${exceptionId}/resolve`)
      .set(bearer(mgr.accessToken))
      .send({ resolutionNote: NOTE })
      .expect(201);

    // audit: a CREATE ReconciliationException + a resolve UPDATE carrying the note
    const reconAudit = await prisma.auditLogEntry.findMany({
      where: { entityType: 'ReconciliationException', entityId: exceptionId },
    });
    const actions = reconAudit.map((r) => r.action).sort();
    expect(actions).toContain('CREATE');
    expect(actions).toContain('UPDATE');
    // The note itself is kept beside the trail (owner decision 240).
    expect((await textsKeptWith(app, reconAudit)).map((t) => t.text)).toContain(
      NOTE,
    );
  });

  it('Process 40 — the consolidated financial-report summary composes AR / payables + a commission roll-up + a profitability section', async () => {
    const app = await boot();
    const plc = await makeUser(
      app,
      'inv40-plc',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const chk = await makeUser(app, 'inv40-chk', 'POLICY_CHECKING_OFFICER');
    const fin = await makeUser(app, 'inv40-fin', 'FINANCE_COLLECTIONS_OFFICER');
    /*
     * ⚠️ NO COMPLIANCE OFFICER ANY MORE. `inv40-comp` existed for ONE call — opening the governed
     * rate window — and owner decision 167/7 moved `commission-rate.manage` to the manager.
     */
    const { policyId } = await activePolicy(
      app,
      plc.accessToken,
      chk.accessToken,
      plc.userId,
      'finrep',
    );
    const policy = await prisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { insurerId: true, insuranceLine: true },
    });

    // raise + collect the premium invoice (→ COLLECTED: not in AR, owed to insurer)
    const raised = await request(app.getHttpServer())
      .post('/invoices')
      .set(bearer(fin.accessToken))
      .send({
        policyId,
        taxAmount: '9600.000',
        feesAmount: '150.000',
        dueDate: isoDaysAhead(30),
      })
      .expect(201);
    const invoiceId = (raised.body as InvoiceBody).id;
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/receipt`)
      .set(bearer(fin.accessToken))
      .send({
        method: 'bank_transfer',
        amount: '129750.000',
        reference: 'E2E-REF-1508',
      })
      .expect(201);

    /*
     * a governed commission rate for the pair, then Finance calculates + settles
     *
     * 🔴 OWNER DECISION 167/7 — THE ACTOR CHANGED. This opened the window as the COMPLIANCE
     * OFFICER, which was right until «"فتح نافذة نسبة العمولة" تُشال من الدور الجاهز للالتزام»:
     * `commission-rate.manage` is `[MANAGER]` now, so Compliance answers 403 here. ⛔ The
     * assertion is NOT loosened to accept the 403 — the roll-up this test is about would then be
     * measuring a commission of zero.
     */
    const rateMgr = await makeUser(
      app,
      'inv40-rate-mgr',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    await request(app.getHttpServer())
      .post('/commission/agreements')
      .set(bearer(rateMgr.accessToken))
      .send({
        insurerId: policy.insurerId,
        insuranceLine: policy.insuranceLine,
        ratePercent: '12',
        effectiveFrom: '2026-01-01',
      })
      .expect(201);
    const calc = await request(app.getHttpServer())
      .post('/commission/entries')
      .set(bearer(fin.accessToken))
      .send({ policyId })
      .expect(201);
    expect((calc.body as { amount: string }).amount).toBe('14400.000'); // 120000 × 12%
    // MODULE 9: it is received through a settlement with the insurer, not by marking the entry.
    const { category } = await prisma.insuranceLine.findFirstOrThrow({
      where: { nameEn: policy.insuranceLine },
      select: { category: true },
    });
    const ask = {
      series: category === 'LIFE' ? 'LIFE' : 'GENERAL',
      insurerId: policy.insurerId,
      day: jordanDay(),
    };
    const draft = await request(app.getHttpServer())
      .get('/commission/settlements/draft')
      .query(ask)
      .set(bearer(fin.accessToken))
      .expect(200);
    const { expected } = draft.body as { expected: string };
    const made = await request(app.getHttpServer())
      .post('/commission/settlements')
      .set(bearer(fin.accessToken))
      .send({ ...ask, expected })
      .expect(201);
    await request(app.getHttpServer())
      .post(
        `/commission/settlements/${(made.body as { id: string }).id}/receipts`,
      )
      .set(bearer(fin.accessToken))
      .send({
        amount: expected,
        receivedOn: ask.day,
        means: 'bank_transfer',
        reference: 'STMT-FR-1',
      })
      .expect(201);

    // a non-Finance actor cannot read the summary
    await request(app.getHttpServer())
      .get('/financial-report/summary')
      .set(bearer(plc.accessToken))
      .expect(403);

    // a future asOf is a 422
    await request(app.getHttpServer())
      .get(`/financial-report/summary?asOf=${isoDaysAhead(2)}`)
      .set(bearer(fin.accessToken))
      .expect(422);

    const summary = await request(app.getHttpServer())
      .get('/financial-report/summary')
      .set(bearer(fin.accessToken))
      .expect(200);
    const body = summary.body as {
      asOf: string;
      currency: string;
      receivables: { outstandingTotal: string; invoiceCount: number };
      payables: { outstandingAmount: string; remittedAmount: string };
      commission: {
        earned: string;
        paid: string;
        outstanding: string;
        byInsurer: { insurerId: string; earned: string; paid: string }[];
      };
      profitability: {
        byLine: {
          key: string;
          commissionEarned: string;
          netPosition: string;
        }[];
        bySegment: { key: string }[];
        totals: { premiumWritten: string; policyCount: number };
      };
    };

    expect(body.currency).toBe('JOD');
    // this invoice was collected → it is NOT in AR; it IS owed to the insurer
    // (the whole premium, 120000), nothing remitted yet
    const insurerRow = body.payables;
    expect(Number(insurerRow.outstandingAmount) >= 120000).toBe(true);
    // the commission roll-up sees this settled entry
    const cRow = body.commission.byInsurer.find(
      (r) => r.insurerId === policy.insurerId,
    );
    expect(cRow).toBeDefined();
    expect(Number(cRow?.paid)).toBeGreaterThanOrEqual(14400);
    // the profitability section groups the written policy by its line + segment
    const line = body.profitability.byLine.find(
      (r) => r.key === policy.insuranceLine,
    );
    expect(line).toBeDefined();
    expect(Number(line?.commissionEarned)).toBeGreaterThanOrEqual(14400);
    expect(
      body.profitability.bySegment.some((r) => r.key === 'CORPORATE'),
    ).toBe(true);
    expect(body.profitability.totals.policyCount).toBeGreaterThanOrEqual(1);

    // a best-effort READ audit row exists for the summary
    const frAudit = await prisma.auditLogEntry.findMany({
      where: { entityType: 'FinancialReport', action: 'READ' },
    });
    expect(frAudit.length).toBeGreaterThanOrEqual(1);
  });
});
