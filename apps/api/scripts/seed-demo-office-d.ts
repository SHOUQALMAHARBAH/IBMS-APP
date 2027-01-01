import { ensureSystemAccount } from './system-account';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { prisma as rawPrisma } from '@ibms/db';
import {
  DEMO_PASSWORD,
  actorEmail,
  ensureRetentionDefaults,
  attempt,
  bearer,
  bump,
  enrolMfa,
  ensureBrokerLicenseTermForOffice,
  isoDateDaysAgo,
  loginActor,
  postAs,
  type Actor,
  type Tally,
} from './seed-demo-core';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { WorkflowTransitionService } from '../src/modules/workflow/workflow-transition.service';
import { ensureAllPermissionsRole } from './seed-demo-office-c';
import { splitHerName } from './demo-office-c-identity';
import {
  ARRANGEMENT_NOTE,
  OFFICE_D_ACTOR_KEY,
  OFFICE_D_PERSON_NAME,
  OFFICE_D_POLICIES,
  ORG_D_ID,
  ORG_D_LEGAL_NAME,
  ORG_D_LEGAL_NAME_AR,
  ORG_D_SLUG,
  ORG_D_SUBDOMAIN,
  SUSPENDED_DAYS_AGO,
  SUSPENSION_DECISION_REF,
} from './demo-office-d-identity';

/**
 * MODULE 15, «LEFT FROM MODULE 13» ITEM 8 — a fourth demo office, small, with a SUSPENDED licence.
 *
 * Module 13's list of the contracts served after the licence stops had no live act and no real
 * picture, because no demo office had a stopped licence and stopping one of the three would have
 * blocked every other act. This office exists for that list and for nothing else.
 *
 * WHAT IS WRITTEN HOW, AND WHY — said rather than left to be found:
 *
 *   through the product's own routes   the licence term · the suspension · the arrangement of the
 *                                      third contract (with its consent paper)
 *   as rows                            the office, its role and account (exactly as office C) ·
 *                                      one company · three customers · three policies
 *
 * ⚠️ The three policies are ROWS. A policy issued through the pipeline needs the whole chain —
 * lead to issuance, about fifteen acts each — and its dates would be today's, while the list is
 * about contracts made BEFORE the suspension: `createdAt` has to be earlier than a date in the
 * past, which no route writes. They are planted the way `module-13.e2e-spec.ts` plants them.
 *
 * ⛔ Offices A, B and C are not touched. Idempotent: a second run adds nothing.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

const SAMPLE_MARK = 'ورقة تجريبية (وهمية) — ليست مستنداً حقيقياً';

export async function ensureOfficeD(tally: Tally): Promise<void> {
  const existing = await rawPrisma.organization.findUnique({
    where: { id: ORG_D_ID },
    select: { id: true },
  });
  if (existing) {
    await ensureSystemAccount(ORG_D_ID);
    return;
  }
  await rawPrisma.organization.create({
    data: {
      id: ORG_D_ID,
      legalName: ORG_D_LEGAL_NAME,
      legalNameAr: ORG_D_LEGAL_NAME_AR,
      subdomain: ORG_D_SUBDOMAIN,
      type: 'BROKERAGE_OFFICE',
      brokerKind: 'CORPORATE',
    },
  });
  await ensureSystemAccount(ORG_D_ID);
  bump(tally, 'created', 'officeD');
}

/** The one account, on the role derived from the catalogue — the same derivation as office C. */
export async function ensureOfficeDManager(
  app: INestApplication<App>,
  tally: Tally,
): Promise<Actor | undefined> {
  const role = await ensureAllPermissionsRole(tally, ORG_D_ID);
  return attempt(tally, 'officeDActor', async () => {
    const email = actorEmail(ORG_D_SLUG, OFFICE_D_ACTOR_KEY);
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
    const user = await rawPrisma.user.upsert({
      where: { organizationId_email: { organizationId: ORG_D_ID, email } },
      update: {
        passwordHash,
        mfaEnabled: false,
        mustChangePassword: false,
        lockedUntil: null,
        failedLoginAttempts: 0,
        fullName: OFFICE_D_PERSON_NAME,
      },
      create: {
        organizationId: ORG_D_ID,
        email,
        passwordHash,
        fullName: OFFICE_D_PERSON_NAME,
        isActive: true,
        mfaEnabled: false,
        mustChangePassword: false,
      },
    });
    const grant = await rawPrisma.userRoleAssignment.findFirst({
      where: { userId: user.id, roleId: role.id, revokedAt: null },
      select: { id: true },
    });
    if (!grant) {
      await rawPrisma.userRoleAssignment.create({
        data: { organizationId: ORG_D_ID, userId: user.id, roleId: role.id },
      });
    }
    const token = await loginActor(app, email);
    const totpSecret = await enrolMfa(app, token);
    return {
      id: user.id,
      email,
      token,
      label: OFFICE_D_PERSON_NAME,
      totpSecret,
      nameParts: splitHerName(OFFICE_D_PERSON_NAME.replace(' (وهمي)', '')),
    };
  });
}

