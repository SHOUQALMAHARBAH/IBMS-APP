/*
 * MODULE 19 PART 1 — the two DEMO insurance companies of the insurer's portal.
 *
 * 🔴 A FILE OF ITS OWN, WITH ONE CALL FROM `seed-demo.script.ts`. Two engineers edit the demo
 * seed at once; everything the portal adds to it is here, so a merge has one line to keep on
 * each side rather than two bodies to interleave. Nothing in `seed-demo-core.ts` is changed.
 *
 * WHAT IT WRITES, idempotently, on every run:
 *
 *   1. Two insurance-company ORGANIZATIONS whose names say they are fictional in both languages.
 *   2. In each: the administrator role exactly as a registration writes it (the eight
 *      administration grants and nothing else), and two WORKING roles that hold the portal's
 *      seven new codes between them.
 *   3. Three accounts per company under `DEMO_PASSWORD`, at `demo.<key>@<slug>.ibms.internal` —
 *      the one address shape `demo:release` matches, so the existing release reaches them.
 *   4. In EACH demo office, one insurer record linked to each company, offering lines — which is
 *      what makes a request to that company travel through the portal instead of by download.
 *   5. The second company's declared choice of ONE person for pricing and approval, so the demo
 *      shows both of owner decision 221 ruling 4's modes. The first keeps two persons.
 *   6. Both demo offices' commission switch OFF (owner decision 221 ruling 1).
 *
 * ⛔ THE SEVEN GATE CODES GO TO THESE DEMO ROLES AND NOWHERE ELSE. Not to the administrator role
 * (which mirrors the registration template, and the template gains nothing), not to any role in
 * a real company, not to any new-organization template. Owner decision 131: a real company's
 * administrator sees them marked new and decides.
 *
 * ⛔ NO PASSWORD IS PRINTED. The accounts take `DEMO_PASSWORD` from the environment, hashed.
 */
import * as bcrypt from 'bcryptjs';
import { prisma as rawPrisma } from '@ibms/db';
import type { LanguagePreference } from '@ibms/db';
import {
  INSURANCE_COMPANY_ADMINISTRATOR_GRANTS,
  INSURANCE_COMPANY_ADMINISTRATOR_ROLE_NAME,
} from '../src/modules/provider/insurance-company-administrator-grants';
import { lineCodeForProgrammeLine } from '../src/modules/insurance-program/insurance-program.config';

export interface DemoInsurerCompany {
  id: string;
  slug: string;
  legalName: string;
  legalNameAr: string;
  /** Owner decision 221 ruling 4 — two persons, or the same person. */
  pricingApprovalMode: 'SEGREGATED' | 'COMBINED';
  lines: readonly string[];
}

/**
 * ⚠️ THE NAMES SAY «FICTIONAL» THEMSELVES, in both languages, so no screen, letter or comparison
 * can show one without the word. Neither resembles a company licensed in Jordan.
 */
export const DEMO_INSURER_COMPANIES: readonly DemoInsurerCompany[] = [
  {
    id: '00000000-0000-0000-0000-0000000019a1',
    slug: 'demo-insurer-one',
    legalName: 'Demo Insurer One (fictional)',
    legalNameAr: 'شركة التأمين التجريبية الأولى (وهمية)',
    pricingApprovalMode: 'SEGREGATED',
    lines: ['Motor Fleet', 'Property All Risks', 'Public Liability'],
  },
  {
    id: '00000000-0000-0000-0000-0000000019b1',
    slug: 'demo-insurer-two',
    legalName: 'Demo Insurer Two (fictional)',
    legalNameAr: 'شركة التأمين التجريبية الثانية (وهمية)',
    pricingApprovalMode: 'COMBINED',
    lines: ['Motor Fleet', 'Property All Risks', 'Group Medical'],
  },
];

export type DemoCompanyActorKey = 'admin' | 'underwriter' | 'approver';

/** The demo roles of a company. `codes: null` ⟶ the registration template's own grants. */
export const DEMO_COMPANY_ROLES: Record<
  DemoCompanyActorKey,
  {
    name: string;
    nameAr: string;
    nameEn: string;
    description: string;
    codes: readonly string[] | null;
  }
