import { ensureSystemAccount } from './system-account';
import { OPEN_FILE } from './demo-open-file';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { prisma as rawPrisma } from '@ibms/db';
import {
  ACTOR_ROLE_DEFS,
  DEMO_PASSWORD,
  actorEmail,
  attempt,
  bump,
  createIndividualCustomer,
  enrolMfa,
  ensureRoleMirroringDefaultOffice,
  loginActor,
  isoDateDaysAgo,
  money,
  patchAs,
  postAs,
  type Actor,
  type ActorKey,
  type Actors,
  type Tally,
} from './seed-demo-core';
import {
  ALL_PERMISSIONS_ROLE,
  ALL_PERMISSIONS_ROLE_AR,
  ALL_PERMISSIONS_ROLE_DESCRIPTION,
  ALL_PERMISSIONS_ROLE_EN,
  COMBINED_MODE_REASON,
  OFFICE_C_ACTOR_KEYS,
  OFFICE_C_PERSON_NAMES,
  ORG_C_ID,
  ORG_C_LEGAL_NAME,
  ORG_C_LEGAL_NAME_AR,
  ORG_C_SLUG,
  ORG_C_SUBDOMAIN,
  splitHerName,
} from './demo-office-c-identity';

/**
 * 🔴 OWNER DECISION 220 — A THIRD DEMO OFFICE, ON THE COMBINED MODE, WITH TWO ACCOUNTS.
 *
 * Her own words: «نعمل مكتب c يكون معلن انه ع الوضع المدمج و بنعمل فيه حساب واحد فيه كل الشاشات و
 * الصلاحيات و كلشي ف بدل ما ادخل ع ال 9 حسابات بدخل ع حساب واحد و حساب الوفيس ادمن». A walk today
 * needs nine sign-ins; she wants one.
 *
 * ## ⛔ WHAT THIS OFFICE IS NOT
 *
 * It does NOT replace offices A and B, and decision 220 ruling 4 says why in as many words: «what
 * each role sees, and the separation between two people, are tried only from them». ⟶ So the
 * eleven-account offices keep every account they have, and this one exists for the walk that does
 * not care which role sees what.
 *
 * ## 🔴 AND THE COMBINED MODE IS WHAT MAKES TWO ACCOUNTS POSSIBLE AT ALL
 *
 * Eighteen maker/checker pairs forbid one person doing both halves. An office with one working
 * account could not complete a single needs assessment, KYC file or disposal — which is exactly
 * what message 69 measured on the owner's database when `manager` was handed both halves. ⟶ The
 * office DECLARES the combined mode, through `PATCH /duty-segregation/mode` with a written reason,
 * and every such act is then permitted AND recorded with its reason. ⛔ Never a column write: the
 * declaration is the thing a regulator reads, and `DutySegregationModeService` is what writes the
 * audit row before it changes the mode.
 *
 * ## ⛔ RULE 131 IS AMENDED, NOT LOOSENED
 *
 * Decision 220 ruling 2: «يعدّل «مكتبَي التجربة» في القاعدة ١٣١ إلى ثلاثة». A third DEMO office —
 * no real office and no new-office template gains a role or a code, and the guards that said «the
 * two demo offices' seeded roles alone hold them» now say three, by name.
 */

/*
 * ⚠️ THE IDENTITY IS IN ITS OWN MODULE, AND A FAILING SPEC IS WHY — see
 * `demo-office-c-identity.ts`'s header: `seed-demo-core.ts` throws at module load without
 * `DEMO_PASSWORD`, so anything importing this file transitively dies before a single assertion
 * runs. ⟶ Re-exported here so every existing caller keeps one import.
 */
export {
  ALL_PERMISSIONS_ROLE,
  ALL_PERMISSIONS_ROLE_AR,
  ALL_PERMISSIONS_ROLE_DESCRIPTION,
  ALL_PERMISSIONS_ROLE_EN,
  COMBINED_MODE_REASON,
  OFFICE_C_ACTOR_KEYS,
  OFFICE_C_PERSON_NAMES,
  ORG_C_ID,
  ORG_C_LEGAL_NAME,
  ORG_C_LEGAL_NAME_AR,
  ORG_C_SLUG,
  ORG_C_SUBDOMAIN,
  splitHerName,
} from './demo-office-c-identity';

