import { SYSTEM_ACCOUNT } from '../../src/common/org-context/per-organization.runner';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { PrismaClient } from '@ibms/db';
import {
  TEST_ORGANIZATION_ID,
  ensureOfficeAdministratorFor,
  ensureRole,
  rawPrisma,
} from '../tenant-prisma';
import { createUserInOrganization } from './provider-user';

/**
 * MODULE 19 — fixtures for the insurer's portal: a second brokerage office, insurance companies
 * with users, and the chain a request for quotes hangs on, in ANY office.
 *
 * Everything is written with `rawPrisma` and an explicit `organizationId`, because the scoped
 * `prisma` of `tenant-prisma.ts` is bound to the one seeded office and this module's whole subject
 * is the rows of several organizations at once.
 */

export interface Actor {
  accessToken: string;
  userId: string;
  organizationId: string;
}

export const ALL_GATE_CODES = [
  'gate.request.read',
  'gate.request.handle',
  'gate.quotation.prepare',
  'gate.quotation.approve',
  'gate.application.handle',
  'gate.figures.read',
  'gate.pricing-mode.declare',
  'gate.policy.issue',
  'gate.medical-document.read',
  'gate.renewal-notice.send',
  'gate.receivable.record',
  'gate.company-profile.manage',
] as const;

export function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

/** The header a signed-in person's requests carry. */
export const asPerson = (actor: Actor) => bearer(actor.accessToken);

/**
 * `.expect(was201)` — 201, and when it is not, the BODY in the failure. supertest's own
 * `.expect(201)` says only «got 422», and which refusal it was is the whole of what one needs.
 */
export function was201(res: { status: number; body: unknown }): void {
  if (res.status !== 201) {
    throw new Error(
      `expected 201, got ${res.status}: ${JSON.stringify(res.body).slice(0, 600)}`,
    );
  }
}

export function runTag(): string {
  return Math.random().toString(36).slice(2, 8);
}

/** An insurance company organization, with one role holding `codes`. Returns the role id. */
export async function standUpCompany(
  id: string,
  nameAr: string,
  nameEn: string,
  codes: readonly string[] = ALL_GATE_CODES,
): Promise<{ id: string; roleId: string }> {
  await rawPrisma.organization.create({
    data: {
      id,
      legalName: nameEn,
      legalNameAr: nameAr,
      subdomain: id,
      type: 'INSURANCE_COMPANY',
    },
  });
  await rawPrisma.user.create({
    data: { organizationId: id, ...SYSTEM_ACCOUNT },
  });
  const roleId = await roleWith(id, 'GATE_E2E', codes);
  return { id, roleId };
}

/** A role in `organizationId` holding exactly `codes`. */
export async function roleWith(
  organizationId: string,
  name: string,
  codes: readonly string[],
): Promise<string> {
  const role = await rawPrisma.role.create({
    data: {
      organizationId,
      name: `${name}_${runTag().toUpperCase()}`,
      nameAr: 'دور اختبار',
      nameEn: 'e2e fixture role',
      description: 'e2e fixture role',
    },
  });
  const permissions = await rawPrisma.permission.findMany({
    where: { code: { in: [...codes] } },
    select: { id: true, code: true },
  });
  if (permissions.length !== codes.length) {
    const found = new Set(permissions.map((p) => p.code));
    throw new Error(
      `fixture role names codes the catalogue does not hold: ${codes.filter((c) => !found.has(c)).join(', ')}`,
    );
  }
  await rawPrisma.rolePermission.createMany({
    data: permissions.map((p) => ({
      organizationId,
      roleId: role.id,
      permissionId: p.id,
    })),
  });
  return role.id;
}

