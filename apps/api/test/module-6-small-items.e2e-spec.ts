import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

/**
 * MODULE 6, PART 0 — the two small items that are not the Word reader's.
 *
 *   (e) OWNER DECISION 219 — «الرقم المرجعي للمنتج» on the insurer's file, one per line of
 *       insurance. Optional: empty is accepted and says nothing. A change keeps the earlier
 *       number with its dates. No format rule.
 *   (f) v5 field 45 — the office's ONE paid-up capital, split by the office into general and
 *       life. The existing figure is untouched; the split must add up to it; nothing is guessed.
 *
 * ⛔ Both reuse codes that already exist (`insurer.read` / `insurer.update`, `license.manage`):
 * neither item is a new capability, so neither mints a permission.
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const RUN = Math.random().toString(36).slice(2, 8);
const FIXTURE = `ZZ-M6S-${RUN}`;

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}

let app: INestApplication<App> | null = null;

async function makeUser(
  label: string,
  // A NAME, not `RoleName`: the office administrator is an ordinary per-office row and is not
  // in the legacy enum (`docs/office-scoped-rbac.md`).
  ...roles: string[]
): Promise<{ accessToken: string; userId: string; organizationId: string }> {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
  await request(app!.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'Module 6 Small Items User', email, password: PASSWORD })
    .expect(201);
  const login = await request(app!.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const { accessToken, user } = login.body as {
    accessToken: string;
    user: { id: string };
  };
  const enroll = await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secretFromOtpAuthUri(enrollBody.otpAuthUri)),
    })
    .expect(200);
  for (const roleName of roles) {
    const role = await ensureRole(roleName);
    await prisma.userRoleAssignment.create({
      data: { userId: user.id, roleId: role.id },
    });
  }
  const row = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { organizationId: true },
  });
  return { accessToken, userId: user.id, organizationId: row.organizationId };
}

interface ReferenceLine {
  offeredLineId: string;
  referenceNumber: string | null;
  since: string | null;
  history: { referenceNumber: string | null; from: string; to: string }[];
}
interface CapitalView {
  paidUpCapital: string | null;
  split: { generalAmount: string; lifeAmount: string } | null;
  history: { generalAmount: string; lifeAmount: string }[];
}

describe('Module 6, part 0 — product reference per line, and the capital split (e2e)', () => {
  let admin: { accessToken: string; userId: string; organizationId: string };
  let compliance: {
    accessToken: string;
    userId: string;
    organizationId: string;
  };
  let placement: { accessToken: string };
  let insurerId: string;
  let offeredLineId: string;
  let otherInsurerLineId: string;
  let capitalBefore: unknown = null;

  beforeAll(async () => {
    app = await createTestApp();
    admin = await makeUser('m6s-adm', 'OFFICE_ADMINISTRATOR');
    compliance = await makeUser('m6s-cmp', 'COMPLIANCE_OFFICER');
    placement = await makeUser('m6s-plc', 'PLACEMENT_TECHNICAL_OFFICER');

    const line = await prisma.insuranceLine.findFirstOrThrow({
      where: { code: 'MOTOR_COMPREHENSIVE' },
      select: { id: true },
    });
    const insurer = await prisma.insurer.create({
      data: { legalName: `${FIXTURE} Insurer`, isActive: true },
    });
    insurerId = insurer.id;
    offeredLineId = (
      await prisma.insurerOfferedLine.create({
        data: { insurerId, insuranceLineId: line.id },
      })
    ).id;
    const other = await prisma.insurer.create({
      data: { legalName: `${FIXTURE} Other`, isActive: true },
    });
    otherInsurerLineId = (
      await prisma.insurerOfferedLine.create({
        data: { insurerId: other.id, insuranceLineId: line.id },
      })
    ).id;

    const org = await rawPrisma.organization.findUniqueOrThrow({
      where: { id: compliance.organizationId },
      select: { paidUpCapital: true },
    });
    capitalBefore = org.paidUpCapital;
  }, 300_000);

  afterAll(async () => {
    // The two tables refuse a rewrite by trigger — they are the dated record. These rows are
    // this file's own fixtures, removed on the owner connection as the sibling sweeps do.
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.$executeRaw`DELETE FROM "InsurerProductReference" WHERE "insurerId" IN (SELECT "id" FROM "Insurer" WHERE "legalName" LIKE ${`${FIXTURE}%`})`;
      await tx.$executeRaw`DELETE FROM "OrganizationCapitalSplit" WHERE "recordedByUserId" = ${compliance.userId}`;
    });
    await rawPrisma.organization.update({
      where: { id: compliance.organizationId },
      data: { paidUpCapital: capitalBefore as never },
    });
    await prisma.insurerOfferedLine.deleteMany({
      where: { insurer: { legalName: { startsWith: FIXTURE } } },
    });
    await prisma.insurer.deleteMany({
      where: { legalName: { startsWith: FIXTURE } },
    });
    await app?.close();
    app = null;
  });

  const references = async (token: string): Promise<ReferenceLine[]> =>
    (
      await request(app!.getHttpServer())
        .get(`/insurers/${insurerId}/product-references`)
        .set(bearer(token))
        .expect(200)
    ).body as ReferenceLine[];

  it('(e) decision 219 — empty is an ordinary state: no number, no warning, nothing refused', async () => {
    const lines = await references(admin.accessToken);
    const line = lines.find((l) => l.offeredLineId === offeredLineId);
    expect(line, 'the offered line is not on the list').toBeDefined();
    expect(line!.referenceNumber).toBeNull();
    expect(line!.history).toEqual([]);
    // ⛔ Nothing in the answer says the number is required: there is no warning field at all.
    expect(Object.keys(line!).sort()).toEqual(
      [
        'history',
        'lineNameAr',
        'lineNameEn',
        'offeredLineId',
        'referenceNumber',
        'since',
      ].sort(),
    );
  });

  it('(e) one per line, no format rule, and a change keeps the earlier number with its dates', async () => {
    const put = (
      token: string,
      lineId: string,
      referenceNumber: string | null,
    ) =>
      request(app!.getHttpServer())
        .put(`/insurers/${insurerId}/product-references/${lineId}`)
        .set(bearer(token))
        .send({ referenceNumber });

    // No format rule: the instrument is a draft, so whatever the company prints is accepted.
    const first = await put(admin.accessToken, offeredLineId, 'م-12/أ ‑ 2026');
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    const second = await put(admin.accessToken, offeredLineId, 'PRN-7781');
    expect(second.status, JSON.stringify(second.body)).toBe(200);

    let line = (await references(admin.accessToken)).find(
      (l) => l.offeredLineId === offeredLineId,
    )!;
    expect(line.referenceNumber).toBe('PRN-7781');
    expect(line.since).not.toBeNull();
    expect(line.history.map((h) => h.referenceNumber)).toEqual([
      'م-12/أ ‑ 2026',
    ]);
    expect(line.history[0].from).toBeTruthy();
    expect(line.history[0].to).toBeTruthy();

    // Emptied again: accepted, and BOTH earlier numbers are kept.
    const cleared = await put(admin.accessToken, offeredLineId, null);
    expect(cleared.status, JSON.stringify(cleared.body)).toBe(200);
    line = (await references(admin.accessToken)).find(
      (l) => l.offeredLineId === offeredLineId,
    )!;
    expect(line.referenceNumber).toBeNull();
    expect(line.history.map((h) => h.referenceNumber).sort()).toEqual(
      ['PRN-7781', 'م-12/أ ‑ 2026'].sort(),
    );

    // A line this company does not offer has no number to carry.
    const foreign = await put(admin.accessToken, otherInsurerLineId, 'X-1');
    expect(foreign.status).toBe(422);
    expect((foreign.body as { code: string }).code).toBe(
      'PRODUCT_REFERENCE_LINE_NOT_OFFERED',
    );
    // A reader may read and may not change: placement holds `insurer.read` only.
    await references(placement.accessToken);
    const refused = await put(placement.accessToken, offeredLineId, 'X-2');
    expect(refused.status).toBe(403);

    // ⛔ The earlier rows cannot be rewritten or removed, by the database itself.
    await expect(
      rawPrisma.insurerProductReference.updateMany({
        where: {
          insurerOfferedLineId: offeredLineId,
          effectiveTo: { not: null },
        },
        data: { referenceNumber: 'REWRITTEN' },
      }),
    ).rejects.toThrow();
  });

  it('(f) an office with no capital on record has nothing to split — and is told so, not guessed for', async () => {
    await rawPrisma.organization.update({
      where: { id: compliance.organizationId },
      data: { paidUpCapital: null },
    });
    const view = (
      await request(app!.getHttpServer())
        .get('/office-capital-split')
        .set(bearer(compliance.accessToken))
        .expect(200)
    ).body as CapitalView;
    expect(view.paidUpCapital).toBeNull();
    const refused = await request(app!.getHttpServer())
      .put('/office-capital-split')
      .set(bearer(compliance.accessToken))
      .send({ generalAmount: '1.000', lifeAmount: '1.000' });
    expect(refused.status).toBe(422);
    expect((refused.body as { code: string }).code).toBe(
      'CAPITAL_NOT_RECORDED',
    );
  });

  it('(f) the existing figure stays ONE figure until the office splits it; the split adds up, and a change keeps the earlier one', async () => {
    await rawPrisma.organization.update({
      where: { id: compliance.organizationId },
      data: { paidUpCapital: '10000.000' },
    });
    const get = async (): Promise<CapitalView> =>
      (
        await request(app!.getHttpServer())
          .get('/office-capital-split')
          .set(bearer(compliance.accessToken))
          .expect(200)
      ).body as CapitalView;
    const put = (generalAmount: string, lifeAmount: string) =>
      request(app!.getHttpServer())
        .put('/office-capital-split')
        .set(bearer(compliance.accessToken))
        .send({ generalAmount, lifeAmount });

    // Before any split: the one figure, and ⛔ no split invented from it.
    const before = await get();
    expect(Number(before.paidUpCapital)).toBe(10000);
    const mine = (v: CapitalView) => v.split;
    const startedSplit = mine(before);

    // Two parts that do not add up to the recorded figure are refused, by name.
    const short = await put('6000.000', '3000.000');
    expect(short.status).toBe(422);
    expect((short.body as { code: string }).code).toBe(
      'CAPITAL_SPLIT_DOES_NOT_ADD_UP',
    );
    expect(mine(await get())).toEqual(startedSplit);

    const ok = await put('6000.000', '4000.000');
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    let view = await get();
    expect(Number(view.split!.generalAmount)).toBe(6000);
    expect(Number(view.split!.lifeAmount)).toBe(4000);

    const moved = await put('7500.000', '2500.000');
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    view = await get();
    expect(Number(view.split!.generalAmount)).toBe(7500);
    expect(
      view.history.some(
        (h) =>
          Number(h.generalAmount) === 6000 && Number(h.lifeAmount) === 4000,
      ),
      'the earlier split is not in the history',
    ).toBe(true);

    // ⛔ The office's ONE recorded figure was not touched by any of it.
    const org = await rawPrisma.organization.findUniqueOrThrow({
      where: { id: compliance.organizationId },
      select: { paidUpCapital: true },
    });
    expect(Number(org.paidUpCapital)).toBe(10000);
    // And it is not the placement officer's to read: the route is `license.manage`.
    await request(app!.getHttpServer())
      .get('/office-capital-split')
      .set(bearer(placement.accessToken))
      .expect(403);
  });
});
