import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  ensureRole,
  prisma,
  rawPrisma,
  TEST_ORGANIZATION_ID,
} from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { makeLocalInsurer } from './insurer-fixture';
import { freshTotp } from './utils/totp';
import { OFFICE_ADMINISTRATOR_GRANTS } from '../src/modules/provider/office-administrator-grants';

/**
 * MODULE 5, OWNER DECISION 211 — THE OFFICE'S AGREEMENT WITH AN INSURER, OVER HTTP AND AGAINST
 * THE DATABASE.
 *
 * Her «done means», each as its own block:
 *
 *   · «Three insurers with three different sets of durations, each read back as its own.»
 *   · answer 1 — «A change adds a dated row and never erases the old one», proven twice: through
 *     the api, and by asking the DATABASE to rewrite and delete a row and reading its refusal.
 *   · answers 3 and 4 — the credit ceiling takes days and no amount; the settlement cycle is her
 *     list of four and nothing else.
 *   · answer 6 — the two codes are held by the roles she named and by NOBODY else, asserted by
 *     role NAME; and they are absent from what a registration writes for a real office.
 *   · answer 7 — «whoever reads the agreement does not see the commission rate unless he already
 *     holds the existing permission to read it. The api omits the rate … Test both sides by role
 *     name.»
 *   · Part 2 — the insurer's data-processing agreement: its absence is STATED and RECORDED and
 *     never blocks; and the office's own PI policy takes a deductible with no minimum, down to
 *     the database carrying no CHECK on the table at all.
 */

const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const tag = Math.random().toString(36).slice(2, 8);
const FIXTURE_PREFIX = 'M5 Agreement Fixture';
/* A rate chosen to be findable: no other number in this file's bodies is 17.25, so its
   appearance anywhere in an agreement response is the rate and nothing else. */
const RATE = '17.25';

let app: INestApplication<App> | null = null;

interface Actor {
  accessToken: string;
  userId: string;
}
const actors: Record<string, Actor> = {};

