import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { ScreeningOperationGateService } from '../src/modules/customer/screening-operation-gate.service';
import { jordanDay } from './utils/transfer';

/**
 * MODULE 15 PARTS 0–2 — KNOW YOUR CUSTOMER AND SANCTIONS SCREENING, OVER HTTP AND DATABASE.
 *
 * TWO OFFICES OF ITS OWN (A and B). Nothing here touches the seeded office or an automatic list:
 * the only list this file publishes is a hand-imported national one, which belongs to the office
 * that imported it. One `describe` per numbered item of the module's brief; every refusal is
 * asserted BY ITS CODE and every boundary has a fixture on each side.
 *
 * ⛔ «An answer that claims a check that did not happen is worse than no answer» — so the
 * assertions that matter most here are the ones about what a row does NOT say.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M15-${RUN}`;
const OFFICE_A = `zz-m15-a-${RUN}`;
const OFFICE_B = `zz-m15-b-${RUN}`;
const DAY_MS = 86_400_000;
/** The name on the imported list — and the name of one customer in EACH office. */
const LISTED_NAME = `Zzlisted Fifteen ${RUN} Person`;

const ALL_CODES = [
  'sanctions.screen',
  'screening.run',
  'screening.list-age.manage',
  'watchlist.national.import',
  'customer.pep.declare',
  'customer.360-view.read',
  'risk-rating.review',
  'kyc.capture',
  'kyc.approve',
  'aml.alert.open',
  'aml.alert.close',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());

let a: Actor; // office A — every code of parts 0–2
let aReader: Actor; // office A — reads the lists, writes nothing
let aNobody: Actor; // office A — none of the module's codes
let aOpener: Actor; // office A — opens monitoring alerts, may not close them
let b: Actor; // office B — every code

let seq = 0;

function iso(daysFromNow: number): string {
  return jordanDay(daysFromNow);
}
function codeOf(res: { body: unknown }): string | undefined {
  return (res.body as { code?: string }).code;
}
function get(path: string, as: Actor) {
  return http().get(path).set(bearer(as.accessToken));
}
function post(path: string, as: Actor, body: object = {}) {
  return http().post(path).set(bearer(as.accessToken)).send(body);
}
function upload(as: Actor, csv: string, issuedOn: string, name = 'list.csv') {
  return http()
    .post('/watchlist-national/imports')
    .set(bearer(as.accessToken))
    .field('issuedOn', issuedOn)
    .attach('file', Buffer.from(csv, 'utf8'), {
      filename: name,
      contentType: 'text/csv',
    });
}

async function customerIn(as: Actor, name?: string): Promise<string> {
  seq += 1;
  const row = await rawPrisma.customer.create({
    data: {
      organizationId: as.organizationId,
      customerType: 'CORPORATE',
      legalName: name ?? `${FIXTURE} customer ${seq}`,
      ownerUserId: as.userId,
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  return row.id;
}
async function fileFor(as: Actor, customerId: string): Promise<string> {
  const row = await rawPrisma.kYCRecord.create({
    data: {
      organizationId: as.organizationId,
      customerId,
      createdByUserId: as.userId,
      status: 'SUBMITTED',
      submittedAt: new Date(),
    },
    select: { id: true },
  });
  return row.id;
}
async function resultsOf(kycRecordId: string) {
  return rawPrisma.screeningResult.findMany({
    where: { kycRecordId },
    orderBy: { screenedAt: 'asc' },
  });
}

interface CoverageRow {
  customer: { id: string; name: string };
  kycRecordId: string | null;
  screened: boolean;
  attemptedWithoutAList: boolean;
  lastScreenedAt: string | null;
  datasetVersion: string | null;
  listAge:
    | {
        source: string;
        state: string;
        version: string | null;
        asOf: string | null;
      }[]
    | null;
  reason: { text: string; recordedBy: string | null } | null;
}
interface CoveragePage {
  items: CoverageRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    customers: number;
    unscreened: number;
    unscreenedNoReason: number;
  };
}
async function coverage(
  as: Actor,
  query: Record<string, string | number> = {},
): Promise<CoveragePage> {
  const text = new URLSearchParams(
    Object.entries(query).map(([k, v]) => [k, String(v)]),
  ).toString();
  return (await get(`/screening-coverage?${text}`, as).expect(200))
    .body as CoveragePage;
}

interface ImportView {
  import: {
    id: string;
    status: string;
    issuedOn: string | null;
    fileName: string | null;
    recordCount: number;
    importedBy: string | null;
  };
  sample: { name: string; reference: string | null }[];
}

let publishedImportId = '';

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE_A, `${FIXTURE} A`);
  await standUpOffice(OFFICE_B, `${FIXTURE} B`);
  const all = await roleWith(OFFICE_A, 'M15_ALL', ALL_CODES);
  const read = await roleWith(OFFICE_A, 'M15_READ', [
    'sanctions.screen',
    'kyc.capture',
    'customer.360-view.read',
  ]);
  const none = await roleWith(OFFICE_A, 'M15_NONE', ['document.read']);
  const opener = await roleWith(OFFICE_A, 'M15_OPEN', ['aml.alert.open']);
  const allB = await roleWith(OFFICE_B, 'M15_ALL', ALL_CODES);
  a = await userIn(app, OFFICE_A, all, 'm15-a');
  aReader = await userIn(app, OFFICE_A, read, 'm15-a-read');
  aNobody = await userIn(app, OFFICE_A, none, 'm15-a-none');
  aOpener = await userIn(app, OFFICE_A, opener, 'm15-a-open');
  b = await userIn(app, OFFICE_B, allB, 'm15-b');
}, 600_000);