/** A second brokerage office whose one working role holds what the seeded PLACEMENT role holds. */
export async function standUpOffice(
  id: string,
  label: string,
): Promise<{ id: string; roleId: string }> {
  await rawPrisma.organization.create({
    data: {
      id,
      legalName: `${label} (e2e office)`,
      legalNameAr: 'مكتب ثانٍ للاختبار',
      subdomain: id,
      type: 'BROKERAGE_OFFICE',
      brokerKind: 'CORPORATE',
    },
  });
  await ensureOfficeAdministratorFor(id);
  await rawPrisma.user.create({
    data: { organizationId: id, ...SYSTEM_ACCOUNT },
  });
  const placement = await ensureRole('PLACEMENT_TECHNICAL_OFFICER');
  const held = await rawPrisma.rolePermission.findMany({
    where: { roleId: placement.id },
    select: { permission: { select: { code: true } } },
  });
  const roleId = await roleWith(
    id,
    'PLACEMENT_E2E',
    held.map((h) => h.permission.code),
  );
  return { id, roleId };
}

export function userIn(
  app: INestApplication<App>,
  organizationId: string,
  roleId: string,
  label: string,
): Promise<Actor> {
  return createUserInOrganization(app, { organizationId, roleId, label });
}

export interface Chain {
  customerId: string;
  opportunityId: string;
  insuranceProgramId: string;
}

/** A customer with a finalized programme and an opportunity ready for a request for quotes. */
export async function chainIn(
  organizationId: string,
  ownerUserId: string,
  customerName: string,
): Promise<Chain> {
  const line = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: 'MOTOR_COMPREHENSIVE' },
    select: { id: true },
  });
  const customer = await rawPrisma.customer.create({
    data: {
      organizationId,
      customerType: 'CORPORATE',
      legalName: customerName,
      ownerUserId,
    },
  });
  const riskProfile = await rawPrisma.riskProfile.create({
    data: { organizationId, customerId: customer.id, siteLabel: 'HQ' },
  });
  const program = await rawPrisma.insuranceProgram.create({
    data: {
      organizationId,
      riskProfileId: riskProfile.id,
      status: 'FINALIZED',
    },
  });
  const opportunity = await rawPrisma.opportunity.create({
    data: {
      organizationId,
      customerId: customer.id,
      insuranceProgramId: program.id,
      status: 'NEEDS_CONFIRMED',
    },
  });
  await rawPrisma.insuranceProgramLine.create({
    data: {
      organizationId,
      insuranceProgramId: program.id,
      insuranceLine: 'Motor Comprehensive',
      insuranceLineId: line.id,
    },
  });
  return {
    customerId: customer.id,
    opportunityId: opportunity.id,
    insuranceProgramId: program.id,
  };
}

/** An office's own insurer row, linked (or not) to a portal company. */
export async function insurerIn(
  organizationId: string,
  legalName: string,
  insuranceCompanyId: string | null,
): Promise<string> {
  const row = await rawPrisma.insurer.create({
    data: { organizationId, legalName, isActive: true, insuranceCompanyId },
  });
  return row.id;
}

/** The customer's agreement to share his data with ONE company (owner decision 218/3). */
export async function consentFor(
  organizationId: string,
  customerId: string,
  insurerId: string,
): Promise<string> {
  const row = await rawPrisma.consentRecord.create({
    data: {
      organizationId,
      customerId,
      insurerId,
      purpose: 'SHARING_WITH_INSURER',
      granted: true,
      consentTextVersion: 'fixture',
      channel: 'IN_PERSON',
      grantedAt: new Date(),
    },
  });
  return row.id;
}

/**
 * Copies an office's request for quotes — and ONE line of it — into another office, for another
 * opportunity and insurer. The second office's request is a fixture: what this module tests about
 * it is who can SEE it, and building it through `POST /rfqs` would need that office's durations,
 * licence and agreement rows, none of which is the subject.
 */
