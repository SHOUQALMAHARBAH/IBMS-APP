import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { authenticator } from 'otplib';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

function uniqueLabel(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
function uniqueEmail(label: string): string {
  return `${uniqueLabel(label)}@ibms.test`;
}
function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}

interface ImportBody {
  fileName: string;
  totalDataRows: number;
  imported: number;
  rejected: number;
  screened: number;
  screeningFlagged: number;
  refusedDuplicates: number;
  issues: {
    lineNumber: number;
    kind: 'DUPLICATE' | 'BAD_DATA' | 'IMPORTED_NEEDS_REVIEW';
    detail: string;
    collidedWithCustomerId?: string;
  }[];
  failures: { lineNumber: number; reason: string }[];
}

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
    .send({ fullName: 'Legacy Import E2E', email, password: PASSWORD })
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

/**
 * Part III §7 — the legacy customer bulk import.
 *
 * The whole point of this endpoint is that a back-book loaded from a
 * spreadsheet is NEVER mistaken for customers who passed this system's own
 * KYC. That is what most of these assertions are about.
 */
describe('Legacy customer bulk import (e2e) — spec Part III §7', () => {
  afterAll(async () => {
    await sharedApp?.close();
    sharedApp = undefined;
  });

  it('imports a mapped file, marks every row LEGACY_IMPORT and un-approved, and screens each one', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'import-admin',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );

    const acme = uniqueLabel('Acme Trading');
    const ahmad = uniqueLabel('Ahmad Ali');
    // THE CORPORATE ROW NOW CARRIES A REGISTRATION NUMBER. It did not, and this test asserted
    // `rejected: 0` — which was documenting the hole: the import hand-rolled two checks and the
    // intake DTO's required-registration-number rule was not one of them, so a corporate row with no
    // number imported cleanly and the partial unique then tolerated it as UNKEYED. Validation now runs
    // against the DTO itself, so the row is refused. The format has the column; supplying it is the
    // honest fix rather than weakening the assertion.
    const csv = [
      'Client Name,Kind,Country,Email,Reg',
      `${acme},CORPORATE,,ops@acme.test,${uniqueLabel('REG')}`,
      `${ahmad},individual,JO,,`,
    ].join('\n');

    const res = await request(app.getHttpServer())
      .post('/imports/customers')
      .set(bearer(admin.accessToken))
      .field(
        'mapping',
        JSON.stringify({
          legalName: 'Client Name',
          customerType: 'Kind',
          nationality: 'Country',
          contactEmail: 'Email',
          registrationNumber: 'Reg',
        }),
      )
      .attach('file', Buffer.from(csv, 'utf8'), 'legacy-book.csv')
      .expect(201);

    const body = res.body as ImportBody;
    expect(body.fileName).toBe('legacy-book.csv');
    expect(body.imported).toBe(2);
    expect(body.rejected).toBe(0);
    expect(body.screened).toBe(2);

    // §7.3 — the reason this endpoint is allowed to exist at all.
    const rows = await prisma.customer.findMany({
      where: { legalName: { in: [acme, ahmad] } },
    });
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.source).toBe('LEGACY_IMPORT');
      // Never approved, and never even implicitly in progress.
      expect(row.status).toBe('PENDING_KYC');
      const kyc = await prisma.kYCRecord.findFirst({
        where: { customerId: row.id },
      });
      expect(kyc?.status).toBe('DRAFT');
    }

    // Screening actually ran against each imported file — §7.2. Asserted via
    // the ScreeningResult rows, not the response counter, so a counter that
    // incremented without screening anything would not pass.
    for (const row of rows) {
      const kyc = await prisma.kYCRecord.findFirstOrThrow({
        where: { customerId: row.id },
      });
      const results = await prisma.screeningResult.findMany({
        where: { kycRecordId: kyc.id },
      });
      expect(results.length).toBeGreaterThan(0);
    }

    // §7.4 — one audit row for the batch, carrying counts and never content.
    const audit = await prisma.auditLogEntry.findFirst({
      where: { entityType: 'LegacyCustomerImport' },
      orderBy: { occurredAt: 'desc' },
    });
    expect(audit).not.toBeNull();
    expect(JSON.stringify(audit?.afterValue)).toContain('legacy-book.csv');
    // The file's personal data must not be in the audit row.
    expect(JSON.stringify(audit?.afterValue)).not.toContain(acme);

    // A contact email supplied in the file is encrypted at rest like any
    // other, not stored raw because it arrived in bulk.
    const acmeRow = rows.find((r) => r.legalName === acme);
    expect(acmeRow?.contactEmailEnc).toBeTruthy();
    expect(acmeRow?.contactEmailEnc).not.toContain('ops@acme.test');
  });

  /*
   * PART 3 OF 3 OF THE TEMPLATE ROUND TRIP — the half where a customer actually
   * lands. The owner's walk asked for a downloadable template: «احنا احكينا مش رح
   * يطلع من النظام زي قالب عشان المكتب يعبّيه بمعلومات عملائه كاملين و يرفعهم مرة
   * وحدة».
   *
   * The generator is web-side and this parser is api-side, and no file can import
   * both — so this test does NOT use `buildImportTemplate`. It reproduces the four
   * PROPERTIES of the file it emits, each of which the parser has to tolerate and
   * none of which any existing test exercised:
   *
   *   1. a leading UTF-8 BOM, which Excel needs for Arabic and which `parseCsv`
   *      strips (its comment says a BOM survives an Excel "Save as CSV");
   *   2. ARABIC column headings;
   *   3. a heading carrying the mandatory marker in parentheses — «… (إلزامي)» —
   *      so the office can see which columns are required with the file open;
   *   4. CRLF line endings, Excel's own.
   *
   * If any one of those broke the match, `header.indexOf(heading.trim())` would
   * return -1 and the column would be silently ignored — and for `legalName` that
   * is every row rejected, after the office has filled the file in.
   */
  it('imports a file shaped exactly like the downloadable template — BOM, Arabic headings and all', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'template-admin',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );

    const company = uniqueLabel('Al-Manara Medical');
    // The headings the template emits: the screen's own labels, with the
    // mandatory two marked. Written out here because this package cannot import
    // the web's generator; `legacy-import-shape-parity.spec.ts` is what holds the
    // FIELD LIST behind them to the api's own, in order.
    const header = [
      'الاسم القانوني (إلزامي)',
      'نوع العميل (فرد / شركة) (إلزامي)',
      'رقم التسجيل',
      'الجنسية',
      'البريد الإلكتروني',
      'الهاتف',
      'العنوان المسجَّل',
    ];
    const row = [
      company,
      'CORPORATE',
      uniqueLabel('REG'),
      '',
      'ops@al-manara.test',
      '+962790000000',
      'عمّان',
    ];
    // The BOM and CRLF are the template's own bytes. Built with explicit escapes
    // rather than a multi-line template literal: a newline typed inside one is LF,
    // which would quietly make this the LF case and leave CRLF untested — and CRLF
    // is what Excel writes, so it is the case that matters most.
    const BOM = '﻿';
    const csv = `${BOM}${header.join(',')}\r\n${row.join(',')}\r\n`;

    const res = await request(app.getHttpServer())
      .post('/imports/customers')
      .set(bearer(admin.accessToken))
      .field(
        'mapping',
        JSON.stringify({
          legalName: header[0],
          customerType: header[1],
          registrationNumber: header[2],
          nationality: header[3],
          contactEmail: header[4],
          contactPhone: header[5],
          registeredAddress: header[6],
        }),
      )
      .attach('file', Buffer.from(csv, 'utf8'), 'template.csv')
      .expect(201);

    const body = res.body as ImportBody;
    // `rejected: 0` is the assertion that matters: a BOM clinging to the first
    // heading would make `legalName` unmappable and the api would refuse the
    // MAPPING outright, so this is also the BOM test.
    expect(body.imported).toBe(1);
    expect(body.rejected).toBe(0);

    // AND THE CUSTOMER LANDED, with the values from the columns it was told about
    // — not merely a count. A column silently ignored still leaves `imported: 1`.
    const landed = await prisma.customer.findFirstOrThrow({
      where: { legalName: company },
    });
    expect(landed.customerType).toBe('CORPORATE');
    expect(landed.source).toBe('LEGACY_IMPORT');
    expect(landed.registeredAddress).toBe('عمّان');
    expect(landed.contactEmailEnc).not.toBeNull();
  });

  it('imports the good rows and names the bad ones, rather than failing the batch', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'import-partial',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const good = uniqueLabel('Good Co');
    const csv = [
      'Client Name,Kind,Reg',
      // The good row needs its registration number now — see the note on the first test.
      `${good},CORPORATE,${uniqueLabel('REG')}`,
      // Still deliberately bad: no name, and a type the vocabulary does not have.
      ',CORPORATE,R-EMPTY-NAME',
      'Bad Kind,PARTNERSHIP,R-BAD-KIND',
    ].join('\n');

    const res = await request(app.getHttpServer())
      .post('/imports/customers')
      .set(bearer(admin.accessToken))
      .field(
        'mapping',
        JSON.stringify({
          legalName: 'Client Name',
          customerType: 'Kind',
          registrationNumber: 'Reg',
        }),
      )
      .attach('file', Buffer.from(csv, 'utf8'), 'partial.csv')
      .expect(201);

    const body = res.body as ImportBody;
    expect(body.imported).toBe(1);
    expect(body.rejected).toBe(2);
    // `rejections` and `failures` are replaced by ONE `issues` list carrying a KIND — two arrays
    // distinguished only by their field name is what let an imported-but-unscreened row read as a
    // refusal. Both of these are BAD_DATA; the duplicate case is in `legacy-import-report.e2e-spec.ts`.
    expect(
      body.issues.filter((i) => i.kind === 'BAD_DATA').map((i) => i.lineNumber),
    ).toEqual([3, 4]);
    expect(await prisma.customer.count({ where: { legalName: good } })).toBe(1);
  });

  it('refuses a mapping naming an unknown field or a column the file lacks', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'import-badmap',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const csv = 'Client Name,Kind\nAcme,CORPORATE';

    await request(app.getHttpServer())
      .post('/imports/customers')
      .set(bearer(admin.accessToken))
      .field(
        'mapping',
        JSON.stringify({
          legalName: 'Client Name',
          customerType: 'Kind',
          favouriteColour: 'Kind',
        }),
      )
      .attach('file', Buffer.from(csv, 'utf8'), 'x.csv')
      .expect(422);

    await request(app.getHttpServer())
      .post('/imports/customers')
      .set(bearer(admin.accessToken))
      .field(
        'mapping',
        JSON.stringify({ legalName: 'Nope', customerType: 'Kind' }),
      )
      .attach('file', Buffer.from(csv, 'utf8'), 'x.csv')
      .expect(422);
  });

  it('refuses a request with no file at all', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'import-nofile',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    await request(app.getHttpServer())
      .post('/imports/customers')
      .set(bearer(admin.accessToken))
      .field(
        'mapping',
        JSON.stringify({ legalName: 'Client Name', customerType: 'Kind' }),
      )
      .expect(422);
  });

  it('is gated behind customer.bulk-import, which customer.create does not imply', async () => {
    const app = await boot();
    // A Sales Officer holds customer.create and creates customers all day.
    // Loading an office's entire back-book is a different act, and this is the
    // assertion that keeps the two from being conflated.
    const sales = await makeUser(
      app,
      'import-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    await request(app.getHttpServer())
      .post('/imports/customers')
      .set(bearer(sales.accessToken))
      .field(
        'mapping',
        JSON.stringify({ legalName: 'Client Name', customerType: 'Kind' }),
      )
      .attach(
        'file',
        Buffer.from('Client Name,Kind\nAcme,CORPORATE', 'utf8'),
        'x.csv',
      )
      .expect(403);

    const me = (
      await request(app.getHttpServer())
        .get('/auth/me')
        .set(bearer(sales.accessToken))
        .expect(200)
    ).body as { permissions: string[] };
    expect(me.permissions).toContain('customer.create');
    expect(me.permissions).not.toContain('customer.bulk-import');
  });
});