afterAll(async () => {
  // A publish starts a re-screening batch it does not wait for; let it finish before the
  // offices it reads are removed.
  await new Promise((resolve) => setTimeout(resolve, 3_000));
  await app?.close();
  await rawPrisma.$transaction(async (tx) => {
    const versions = await tx.watchlistDatasetVersion.findMany({
      where: { importedByOrganizationId: { in: [OFFICE_A, OFFICE_B] } },
      select: { id: true, syncRunId: true },
    });
    const ids = versions.map((v) => v.id);
    await tx.screeningMatch.updateMany({
      where: { watchlistEntry: { datasetVersionId: { in: ids } } },
      data: { watchlistEntryId: null },
    });
    await tx.watchlistEntry.deleteMany({
      where: { datasetVersionId: { in: ids } },
    });
    await tx.watchlistDatasetVersion.deleteMany({ where: { id: { in: ids } } });
    await tx.watchlistSyncRun.deleteMany({
      where: {
        id: {
          in: versions
            .map((v) => v.syncRunId)
            .filter((id): id is string => id !== null),
        },
      },
    });
  });
  await removeGateFixture([OFFICE_A, OFFICE_B]);
}, 300_000);

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Item 4 runs FIRST: a screening can only answer «clear» against a list that holds something,
// and the national list this office imports is the one list this file is allowed to publish.