/**
 * 🔴 EVERY PERMISSION A BROKERAGE OFFICE MAY HOLD, DERIVED — ⛔ NEVER WRITTEN AS A LIST.
 *
 * Decision 220 ruling 3: «الحساب الشامل يأخذ كل صلاحية جديدة تلقائياً عند تحديث بيانات التجربة» —
 * the account takes every NEW permission automatically on the next top-up. A list in this file
 * would be a second home for the catalogue and would go stale the first time a module lands.
 *
 * ⟶ THE RULE IS THE API'S OWN, not a second copy of it. `RoleAdminService.setPermissions` refuses
 *   exactly two classes to a brokerage office, each with its own refusal code:
 *
 *     · `scope: 'PLATFORM'`          → `PLATFORM_SCOPED_CODE_CANNOT_BE_GRANTED`
 *     · `scope: 'INSURANCE_COMPANY'` → `CODE_NOT_FOR_AN_INSURANCE_COMPANY`'s mirror
 *
 *   So «every code a brokerage office may hold» is the catalogue minus those two scopes, and
 *   `seed-demo-office-c.spec.ts` asserts this function returns exactly that — in both directions,
 *   so a new scope value cannot pass silently.
 *
 * ⚠️ THE EIGHT ADMINISTRATION CODES ARE IN, and that is correct rather than an oversight:
 * `company-permission-set.ts` records that they are OFFICE-scoped «because a brokerage uses the
 * same eight», so they are a brokerage's codes that a company also holds, not the reverse.
 */
export async function brokerageOfficeCodes(): Promise<
  { id: string; code: string }[]
> {
  return rawPrisma.permission.findMany({
    where: { scope: { notIn: ['PLATFORM', 'INSURANCE_COMPANY'] } },
    select: { id: true, code: true },
    orderBy: { code: 'asc' },
  });
}

/**
 * The all-permissions role, re-granted on every run so ruling 3 holds without anybody editing a
 * list. Grants are ADDED and the role is never narrowed — the same contract
 * `ensureRoleMirroringDefaultOffice` states for the mirrored roles.
 *
 * ⛔ `isSystem` stays FALSE. That flag stops the Role screen renaming or retiring a row and grants
 * nothing (see `docs/office-scoped-rbac.md` constraint 4); a demo role the office may inspect and
 * change is more honest than one the screen protects.
 *
 * ⚠️ AND `requiresMfaAlways` IS FALSE, which is the one place this role is deliberately unlike the
 * three roles that always step up. It is a WALK account: the owner signs in once and works, and
 * `demo:release` exists because a six-digit prompt nobody can answer is how sixteen accounts were
 * stranded. ⛔ The three real roles' own `requiresMfaAlways` is untouched.
 */
export async function ensureAllPermissionsRole(
  tally: Tally,
  // MODULE 15 (left from module 13, item 8): office D takes the SAME derived role, so the office
  // is a parameter and the derivation stays in one place. Office C is the default.
  organizationId: string = ORG_C_ID,
): Promise<{ id: string; granted: number }> {
  const role = await rawPrisma.role.upsert({
    where: {
      organizationId_name: {
        organizationId,
        name: ALL_PERMISSIONS_ROLE,
      },
    },
    update: {
      nameAr: ALL_PERMISSIONS_ROLE_AR,
      nameEn: ALL_PERMISSIONS_ROLE_EN,
    },
    create: {
      organizationId,
      name: ALL_PERMISSIONS_ROLE,
      nameAr: ALL_PERMISSIONS_ROLE_AR,
      nameEn: ALL_PERMISSIONS_ROLE_EN,
      description: ALL_PERMISSIONS_ROLE_DESCRIPTION,
      requiresMfaAlways: false,
      requiresHardwareToken: false,
      isSystem: false,
    },
  });

  const codes = await brokerageOfficeCodes();
  let granted = 0;
  for (const { id: permissionId } of codes) {
    const before = await rawPrisma.rolePermission.findUnique({
      where: { roleId_permissionId: { roleId: role.id, permissionId } },
      select: { roleId: true },
    });
    if (before) continue;
    // `organizationId` named explicitly — the composite FK to `Role(id, organizationId)` refuses
    // an unattributed grant, exactly as `ensureRoleMirroringDefaultOffice` records.
    await rawPrisma.rolePermission.create({
      data: { organizationId, roleId: role.id, permissionId },
    });
    granted += 1;
  }
  // ⚠️ `bump` counts ONE per call by design, so the loop's own total is reported by the caller
  // rather than by a third argument this helper does not take.
  for (let i = 0; i < granted; i += 1) {
    bump(tally, 'created', 'officeCPermissionsGranted');
  }
  return { id: role.id, granted };
}