/** One company for the three contracts: a row linked to a catalogue company that already exists. */
async function ensureOneInsurer(): Promise<string> {
  const existing = await rawPrisma.insurer.findFirst({
    where: { organizationId: ORG_D_ID },
    select: { id: true },
  });
  if (existing) return existing.id;
  const master = await rawPrisma.insurerMaster.findFirst({
    orderBy: { legalName: 'asc' },
    select: { id: true },
  });
  if (!master) {
    throw new Error(
      'no catalogue company exists to link office D to — run seed:demo before the top-up',
    );
  }
  const row = await rawPrisma.insurer.create({
    data: { organizationId: ORG_D_ID, insurerMasterId: master.id },
    select: { id: true },
  });
  return row.id;
}

/** The engine's own edges from where a policy is born to «سارية», in order. */
const POLICY_EDGES_TO_ACTIVE = [
  'ISSUED',
  'CHECKING_IN_PROGRESS',
  'VERIFIED',
  'DELIVERED',
  'ACTIVE',
] as const;

/** Before the suspension, and inside the licence's term. */
const contractsMadeOn = () =>
  new Date(Date.now() - (SUSPENDED_DAYS_AGO + 170) * DAY_MS);

/** The three contracts, made before the suspension. Returns each policy's id by its key. */
async function ensurePolicies(
  app: INestApplication<App>,
  managerId: string,
  tally: Tally,
): Promise<Record<string, string>> {
  const transitions = app.get(WorkflowTransitionService);
  const orgContext = app.get(OrgContextService);
  const insurerId = await ensureOneInsurer();
  const lines = await rawPrisma.insuranceLine.findMany({
    where: { code: { in: OFFICE_D_POLICIES.map((p) => p.lineCode) } },
    select: { id: true, code: true, nameEn: true },
  });
  const made = contractsMadeOn();
  const out: Record<string, string> = {};
  for (const spec of OFFICE_D_POLICIES) {
    const present = await rawPrisma.policy.findFirst({
      where: { organizationId: ORG_D_ID, policyNumber: spec.policyNumber },
      select: { id: true },
    });
    if (present) {
      out[spec.key] = present.id;
      continue;
    }
    const line = lines.find((l) => l.code === spec.lineCode);
    if (!line) throw new Error(`insurance line ${spec.lineCode} is not seeded`);
    const customer = await rawPrisma.customer.create({
      data: {
        organizationId: ORG_D_ID,
        customerType: 'CORPORATE',
        legalName: spec.customerName,
        ownerUserId: managerId,
      },
      select: { id: true },
    });
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: ORG_D_ID, customerId: customer.id },
      select: { id: true },
    });
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: ORG_D_ID,
        opportunityId: opportunity.id,
        customerId: customer.id,
        insurerId,
        insuranceLine: line.nameEn,
        insuranceLineId: line.id,
        policyNumber: spec.policyNumber,
        requestedPremium: '1000.000',
        issuedPremium: '1000.000',
        inceptionDate: made,
        expiryDate: new Date(Date.now() + spec.expiresInDays * DAY_MS),
        placedByUserId: managerId,
        createdAt: made,
      },
      select: { id: true },
    });
    /*
     * ⛔ NO `status` IN THE ROW ABOVE. A policy's state moves only through the workflow engine
     * (`status-writes.inventory.spec.ts` refused this file's first draft by name), so the row
     * is born where every policy is born and walks the engine's own five edges to «سارية» —
     * each edge validated against the transitions map and each leaving its audit row.
     */
    for (const toStatus of POLICY_EDGES_TO_ACTIVE) {
      await orgContext.runAs(ORG_D_ID, () =>
        transitions.transition({
          entityType: 'Policy',
          entityId: policy.id,
          toStatus,
          actorUserId: managerId,
        }),
      );
    }
    out[spec.key] = policy.id;
    bump(tally, 'created', 'officeDPolicy');
  }
  return out;
}