const insurers: { id: string; name: string }[] = [];

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` } as Record<string, string>;
}

async function makeUser(roleName: string): Promise<Actor> {
  const email = `m5-${roleName.toLowerCase()}-${tag}-${Math.random().toString(36).slice(2)}@ibms.test`;
  await request(app!.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: `M5 ${roleName}`, email, password: PASSWORD })
    .expect(201);
  const login = await request(app!.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = login.body as { accessToken: string; user: { id: string } };
  const enroll = await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(body.accessToken))
    .expect(201);
  const enrollBody = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  const secret = /[?&]secret=([^&]+)/.exec(enrollBody.otpAuthUri)![1];
  await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(body.accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secret),
    })
    .expect(200);
  const role = await ensureRole(roleName);
  await prisma.userRoleAssignment.create({
    data: { userId: body.user.id, roleId: role.id },
  });
  return { accessToken: body.accessToken, userId: body.user.id };
}

/**
 * The agreement table refuses DELETE by trigger — that is the property under test. So the
 * fixture is removed the way `removeSecondOffice` removes an office: inside one transaction with
 * `session_replication_role = replica`, which is scoped to that transaction and to this
 * throwaway database.
 */
async function removeFixtures(): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    const where = { legalName: { startsWith: FIXTURE_PREFIX } };
    await tx.insurerAgreement.deleteMany({ where: { insurer: where } });
    await tx.commissionAgreement.deleteMany({ where: { insurer: where } });
    await tx.vendor.deleteMany({ where: { insurer: where } });
    await tx.vendor.deleteMany({
      where: { name: { startsWith: FIXTURE_PREFIX } },
    });
    await tx.insurer.deleteMany({ where });
    await tx.professionalIndemnityPolicy.deleteMany({
      where: { insurerName: { startsWith: FIXTURE_PREFIX } },
    });
  });
}

function agreementOf(insurerId: string, as: Actor) {
  return request(app!.getHttpServer())
    .get(`/insurers/${insurerId}/agreement`)
    .set(bearer(as.accessToken));
}

function record(insurerId: string, as: Actor, body: object) {
  return request(app!.getHttpServer())
    .post(`/insurers/${insurerId}/agreement`)
    .set(bearer(as.accessToken))
    .send(body);
}

/** Every key of a JSON value, at any depth. */
function keysDeep(value: unknown, into: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const v of value) keysDeep(v, into);
  } else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      into.push(k);
      keysDeep(v, into);
    }
  }
  return into;
}

const THREE_SETS = [
  {
    agreementReference: `AGR-A-${tag}`,
    startsOn: '2026-01-01',
    endsOn: '2026-12-31',
    premiumCollectionBy: 'BROKER',
    remittanceDays: 30,
    remittanceBasis: 'FROM_MONTH_END',
    maxClientCreditDays: 45,
    quoteResponseDays: 3,
    commissionPaymentDays: 60,
    commissionSettlementCycle: 'MONTHLY',
  },
  {
    agreementReference: `AGR-B-${tag}`,
    startsOn: '2026-03-01',
    endsOn: '2027-02-28',
    premiumCollectionBy: 'INSURER',
    remittanceDays: 15,
    remittanceBasis: 'FROM_COLLECTION_DATE',
    maxClientCreditDays: 0,
    quoteResponseDays: 7,
    commissionPaymentDays: 90,
    commissionEarning: 'PER_INSTALMENT',
    commissionSettlementCycle: 'QUARTERLY',
  },
  {
    agreementReference: `AGR-C-${tag}`,
    startsOn: '2026-06-15',
    endsOn: '2028-06-14',
    premiumCollectionBy: 'BROKER',
    remittanceDays: 45,
    remittanceBasis: 'FROM_MONTH_END',
    maxClientCreditDays: 120,
    quoteResponseDays: 12,
    commissionPaymentDays: 30,
    commissionEarning: 'WHOLE_ON_FIRST_INSTALMENT',
    commissionSettlementCycle: 'SEMI_ANNUAL',
  },
] as const;

beforeAll(async () => {
  await removeFixtures();
  app = await createTestApp();
  for (const role of [
    'BRANCH_DEPARTMENT_MANAGER',
    'PLACEMENT_TECHNICAL_OFFICER',
    'FINANCE_COLLECTIONS_OFFICER',
    'COMPLIANCE_OFFICER',
    'SALES_RELATIONSHIP_OFFICER',
    'OFFICE_ADMINISTRATOR',
  ]) {
    actors[role] = await makeUser(role);
  }
  for (const letter of ['A', 'B', 'C', 'D']) {
    insurers.push(await makeLocalInsurer(`${FIXTURE_PREFIX} ${letter} ${tag}`));
  }
  // The commission rate the agreement must never carry — on insurer A, in force.
  await prisma.commissionAgreement.create({
    data: {
      insurerId: insurers[0].id,
      insuranceLine: 'Property All Risks',
      ratePercent: RATE,
    },
  });
}, 600_000);

afterAll(async () => {
  await removeFixtures();
  await app?.close();
  app = null;
});

const MANAGER = () => actors.BRANCH_DEPARTMENT_MANAGER;

describe('three insurers, three sets of durations, each read back as its own', () => {
  it('records the three sets, one per insurer', async () => {
    for (let i = 0; i < 3; i += 1) {
      await record(insurers[i].id, MANAGER(), THREE_SETS[i]).expect(201);
    }
  });

  it('and each insurer answers with ITS OWN set — every term, compared whole', async () => {
    for (let i = 0; i < 3; i += 1) {
      const res = await agreementOf(insurers[i].id, MANAGER()).expect(200);
      const inForce = (res.body as { inForce: Record<string, unknown> })
        .inForce;
      expect(inForce, `insurer ${i} has no agreement in force`).not.toBeNull();
      for (const [term, value] of Object.entries(THREE_SETS[i])) {
        expect(inForce[term], `insurer ${i}, ${term}`).toBe(value);
      }
    }
    // The three really differ: a fixture of three identical sets would pass the loop above.
    for (const term of [
      'remittanceDays',
      'maxClientCreditDays',
      'quoteResponseDays',
      'commissionPaymentDays',
      'commissionSettlementCycle',
      'commissionEarning',
    ] as const) {
      const values = THREE_SETS.map(
        // The first set names no way of earning at all: that is its own third value.
        (set: Partial<Record<typeof term, string | number>>) => set[term],
      );
      expect(new Set(values).size, term).toBe(3);
    }
  });

  it("an insurer with no agreement answers «none», not somebody else's", async () => {
    const res = await agreementOf(insurers[3].id, MANAGER()).expect(200);
    expect(res.body).toMatchObject({ inForce: null, history: [] });
  });

  it('⛔ no term is mandatory: a record of ONE figure is accepted, the rest staying unrecorded', async () => {
    const res = await record(insurers[3].id, MANAGER(), {
      quoteResponseDays: 4,
    }).expect(201);
    const inForce = (res.body as { inForce: Record<string, unknown> }).inForce;
    expect(inForce.quoteResponseDays).toBe(4);
    expect(inForce.remittanceDays).toBeNull();
    expect(inForce.commissionSettlementCycle).toBeNull();
    // No end date recorded, so no status is asserted on the office's behalf.
    expect(inForce.status).toBeNull();
  });
});

describe('answer 1 — a change adds a dated row and never erases the old one', () => {
  it('a changed term becomes the row in force, and the old row is kept, closed, in the history', async () => {
    const before = await agreementOf(insurers[0].id, MANAGER()).expect(200);
    const oldId = (before.body as { inForce: { id: string } }).inForce.id;

    const res = await record(insurers[0].id, MANAGER(), {
      ...THREE_SETS[0],
      remittanceDays: 21,
      changeNote: 'Renegotiated in the annual review.',
    }).expect(201);
    const body = res.body as {
      inForce: { id: string; remittanceDays: number; effectiveTo: null };
      history: {
        id: string;
        remittanceDays: number;
        effectiveTo: string | null;
      }[];
    };
    expect(body.inForce.id).not.toBe(oldId);
    expect(body.inForce.remittanceDays).toBe(21);
    expect(body.inForce.effectiveTo).toBeNull();
    expect(body.history.map((h) => h.id)).toEqual([oldId]);
    // The OLD figure is still there to be read — thirty, not twenty-one.
    expect(body.history[0].remittanceDays).toBe(30);
    expect(body.history[0].effectiveTo).not.toBeNull();
  });

  it('the same terms sent again write NOTHING — a save with no change is not a version', async () => {
    const count = () =>
      rawPrisma.insurerAgreement.count({
        where: { insurerId: insurers[0].id },
      });
    const before = await count();
    expect(before).toBe(2);
    await record(insurers[0].id, MANAGER(), {
      ...THREE_SETS[0],
      remittanceDays: 21,
    }).expect(201);
    expect(await count()).toBe(before);
  });

  it('exactly ONE row per insurer is in force, however many it has', async () => {
    const open = await rawPrisma.insurerAgreement.groupBy({
      by: ['insurerId'],
      where: {
        insurerId: { in: insurers.map((i) => i.id) },
        effectiveTo: null,
      },
      _count: true,
    });
    expect(open.map((g) => g._count)).toEqual([1, 1, 1, 1]);
  });

  it('🔴 the DATABASE refuses to rewrite a term on a stored row, by name', async () => {
    const row = await rawPrisma.insurerAgreement.findFirstOrThrow({
      where: { insurerId: insurers[0].id, effectiveTo: null },
    });
    await expect(
      rawPrisma.$executeRawUnsafe(
        `UPDATE "InsurerAgreement" SET "remittanceDays" = 999 WHERE "id" = $1`,
        row.id,
      ),
    ).rejects.toThrow(/InsurerAgreement/);
    const after = await rawPrisma.insurerAgreement.findUniqueOrThrow({
      where: { id: row.id },
    });
    expect(after.remittanceDays).toBe(21);
  });

  it('🔴 and refuses to rewrite a CLOSED row, which is the old one a change must never erase', async () => {
    const closed = await rawPrisma.insurerAgreement.findFirstOrThrow({
      where: { insurerId: insurers[0].id, effectiveTo: { not: null } },
    });
    await expect(
      rawPrisma.$executeRawUnsafe(
        `UPDATE "InsurerAgreement" SET "effectiveTo" = NULL WHERE "id" = $1`,
        closed.id,
      ),
    ).rejects.toThrow(/InsurerAgreement/);
  });

  it('🔴 and refuses to DELETE one', async () => {
    const closed = await rawPrisma.insurerAgreement.findFirstOrThrow({
      where: { insurerId: insurers[0].id, effectiveTo: { not: null } },
    });
    await expect(
      rawPrisma.$executeRawUnsafe(
        `DELETE FROM "InsurerAgreement" WHERE "id" = $1`,
        closed.id,
      ),
    ).rejects.toThrow(/InsurerAgreement/);
    expect(
      await rawPrisma.insurerAgreement.count({ where: { id: closed.id } }),
    ).toBe(1);
  });

  it('an agreement that ends before it starts is refused BY ITS CODE, and nothing is written', async () => {
    const before = await rawPrisma.insurerAgreement.count({
      where: { insurerId: insurers[1].id },
    });
    const res = await record(insurers[1].id, MANAGER(), {
      ...THREE_SETS[1],
      startsOn: '2027-01-01',
      endsOn: '2026-01-01',
    }).expect(422);
    expect((res.body as { code?: string }).code).toBe(
      'PERIOD_END_BEFORE_START',
    );
    expect(
      await rawPrisma.insurerAgreement.count({
        where: { insurerId: insurers[1].id },
      }),
    ).toBe(before);
  });
});

describe('answers 3 and 4 — days only, and the cycle is her list', () => {
  it('⛔ the credit ceiling has no amount: a body naming one is refused, naming the property', async () => {
    const res = await record(insurers[1].id, MANAGER(), {
      ...THREE_SETS[1],
      maxClientCreditAmount: '5000.000',
    }).expect(400);
    expect(JSON.stringify(res.body)).toContain('maxClientCreditAmount');
  });

  it('accepts each of the four cycles she listed', async () => {
    for (const cycle of ['MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'ANNUAL']) {
      const res = await record(insurers[2].id, MANAGER(), {
        ...THREE_SETS[2],
        commissionSettlementCycle: cycle,
      }).expect(201);
      expect(
        (res.body as { inForce: { commissionSettlementCycle: string } }).inForce
          .commissionSettlementCycle,
      ).toBe(cycle);
    }
  });

  it('and refuses a cycle that is not on it, naming the field', async () => {
    const res = await record(insurers[2].id, MANAGER(), {
      ...THREE_SETS[2],
      commissionSettlementCycle: 'WEEKLY',
    }).expect(400);
    expect(JSON.stringify(res.body)).toContain('commissionSettlementCycle');
  });

  it('refuses a negative number of days, naming the field', async () => {
    const res = await record(insurers[2].id, MANAGER(), {
      ...THREE_SETS[2],
      commissionPaymentDays: -1,
    }).expect(400);
    expect(JSON.stringify(res.body)).toContain('commissionPaymentDays');
  });
});

describe('answer 7 — the agreement never carries the commission rate; both sides, by role name', () => {
  const commissionRates = (as: Actor) =>
    request(app!.getHttpServer())
      .get(`/commission/agreements?insurerId=${insurers[0].id}`)
      .set(bearer(as.accessToken));

  it('non-vacuity: insurer A really has a rate in force, and a rate reader really sees it', async () => {
    const res = await commissionRates(actors.COMPLIANCE_OFFICER).expect(200);
    expect(JSON.stringify(res.body)).toContain(RATE);
  });

  it('🔴 PLACEMENT_TECHNICAL_OFFICER reads the agreement and is REFUSED the rate', async () => {
    const actor = actors.PLACEMENT_TECHNICAL_OFFICER;
    const res = await agreementOf(insurers[0].id, actor).expect(200);
    expect((res.body as { inForce: unknown }).inForce).not.toBeNull();
    expect(JSON.stringify(res.body)).not.toContain(RATE);
    for (const key of keysDeep(res.body)) {
      expect(key, `the agreement response carries "${key}"`).not.toMatch(
        /rate|percent|bonus|override/i,
      );
    }
    // The other side of the same reader: the existing route refuses them, as it always did.
    await commissionRates(actor).expect(403);
  });

  for (const roleName of [
    'BRANCH_DEPARTMENT_MANAGER',
    'COMPLIANCE_OFFICER',
    'FINANCE_COLLECTIONS_OFFICER',
  ]) {
    it(`${roleName} already holds a permission to read rates: sees them on the EXISTING route, and still not in the agreement`, async () => {
      const actor = actors[roleName];
      const agreement = await agreementOf(insurers[0].id, actor).expect(200);
      expect(JSON.stringify(agreement.body)).not.toContain(RATE);
      for (const key of keysDeep(agreement.body)) {
        expect(key).not.toMatch(/rate|percent|bonus|override/i);
      }
      const rates = await commissionRates(actor).expect(200);
      expect(JSON.stringify(rates.body)).toContain(RATE);
    });
  }
});

describe('answer 6 — who holds the two codes, by role name', () => {
  async function holdersOf(code: string): Promise<string[]> {
    const rows = await rawPrisma.rolePermission.findMany({
      where: {
        organizationId: TEST_ORGANIZATION_ID,
        permission: { code },
      },
      select: { role: { select: { name: true } } },
    });
    return rows.map((r) => r.role.name).sort();
  }

  it('read: the manager, placement, finance and compliance — and nobody else', async () => {
    expect(await holdersOf('insurer-agreement.read')).toEqual([
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'FINANCE_COLLECTIONS_OFFICER',
      'PLACEMENT_TECHNICAL_OFFICER',
    ]);
  });

  it('manage: the office manager alone', async () => {
    expect(await holdersOf('insurer-agreement.manage')).toEqual([
      'BRANCH_DEPARTMENT_MANAGER',
    ]);
  });

  it("⛔ neither is in what a REGISTRATION writes for a real office's administrator", () => {
    // Non-vacuity: the list is the real one and is not empty.
    expect(OFFICE_ADMINISTRATOR_GRANTS).toContain('insurer.read');
    expect(OFFICE_ADMINISTRATOR_GRANTS).not.toContain('insurer-agreement.read');
    expect(OFFICE_ADMINISTRATOR_GRANTS).not.toContain(
      'insurer-agreement.manage',
    );
  });

  it('the administrator, holding neither, is refused the agreement — and still opens the insurer', async () => {
    const actor = actors.OFFICE_ADMINISTRATOR;
    await agreementOf(insurers[0].id, actor).expect(403);
    await record(insurers[0].id, actor, THREE_SETS[0]).expect(403);
    await request(app!.getHttpServer())
      .get(`/insurers/${insurers[0].id}`)
      .set(bearer(actor.accessToken))
      .expect(200);
  });

  it('a READER cannot record: placement, finance and compliance are each refused the write', async () => {
    for (const roleName of [
      'PLACEMENT_TECHNICAL_OFFICER',
      'FINANCE_COLLECTIONS_OFFICER',
      'COMPLIANCE_OFFICER',
    ]) {
      await record(insurers[1].id, actors[roleName], {
        ...THREE_SETS[1],
        remittanceDays: 1,
      }).expect(403);
    }
    const res = await agreementOf(insurers[1].id, MANAGER()).expect(200);
    expect(
      (res.body as { inForce: { remittanceDays: number } }).inForce
        .remittanceDays,
    ).toBe(15);
  });

  it('SALES holds `insurer.read` and neither agreement code: opens the insurer, refused the agreement', async () => {
    const actor = actors.SALES_RELATIONSHIP_OFFICER;
    await request(app!.getHttpServer())
      .get(`/insurers/${insurers[0].id}`)
      .set(bearer(actor.accessToken))
      .expect(200);
    await agreementOf(insurers[0].id, actor).expect(403);
  });

  it('FINANCE holds the agreement read and not `insurer.read`: the file it sits on opens for them', async () => {
    const actor = actors.FINANCE_COLLECTIONS_OFFICER;
    await request(app!.getHttpServer())
      .get(`/insurers/${insurers[0].id}`)
      .set(bearer(actor.accessToken))
      .expect(200);
    await request(app!.getHttpServer())
      .get('/insurers')
      .set(bearer(actor.accessToken))
      .expect(200);
    // And nothing was WRITTEN wider: the insurer record itself is still not theirs to edit.
    await request(app!.getHttpServer())
      .patch(`/insurers/${insurers[0].id}`)
      .set(bearer(actor.accessToken))
      .send({ brokerRelationsName: 'Not allowed' })
      .expect(403);
  });
});

describe("Part 2 — the insurer's data-processing agreement: stated, recorded, and never a block", () => {
  it('an insurer that is not a vendor is stated as having none — and the agreement was still recorded', async () => {
    const res = await agreementOf(insurers[1].id, MANAGER()).expect(200);
    const body = res.body as {
      inForce: unknown;
      dataProcessingAgreement: { state: string };
    };
    expect(body.dataProcessingAgreement.state).toBe('NO_VENDOR');
    expect(body.inForce).not.toBeNull();
  });

  it('and the absence is RECORDED on the audit row of the change it stood beside', async () => {
    const inForce = await rawPrisma.insurerAgreement.findFirstOrThrow({
      where: { insurerId: insurers[1].id, effectiveTo: null },
    });
    const audit = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'InsurerAgreement', entityId: inForce.id },
    });
    expect(
      (audit.afterValue as { dataProcessingAgreementState?: string })
        .dataProcessingAgreementState,
    ).toBe('NO_VENDOR');
  });

  it('registering the insurer as a vendor moves the state to «no agreement in force» — still not a block', async () => {
    const created = await request(app!.getHttpServer())
      .post('/vendors')
      .set(bearer(MANAGER().accessToken))
      .send({
        name: `${FIXTURE_PREFIX} vendor ${tag}`,
        vendorType: 'insurer',
        insurerId: insurers[1].id,
      })
      .expect(201);
    const vendorId = (created.body as { id: string }).id;

    const res = await agreementOf(insurers[1].id, MANAGER()).expect(200);
    expect(
      (res.body as { dataProcessingAgreement: object }).dataProcessingAgreement,
    ).toMatchObject({ state: 'NOT_IN_FORCE', vendorId });

    // A change recorded now succeeds, and its audit row says what the state was.
    const changed = await record(insurers[1].id, MANAGER(), {
      ...THREE_SETS[1],
      commissionPaymentDays: 75,
    }).expect(201);
    const newId = (changed.body as { inForce: { id: string } }).inForce.id;
    const audit = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'InsurerAgreement', entityId: newId },
    });
    expect(
      (audit.afterValue as { dataProcessingAgreementState?: string })
        .dataProcessingAgreementState,
    ).toBe('NOT_IN_FORCE');
  });

  it('a SECOND vendor row for the same insurer is a conflict — one answer per company', async () => {
    await request(app!.getHttpServer())
      .post('/vendors')
      .set(bearer(MANAGER().accessToken))
      .send({
        name: `${FIXTURE_PREFIX} vendor twice ${tag}`,
        vendorType: 'insurer',
        insurerId: insurers[1].id,
      })
      .expect(409);
  });

  it('an insurer link on a vendor that is not an insurer is refused, and so is an unknown insurer', async () => {
    await request(app!.getHttpServer())
      .post('/vendors')
      .set(bearer(MANAGER().accessToken))
      .send({
        name: `${FIXTURE_PREFIX} vendor wrong type ${tag}`,
        vendorType: 'processor',
        insurerId: insurers[2].id,
      })
      .expect(400);
    await request(app!.getHttpServer())
      .post('/vendors')
      .set(bearer(MANAGER().accessToken))
      .send({
        name: `${FIXTURE_PREFIX} vendor unknown ${tag}`,
        vendorType: 'insurer',
        insurerId: '00000000-0000-4000-8000-00000000dead',
      })
      .expect(404);
  });

  it('an active agreement on that vendor reads as IN FORCE on the insurer', async () => {
    const vendor = await rawPrisma.vendor.findFirstOrThrow({
      where: { insurerId: insurers[1].id },
    });
    await prisma.dataProcessingAgreement.create({
      data: {
        vendorId: vendor.id,
        signedAt: new Date('2026-03-01T00:00:00.000Z'),
        expiresAt: new Date('2099-03-01T00:00:00.000Z'),
      },
    });
    const res = await agreementOf(insurers[1].id, MANAGER()).expect(200);
    expect(
      (res.body as { dataProcessingAgreement: { state: string } })
        .dataProcessingAgreement.state,
    ).toBe('IN_FORCE');
    await rawPrisma.dataProcessingAgreement.deleteMany({
      where: { vendorId: vendor.id },
    });
  });
});

describe('Part 1 — the insurer record: broker-relations contact, rest days and the update trail', () => {
  it('stores and returns the three broker-relations fields and the rest days', async () => {
    const res = await request(app!.getHttpServer())
      .patch(`/insurers/${insurers[2].id}`)
      .set(bearer(actors.OFFICE_ADMINISTRATOR.accessToken))
      .send({
        brokerRelationsName: 'Lina Haddad',
        brokerRelationsEmail: 'broker.relations@example.test',
        brokerRelationsPhone: '+962 6 555 0100',
        restDays: [6, 5],
      })
      .expect(200);
    expect(res.body).toMatchObject({
      brokerRelationsName: 'Lina Haddad',
      brokerRelationsEmail: 'broker.relations@example.test',
      brokerRelationsPhone: '+962 6 555 0100',
      restDays: [5, 6],
    });
    expect((res.body as { updatedAt: string | null }).updatedAt).not.toBeNull();
  });

  it('stamps WHO on the row, and does not serve the id', async () => {
    const row = await rawPrisma.insurer.findUniqueOrThrow({
      where: { id: insurers[2].id },
    });
    expect(row.updatedByUserId).toBe(actors.OFFICE_ADMINISTRATOR.userId);
    const res = await request(app!.getHttpServer())
      .get(`/insurers/${insurers[2].id}`)
      .set(bearer(MANAGER().accessToken))
      .expect(200);
    expect(res.body).not.toHaveProperty('updatedByUserId');
  });

  it('an insurer nobody has edited has NO update date — it is not back-filled', async () => {
    const res = await request(app!.getHttpServer())
      .get(`/insurers/${insurers[3].id}`)
      .set(bearer(MANAGER().accessToken))
      .expect(200);
    expect((res.body as { updatedAt: string | null }).updatedAt).toBeNull();
  });
});

describe("Part 2 — the office's own PI policy takes a deductible, and no minimum is imposed", () => {
  const post = (body: object) =>
    request(app!.getHttpServer())
      .post('/pi-policy')
      .set(bearer(actors.COMPLIANCE_OFFICER.accessToken))
      .send(body);

  it('accepts the smallest amounts the format can express for the cover AND the deductible', async () => {
    const res = await post({
      insurerName: `${FIXTURE_PREFIX} PI one fils ${tag}`,
      coverageLimit: '0.001',
      deductible: '0.001',
      expiresAt: '2099-12-31',
    }).expect(201);
    expect(res.body).toMatchObject({
      coverageLimit: '0.001',
      deductible: '0.001',
    });
  });

  it('accepts a deductible larger than the cover, and a policy with none', async () => {
    const big = await post({
      insurerName: `${FIXTURE_PREFIX} PI large deductible ${tag}`,
      coverageLimit: '1000.000',
      deductible: '250000.000',
      expiresAt: '2099-12-31',
    }).expect(201);
    expect((big.body as { deductible: string }).deductible).toBe('250000.000');
    const none = await post({
      insurerName: `${FIXTURE_PREFIX} PI no deductible ${tag}`,
      coverageLimit: '1000.000',
      expiresAt: '2099-12-31',
    }).expect(201);
    expect((none.body as { deductible: string | null }).deductible).toBeNull();
  });

  it('⛔ the TABLE carries no CHECK constraint at all, so no floor lives in the database either', async () => {
    const rows = await rawPrisma.$queryRawUnsafe<{ conname: string }[]>(
      `SELECT c.conname FROM pg_constraint c
         JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'ProfessionalIndemnityPolicy' AND c.contype = 'c'`,
    );
    expect(rows.map((r) => r.conname)).toEqual([]);
    // Non-vacuity: the same query DOES find a check on a table that has them.
    const control = await rawPrisma.$queryRawUnsafe<{ conname: string }[]>(
      `SELECT c.conname FROM pg_constraint c
         JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'InsurerAgreement' AND c.contype = 'c'`,
    );
    expect(control.length).toBeGreaterThan(0);
  });
});