/**
 * The office itself. ⚠️ `brokerKind` is named because the
 * `Organization_broker_kind_matches_type` CHECK refuses a brokerage office without one and the
 * compiler cannot ask for it — office B's own note records the same.
 */
export async function ensureOfficeC(tally: Tally): Promise<void> {
  const existing = await rawPrisma.organization.findUnique({
    where: { id: ORG_C_ID },
    select: { id: true },
  });
  if (!existing) {
    await rawPrisma.organization.create({
      data: {
        id: ORG_C_ID,
        legalName: ORG_C_LEGAL_NAME,
        legalNameAr: ORG_C_LEGAL_NAME_AR,
        subdomain: ORG_C_SUBDOMAIN,
        type: 'BROKERAGE_OFFICE',
        brokerKind: 'CORPORATE',
      },
    });
    await ensureSystemAccount(ORG_C_ID);
    bump(tally, 'created', 'officeC');
    return;
  }
  // Idempotent and unconditional, like offices A and B's rename: an office created by an earlier
  // version of this file still ends up carrying her names.
  await rawPrisma.organization.update({
    where: { id: ORG_C_ID },
    data: {
      legalName: ORG_C_LEGAL_NAME,
      legalNameAr: ORG_C_LEGAL_NAME_AR,
    },
  });
}

/**
 * The two accounts. ⛔ NOT `ensureActor`, and the difference is the manager's ROLE: that helper
 * reads `ACTOR_ROLE_DEFS`, which maps `manager` to `BRANCH_DEPARTMENT_MANAGER` for every office —
 * correct for A and B and wrong here, where decision 220 asks for one account holding everything.
 *
 * ⚠️ The password is RE-HASHED on every run, for the reason `ensureActor` states: accounts are
 * looked up by a fixed address and reused, so a run with a different `DEMO_PASSWORD` would
 * otherwise print credentials that do not work.
 */
export async function ensureOfficeCActors(
  app: INestApplication<App>,
  tally: Tally,
): Promise<Partial<Record<ActorKey, Actor>>> {
  const roleIdFor = new Map<string, string>();
  roleIdFor.set('manager', (await ensureAllPermissionsRole(tally)).id);
  roleIdFor.set(
    'officeAdmin',
    (await ensureRoleMirroringDefaultOffice(ORG_C_ID, 'OFFICE_ADMINISTRATOR'))
      .id,
  );

  const out: Partial<Record<ActorKey, Actor>> = {};
  for (const key of OFFICE_C_ACTOR_KEYS) {
    const actor = await attempt(tally, 'officeCActor', async () => {
      const email = actorEmail(ORG_C_SLUG, key);
      const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
      const user = await rawPrisma.user.upsert({
        where: { organizationId_email: { organizationId: ORG_C_ID, email } },
        update: {
          passwordHash,
          mfaEnabled: false,
          mustChangePassword: false,
          lockedUntil: null,
          failedLoginAttempts: 0,
          fullName: OFFICE_C_PERSON_NAMES[key],
        },
        create: {
          organizationId: ORG_C_ID,
          email,
          passwordHash,
          fullName: OFFICE_C_PERSON_NAMES[key],
          isActive: true,
          mfaEnabled: false,
          mustChangePassword: false,
        },
      });
      const roleId = roleIdFor.get(key);
      if (roleId === undefined) throw new Error(`no role for ${key}`);
      const grant = await rawPrisma.userRoleAssignment.findFirst({
        where: { userId: user.id, roleId, revokedAt: null },
        select: { id: true },
      });
      if (!grant) {
        await rawPrisma.userRoleAssignment.create({
          data: { organizationId: ORG_C_ID, userId: user.id, roleId },
        });
      }
      const token = await loginActor(app, email);
      // Without this every later call from this actor 403s MFA_REQUIRED — `ensureActors`'s note.
      const totpSecret = await enrolMfa(app, token);
      return {
        id: user.id,
        email,
        token,
        label: OFFICE_C_PERSON_NAMES[key],
        totpSecret,
        nameParts: splitHerName(OFFICE_C_PERSON_NAMES[key]),
      };
    });
    if (actor) out[key] = actor;
  }
  return out;
}