export async function cloneRfqInto(
  sourceRfqId: string,
  target: { organizationId: string; opportunityId: string; insurerId: string },
): Promise<{ rfqId: string; rfqInsurerId: string }> {
  const source = await rawPrisma.rFQ.findUniqueOrThrow({
    where: { id: sourceRfqId },
  });
  const line = await rawPrisma.rFQInsurer.findFirstOrThrow({
    where: { rfqId: sourceRfqId, status: 'READY_TO_SEND' },
  });
  const { id: _rfqId, ...rfqRest } = source;
  void _rfqId;
  const rfq = await rawPrisma.rFQ.create({
    data: {
      ...(rfqRest as object),
      organizationId: target.organizationId,
      opportunityId: target.opportunityId,
      requestNumber: `${source.requestNumber}-X`,
    } as never,
  });
  const { id: _lineId, ...lineRest } = line;
  void _lineId;
  const copy = await rawPrisma.rFQInsurer.create({
    data: {
      ...(lineRest as object),
      organizationId: target.organizationId,
      rfqId: rfq.id,
      insurerId: target.insurerId,
    } as never,
  });
  return { rfqId: rfq.id, rfqInsurerId: copy.id };
}

/**
 * Removes fixture organizations and every gate row either of them is a party to.
 *
 * The ordinary second-office sweep finds tables by an `organizationId` column, and a gate table
 * has none — it has TWO organizations. Left to that sweep, a gate row would survive its office and
 * the next spec's `assertOneOrganization` would be the one to say so.
 */
