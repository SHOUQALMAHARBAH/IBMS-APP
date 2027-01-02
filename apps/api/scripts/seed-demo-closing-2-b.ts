import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import type { AuthenticatedUser } from '../src/modules/auth/auth.types';
import { InsurerMasterService } from '../src/modules/insurer/insurer-master.service';
import { ReferenceRowService } from '../src/modules/provider/reference-row.service';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';
import { attempt } from './demo-seed-steps';
import { OPEN_FILE } from './demo-open-file';
import {
  getAs,
  patchAs,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

/*
 * THE CLOSING STAGE, SECOND MESSAGE, ITEMS 15 TO 18 — one example of each on the demo database: a duration
 * the office changed, a deadline its own holiday moved, a row of a list the provider stopped, and an
 * insurance company's general forms. Through the real acts; a second run adds nothing.
 */

/** A working day about three weeks from today: inside a data subject's month, far from every nearer deadline. */
function holidayDay(): string {
  const at = new Date(todayInJordan().getTime() + 21 * 86_400_000);
  // Friday and Saturday move nothing: the office already rests.
  while ([5, 6].includes(at.getUTCDay())) at.setUTCDate(at.getUTCDate() + 1);
  return at.toISOString().slice(0, 10);
}
const HOLIDAY = 'يوم نشاط المكتب';
const ALERT = 'cheque_due_alert';

export async function seedDemoClosing2b(
  app: INestApplication<App>,
  orgId: string,
  { compliance }: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  if (!compliance) return made;

  // Item 17 — the days before a cheque falls due, two more than they were.
  const links = await rawPrisma.slaPolicy.count({
    where: { organizationId: orgId, processType: ALERT },
  });
  if (links === 1) {
    await attempt(tally, 'closing2DurationChanged', async () => {
      const rows = await getAs<
        { id: string; processType: string; durationValue: number }[]
      >(app, compliance.token, '/sla/policies');
      const row = rows.find((r) => r.processType === ALERT);
      if (!row) throw new Error(`the office has no row of ${ALERT}`);
      await patchAs(app, compliance.token, `/sla/policies/${row.id}`, {
        durationValue: row.durationValue + 2,
      });
      made.durationsChanged = 1;
      return true;
    });
  }

  // Item 18 — a holiday of the office's own, then a request whose month it falls in.
  const declared = await rawPrisma.slaHoliday.count({
    where: { organizationId: orgId, nameAr: HOLIDAY },
  });
  if (declared === 0) {
    await attempt(tally, 'closing2OfficeHoliday', async () => {
      await postAs(app, compliance.token, '/calendar/holidays', {
        startsOn: holidayDay(),
        nameAr: HOLIDAY,
        nameEn: 'Office activity day',
      });
      const customer = await rawPrisma.customer.findFirst({
        where: { organizationId: orgId, ...OPEN_FILE },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (customer === null) throw new Error('the office has no open customer');
      await postAs(app, compliance.token, '/dsr', {
        customerId: customer.id,
        type: 'ACCESS',
        intakeChannel: 'IN_PERSON',
        requestText: 'أريد نسخة مما عندكم من بياناتي (طلب تجريبي)',
      });
      made.deadlinesMoved = 1;
      return true;
    });
  }
  return made;
}

const COMPANY = 'National Ahlia Insurance (demo)';
const box = (
  labelAr: string,
  dataType: 'TEXT' | 'DATE' | 'NUMBER' | 'ENUM' = 'TEXT',
  options?: string[],
) => ({ labelAr, dataType, options });
const TRAVEL = [
  box('اسم المسافر كما في جواز السفر'),
  box('بلد الوجهة'),
  box('تاريخ المغادرة', 'DATE'),
  box('عدد الأيام', 'NUMBER'),
];
const ACCIDENT = [
  box('اسم المؤمن له'),
  box('المهنة'),
  box('مبلغ التأمين المطلوب', 'NUMBER'),
];

/** Items 15 and 16 — what the provider keeps for every office. Once for the whole platform, after the offices. */
export async function seedDemoClosing2Provider(
  app: INestApplication<App>,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  const provider = await rawPrisma.user.findFirst({
    where: {
      organization: { type: 'PROVIDER' },
      email: { not: 'system@ibms.internal' },
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true, organizationId: true, email: true },
  });
  if (!provider) return made;
  const context = app.get(OrgContextService);
  const asProvider = <T>(act: () => Promise<T>) =>
    context.runAs(provider.organizationId, act);
  const actor = provider as unknown as AuthenticatedUser;

  const stopped = await rawPrisma.country.count({
    where: { stoppedAt: { not: null } },
  });
  if (stopped === 0) {
    await attempt(tally, 'closing2RowStopped', async () => {
      const rows = app.get(ReferenceRowService);
      const list = await asProvider(() => rows.list('countries'));
      // The last country no record of any office names.
      for (const row of [...list].reverse()) {
        if (row.stopped || row.neverStopped) continue;
        const { records } = await asProvider(() =>
          rows.use('countries', row.id),
        );
        if (records > 0) continue;
        await asProvider(() =>
          rows.setStopped('countries', row.id, true, actor),
        );
        made.rowsStopped = 1;
        return true;
      }
      throw new Error('every country is named by a record');
    });
  }

  const company = await rawPrisma.insurerMaster.findUnique({
    where: { legalName: COMPANY },
    select: { id: true },
  });
  if (company === null) return made;
  const held = await rawPrisma.insurerFormTemplate.count({
    where: { insurerMasterId: company.id },
  });
  if (held > 0) return made;
  const forms = app.get(InsurerMasterService);
  const lineOf = async (code: string) =>
    (
      await rawPrisma.insuranceLine.findUniqueOrThrow({
        where: { code },
        select: { id: true },
      })
    ).id;
  const enter = (insuranceLineId: string, boxes: ReturnType<typeof box>[]) =>
    asProvider(() =>
      forms.mapForm(
        company.id,
        {
          insuranceLineId,
          sourceDocumentRef: 'نموذج تجريبي',
          fields: boxes.map((field, displayOrder) => ({
            ...field,
            fieldKey: `field_${displayOrder + 1}`,
            isRequired: displayOrder === 0,
            displayOrder,
          })),
        },
        provider.id,
      ),
    );
  await attempt(tally, 'closing2GeneralForms', async () => {
    const travel = await lineOf('TRAVEL');
    await enter(travel, TRAVEL);
    await enter(travel, [
      ...TRAVEL,
      box('سبب السفر', 'ENUM', ['سياحة', 'عمل', 'دراسة', 'علاج']),
    ]);
    const accident = await lineOf('PERSONAL_ACCIDENT');
    await enter(accident, ACCIDENT);
    await asProvider(() => forms.retireForm(company.id, accident, actor));
    made.generalForms = 2;
    return true;
  });
  return made;
}