/**
 * 🔴 «معلَن على الوضع المدمج» — THROUGH THE SERVICE, WITH A REASON, NEVER A COLUMN WRITE.
 *
 * The reason is kept permanently in the audit trail and is what answers «who decided this, and
 * when» (`DutySegregationModeService.declare`'s own words). ⛔ So this posts the office
 * administrator's declaration rather than setting `dutySegregationMode` directly — a column write
 * would leave the mode changed with no audit row, which that service calls the unrecoverable
 * direction.
 *
 * ⚠️ IDEMPOTENT BY READ: an office already on COMBINED is left alone, so a second top-up writes no
 * second declaration and the trail holds one.
 */
export async function declareCombinedMode(
  app: INestApplication<App>,
  officeAdminToken: string,
  tally: Tally,
): Promise<'declared' | 'already'> {
  const office = await rawPrisma.organization.findUnique({
    where: { id: ORG_C_ID },
    select: { dutySegregationMode: true },
  });
  if (office?.dutySegregationMode === 'COMBINED') return 'already';

  const done = await attempt(tally, 'officeCCombinedMode', () =>
    patchAs(app, officeAdminToken, '/duty-segregation/mode', {
      mode: 'COMBINED',
      reason: COMBINED_MODE_REASON,
    }),
  );
  return done ? 'declared' : 'already';
}

/**
 * 🔴 THE TWO STATES OFFICE C'S WALK NEEDS AND THE PIPELINE DOES NOT LEAVE — MEASURED ON THE WALK
 * DATABASE, 25 December, AFTER THE CHAIN FINALLY RAN.
 *
 *     KYCRecord        APPROVED 8   ← every file it started, it approved
 *     Complaint        LOGGED 2     ← and a complaint may only be closed from RESOLVED
 *
 * ⚠️ BOTH READ AS «the seed works» AND NEITHER IS WALKABLE. Her engineer message names «a KYC file
 * waiting for approval» and a complaint to close, and the owner's answers put both acts back on
 * the engineer — «if the seed leaves no recommendation or complaint at the right state, add one of
 * each to office C, because the owner's walk needs them too».
 *
 * ⛔ AND NOTHING IS WRITTEN THROUGH `rawPrisma`. Each state is reached by the route a person would
 * use, so the rows carry the history and the timers a real one would: a `Complaint` moved to
 * `RESOLVED` by a column write has no transition log and no SLA timer behind it, and the screen
 * would show a state nobody reached.
 *
 * ⚠️ IDEMPOTENT BY READ, like every other step in the top-up: an office that already holds one of
 * these is left alone, so a second run adds nothing.
 */