export async function removeGateFixture(
  organizationIds: readonly string[],
): Promise<void> {
  if (organizationIds.length === 0) return;
  const ids = [...organizationIds];
  await rawPrisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      const requests = await tx.gateRequest.findMany({
        where: {
          OR: [
            { officeOrganizationId: { in: ids } },
            { companyOrganizationId: { in: ids } },
          ],
        },
        select: { id: true, rfqInsurerId: true },
      });
      const requestIds = requests.map((r) => r.id);
      const gateQuotations = await tx.gateQuotation.findMany({
        where: { gateRequestId: { in: requestIds } },
        select: { id: true },
      });
      const gateApplications = await tx.gateApplication.findMany({
        where: { gateRequestId: { in: requestIds } },
        select: { id: true },
      });
      // The seeded office's own rows that point INTO the gate: unhook, never delete.
      await tx.quotation.updateMany({
        where: { gateQuotationId: { in: gateQuotations.map((q) => q.id) } },
        data: { gateQuotationId: null },
      });
      await tx.insuranceApplication.updateMany({
        where: {
          gateApplicationId: { in: gateApplications.map((a) => a.id) },
        },
        data: { gateApplicationId: null },
      });
      const gatePolicies = (
        await tx.gatePolicy.findMany({
          where: { gateRequestId: { in: requestIds } },
          select: { id: true },
        })
      ).map((p) => p.id);
      const gateNotices = (
        await tx.gateRenewalNotice.findMany({
          where: { gateRequestId: { in: requestIds } },
          select: { id: true },
        })
      ).map((n) => n.id);
      await tx.policy.updateMany({
        where: { gatePolicyId: { in: gatePolicies } },
        data: { gatePolicyId: null, source: 'RECORDED_BY_OFFICE' },
      });
      await tx.renewalInsurerNotice.updateMany({
        where: { gateNoticeId: { in: gateNotices } },
        data: {
          gateNoticeId: null,
          source: 'RECORDED_BY_OFFICE',
          sentAt: null,
          taxes: null,
          fees: null,
          conditions: null,
        },
      });
      // Module 17: a transfer names no request, so it goes by its two organizations.
      const ofOrganizations = {
        where: {
          OR: [
            { officeOrganizationId: { in: ids } },
            { companyOrganizationId: { in: ids } },
          ],
        },
      };
      await tx.gateTransferAnswer.deleteMany(ofOrganizations);
      await tx.gateTransferReturn.deleteMany(ofOrganizations);
      await tx.gateTransferLine.deleteMany(ofOrganizations);
      await tx.gateTransfer.deleteMany(ofOrganizations);
      // Part 2's rows, from what hangs on a policy to the policy itself.
      const ofRequests = { where: { gateRequestId: { in: requestIds } } };
      await tx.companyReceipt.deleteMany({
        where: { gatePolicyId: { in: gatePolicies } },
      });
      await tx.companyPolicyDraft.deleteMany(ofRequests);
      await tx.companyChangeDraft.deleteMany({
        where: { gatePolicyId: { in: gatePolicies } },
      });
      await tx.gateDocument.deleteMany(ofRequests);
      await tx.gateDelivery.deleteMany({
        where: { gatePolicyId: { in: gatePolicies } },
      });
      await tx.gateRenewalNotice.deleteMany(ofRequests);
      await tx.gateChange.deleteMany(ofRequests);
      await tx.gateCompanyNotice.deleteMany(ofRequests);
      await tx.gatePolicy.deleteMany(ofRequests);
      await tx.companyQuotationDraft.deleteMany({
        where: { gateRequestId: { in: requestIds } },
      });
      await tx.companyRequestNote.deleteMany({
        where: { gateRequestId: { in: requestIds } },
      });
      await tx.gateApplicationResponse.deleteMany({
        where: {
          gateApplicationId: { in: gateApplications.map((a) => a.id) },
        },
      });
      await tx.gateApplication.deleteMany({
        where: { gateRequestId: { in: requestIds } },
      });
      await tx.gateQuotation.deleteMany({
        where: { gateRequestId: { in: requestIds } },
      });
      await tx.gateInformationRequest.deleteMany({
        where: { gateRequestId: { in: requestIds } },
      });
      await tx.gateRequestEvent.deleteMany({
        where: { gateRequestId: { in: requestIds } },
      });
      await tx.gateRequest.deleteMany({ where: { id: { in: requestIds } } });
      await tx.insurer.updateMany({
        where: { insuranceCompanyId: { in: ids } },
        data: { insuranceCompanyId: null },
      });

      const tables = await tx.$queryRawUnsafe<{ table_name: string }[]>(
        `SELECT c.table_name
           FROM information_schema.columns c
           JOIN information_schema.tables t
             ON t.table_schema = c.table_schema AND t.table_name = c.table_name
          WHERE c.table_schema = 'public'
            AND c.column_name = 'organizationId'
            AND t.table_type = 'BASE TABLE'`,
      );
      if (tables.length < 50) {
        throw new Error(
          `gate fixture teardown read only ${tables.length} tenant tables — refusing to report a clean sweep`,
        );
      }
      for (const id of ids) {
        if (id === TEST_ORGANIZATION_ID) {
          throw new Error('the seeded office is never a fixture to remove');
        }
        for (const { table_name } of tables) {
          await tx.$executeRawUnsafe(
            `DELETE FROM "${table_name}" WHERE "organizationId" = $1`,
            id,
          );
        }
      }
      await tx.organization.deleteMany({ where: { id: { in: ids } } });
    },
    { timeout: 120_000 },
  );
  const survivors = await rawPrisma.organization.count({
    where: { id: { in: ids } },
  });
  if (survivors !== 0) {
    throw new Error(
      `${survivors} gate fixture organization(s) survived teardown`,
    );
  }
}

const APP_DB_URL =
  process.env.APP_DATABASE_URL ??
  'postgresql://ibms_app:ibms_app_dev@localhost:5434/ibms_test?schema=public';

/**
 * Runs statements as the APPLICATION role with `app.current_org_id` set (or not), inside ONE
 * transaction that is always rolled back. Returns the rows of the last statement, or the error it
 * raised — a refusal by the database is a RESULT here, not a failure of the test.
 */
export async function asAppRole(
  organizationId: string | null,
  statements: string[],
): Promise<{ rows: Record<string, unknown>[]; error: string | null }> {
  const client = new PrismaClient({ datasources: { db: { url: APP_DB_URL } } });
  let rows: Record<string, unknown>[] = [];
  let error: string | null = null;
  try {
    await client
      .$transaction(async (tx) => {
        if (organizationId !== null) {
          await tx.$executeRawUnsafe(
            `SELECT set_config('app.current_org_id', '${organizationId}', true)`,
          );
        }
        for (const sql of statements) {
          rows = await tx.$queryRawUnsafe(sql);
        }
        throw new Error('__rollback__');
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.message === '__rollback__') return;
        error = err instanceof Error ? err.message : String(err);
      });
  } finally {
    await client.$disconnect();
  }
  return { rows, error };
}