/** The suspension, through the licence module's own route — once. */
async function ensureSuspension(
  app: INestApplication<App>,
  token: string,
  tally: Tally,
): Promise<void> {
  const already = await rawPrisma.regulatoryAction.count({
    where: { organizationId: ORG_D_ID, kind: 'SUSPENSION' },
  });
  if (already > 0) return;
  await postAs(app, token, '/broker-license/regulatory-actions', {
    kind: 'SUSPENSION',
    basis: 'SANCTION',
    effectiveFrom: isoDateDaysAgo(SUSPENDED_DAYS_AGO),
    decisionRef: SUSPENSION_DECISION_REF,
  });
  bump(tally, 'created', 'officeDSuspension');
}

/** The third contract's arrangement, through the wind-down route, with its consent paper. */
async function ensureArrangement(
  app: INestApplication<App>,
  token: string,
  policyId: string,
  tally: Tally,
): Promise<void> {
  const already = await rawPrisma.licenseWindDownArrangement.count({
    where: { organizationId: ORG_D_ID, policyId },
  });
  if (already > 0) return;
  const res = await request(app.getHttpServer())
    .post(`/license-wind-down/${policyId}/arrangements`)
    .set(bearer(token))
    .field('kind', 'INSURER')
    .field('insurerToldOn', isoDateDaysAgo(SUSPENDED_DAYS_AGO - 5))
    .field('note', ARRANGEMENT_NOTE)
    .attach(
      'file',
      Buffer.from(
        `%PDF-1.4\n% ${SAMPLE_MARK}\n% موافقة العميل الخطية\n%%EOF\n`,
        'utf8',
      ),
      { filename: 'موافقة-العميل-تجريبية.pdf', contentType: 'application/pdf' },
    );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      `POST /license-wind-down/:policyId/arrangements -> ${res.status}: ${JSON.stringify(res.body)}`,
    );
  }
  bump(tally, 'created', 'officeDArrangement');
}

/**
 * The whole office, in the one order that works: the licence term and the contracts FIRST, the
 * suspension after them, and the arrangement last — it is refused while the licence stands.
 */
export async function seedOfficeD(
  app: INestApplication<App>,
  tally: Tally,
): Promise<{ manager: Actor } | undefined> {
  await ensureOfficeD(tally);
  await ensureRetentionDefaults(ORG_D_ID);
  const manager = await ensureOfficeDManager(app, tally);
  if (!manager) return undefined;
  await ensureBrokerLicenseTermForOffice(
    app,
    ORG_D_SLUG,
    manager.token,
    tally,
    contractsMadeOn(),
  );
  const policies = await attempt(tally, 'officeDPolicies', () =>
    ensurePolicies(app, manager.id, tally),
  );
  await attempt(tally, 'officeDSuspensionStep', () =>
    ensureSuspension(app, manager.token, tally),
  );
  if (policies) {
    await attempt(tally, 'officeDArrangementStep', () =>
      ensureArrangement(app, manager.token, policies.alreadyArranged, tally),
    );
  }
  return { manager };
}