export async function leaveWalkableStatesForOfficeC(
  app: INestApplication<App>,
  actors: Partial<Record<ActorKey, Actor>>,
  tally: Tally,
): Promise<{ kycAwaiting: number; complaintResolved: number }> {
  const out = { kycAwaiting: 0, complaintResolved: 0 };
  const manager = actors.manager;
  if (!manager) return out;

  /* ── a KYC file waiting for approval ─────────────────────────────────────── */
  const awaiting = await rawPrisma.kYCRecord.count({
    where: { organizationId: ORG_C_ID, status: 'SUBMITTED' },
  });
  if (awaiting === 0) {
    /*
     * 🔴 A CUSTOMER WITH NO FILE — CREATED IF THE SHARE LEFT NONE, AND A SECOND RUN IS WHY.
     *
     * The first version took whichever customer `approveKycForShare` had skipped. ⚠️ That share is
     * a DRAW: one run left office C with 8 approved of 9 and the next with **9 of 9**, so the step
     * silently did nothing and the walk's act failed on a state the seed was supposed to leave. ⛔
     * A step whose precondition is a coin toss is a step that works most of the time, which is the
     * worst kind.
     *
     * ⟶ So a customer is created when none is free. ⛔ Not a second file on a customer who already
     *   has one: `KYCRecord` is one per customer and a second would be a duplicate record rather
     *   than a waiting one.
     */
    let withoutFile = await rawPrisma.customer.findFirst({
      where: {
        organizationId: ORG_C_ID,
        kycRecords: { none: {} },
        // Whoever opens the file is the one answerable for the customer: anybody else's is a 404.
        ownerUserId: manager.id,
        ...OPEN_FILE,
      },
      select: { id: true },
    });
    if (!withoutFile) {
      const made = await attempt(tally, 'officeCKycCustomer', () =>
        createIndividualCustomer(app, {
          sales: manager,
          compliance: manager,
        } as Actors),
      );
      if (made) withoutFile = { id: made.id };
    }
    if (withoutFile) {
      const record = await attempt(tally, 'officeCKycAwaiting', () =>
        postAs<{ id: string }>(
          app,
          manager.token,
          `/customers/${withoutFile.id}/kyc`,
          { riskRating: 'MEDIUM' },
        ),
      );
      if (record) {
        /* ⛔ SUBMITTED AND LEFT THERE. The approval is the walk's act, not the seed's. */
        const submitted = await attempt(tally, 'officeCKycSubmit', () =>
          postAs(app, manager.token, `/kyc-records/${record.id}/submit`, {}),
        );
        if (submitted) out.kycAwaiting = 1;
      }
    }
  }

  /* ── a complaint at a state the close act accepts ────────────────────────── */
  const resolved = await rawPrisma.complaint.count({
    where: { organizationId: ORG_C_ID, status: 'RESOLVED' },
  });
  if (resolved === 0) {
    const logged = await rawPrisma.complaint.findFirst({
      where: { organizationId: ORG_C_ID, status: 'LOGGED' },
      select: { id: true },
    });
    if (logged) {
      /*
       * `LOGGED → ASSIGNED → IN_PROGRESS → RESOLVED`, the state machine's own path. ⛔ Each step is
       * a route: skipping to `RESOLVED` would leave a complaint nobody worked on, which is a
       * different record from one that was resolved.
       */
      const assigned = await attempt(tally, 'officeCComplaintAssign', () =>
        postAs(app, manager.token, `/complaints/${logged.id}/assign`, {
          responsibleEmployeeUserId: manager.id,
        }),
      );
      if (assigned) {
        await attempt(tally, 'officeCComplaintStart', () =>
          postAs(app, manager.token, `/complaints/${logged.id}/start`, {}),
        );
        const done = await attempt(tally, 'officeCComplaintResolve', () =>
          postAs(app, manager.token, `/complaints/${logged.id}/resolve`, {
            resolution:
              'عولجت الشكوى مع شركة التأمين وأُبلِغ العميل بالنتيجة، وبقي الإغلاق للمراجعة.',
          }),
        );
        if (done) out.complaintResolved = 1;
      }
    }
  }

  return out;
}

/** The four states of a claim (module 10) office C's walk opens, one claim each. */
const CLAIM_STATES_TO_LEAVE = [
  'REPORTED',
  'SENT_TO_COMPANY',
  'COMPANY_DECIDED',
  'CLOSED',
] as const;