> = {
  admin: {
    name: INSURANCE_COMPANY_ADMINISTRATOR_ROLE_NAME,
    nameAr: 'مدير شركة التأمين',
    nameEn: 'Insurance company administrator',
    description:
      'Administers this insurance company: its users and its roles. Holds no portal code — the administrator decides who does.',
    codes: null,
  },
  underwriter: {
    name: 'DEMO_UNDERWRITER',
    nameAr: 'مكتتب (تجريبي)',
    nameEn: 'Underwriter (demo)',
    description:
      'Demo role: reads and handles the requests sent to the company, prepares a price, and handles the insurance application.',
    codes: [
      'gate.request.read',
      'gate.request.handle',
      'gate.quotation.prepare',
      'gate.application.handle',
    ],
  },
  approver: {
    name: 'DEMO_PRICING_APPROVER',
    nameAr: 'معتمِد التسعير (تجريبي)',
    nameEn: 'Pricing approver (demo)',
    description:
      'Demo role: reads the requests, approves or returns a prepared price, reads the company’s figures and declares how the company prices.',
    codes: [
      'gate.request.read',
      'gate.quotation.prepare',
      'gate.quotation.approve',
      'gate.figures.read',
      'gate.pricing-mode.declare',
    ],
  },
};

/** The ONE definition of a demo company account's address — the shape `demo:release` matches. */
export function demoCompanyActorEmail(
  slug: string,
  key: DemoCompanyActorKey,
): string {
  return `demo.${key}@${slug}.ibms.internal`;
}

const ACTOR_NAMES: Record<DemoCompanyActorKey, readonly [string, string]> = {
  admin: ['مدير تجريبي — الشركة الأولى', 'مدير تجريبي — الشركة الثانية'],
  underwriter: [
    'مكتتب تجريبي — الشركة الأولى',
    'مكتتب تجريبي — الشركة الثانية',
  ],
  approver: ['معتمِد تجريبي — الشركة الأولى', 'معتمِد تجريبي — الشركة الثانية'],
};

async function ensureRole(
  organizationId: string,
  key: DemoCompanyActorKey,
): Promise<string> {
  const def = DEMO_COMPANY_ROLES[key];
  const codes = def.codes ?? [...INSURANCE_COMPANY_ADMINISTRATOR_GRANTS];
  const isAdministrator = def.codes === null;
  const role = await rawPrisma.role.upsert({
    where: { organizationId_name: { organizationId, name: def.name } },
    update: {
      nameAr: def.nameAr,
      nameEn: def.nameEn,
      description: def.description,
    },
    create: {
      organizationId,
      name: def.name,
      nameAr: def.nameAr,
      nameEn: def.nameEn,
      description: def.description,
      // The administrator role is the registration's own row, flags included; a working role is
      // an ordinary role the company's administrator could have built on the role screen.
      isSystem: isAdministrator,
      requiresMfaAlways: isAdministrator,
    },
    select: { id: true },
  });
  const permissions = await rawPrisma.permission.findMany({
    where: { code: { in: [...codes] } },
    select: { id: true, code: true },
  });
  if (permissions.length !== codes.length) {
    const found = new Set(permissions.map((p) => p.code));
    throw new Error(
      `demo company role ${def.name} names codes the catalogue does not hold: ` +
        `${codes.filter((c) => !found.has(c)).join(', ')}. Run the base seed first.`,
    );
  }
  for (const permission of permissions) {
    await rawPrisma.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: role.id, permissionId: permission.id },
      },
      update: {},
      create: { organizationId, roleId: role.id, permissionId: permission.id },
    });
  }
  return role.id;
}

async function ensureActor(
  company: DemoInsurerCompany,
  index: number,
  key: DemoCompanyActorKey,
  roleId: string,
  password: string,
): Promise<string> {
  const email = demoCompanyActorEmail(company.slug, key);
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await rawPrisma.user.findFirst({
    where: { organizationId: company.id, email },
    select: { id: true },
  });
  const user = existing
    ? await rawPrisma.user.update({
        where: { id: existing.id },
        // Re-hashed every run, for `seed-demo-core.ts`'s own reason: accounts are found by a
        // fixed address, so a run with another password must not leave the old one in force.
        data: {
          passwordHash,
          mustChangePassword: false,
          lockedUntil: null,
          failedLoginAttempts: 0,
        },
        select: { id: true },
      })
    : await rawPrisma.user.create({
        data: {
          organizationId: company.id,
          fullName: ACTOR_NAMES[key][index] ?? ACTOR_NAMES[key][0],
          email,
          passwordHash,
          mustChangePassword: false,
          languagePreference: 'AR' as LanguagePreference,
        },
        select: { id: true },
      });
  const granted = await rawPrisma.userRoleAssignment.findFirst({
    where: { userId: user.id, roleId, revokedAt: null },
    select: { id: true },
  });
  if (!granted) {
    await rawPrisma.userRoleAssignment.create({
      data: { organizationId: company.id, userId: user.id, roleId },
    });
  }
  return user.id;
}