describe('item 4 — the national list is imported by hand: file, issue date, who, preview, publish', () => {
  const csv = [
    'الاسم,الرقم المرجعي,ملاحظات',
    `${LISTED_NAME},JO-${RUN}-1,سطر اختبار`,
    `${FIXTURE} another listed name,JO-${RUN}-2,`,
    `${FIXTURE} another listed name,JO-${RUN}-2,`, // the same reference twice
    ',,', // an empty row
  ].join('\n');

  it('refuses a holder of no import code, and writes nothing', async () => {
    const before = await rawPrisma.watchlistDatasetVersion.count({
      where: { importedByOrganizationId: OFFICE_A },
    });
    await upload(aReader, csv, iso(-30)).expect(403);
    expect(
      await rawPrisma.watchlistDatasetVersion.count({
        where: { importedByOrganizationId: OFFICE_A },
      }),
    ).toBe(before);
  });

  it('refuses no file, a file with no names, and an issue date after today — each by its code', async () => {
    const noFile = await http()
      .post('/watchlist-national/imports')
      .set(bearer(a.accessToken))
      .field('issuedOn', iso(-1));
    expect(noFile.status).toBe(422);
    expect(codeOf(noFile)).toBe('NATIONAL_LIST_FILE_REQUIRED');

    const empty = await upload(a, 'الاسم\n\n,\n', iso(-1));
    expect(empty.status).toBe(422);
    expect(codeOf(empty)).toBe('NATIONAL_LIST_FILE_HAS_NO_NAMES');

    const future = await upload(a, csv, iso(2));
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('NATIONAL_LIST_ISSUE_DATE_IN_FUTURE');

    // Yesterday is accepted — the other side of the boundary — and is then discarded.
    const ok = await upload(a, csv, iso(-1)).expect(201);
    const id = (ok.body as ImportView).import.id;
    const short = await post(`/watchlist-national/imports/${id}/reject`, a, {
      reason: 'قصير',
    });
    expect(short.status).toBe(400);
    await post(`/watchlist-national/imports/${id}/reject`, a, {
      reason: 'رُفع للتجربة وليس القائمة المعتمدة',
    }).expect(201);
    const again = await post(`/watchlist-national/imports/${id}/publish`, a);
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('NATIONAL_LIST_IMPORT_NOT_AWAITING_PUBLICATION');
  });

  it('an import is previewed before anything is in force, then published by the person who holds the code', async () => {
    const issuedOn = iso(-30);
    const res = await upload(a, csv, issuedOn, 'القائمة الوطنية.csv').expect(
      201,
    );
    const view = res.body as ImportView & {
      read: { skippedDuplicate: number; hadHeader: boolean };
    };
    expect(view.import.status).toBe('VALIDATED');
    expect(view.import.issuedOn).toBe(issuedOn);
    expect(view.import.fileName).toBe('القائمة الوطنية.csv');
    expect(view.import.recordCount).toBe(2);
    expect(view.import.importedBy).toBeTruthy();
    expect(view.read.hadHeader).toBe(true);
    expect(view.read.skippedDuplicate).toBe(1);
    expect(view.sample.map((s) => s.name)).toContain(LISTED_NAME);

    // NOT IN FORCE YET: a customer of that very name is not a hit before publication.
    const before = await customerIn(a, LISTED_NAME);
    const beforeFile = await fileFor(a, before);
    await post(`/screening-coverage/${before}/screen`, a).expect(201);
    expect((await resultsOf(beforeFile)).map((r) => r.result)).not.toContain(
      'HIT',
    );

    const published = (
      await post(`/watchlist-national/imports/${view.import.id}/publish`, a)
    ).body as ImportView;
    expect(published.import.status).toBe('PUBLISHED');
    publishedImportId = view.import.id;

    // The same file, the same customer, after publication: a hit, on a NEW row.
    await post(`/screening-coverage/${before}/screen`, a).expect(201);
    const rows = await resultsOf(beforeFile);
    expect(rows.at(-1)?.result).toBe('HIT');
    expect(rows.length).toBeGreaterThanOrEqual(2);
  });

  it('🔴 another office does not read it: same customer name there is no hit, and the import does not exist for it', async () => {
    const theirs = await customerIn(b, LISTED_NAME);
    const theirFile = await fileFor(b, theirs);
    await post(`/screening-coverage/${theirs}/screen`, b).expect(201);
    const rows = await resultsOf(theirFile);
    expect(rows).toHaveLength(1);
    expect(rows[0].result).not.toBe('HIT');

    const list = (await get('/watchlist-national/imports', b).expect(200))
      .body as { items: unknown[] };
    expect(list.items).toHaveLength(0);
    // Byte-identical to an import that does not exist — B does not learn that A has one.
    const real = await get(
      `/watchlist-national/imports/${publishedImportId}`,
      b,
    );
    const ghost = await get(
      '/watchlist-national/imports/00000000-0000-4000-8000-000000000000',
      b,
    );
    expect(real.status).toBe(404);
    expect(real.body).toEqual(ghost.body);
    const publish = await post(
      `/watchlist-national/imports/${publishedImportId}/publish`,
      b,
    );
    expect(publish.status).toBe(404);
  });

  it('a second office publishes its own national list beside the first', async () => {
    const res = await upload(
      b,
      `name\n${FIXTURE} listed only in office B\n`,
      iso(-10),
    ).expect(201);
    const id = (res.body as ImportView).import.id;
    await post(`/watchlist-national/imports/${id}/publish`, b).expect(201);
    const inForce = await rawPrisma.watchlistDatasetVersion.findMany({
      where: {
        source: 'JO_NATIONAL',
        status: 'PUBLISHED',
        importedByOrganizationId: { in: [OFFICE_A, OFFICE_B] },
      },
      select: { importedByOrganizationId: true },
    });
    expect(inForce.map((v) => v.importedByOrganizationId).sort()).toEqual(
      [OFFICE_A, OFFICE_B].sort(),
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════

describe('item 1 — one sanctions check is written as ONE row, and an old copy is marked as what it was', () => {
  let customerId = '';
  let kycRecordId = '';
  beforeAll(async () => {
    customerId = await customerIn(a);
    kycRecordId = await fileFor(a, customerId);
  });

  it('a screening writes one row, of type SANCTIONS — never a «PEP» or an «AML» row', async () => {
    await post(`/screening-coverage/${customerId}/screen`, a).expect(201);
    const rows = await resultsOf(kycRecordId);
    expect(rows).toHaveLength(1);
    expect(rows[0].screeningType).toBe('SANCTIONS');
    expect(rows[0].recordedWithoutACheck).toBe(false);
    expect(rows[0].trigger).toBe('PERSON_ASKED');
  });

  it('an old PEP/AML row is kept, reads as recorded without a check, and its finding cannot be rewritten', async () => {
    const old = await rawPrisma.screeningResult.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId,
        screeningType: 'PEP',
        result: 'CLEAR',
        recordedWithoutACheck: true,
        screenedAt: new Date(Date.now() - 400 * DAY_MS),
      },
    });
    const body = (
      await get(`/kyc-records/${kycRecordId}/screening-results`, a).expect(200)
    ).body as {
      results: {
        id: string;
        screeningType: string;
        recordedWithoutACheck: boolean;
      }[];
    };
    const sent = body.results.find((r) => r.id === old.id);
    expect(sent?.recordedWithoutACheck).toBe(true);
    expect(
      body.results.filter(
        (r) => r.screeningType !== 'SANCTIONS' && !r.recordedWithoutACheck,
      ),
    ).toHaveLength(0);

    await expect(
      rawPrisma.screeningResult.update({
        where: { id: old.id },
        data: { result: 'HIT' },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.screeningResult.update({
        where: { id: old.id },
        data: { recordedWithoutACheck: false },
      }),
    ).rejects.toThrow();
  });

  it('the coverage list counts only a real sanctions check: a customer with an old copy alone is NOT screened', async () => {
    const onlyOld = await customerIn(a);
    const file = await fileFor(a, onlyOld);
    await rawPrisma.screeningResult.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId: file,
        screeningType: 'AML',
        result: 'CLEAR',
        recordedWithoutACheck: true,
      },
    });
    const page = await coverage(a, { filter: 'unscreened', pageSize: 200 });
    expect(page.items.map((i) => i.customer.id)).toContain(onlyOld);
  });
});

describe('item 2 — the two codes are named for what they do, and closing an alert is its own code', () => {
  it('the catalogue holds the new names and not the old ones', async () => {
    const codes = (
      await rawPrisma.permission.findMany({
        where: {
          code: {
            in: [
              'sanctions.screen',
              'aml.alert.open',
              'aml.alert.close',
              'sanctions-pep.screen',
              'aml.monitor',
            ],
          },
        },
        select: { code: true },
      })
    )
      .map((p) => p.code)
      .sort();
    expect(codes).toEqual([
      'aml.alert.close',
      'aml.alert.open',
      'sanctions.screen',
    ]);
  });

  it('whoever holds «open» in a seeded role holds «close» too — nobody gained or lost by the split', async () => {
    const holders = async (code: string) =>
      (
        await rawPrisma.rolePermission.findMany({
          where: {
            permission: { code },
            organizationId: { notIn: [OFFICE_A, OFFICE_B] },
          },
          select: { roleId: true },
        })
      )
        .map((r) => r.roleId)
        .sort();
    const open = await holders('aml.alert.open');
    expect(open.length).toBeGreaterThan(0);
    expect(await holders('aml.alert.close')).toEqual(open);
  });

  it('a holder of «open» alone is refused the close, and a holder of «close» reaches the record', async () => {
    const ghost = '00000000-0000-4000-8000-000000000000';
    await post(`/transaction-monitoring-alerts/${ghost}/close`, aOpener, {
      resolution: 'لا شيء يستدعي المتابعة',
    }).expect(403);
    const reached = await post(
      `/transaction-monitoring-alerts/${ghost}/close`,
      a,
      {
        resolution: 'لا شيء يستدعي المتابعة',
      },
    );
    expect(reached.status).not.toBe(403);
  });
});

describe('item 3 — every customer is screened, or carries a written reason why not', () => {
  let screened = '';
  let bare = '';
  let reasoned = '';
  let noFile = '';
  beforeAll(async () => {
    screened = await customerIn(a, `${FIXTURE} coverage screened`);
    await fileFor(a, screened);
    await post(`/screening-coverage/${screened}/screen`, a).expect(201);
    bare = await customerIn(a, `${FIXTURE} coverage bare`);
    await fileFor(a, bare);
    reasoned = await customerIn(a, `${FIXTURE} coverage reasoned`);
    noFile = await customerIn(a, `${FIXTURE} coverage nofile`);
  });

  it('a screened customer shows the date and the list generation, and is off the list of those who are not', async () => {
    const all = await coverage(a, {
      filter: 'all',
      search: `${FIXTURE} coverage`,
    });
    const row = all.items.find((i) => i.customer.id === screened);
    expect(row?.screened).toBe(true);
    expect(row?.lastScreenedAt).toBeTruthy();
    // «Which list generation»: every list consulted is named on the result with its version
    // and the day it is as of. (`datasetVersion` is the automatic lists' sync label and is
    // empty where no automatic list was ever loaded — as in this fixture office.)
    const national = row?.listAge?.find((l) => l.source === 'JO_NATIONAL');
    expect(national?.version).toBeTruthy();
    expect(national?.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const open = await coverage(a, {
      filter: 'unscreened',
      search: `${FIXTURE} coverage`,
    });
    const ids = open.items.map((i) => i.customer.id);
    expect(ids).not.toContain(screened);
    expect(ids).toEqual(expect.arrayContaining([bare, reasoned, noFile]));
  });

  it('a reason shorter than ten characters is refused by name; a written one is kept with who and when', async () => {
    const short = await post(`/screening-coverage/${reasoned}/reason`, a, {
      reason: '         قصير        ',
    });
    expect(short.status).toBe(422);
    expect(codeOf(short)).toBe('SCREENING_NOT_DONE_REASON_TOO_SHORT');

    const ok = await post(`/screening-coverage/${reasoned}/reason`, a, {
      reason: 'العميل لم يسلّم وثيقة الهوية بعد',
    }).expect(201);
    const row = ok.body as CoverageRow;
    expect(row.reason?.text).toBe('العميل لم يسلّم وثيقة الهوية بعد');
    expect(row.reason?.recordedBy).toBeTruthy();
    expect(row.screened).toBe(false);

    const noReason = await coverage(a, {
      filter: 'no-reason',
      search: `${FIXTURE} coverage`,
    });
    const ids = noReason.items.map((i) => i.customer.id);
    expect(ids).not.toContain(reasoned);
    expect(ids).toEqual(expect.arrayContaining([bare, noFile]));
  });

  it('the summary is three counts that agree with the lists, and pages are counted from zero on the server', async () => {
    const open = await coverage(a, { filter: 'unscreened', pageSize: 200 });
    const noReason = await coverage(a, { filter: 'no-reason', pageSize: 200 });
    expect(open.summary.unscreened).toBe(open.total);
    expect(open.summary.unscreenedNoReason).toBe(noReason.total);
    expect(open.summary.customers).toBeGreaterThanOrEqual(open.total);

    const first = await coverage(a, { filter: 'all', page: 0, pageSize: 2 });
    const second = await coverage(a, { filter: 'all', page: 1, pageSize: 2 });
    expect(first.page).toBe(0);
    expect(first.items).toHaveLength(2);
    expect(second.items.map((i) => i.customer.id)).not.toEqual(
      first.items.map((i) => i.customer.id),
    );
    expect(first.total).toBe(second.total);
  });

  it('screening a customer with no file is refused by name, and nothing is invented in its place', async () => {
    const res = await post(`/screening-coverage/${noFile}/screen`, a);
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('SCREENING_COVERAGE_CUSTOMER_HAS_NO_FILE');
    expect(
      await rawPrisma.kYCRecord.count({ where: { customerId: noFile } }),
    ).toBe(0);
  });

  it('a reader sees the list and may not screen; a holder of no code sees nothing; office B sees none of office A', async () => {
    await coverage(aReader, { filter: 'all' });
    await post(`/screening-coverage/${bare}/screen`, aReader).expect(403);
    await get('/screening-coverage', aNobody).expect(403);
    const theirs = await coverage(b, { filter: 'all', pageSize: 200 });
    expect(
      theirs.items.some((i) => i.customer.name.includes(`${FIXTURE} coverage`)),
    ).toBe(false);
    const res = await post(`/screening-coverage/${bare}/reason`, b, {
      reason: 'محاولة من مكتب آخر على عميل ليس له',
    });
    expect(res.status).toBe(404);
  });
});

describe('item 5 — the office sets how old a list may be, and an older list is declared on the result itself', () => {
  it('defaults are seven days and six months; only the holder of the code changes them', async () => {
    const view = (await get('/screening-list-age', a).expect(200)).body as {
      limits: { daysAutomatic: number; monthsNational: number };
      lists: { source: string; state: string }[];
    };
    expect(view.limits).toEqual({ daysAutomatic: 7, monthsNational: 6 });
    expect(view.lists.find((l) => l.source === 'JO_NATIONAL')?.state).toBe(
      'WITHIN',
    );
    await http()
      .patch('/screening-list-age')
      .set(bearer(aReader.accessToken))
      .send({ daysAutomatic: 3, monthsNational: 3 })
      .expect(403);
    await http()
      .patch('/screening-list-age')
      .set(bearer(a.accessToken))
      .send({ daysAutomatic: 0, monthsNational: 3 })
      .expect(400);
  });

  it('a list issued before the limit is OLDER on the next result; widen the limit and the next result says WITHIN — the old row is untouched', async () => {
    const customerId = await customerIn(a);
    const file = await fileFor(a, customerId);
    // The list in force was issued thirty days ago. One month allowed → within; then the
    // office narrows nothing below a month, so the national list is aged by its issue date.
    await rawPrisma.watchlistDatasetVersion.update({
      where: { id: publishedImportId },
      data: { issuedOn: new Date(Date.now() - 200 * DAY_MS) },
    });
    await post(`/screening-coverage/${customerId}/screen`, a).expect(201);
    const first = (await resultsOf(file)).at(-1)!;
    const national = (
      first.listAgeFindings as { source: string; state: string }[]
    ).find((f) => f.source === 'JO_NATIONAL');
    expect(national?.state).toBe('OLDER');

    await http()
      .patch('/screening-list-age')
      .set(bearer(a.accessToken))
      .send({ daysAutomatic: 7, monthsNational: 12 })
      .expect(200);
    await post(`/screening-coverage/${customerId}/screen`, a).expect(201);
    const rows = await resultsOf(file);
    expect(rows).toHaveLength(2);
    expect(
      (rows[1].listAgeFindings as { source: string; state: string }[]).find(
        (f) => f.source === 'JO_NATIONAL',
      )?.state,
    ).toBe('WITHIN');
    // The first row still says what was true when it ran.
    expect(
      (
        (
          await rawPrisma.screeningResult.findUniqueOrThrow({
            where: { id: first.id },
          })
        ).listAgeFindings as { source: string; state: string }[]
      ).find((f) => f.source === 'JO_NATIONAL')?.state,
    ).toBe('OLDER');

    // Office B's limits did not move with office A's.
    const theirs = (await get('/screening-list-age', b).expect(200)).body as {
      limits: { monthsNational: number };
    };
    expect(theirs.limits.monthsNational).toBe(6);
  });
});

describe('item 6 — re-screening never erases the earlier result', () => {
  it('each run adds a row; the earlier ones are still there, in order', async () => {
    const customerId = await customerIn(a);
    const file = await fileFor(a, customerId);
    await post(`/screening-coverage/${customerId}/screen`, a).expect(201);
    const firstId = (await resultsOf(file))[0].id;
    await post(`/screening-coverage/${customerId}/screen`, a).expect(201);
    await post(`/kyc-records/${file}/run-screening`, a).expect(201);
    const rows = await resultsOf(file);
    expect(rows).toHaveLength(3);
    expect(rows[0].id).toBe(firstId);
    expect(rows.every((r) => r.screeningType === 'SANCTIONS')).toBe(true);
  });
});

describe('item 7 — before an operation the screening is asked about; it warns, records, and blocks nothing', () => {
  const gate = () => app.get(ScreeningOperationGateService);
  const inA = <T>(fn: () => Promise<T>) =>
    app.get(OrgContextService).runAs(OFFICE_A, fn);

  it('an unscreened customer raises a recorded warning that says what was wrong', async () => {
    const customerId = await customerIn(a);
    const warning = await inA(() =>
      gate().check({
        customerId,
        operation: 'POLICY_ISSUANCE',
        entityType: 'Policy',
        entityId: 'fixture-policy',
        actorUserId: a.userId,
      }),
    );
    expect(warning).not.toBeNull();
    expect(warning?.conditions).toEqual(['NO_KYC_FILE']);
    const rows = await rawPrisma.screeningOperationWarning.findMany({
      where: { customerId },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].operation).toBe('POLICY_ISSUANCE');
    expect(rows[0].recordedByUserId).toBe(a.userId);

    const listed = (
      await get(
        '/screening-coverage/operation-warnings?pageSize=200',
        a,
      ).expect(200)
    ).body as { items: { customer: { id: string }; conditions: string[] }[] };
    expect(
      listed.items.find((i) => i.customer.id === customerId)?.conditions,
    ).toEqual(['NO_KYC_FILE']);
    // …and office B is not shown it.
    const theirs = (
      await get(
        '/screening-coverage/operation-warnings?pageSize=200',
        b,
      ).expect(200)
    ).body as { items: { customer: { id: string } }[] };
    expect(theirs.items.some((i) => i.customer.id === customerId)).toBe(false);
  });

  it('a customer screened clear on current lists raises nothing — the other side of the boundary', async () => {
    const customerId = await customerIn(a);
    await fileFor(a, customerId);
    await post(`/screening-coverage/${customerId}/screen`, a).expect(201);
    const warning = await inA(() =>
      gate().check({
        customerId,
        operation: 'PAYMENT_OUT',
        entityType: 'Refund',
        entityId: 'fixture-refund',
        actorUserId: a.userId,
      }),
    );
    expect(warning).toBeNull();
    expect(
      await rawPrisma.screeningOperationWarning.count({
        where: { customerId },
      }),
    ).toBe(0);
  });

  it('a warning row is never rewritten or deleted', async () => {
    const row = await rawPrisma.screeningOperationWarning.findFirstOrThrow({
      where: { organizationId: OFFICE_A },
    });
    await expect(
      rawPrisma.screeningOperationWarning.update({
        where: { id: row.id },
        data: { conditions: [] },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.screeningOperationWarning.delete({ where: { id: row.id } }),
    ).rejects.toThrow();
  });
});

describe('item 8 — prominent public positions: the customer is ASKED, and an unanswered question is not «no»', () => {
  let customerId = '';
  let kycRecordId = '';
  beforeAll(async () => {
    customerId = await customerIn(a);
    kycRecordId = await fileFor(a, customerId);
  });
  const path = () => `/pep-declarations?customerId=${customerId}`;

  it('before anybody asked, the answer is null — not NO', async () => {
    const body = (await get(path(), a).expect(200)).body as {
      current: unknown;
      history: unknown[];
    };
    expect(body.current).toBeNull();
    expect(body.history).toEqual([]);
  });

  it('«yes» must say who and where; a date after today is refused; a holder of no code is refused', async () => {
    const bare = await post('/pep-declarations', a, {
      customerId,
      answer: 'YES',
      answeredOn: iso(0),
    });
    expect(bare.status).toBe(422);
    expect(codeOf(bare)).toBe('PEP_DECLARATION_YES_NEEDS_WHO_AND_WHERE');
    const future = await post('/pep-declarations', a, {
      customerId,
      answer: 'NO',
      answeredOn: iso(3),
    });
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('PEP_DECLARATION_DATE_IN_FUTURE');
    await post('/pep-declarations', aReader, {
      customerId,
      answer: 'NO',
      answeredOn: iso(0),
    }).expect(403);
    expect(
      await rawPrisma.customerPepDeclaration.count({ where: { customerId } }),
    ).toBe(0);
  });

  it('«no» is recorded as his answer and changes nothing on the file', async () => {
    await post('/pep-declarations', a, {
      customerId,
      answer: 'NO',
      answeredOn: iso(-1),
    }).expect(201);
    const body = (await get(path(), a).expect(200)).body as {
      current: { answer: string; recordedBy: string | null };
    };
    expect(body.current.answer).toBe('NO');
    expect(body.current.recordedBy).toBeTruthy();
    expect(
      (
        await rawPrisma.kYCRecord.findUniqueOrThrow({
          where: { id: kycRecordId },
        })
      ).isEdd,
    ).toBe(false);
  });

  it('«yes» puts the file under enhanced due diligence, keeps the earlier answer, and no screening row is written by it', async () => {
    const resultsBefore = await rawPrisma.screeningResult.count({
      where: { kycRecordId },
    });
    await post('/pep-declarations', a, {
      customerId,
      answer: 'YES',
      isFirstDegreeRelative: true,
      abroad: true,
      current: false,
      position: 'قريب من الدرجة الأولى لوزير سابق في دولة أجنبية',
      answeredOn: iso(0),
    }).expect(201);
    const body = (await get(path(), a).expect(200)).body as {
      current: {
        answer: string;
        isFirstDegreeRelative: boolean;
        abroad: boolean;
      };
      history: { answer: string }[];
    };
    expect(body.current.answer).toBe('YES');
    expect(body.current.isFirstDegreeRelative).toBe(true);
    expect(body.current.abroad).toBe(true);
    expect(body.history.map((h) => h.answer)).toEqual(['NO']);
    expect(
      (
        await rawPrisma.kYCRecord.findUniqueOrThrow({
          where: { id: kycRecordId },
        })
      ).isEdd,
    ).toBe(true);
    // The system claims no check: asking the question wrote no screening row.
    expect(
      await rawPrisma.screeningResult.count({ where: { kycRecordId } }),
    ).toBe(resultsBefore);
  });

  it('an answer is never rewritten or deleted, and office B cannot read or write it', async () => {
    const row = await rawPrisma.customerPepDeclaration.findFirstOrThrow({
      where: { customerId },
    });
    await expect(
      rawPrisma.customerPepDeclaration.update({
        where: { id: row.id },
        data: { answer: 'NO' },
      }),
    ).rejects.toThrow();
    await get(path(), b).expect(404);
    await post('/pep-declarations', b, {
      customerId,
      answer: 'NO',
      answeredOn: iso(0),
    }).expect(404);
  });
});

describe('item 10 — the risk rating is reviewed every two years at most, and its history is kept', () => {
  let kycRecordId = '';
  let unrated = '';
  beforeAll(async () => {
    const customerId = await customerIn(a);
    kycRecordId = await fileFor(a, customerId);
    await post(`/screening-coverage/${customerId}/screen`, a).expect(201);
    unrated = await fileFor(a, await customerIn(a));
  });
  const review = (as: Actor, body: object) =>
    post('/risk-rating-reviews', as, body);
  const base = () => ({
    kycRecordId,
    level: 'STANDARD',
    trigger: 'PERIODIC',
    reason: 'مراجعة دورية: لا تغيير في نشاط العميل',
  });

  it('the screening itself left the first line of the history, marked automatic — and nobody is named as its reviewer', async () => {
    const body = (
      await get(`/risk-rating-reviews?kycRecordId=${kycRecordId}`, a).expect(
        200,
      )
    ).body as {
      level: string | null;
      lastReview: unknown;
      history: { trigger: string; reviewedBy: string | null }[];
    };
    expect(body.level).toBeTruthy();
    expect(body.history.length).toBeGreaterThanOrEqual(1);
    expect(body.history.every((h) => h.trigger === 'AUTOMATIC_SCREENING')).toBe(
      true,
    );
    expect(body.lastReview).toBeNull();
  });

  it('a next review beyond two years, or before today, is refused by name — and two years to the day is accepted', async () => {
    const twoYears = new Date(`${iso(0)}T00:00:00.000Z`);
    twoYears.setUTCFullYear(twoYears.getUTCFullYear() + 2);
    const onTheDay = twoYears.toISOString().slice(0, 10);
    const dayAfter = new Date(twoYears.getTime() + DAY_MS)
      .toISOString()
      .slice(0, 10);

    const beyond = await review(a, { ...base(), nextReviewDueOn: dayAfter });
    expect(beyond.status).toBe(422);
    expect(codeOf(beyond)).toBe('RISK_REVIEW_NEXT_DATE_BEYOND_TWO_YEARS');
    const past = await review(a, { ...base(), nextReviewDueOn: iso(-1) });
    expect(past.status).toBe(422);
    expect(codeOf(past)).toBe('RISK_REVIEW_NEXT_DATE_IN_PAST');
    await review(aReader, { ...base(), nextReviewDueOn: onTheDay }).expect(403);

    await review(a, { ...base(), nextReviewDueOn: onTheDay }).expect(201);
    const body = (
      await get(`/risk-rating-reviews?kycRecordId=${kycRecordId}`, a).expect(
        200,
      )
    ).body as {
      lastReview: { reviewedBy: string | null; reason: string } | null;
      nextReviewDueOn: string | null;
      overdue: boolean;
      history: unknown[];
    };
    expect(body.lastReview?.reviewedBy).toBeTruthy();
    expect(body.lastReview?.reason).toBe(base().reason);
    expect(body.nextReviewDueOn).toBe(onTheDay);
    expect(body.overdue).toBe(false);
    expect(body.history.length).toBeGreaterThanOrEqual(2);
  });

  it('a file with no rating is refused by name; a review row is never rewritten', async () => {
    const res = await review(a, {
      ...base(),
      kycRecordId: unrated,
      nextReviewDueOn: iso(30),
    });
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('RISK_REVIEW_FILE_HAS_NO_RATING');
    const row = await rawPrisma.riskRatingReview.findFirstOrThrow({
      where: { kycRecordId },
    });
    await expect(
      rawPrisma.riskRatingReview.update({
        where: { id: row.id },
        data: { reason: 'rewritten' },
      }),
    ).rejects.toThrow();
  });
});

describe('🔴 no data moves between two offices — proved at the database, as the non-owner role', () => {
  const TABLES = [
    'CustomerScreeningNotDoneReason',
    'ScreeningOperationWarning',
    'CustomerPepDeclaration',
    'RiskRatingReview',
  ] as const;

  it('each of the four tables is ENABLED and FORCED with one policy', async () => {
    const rows = await rawPrisma.$queryRawUnsafe<
      {
        relname: string;
        relrowsecurity: boolean;
        relforcerowsecurity: boolean;
        policies: number;
      }[]
    >(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
              (SELECT count(*)::int FROM pg_policies p WHERE p.tablename = c.relname) AS policies
         FROM pg_class c
        WHERE c.relname IN (${TABLES.map((t) => `'${t}'`).join(',')})`,
    );
    expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
    for (const row of rows) {
      expect(row.relrowsecurity, row.relname).toBe(true);
      expect(row.relforcerowsecurity, row.relname).toBe(true);
      expect(row.policies, row.relname).toBe(1);
    }
  });

  it('office A has rows in every one of them, office B reads none of them, and no office reads all', async () => {
    for (const table of TABLES) {
      const owned = await rawPrisma.$queryRawUnsafe<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${OFFICE_A}'`,
      );
      // A negative guard needs a non-empty set to be refused.
      expect(owned[0].n, `${table} holds nothing of office A`).toBeGreaterThan(
        0,
      );

      const asB = await asAppRole(OFFICE_B, [
        `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${OFFICE_A}'`,
      ]);
      expect(asB.error, table).toBeNull();
      expect(asB.rows[0].n, table).toBe(0);

      const asA = await asAppRole(OFFICE_A, [
        `SELECT count(*)::int AS n FROM "${table}"`,
      ]);
      expect(asA.rows[0].n, table).toBe(owned[0].n);

      const noOffice = await asAppRole(null, [
        `SELECT count(*)::int AS n FROM "${table}"`,
      ]);
      expect(
        noOffice.error !== null || noOffice.rows[0].n === 0,
        `${table} is readable with no office set`,
      ).toBe(true);
    }
  });
});