/**
 * MODULE 10 IN OFFICE C — a reported claim, one sent to its company, one the company decided and
 * the customer was not yet told of, and one closed.
 *
 * ⚠️ STATED, NOT DRAWN. The pipeline raises a claim on a policy with probability 0.4 and office C
 * has three policies, so what it leaves is luck: this step counts each state and fills the ones
 * that are empty. ⛔ Through the claim routes, in their order — a claim is never put in a state by
 * a column write, so its history and its dates are the ones the product wrote.
 *
 * ⚠️ IDEMPOTENT BY READ: a state the office already holds is left alone.
 */
export async function leaveClaimsInEveryStateForOfficeC(
  app: INestApplication<App>,
  actors: Partial<Record<ActorKey, Actor>>,
  tally: Tally,
): Promise<Record<(typeof CLAIM_STATES_TO_LEAVE)[number], number>> {
  const made = {
    REPORTED: 0,
    SENT_TO_COMPANY: 0,
    COMPANY_DECIDED: 0,
    CLOSED: 0,
  };
  const manager = actors.manager;
  if (!manager) return made;

  const policies = (
    await rawPrisma.policy.findMany({
      where: {
        organizationId: ORG_C_ID,
        status: { in: ['ISSUED', 'VERIFIED', 'DELIVERED', 'ACTIVE'] },
        inceptionDate: { not: null },
      },
      select: { id: true, inceptionDate: true },
      orderBy: { inceptionDate: 'asc' },
    })
  ).filter(
    (p): p is { id: string; inceptionDate: Date } =>
      p.inceptionDate !== null &&
      Date.now() - p.inceptionDate.getTime() > 5 * 86_400_000,
  );
  if (policies.length === 0) {
    tally.errors.push(
      '[officeCClaims] office C holds no policy in force for more than five days, so no claim can ' +
        'be raised in it and its claims screens stay empty.',
    );
    return made;
  }

  for (const [i, state] of CLAIM_STATES_TO_LEAVE.entries()) {
    const already = await rawPrisma.claim.count({
      where: { organizationId: ORG_C_ID, status: state },
    });
    if (already > 0) continue;

    const policy = policies[i % policies.length];
    const done = await attempt(tally, 'officeCClaim', async () => {
      const act = (path: string, body: object) =>
        postAs<{ id: string }>(app, manager.token, path, body);
      const claim = await act('/claims', {
        policyId: policy.id,
        lossDate: isoDateDaysAgo(4),
        causeOfLoss: 'ضرر مياه بسبب انفجار ماسورة.',
        lossLocation: 'عمّان',
        estimatedLoss: money(1800 + i * 450),
      });
      if (state === 'REPORTED') return true;
      await act(`/claims/${claim.id}/sent`, {
        sentOn: isoDateDaysAgo(3),
        insurerClaimReference: `INS-REF-C-${i + 1}`,
      });
      if (state === 'SENT_TO_COMPANY') return true;
      await act(`/claims/${claim.id}/papers-complete`, {
        completeOn: isoDateDaysAgo(2),
      });
      await act(`/claims/${claim.id}/company-decisions`, {
        decision: 'APPROVED',
        decidedOn: isoDateDaysAgo(1),
        approvedAmount: money(1500),
        // Module 8: the one still open is paid through the office, the closed one straight to him.
        moneyThroughOffice: state === 'COMPANY_DECIDED',
      });
      if (state === 'COMPANY_DECIDED') return true;
      await act(`/claims/${claim.id}/customer-notices`, {
        toldAt: new Date().toISOString(),
        channel: 'PHONE',
        whatWasTold:
          'أُبلغ بموافقة الشركة على المطالبة وبالمبلغ الموافَق عليه.',
      });
      await act(`/claims/${claim.id}/closure`, {});
      return true;
    });
    if (done) made[state] = 1;
  }
  return made;
}

/** Every demo office's actor addresses, for the MFA release and its post-condition.
 *  ⚠️ Office C's two accounts are reached by the same `actorEmail` pattern, which is why her
 *  names fit `demo:release` with no second matcher. */
export function officeCActorEmails(): string[] {
  return ACTOR_ROLE_DEFS.filter((def) =>
    (OFFICE_C_ACTOR_KEYS as readonly string[]).includes(def.key),
  ).map((def) => actorEmail(ORG_C_SLUG, def.key));
}
