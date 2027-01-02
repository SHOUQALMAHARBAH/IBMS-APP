import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import type { EntityPaper } from '@ibms/db/customer-entity-kind';
import { attempt } from './demo-seed-steps';
import {
  combinedDuty,
  KYC_APPROVAL_REFUSALS,
  patchAs,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

/**
 * THE CLOSING STAGE, REQUEST 185 — one customer of each kind that is neither a person nor a company,
 * through the real routes, each left at another point:
 *   · the municipality: its file and papers complete, and «اعرف عميلك» approved with no owner;
 *   · the society: its file complete and one paper missing, so the queue names the paper;
 *   · the staff fund: only what the save asks for, so its file says everything it lacks.
 * A second run finds them by name and adds nothing.
 */
interface Example {
  create: Record<string, unknown> & { legalName: string };
  details?: Record<string, unknown>;
  papers: readonly EntityPaper[];
  decide?: 'APPROVE' | 'LEAVE_IN_THE_QUEUE';
}

const contact = (word: string) => ({
  contactPhone: '+96265000185',
  contactEmail: `${word}@example.test`,
  languagePreference: 'AR',
  nationality: 'JO',
  customerType: 'CORPORATE',
});

const EXAMPLES: readonly Example[] = [
  {
    create: {
      ...contact('municipality'),
      entityKind: 'GOVERNMENT',
      legalName: 'بلدية وادي الريحان',
      registeredAddress: 'وادي الريحان، الشارع الرئيسي',
      natureOfBusiness: 'خدمات بلدية للسكان',
    },
    details: {
      foundingInstrument: 'قرار إنشاء البلدية رقم 14 لسنة 1998 (مثال)',
      authorizedSignatory: 'سهى الحوراني، مديرة الدائرة المالية',
      relationshipPurpose: 'تأمين مركبات البلدية وأبنيتها',
      country: 'JO',
    },
    papers: ['FOUNDING_INSTRUMENT', 'SIGNATORY_AUTHORISATION'],
    decide: 'APPROVE',
  },
  {
    create: {
      ...contact('society'),
      entityKind: 'NON_PROFIT',
      legalName: 'جمعية بيادر الخير',
      registeredAddress: 'السلط، حي الجدعة',
      natureOfBusiness: 'مساعدة الأسر المحتاجة وتعليم أبنائها',
      registrationNumber: 'ج-2011-318',
    },
    details: {
      registrationAuthority: 'سجل الجمعيات (مثال)',
      registrationDate: '2011-06-01',
      seniorManagementNames: ['هند النابلسي', 'سامر الخطيب', 'ريم العجلوني'],
      fundingSources: 'اشتراكات الأعضاء وتبرعات أفراد',
      authorizedSignatory: 'هند النابلسي، رئيسة الجمعية',
      relationshipPurpose: 'تأمين صحي للعاملين في الجمعية',
      country: 'JO',
    },
    papers: ['SIGNATORY_AUTHORISATION'],
    decide: 'LEAVE_IN_THE_QUEUE',
  },
  {
    create: {
      ...contact('staff-fund'),
      entityKind: 'OTHER',
      legalName: 'صندوق تكافل موظفي مصنع الأفق',
      entityDescription: 'صندوق يشترك فيه موظفو المصنع لمساعدة بعضهم',
      registeredAddress: 'سحاب، المدينة الصناعية',
      natureOfBusiness: 'مساعدات للمشتركين عند المرض والوفاة',
    },
    papers: [],
  },
];

async function paper(
  app: INestApplication<App>,
  token: string,
  kind: EntityPaper,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/papers')
    .set('Authorization', `Bearer ${token}`)
    .attach(
      'file',
      Buffer.from(`%PDF-1.4\n% demo paper, not a real one: ${kind}\n%%EOF\n`),
      {
        filename: `demo-${kind.toLowerCase()}.pdf`,
        contentType: 'application/pdf',
      },
    );
  if (res.status !== 201) {
    throw new Error(`the paper was not stored (${res.status})`);
  }
  return (res.body as { id: string }).id;
}

export async function seedDemoClosing2Entities(
  app: INestApplication<App>,
  orgId: string,
  { sales, compliance }: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  for (const example of EXAMPLES) {
    const { legalName, entityKind } = example.create;
    const there = await rawPrisma.customer.count({
      where: { organizationId: orgId, legalName },
    });
    if (there > 0) continue;
    const customer = await attempt(tally, 'closing2Entity', () =>
      postAs<{ id: string }>(app, sales.token, '/customers', example.create),
    );
    if (!customer) continue;
    made[entityKind as string] = 1;
    if (example.details) {
      await attempt(tally, 'closing2EntityFile', () =>
        patchAs(
          app,
          sales.token,
          `/customers/${customer.id}/file-details`,
          example.details!,
        ),
      );
    }
    for (const kind of example.papers) {
      await attempt(tally, 'closing2EntityPaper', async () =>
        postAs(app, sales.token, `/customers/${customer.id}/documents`, {
          classification: 'CONFIDENTIAL',
          kind,
          paperId: await paper(app, sales.token, kind),
        }),
      );
    }
    if (!example.decide) continue;
    const kyc = await attempt(tally, 'kycStart', () =>
      postAs<{ id: string }>(
        app,
        sales.token,
        `/customers/${customer.id}/kyc`,
        {},
      ),
    );
    if (!kyc) continue;
    const sent = await attempt(tally, 'kycSubmit', () =>
      postAs(app, sales.token, `/kyc-records/${kyc.id}/submit`, {}),
    );
    if (!sent) continue;
    const screened = await attempt(tally, 'kycScreening', () =>
      postAs(app, compliance.token, `/kyc-records/${kyc.id}/run-screening`, {}),
    );
    if (!screened || example.decide !== 'APPROVE') continue;
    const approved = await attempt(
      tally,
      'kycApprove',
      () =>
        postAs(app, compliance.token, `/kyc-records/${kyc.id}/approve`, {
          ...combinedDuty(),
        }),
      KYC_APPROVAL_REFUSALS,
    );
    if (approved) made.approved = 1;
  }
  return made;
}
