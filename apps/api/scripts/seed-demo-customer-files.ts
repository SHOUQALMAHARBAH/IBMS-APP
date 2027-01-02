import { OPEN_FILE } from './demo-open-file';
import { type INestApplication } from '@nestjs/common';
import { type App } from 'supertest/types';
import {
  incompleteFileWhere,
  missingFileFields,
} from '../src/modules/customer/customer-completeness.config';
import { prisma as rawPrisma } from '@ibms/db';
import {
  attempt,
  CITIES,
  isoDateDaysAgo,
  jordanianNationalId,
  money,
  nextSeq,
  patchAs,
  personName,
  pick,
  postAs,
  randomInt,
  type Actors,
  type Tally,
} from './seed-demo-core';

/**
 * MODULE 3 — the fields owner decision 213 added to the customer file, filled on demo customers.
 *
 * It runs in the seeder and in the top-up alike, so a database seeded before module 3 gets the same
 * data with no reset. Every value goes through the product's own routes.
 *
 * ⚠️ ONE FILE IN EIGHT IS LEFT INCOMPLETE ON PURPOSE, or the «ملفه ناقص» filter and the KYC refusal
 * would have nothing to show. Which ones is read off the customer's own id, so a second run leaves
 * the same ones and adds nothing.
 */
export function isLeftIncomplete(customerId: string): boolean {
  return parseInt(customerId.replace(/-/g, '').slice(-2), 16) % 8 === 0;
}

const PURPOSES_PERSON = [
  'تأمين مركبته الخاصة سنوياً',
  'تأمين صحي لأفراد أسرته',
  'تأمين منزله ومحتوياته',
];
const PURPOSES_COMPANY = [
  'تأمين ممتلكات الشركة وأسطول مركباتها',
  'تأمين طبي جماعي للموظفين',
  'تأمين البضائع أثناء النقل',
];
const COMPANY_FORMS = [
  'LIMITED_LIABILITY',
  'PRIVATE_SHAREHOLDING',
  'GENERAL_PARTNERSHIP',
];
/** Nationalities a demo customer or insured person may hold beside the Jordanian one. */
const OTHER_NATIONALITIES = ['EG', 'SY', 'IQ', 'PS'];

export function demoPassport(): string {
  return `T${randomInt(10_000_000, 99_999_999)}`;
}

/** Who a demo individual is: one in eight is not Jordanian and gives a passport. */
export function demoIdentity(): {
  nationality: string;
  nationalId?: string;
  passportNumber?: string;
} {
  return nextSeq() % 8 === 0
    ? {
        nationality: pick(OTHER_NATIONALITIES),
        passportNumber: demoPassport(),
      }
    : { nationality: 'JO', nationalId: jordanianNationalId() };
}

export async function completeDemoCustomerFiles(
  app: INestApplication<App>,
  actors: Actors,
  organizationId: string,
  tally: Tally,
): Promise<{ completed: number; leftIncomplete: number; insured: number }> {
  const sales = actors.sales.token;
  const customers = await rawPrisma.customer.findMany({
    where: {
      organizationId,
      ownerUserId: actors.sales.id,
      ...incompleteFileWhere(),
      ...OPEN_FILE,
      // The other kinds of entity have a file of their own: `seed-demo-closing-2-entities.ts`.
      AND: [{ OR: [{ entityKind: null }, { entityKind: 'COMPANY' }] }],
    },
    include: { ubos: true, documents: true },
    orderBy: { createdAt: 'asc' },
  });
  let completed = 0;
  let leftIncomplete = 0;
  for (const customer of customers) {
    if (isLeftIncomplete(customer.id)) {
      leftIncomplete += 1;
      continue;
    }
    const individual = customer.customerType === 'INDIVIDUAL';
    const missing = new Set(
      missingFileFields(customer, [], customer.documents)
        .filter((m) => m.owner === null)
        .map((m) => m.field as string),
    );
    if (missing.has('nationality')) {
      await attempt(tally, 'customerNationality', () =>
        patchAs(app, sales, `/customers/${customer.id}/identifiers`, {
          nationality: 'JO',
          reason: 'استكمال ملف العميل من السجل التجاري',
        }),
      );
    }
    const home = pick(CITIES);
    const candidate: Record<string, unknown> = individual
      ? {
          placeOfBirth: home,
          currentAddress: home,
          permanentAddress: home,
          relationshipPurpose: pick(PURPOSES_PERSON),
          country: 'JO',
        }
      : {
          legalFormCode: pick(COMPANY_FORMS),
          capitalAmount: money(randomInt(10, 500) * 1000),
          registrationDate: isoDateDaysAgo(randomInt(700, 9000)),
          establishmentNationalNumber: `2${randomInt(10_000_000, 99_999_999)}`,
          seniorManagementNames: [fullName(), fullName()],
          relationshipPurpose: pick(PURPOSES_COMPANY),
          country: 'JO',
        };
    const body = Object.fromEntries(
      Object.entries(candidate).filter(
        ([field]) =>
          missing.has(field) ||
          (field === 'legalFormCode' && missing.has('legalForm')),
      ),
    );
    if (Object.keys(body).length > 0) {
      const saved = await attempt(tally, 'customerFile', () =>
        patchAs(app, sales, `/customers/${customer.id}/file-details`, body),
      );
      if (!saved) continue;
    }
    if (!individual && customer.ubos.length === 0) {
      const name = personName();
      const identity = demoIdentity();
      await attempt(tally, 'customerOwner', () =>
        postAs(app, sales, `/customers/${customer.id}/ubos`, {
          givenName: name.given,
          fatherName: name.father,
          grandfatherName: name.grandfather,
          familyName: name.family,
          ...identity,
          dateOfBirth: isoDateDaysAgo(randomInt(11000, 24000)),
          address: home,
          ownershipPercent: randomInt(30, 100),
          isPep: false,
          isAuthorizedSignatory: true,
        }),
      );
    }
    for (const ubo of customer.ubos) {
      if (ubo.address) continue;
      await attempt(tally, 'customerOwner', () =>
        patchAs(app, sales, `/customers/${customer.id}/ubos/${ubo.id}`, {
          address: home,
          ...(ubo.nationality ? {} : { nationality: 'JO' }),
        }),
      );
    }
    completed += 1;
  }

  // Insured persons: four in an office that has none, one of them not Jordanian.
  let insured = 0;
  const already = await rawPrisma.insuredPerson.count({
    where: { customer: { organizationId } },
  });
  if (already === 0) {
    const companies = await rawPrisma.customer.findMany({
      where: {
        organizationId,
        ownerUserId: actors.sales.id,
        customerType: 'CORPORATE',
        ...OPEN_FILE,
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
      take: 2,
    });
    for (const [i, company] of companies.entries()) {
      for (const role of ['employee_group_medical', 'driver_motor_fleet']) {
        const foreign = i === 0 && role === 'driver_motor_fleet';
        const added = await attempt(tally, 'insuredPerson', () =>
          postAs(app, sales, `/customers/${company.id}/insured-persons`, {
            fullName: fullName(),
            role,
            dateOfBirth: isoDateDaysAgo(randomInt(8000, 20000)),
            ...(foreign
              ? { nationality: 'EG', passportNumber: demoPassport() }
              : { nationality: 'JO', nationalId: jordanianNationalId() }),
          }),
        );
        if (added) insured += 1;
      }
    }
  }
  return { completed, leftIncomplete, insured };
}

function fullName(): string {
  const name = personName();
  return `${name.given} ${name.father} ${name.family}`;
}
