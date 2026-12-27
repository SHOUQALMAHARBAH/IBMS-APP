/**
 * MODULE 15, «LEFT FROM MODULE 13» ITEM 8 — the fourth demo office, whose licence is suspended.
 *
 * The owner's own values, from her message: the office's name, its licence number and its one
 * account. Kept apart from `seed-demo-office-d.ts` for the reason office C's identity is: that
 * file imports the seeder core, which refuses to load without `DEMO_PASSWORD`, and a spec that
 * only wants the names must not need one.
 *
 * ⛔ Offices A, B and C are not touched by anything that reads this file, and no real office is.
 */
export const ORG_D_ID = '00000000-0000-0000-0000-0000000000d1';
export const ORG_D_SLUG = 'office-d';
export const ORG_D_SUBDOMAIN = 'demo-office-d';

export const ORG_D_LEGAL_NAME = 'Bayan Brokerage Office (demo)';
export const ORG_D_LEGAL_NAME_AR = 'مكتب بيان للوساطة (تجريبي)';

export const ORG_D_LICENCE_NUMBER = 'تجريبي/004';

/** One account. `actorEmail('office-d', 'manager')` composes `demo.manager@office-d.ibms.internal`. */
export const OFFICE_D_ACTOR_KEY = 'manager' as const;

/**
 * ⚠️ The owner named the account and not the person. The name is the engineer's, marked
 * fictional, and recorded as a question with this default built.
 */
export const OFFICE_D_PERSON_NAME = 'بيان العمري (وهمي)';

/** The suspension took effect this many days before the seed runs. */
export const SUSPENDED_DAYS_AGO = 30;

/** The decision the suspension cites — plainly not a real Central Bank reference. */
export const SUSPENSION_DECISION_REF = 'تجريبي/وقف/004';

/**
 * The three contracts the owner asked for, each made before the suspension:
 * one ends before the six months, one after, and one is already arranged.
 */
export const OFFICE_D_POLICIES = [
  {
    key: 'endsBeforeTheMaximum',
    policyNumber: 'تجريبي-د-001',
    customerName: 'شركة النخيل للتجارة (وهمية)',
    lineCode: 'MOTOR_COMPREHENSIVE',
    expiresInDays: 40,
    arranged: false,
  },
  {
    key: 'endsAfterTheMaximum',
    policyNumber: 'تجريبي-د-002',
    customerName: 'مؤسسة الواحة للمقاولات (وهمية)',
    lineCode: 'FIRE_ALLIED_PERILS',
    expiresInDays: 300,
    arranged: false,
  },
  {
    key: 'alreadyArranged',
    policyNumber: 'تجريبي-د-003',
    customerName: 'شركة السنابل للأغذية (وهمية)',
    lineCode: 'MEDICAL_HEALTH',
    expiresInDays: 60,
    arranged: true,
  },
] as const;

export const ARRANGEMENT_NOTE =
  'تتابع شركة التأمين هذا العقد مباشرة حتى نهايته، وقد وافق العميل خطياً.';