/** One insurer record in `officeId`, linked to the company, offering the company's lines. */
async function ensureLinkedInsurer(
  officeId: string,
  company: DemoInsurerCompany,
): Promise<string> {
  const existing = await rawPrisma.insurer.findFirst({
    where: { organizationId: officeId, insuranceCompanyId: company.id },
    select: { id: true },
  });
  const insurer =
    existing ??
    (await rawPrisma.insurer.create({
      data: {
        organizationId: officeId,
        insuranceCompanyId: company.id,
        // `Insurer_has_identity` asks every insurer record for a name of its own or a catalogue
        // row. The LINK is what answers for the company from here on (`insurerIdentity()` reads
        // the registered company first); these two are the office's own record of who it linked.
        legalName: company.legalName,
        legalNameAr: company.legalNameAr,
        isActive: true,
        rfqContactName: 'قسم الاكتتاب',
        underwriterContact: 'قسم الاكتتاب',
      },
      select: { id: true },
    }));
  const codes = company.lines
    .map((line) => lineCodeForProgrammeLine(line))
    .filter((code): code is string => code !== null);
  const catalogue = await rawPrisma.insuranceLine.findMany({
    where: { code: { in: codes } },
    select: { id: true },
  });
  for (const line of catalogue) {
    const already = await rawPrisma.insurerOfferedLine.findFirst({
      where: { insurerId: insurer.id, insuranceLineId: line.id },
      select: { id: true },
    });
    if (already) continue;
    await rawPrisma.insurerOfferedLine.create({
      data: {
        organizationId: officeId,
        insurerId: insurer.id,
        insuranceLineId: line.id,
      },
    });
  }
  return insurer.id;
}

export interface DemoInsurerCompaniesSummary {
  companies: {
    slug: string;
    legalNameAr: string;
    pricingApprovalMode: string;
    accounts: string[];
    linkedInOffices: number;
  }[];
}

/**
 * Stand the two demo companies up. Safe to run any number of times.
 *
 * @param officeIds the demo offices that get an insurer record linked to each company
 * @param password  `DEMO_PASSWORD`, passed in so this file reads no environment of its own
 */
export async function ensureDemoInsurerCompanies(
  officeIds: readonly string[],
  password: string,
): Promise<DemoInsurerCompaniesSummary> {
  const summary: DemoInsurerCompaniesSummary = { companies: [] };
  for (const [index, company] of DEMO_INSURER_COMPANIES.entries()) {
    await rawPrisma.organization.upsert({
      where: { id: company.id },
      update: {
        legalName: company.legalName,
        legalNameAr: company.legalNameAr,
      },
      create: {
        id: company.id,
        type: 'INSURANCE_COMPANY',
        legalName: company.legalName,
        legalNameAr: company.legalNameAr,
        subdomain: company.slug,
      },
    });

    const accounts: string[] = [];
    const userIds = {} as Record<DemoCompanyActorKey, string>;
    for (const key of ['admin', 'underwriter', 'approver'] as const) {
      const roleId = await ensureRole(company.id, key);
      userIds[key] = await ensureActor(company, index, key, roleId, password);
      accounts.push(demoCompanyActorEmail(company.slug, key));
    }

    // Owner decision 221 ruling 4 — the choice is the company's own recorded declaration. The
    // first company keeps the two-person default, which needs none.
    if (company.pricingApprovalMode === 'COMBINED') {
      const current = await rawPrisma.organization.findUnique({
        where: { id: company.id },
        select: { pricingApprovalMode: true },
      });
      if (current?.pricingApprovalMode !== 'COMBINED') {
        await rawPrisma.organization.update({
          where: { id: company.id },
          data: {
            pricingApprovalMode: 'COMBINED',
            pricingApprovalModeDeclaredAt: new Date(),
            pricingApprovalModeDeclaredByUserId: userIds.approver,
          },
        });
      }
    }

    for (const officeId of officeIds) {
      await ensureLinkedInsurer(officeId, company);
    }
    summary.companies.push({
      slug: company.slug,
      legalNameAr: company.legalNameAr,
      pricingApprovalMode: company.pricingApprovalMode,
      accounts,
      linkedInOffices: officeIds.length,
    });
  }

  // Owner decision 221 ruling 1 — «set the demo offices off». The column's default is off now;
  // this is for a demo office that existed while it was on. The commission CALCULATION is not
  // touched: the switch decides only whether the rate is printed on the customer's paper.
  await rawPrisma.organization.updateMany({
    where: { id: { in: [...officeIds] } },
    data: { showCommissionOnCustomerPaper: false },
  });
  return summary;
}
