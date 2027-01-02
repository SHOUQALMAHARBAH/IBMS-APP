import { OPEN_FILE } from './demo-open-file';
import { it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import { createTestApp } from '../test/utils/test-app';
import { PRIVACY_NOTICE_TOUCHPOINTS } from '../src/modules/pdpl/privacy-notice.config';
import { SAMPLE_CONSENT_TEXT, sampleNoticeFor } from './seed-demo-sample-texts';
import {
  remitReconciledInvoices,
  reportAgeingReach,
  seedConsents,
  seedDataSharingApprovals,
  seedDsrs,
  seedOperationalPiRisk,
  seedReconciliationExceptions,
  seedRenewalCases,
  seedServiceRequests,
} from './seed-demo-part-c';
import {
  seedBcpDrPlans,
  seedInformationAssets,
  seedKnowledgeBase,
  seedRecertificationCycle,
} from './seed-demo-part-d';
import {
  reportCalendarReach,
  seedOfficeHolidays,
  seedWorkingWeek,
} from './seed-demo-part-e';
import {
  resumeStrandedOpportunities,
  ensureOneClaim,
  seedCustomerFeedback,
  seedDisposalBatches,
  seedLegalHolds,
  seedSalesTargets,
} from './seed-demo-part-f';
import {
  COMBINED_MODE_REASON,
  ORG_C_ID,
  ORG_C_LEGAL_NAME_AR,
  ORG_C_SLUG,
  declareCombinedMode,
  ensureOfficeC,
  ensureOfficeCActors,
  leaveClaimsInEveryStateForOfficeC,
  leaveWalkableStatesForOfficeC,
} from './seed-demo-office-c';
import { ensureSystemAccount } from './system-account';
import { seedOfficeD } from './seed-demo-office-d';
import { ORG_D_SLUG } from './demo-office-d-identity';
import { haltedChainSchedule } from './demo-chain-plan';
import { leaveTwoLateClaims } from './seed-demo-claims';
import { spreadTrendDates } from './seed-demo-trend-dates';
import {
  ORG_A_ID,
  ORG_B_ID,
  ACTOR_ROLE_DEFS,
  DEMO_ORGS,
  NUM,
  assertEveryStepWorked,
  attempt,
  bump,
  driveIssuedPolicies,
  ensureActors,
  ensureDefaultDurations,
  ensureRetentionDefaults,
  ensureInsurersForOrg,
  ensureOfficeAdministrator,
  ensureQuoteResponsePeriod,
  seedOrganization,
  setCombinedDutyReason,
  findLockedDemoActors,
  isHalted,
  isoDateDaysAgo,
  newTally,
  personName,
  postAs,
  randomInt,
  releaseActorsForHumanLogin,
  runFullPipeline,
  type Actors,
  type PipelineResult,
  type Tally,
} from './seed-demo-core';
import { completeDemoCustomerFiles } from './seed-demo-customer-files';
import { seedDemoMandates } from './seed-demo-mandates';
import { seedDemoOpeningBalances } from './seed-demo-opening-balances';
import {
  handOverOneServiceRequest,
  seedDemoModule12,
} from './seed-demo-module-12';
import { seedDemoModule11Dpia } from './seed-demo-module-11-dpia';
import { seedDemoModule11Life } from './seed-demo-module-11-life';
import { seedDemoModule11Rights } from './seed-demo-module-11-rights';
import { seedDemoModule16 } from './seed-demo-module-16';
import { seedDemoModule17 } from './seed-demo-module-17';
import { seedDemoModule19Issuing } from './seed-demo-module-19-issuing';
import { seedDemoModule18 } from './seed-demo-module-18';
import { seedDemoLegalPeriods } from './seed-demo-legal-periods';
import { seedDemoModule8 } from './seed-demo-module-8';
import { seedDemoModule9 } from './seed-demo-module-9';
import { seedDemoModule13b } from './seed-demo-module-13b';
import { seedDemoClosing1 } from './seed-demo-closing-1';
import { seedDemoApprovalChain, seedDemoClosing2 } from './seed-demo-closing-2';
import { seedDemoClosing2Entities } from './seed-demo-closing-2-entities';
import { seedDemoBroughtInPolicies } from './seed-demo-closing-2-policies';
import {
  seedDemoClosing2b,
  seedDemoClosing2Provider,
} from './seed-demo-closing-2-b';
import { seedDemoLifeAnnuity } from './seed-demo-module-14';

/**
 * THE DEMO TOP-UP — message 69. Additive, run once, on a database `seed:demo` has already seeded.
 *
 * ## 🔴 WHY IT EXISTS: THE OWNER'S SEED RUN BUILT NO POLICIES AT ALL
 *
 * She reset and reseeded on 2026-12-06. Measured on her database afterwards:
 *
 *   Customer 512 · Lead 40 · KYC approved 358 · Vendor 12 · Complaint 12 · Insurer 19   ✅
 *   InsuranceProgram 0 · Opportunity 0 · RFQ 0 · Quotation 0 · Policy 0 · Claim 0 · Invoice 0
 *
 * All 48 needs assessments sat at `REVIEWED`, and the run's own report named the cause 48 times:
 * `SECOND_PERSON_REQUIRED`. Decision 193 ruling 1 — the eighteenth maker/checker pair, merged in
 * #97 — forbids one manager recording a review and then approving it, and the seeder handed both
 * halves to `actors.manager`. Every chain died at that one call. See `ActorKey`'s
 * `managerApprover` member in `seed-demo-core.ts` for the fix and why it is a second PERSON rather
 * than a grant or a declared merger of duties.
 *
 * ## WHAT THIS SCRIPT DOES, AND WHAT IT REFUSES TO DO
 *
 * PART A carries those 48 chains forward from exactly where they stopped — approve as the second
 * manager, then programme, opportunity, RFQ, quotations, policy, check, delivery, invoice,
 * receipt, claim, settlement, commission — honouring the same 15-full / 9-halted split per office
 * the seeder itself uses, so the five deliberate halt stages still exist.
 *
 * PART B seeds the rows `docs/message-68-seed-measured.md` listed as not seeded: payment channels,
 * audit findings, insurer performance scores, and the office manager's name.
 *
 * ⛔ IT DOES NOT TOUCH THE `sample.` ACCOUNTS' NAMES. Those are built, and the BASE SEED applies
 * them — `npm run db:seed`. The note further down says why this script tried to and must not.
 *
 * ⛔ IT SEEDS NO CONSENT TEXT AND NO PRIVACY NOTICE — decision 194 ruling 4. Those are legal texts
 * each office writes (189/3), «لا يوجد نصّ منشور» is the day-one state ON PURPOSE, and the owner
 * publishes one by hand in her walk. ⛔ No grant of `consent-text.publish`.
 *
 * ⛔ IT DROPS, RESETS AND EMPTIES NOTHING. Every write is an insert or a field update; there is no
 * `delete` and no `deleteMany` in this file. The owner had just reseeded, and the one thing a
 * top-up must not do is cost her that.
 *
 * ## 🔴 IT IS SAFE TO RE-RUN NOW, AND THE REFUSAL THAT USED TO STOP IT IS GONE
 *
 * Owner decision 197 ruling 5 (message 71 item 12): «ما كان موجودًا يُترَك، وما كان ناقصًا
 * يُضاف». The old guard refused a second run keyed on `PaymentChannel`, with
 * `DEMO_TOPUP_AGAIN=yes` as the override — and **that made every step added after the owner's
 * 7 December run unreachable to her**. She had already run it, so the guard was the thing standing
 * between her database and the rest of the seed data; the override would have duplicated part B.
 *
 * ⟶ Every step in part B and part C READS BEFORE IT WRITES and adds only the difference, which is
 * the shape `seedSampleTexts` already used. ⛔ There is still no `delete` and no `deleteMany` in
 * this file, and nothing drops, resets or empties anything.
 *
 * ⚠️ AND THE OLD PARAGRAPH'S OBJECTION WAS REAL AND IS ANSWERED RATHER THAN IGNORED. It said:
 * «everything this script creates goes through the real API as a real employee, so there is no key
 * to make idempotent — two payment channels with the same label on one customer is a legitimate
 * state the product allows». True — and the key is not the ROW, it is the SHARE: the question is
 * not «does this exact channel exist» but «does this office already have its demo channels», which
 * a count answers. Each step below counts what it owns and tops up to its own target.
 *
 * ⛔ `DEMO_TOPUP_AGAIN` IS GONE WITH THE GUARD. An override for a refusal that no longer exists is
 * a flag whose only effect would be to re-duplicate what the counts now prevent.
 *
 * Run: `npm run seed:demo:topup -w api`, with the same `DEMO_PASSWORD` the seed used.
 */

/** Jordanian banks — real institutions, so no Arabic name is invented for one. */
const DEMO_BANKS = [
  'البنك العربي',
  'بنك الإسكان للتجارة والتمويل',
  'البنك الأهلي الأردني',
  'بنك القاهرة عمّان',
  'بنك الاتحاد',
] as const;

/**
 * The internal-audit observations — message 69, engineer-written DEMO CONTENT.
 *
 * ⚠️ These are test data, not system text: the same class as this script's existing
 * `priorClaimsHistorySummary` («لا مطالبات سابقة في السنوات الثلاث الماضية.»), its insurer
 * deactivation reason and its `siteLabel` — all engineer-written Arabic demo content that has
 * shipped in the seeder for messages. Decision 194 ruling 2 states the principle for the
 * `sample.` names in as many words: «بيانات تجربة لا نصّ قانوني».
 *
 * ⛔ NOT a refusal and NOT an error, so decision 180's amendment is not what licenses them — and
 * they are registered in `docs/arabic-written-by-engineer.md` §١١ all the same, because the
 * register is the mechanism that keeps the words hers to change.
 *
 * Each names something an internal auditor in a brokerage would actually write, so the register
 * screen and the findings list read as a real audit rather than as filler.
 */
const AUDIT_FINDINGS = [
  {
    finding:
      'تأخّر إغلاق ثلاث مطالبات عن المدّة المعتمدة في اتفاقية مستوى الخدمة، دون سبب مسجّل على الملفّ.',
    remediationAction:
      'تذكير أسبوعي لموظّف المطالبات، ومراجعة شهريّة من مدير القسم للملفّات المتجاوزة.',
    close: true,
  },
  {
    finding:
      'ملفّان من ملفّات اعرف عميلك جرى تحديثهما بعد انتهاء مدّة المراجعة الدوريّة المقرّرة.',
    remediationAction:
      'جدولة المراجعة الدوريّة قبل شهر من استحقاقها، وإدراجها في تقرير الالتزام الشهري.',
    close: false,
  },
  {
    finding:
      'لم يُرفَق إثبات إرسال طلب عرض السعر إلى إحدى الشركات المدرجة في القائمة المختصرة.',
    remediationAction: null,
    close: false,
  },
  {
    finding:
      'صلاحيّة واحدة يحملها شخصان في القسم نفسه، وهو ما يضعف الفصل بين المهام في عمليّة الاعتماد.',
    remediationAction:
      'مراجعة مصفوفة الصلاحيّات مع مدير النظام، وسحب الصلاحيّة من أحدهما.',
    close: false,
  },
] as const;

/** The office's own collection account, and the mailbox money goes out on. */
const CHANNEL_LABELS = {
  customerCollection: 'حساب التحصيل من العملاء',
  customerCheque: 'شيكات مستلمة من العملاء',
  insurerRemittance: 'حساب تحويل الأقساط إلى الشركة',
} as const;

// ---------------------------------------------------------------------------
// Part A — carry the halted chains forward
// ---------------------------------------------------------------------------

interface CarriedForward {
  orgSlug: string;
  resumed: number;
  policies: PipelineResult[];
  halted: number;
}

/**
 * Resume every chain the seeder left at `REVIEWED`, in the order it created them.
 *
 * 🔴 THE ORDER IS THE WHOLE DESIGN, and it is recovered rather than guessed. `seedOrganization`
 * takes `standaloneCustomers.slice(0, NUM.fullPipelinePerOrg)` for the full chains and the NEXT
 * `schedule.length` for the ones that stop on purpose — so the assessments were created in that
 * same order, and `orderBy: createdAt` hands them back in it. ⟶ The first 15 run to a delivered
 * policy and the next 9 stop at their intended stage, which is the split the seeder would have
 * produced if decision 193/1 had not refused it.
 *
 * ⛔ It does NOT re-derive the split from scratch or run all 48 to completion: the five halt
 * stages are a deliberate demonstration (message 46 §2.1) and finishing them would delete it.
 */
async function carryForwardOneOffice(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  tally: Tally,
): Promise<CarriedForward & { actors: Actors }> {
  const actors = await ensureActors(app, orgId, orgSlug, tally);
  const insurers = await ensureInsurersForOrg(orgId, tally);

  const waiting = await rawPrisma.needsAssessment.findMany({
    where: { organizationId: orgId, status: 'REVIEWED' },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      riskProfile: {
        select: { customer: { select: { id: true, legalName: true } } },
      },
    },
  });
  console.log(
    `- ${orgSlug}: ${waiting.length} assessment(s) waiting at REVIEWED (decision 193/1 stopped them here)`,
  );

  const schedule = haltedChainSchedule();
  const policies: PipelineResult[] = [];
  let halted = 0;
  let resumed = 0;

  for (let i = 0; i < waiting.length; i += 1) {
    const customer = waiting[i].riskProfile?.customer;
    if (!customer) {
      // Counted and named rather than skipped: an assessment whose risk profile has no customer
      // is a data fault worth seeing, not a row to step over quietly.
      bump(tally, 'failed', 'resumeNoCustomer');
      tally.errors.push(
        `[resumeNoCustomer] needs assessment ${waiting[i].id} has no customer through its risk profile`,
      );
      continue;
    }
    const isFullChain = i < NUM.fullPipelinePerOrg;
    const stage = isFullChain
      ? undefined
      : schedule[i - NUM.fullPipelinePerOrg];
    if (!isFullChain && !stage) {
      // More assessments than the plan accounts for. Named, because silently running them to a
      // policy would change the demo's shape without saying so.
      // It is a choice of this script and not a step that failed, so it does not fail the run.
      bump(tally, 'expected', 'resumeBeyondPlan');
      console.log(
        `  ${orgSlug} has assessment ${i + 1} of ${waiting.length}, past ` +
          `${NUM.fullPipelinePerOrg} full chains + ${schedule.length} halted ones — not resumed`,
      );
      continue;
    }

    const result = await runFullPipeline(
      app,
      actors,
      orgSlug,
      insurers,
      customer.id,
      tally,
      stage,
      customer.legalName,
      {
        resumeFrom: { needsAssessmentId: waiting[i].id },
        // The same every-third share `seedOrganization` uses, and only among the chains that
        // reach a policy at all — a halted chain has no expiry date to put inside the window.
        expiringSoon: isFullChain && i % 3 === 0,
      },
    );
    resumed += 1;
    if (result && !isHalted(result)) {
      policies.push(result);
      console.log(`  ...${i + 1}/${waiting.length} -> ${result.policyNumber}`);
    } else if (result && isHalted(result)) {
      halted += 1;
      console.log(`  ...${i + 1}/${waiting.length} halted at ${result.halted}`);
    } else {
      console.log(
        `  ...${i + 1}/${waiting.length} stopped early (see the error tally)`,
      );
    }
  }

  return { orgSlug, resumed, policies, halted, actors };
}

// ---------------------------------------------------------------------------
// Part B — the rows message 68 §4 measured as not seeded
// ---------------------------------------------------------------------------

/**
 * Approved payment channels — the customer accounts money comes IN on and the insurer accounts it
 * goes OUT on. `Receipt.paymentChannelId` and `Remittance.paymentChannelId` both point here
 * (Process 38), and both read «—» on a seeded database because nothing created one.
 *
 * ⛔ `accountLast4` ONLY, never a full account number: the DTO refuses one in `label` and
 * `bankName` by validator, and `sensitive-data-handling.md` is why the column is four digits wide.
 */
async function seedPaymentChannels(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  if (!actors.finance) {
    tally.errors.push(
      "[paymentChannels] no finance actor — `payment-channel.create` is FINANCE's alone (measured), so nothing was created",
    );
    return 0;
  }
  let created = 0;

  /*
   * ⚠️ TOPS UP TO ITS OWN TARGET RATHER THAN WRITING BLIND — owner decision 197 ruling 5. The
   * KEY is the SHARE and not the row: «does this office already have its demo channels» is a
   * question a count answers, where «does this exact channel exist» is not (two channels with one
   * label on one customer is a legitimate state the product allows, which is what the old global
   * refusal was right about and drew the wrong conclusion from).
   */
  const haveChannels = await rawPrisma.paymentChannel.count({
    where: { organizationId: orgId },
  });
  if (haveChannels >= 6) return 0;

  // Customers that actually have receipts to attribute — the channel is worth seeing on a file
  // where money moved. Ordered, so a re-read of this script's output is reproducible.
  const customers = await rawPrisma.customer.findMany({
    where: { organizationId: orgId, ...OPEN_FILE },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: 6,
  });
  for (let i = 0; i < customers.length; i += 1) {
    const bank = DEMO_BANKS[i % DEMO_BANKS.length];
    const cheque = i % 3 === 2;
    const ok = await attempt(tally, 'paymentChannelCustomer', () =>
      postAs(app, actors.finance.token, '/payment-channels', {
        ownerType: 'customer',
        customerId: customers[i].id,
        channelType: cheque ? 'cheque' : 'bank_transfer',
        label: cheque
          ? CHANNEL_LABELS.customerCheque
          : CHANNEL_LABELS.customerCollection,
        ...(cheque ? {} : { bankName: bank }),
        ...(cheque
          ? {}
          : { accountLast4: String(randomInt(1000, 9999)).slice(0, 4) }),
        currency: 'JOD',
      }),
    );
    if (ok) created += 1;
  }

  const insurers = await rawPrisma.insurer.findMany({
    where: { organizationId: orgId, isActive: true },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: 4,
  });
  for (let i = 0; i < insurers.length; i += 1) {
    const ok = await attempt(tally, 'paymentChannelInsurer', () =>
      postAs(app, actors.finance.token, '/payment-channels', {
        ownerType: 'insurer',
        insurerId: insurers[i].id,
        channelType: 'bank_transfer',
        label: CHANNEL_LABELS.insurerRemittance,
        bankName: DEMO_BANKS[(i + 2) % DEMO_BANKS.length],
        accountLast4: String(randomInt(1000, 9999)).slice(0, 4),
        currency: 'JOD',
      }),
    );
    if (ok) created += 1;
  }
  return created;
}

/**
 * Internal-audit findings (Process 57) — `/internal-audit-findings`, as the COMPLIANCE actor.
 *
 * ⛔ No grant: measured, `internal-audit.record` is COMPLIANCE's alone and `internal-audit.close`
 * is COMPLIANCE + MANAGER, both of which this script already has actors for.
 *
 * ⚠️ One finding is CLOSED and the rest stay open, for the reason the seeder leaves a third of its
 * invoices uncollected: a register where everything is closed shows neither the open list nor the
 * closure path.
 */
async function seedAuditFindings(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  if (!actors.compliance) {
    tally.errors.push(
      "[auditFindings] no compliance actor — `internal-audit.record` is COMPLIANCE's alone, so nothing was recorded",
    );
    return 0;
  }
  /* ⚠️ Tops up to its own target — see `seedPaymentChannels` for the argument (197/5). */
  const have = await rawPrisma.internalAuditFinding.count({
    where: { organizationId: orgId },
  });
  if (have >= AUDIT_FINDINGS.length) return 0;
  let created = 0;
  for (const row of AUDIT_FINDINGS) {
    const finding = await attempt(
      tally,
      'internalAuditFinding',
      (): Promise<{ id: string }> =>
        postAs<{ id: string }>(
          app,
          actors.compliance.token,
          '/internal-audit-findings',
          {
            // Western digits — decision 146 ruling 1-أ, and `check:eastern-digits` enforces it.
            auditPeriodLabel: '2026-H2',
            finding: row.finding,
            ...(row.remediationAction
              ? { remediationAction: row.remediationAction }
              : {}),
            loggedAt: isoDateDaysAgo(randomInt(10, 90)),
          },
        ),
    );
    if (!finding) continue;
    created += 1;
    if (row.close) {
      await attempt(tally, 'internalAuditFindingClosed', () =>
        postAs(
          app,
          actors.compliance.token,
          `/internal-audit-findings/${finding.id}/close`,
          {},
        ),
      );
    }
  }
  return created;
}

/**
 * Insurer performance scores (Process 60) — through `POST /insurer-performance/compute`, the route
 * the screen's own control calls, as the MANAGER who holds `insurer-performance.view` (measured:
 * MANAGER and EXEC).
 *
 * ⛔ The figures are COMPUTED from this office's own quotations and claims, never written in: a
 * seeded score is a number nobody can trace, and the screen exists to show a derivation. ⟶ Which
 * is also why this runs AFTER part A: a compute over an office with no quotations and no claims
 * scores nothing.
 */
async function seedInsurerScores(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  if (!actors.manager) {
    tally.errors.push(
      '[insurerScores] no manager actor — `insurer-performance.view` is MANAGER/EXEC, so nothing was computed',
    );
    return 0;
  }
  const insurers = await rawPrisma.insurer.findMany({
    where: { organizationId: orgId },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  let computed = 0;
  for (const insurer of insurers) {
    /*
     * 🔴 NO PERIOD FIELDS AT ALL, AND THE PREVIOUS VERSION 422'd ON EVERY INSURER.
     *
     * It sent `periodLabel: '2026-H2'` and nothing else. `ComputeInsurerPerformanceDto`'s own
     * docblock says what that does: *«Supply all three to recompute an explicit window … the
     * controller 422s a PARTIAL override (some but not all three fields), since a custom range
     * with no label to store it under (or a label with no range) is incoherent.»* ⟶ So one of
     * three was a partial override, every call was refused, and **no insurer score was ever
     * computed by this top-up** — which is the empty «شركة التأمين» performance screen the
     * owner's walk reports.
     *
     * ⛔ AND THE FIX IS NOT TO ADD THE OTHER TWO. Omitting all three takes the documented default,
     * «score the UTC calendar month that just ended», which is exactly what
     * `InsurerPerformanceScheduler` itself does — so the label this writes is the same shape the
     * real monthly job writes, and the screen shows ONE period format rather than two.
     *
     * ⚠️ A second reason, from her own walk: `2026-H2` is the shape she names as unreadable —
     * *«فترة التدقيق ما بتطلع تاريخ بكون هيك شكلها 2026-H2 و مش مفهوم»*. `InsurerPerformanceScore`
     * stores ONLY `periodLabel` (no start/end columns, measured), so that string IS what a reader
     * sees. ⟶ Inventing a half-year label here would have shipped the defect she named into a
     * second screen.
     */
    const ok = await attempt(tally, 'insurerPerformanceScore', () =>
      postAs(app, actors.manager.token, '/insurer-performance/compute', {
        insurerId: insurer.id,
      }),
    );
    if (ok) computed += 1;
  }
  return computed;
}

/**
 * The office's general manager — `Organization.generalManagerName`.
 *
 * 🔴 WRITTEN WITH PRISMA, AND THE REASON IS NAMED RATHER THAN ASSUMED. Measured: the field is
 * required in `RegisterBrokerageOfficeDto`, so the PROVIDER supplies it when it registers an
 * office — and the provider module has no update route at all (`register`, `administrator`,
 * `deactivate`, `reactivate`, and nothing else). The demo offices were created by the base seed
 * rather than through that route, so there is no HTTP path to this field for a row that already
 * exists. That is this script's own documented rule: HTTP where an endpoint exists, Prisma where
 * none does, with the reason stated — as it already does for `Opportunity.isRenewal` and for the
 * first account in an Organization.
 *
 * 🔴 AND IT IS NOT A COSMETIC FIELD. `dpo-designation.config.ts` compares this name against
 * `dataProtectionOfficerName` through `canonicalNameKey`, and a MATCH means the office manager
 * also holds data protection — an arrangement that is permitted but must be acknowledged with a
 * written reason (decision 167/2). ⟶ So a name is only written where the DPO field is empty or
 * different, and a collision REFUSES rather than silently putting the office into a declared-duty
 * state nobody declared. An empty key is not a match, which is why the measured `dpo=null` on
 * both offices makes this safe today.
 *
 * The name comes from `personName()`, which draws the four parts from the seeder's own Jordanian
 * name pools — so no Arabic name is invented here.
 */
/**
 * The two «تجريبي» texts — owner decision 195 ruling 3, unblocked by decision 196.
 *
 * ## 🔴 WHY THIS COULD NOT BE WRITTEN BEFORE DECISION 196
 *
 * `CONSENT_TEXT_NOT_PUBLISHED` makes consent capture impossible until an office publishes a text,
 * and `consent-text.publish` was held by **ZERO of the twelve seeded roles** — made true on
 * purpose in message 67 §56 so decision 173's rows 28/29 would be the day-one state. ⟶ So the
 * demo could not publish one at all, and the consent card was empty on every walk. Decision 196
 * grants the code to `OFFICE_ADMINISTRATOR` **in the demo offices' seed only**, on the
 * `customer.owner.transfer` precedent, and ⛔ decision 131 is untouched: the seeded roles live in
 * `DEFAULT_ORGANIZATION_ID` alone, so a real new office still starts with the administrator and
 * nothing else.
 *
 * ## ⚠️ TWO ACTORS, BECAUSE THEY ARE TWO DIFFERENT PERMISSIONS
 *
 * The consent text goes through `actors.officeAdmin` — the role decision 196 names. The privacy
 * notices go through `actors.compliance`, because `privacy-notice.publish` is COMPLIANCE_OFFICER's
 * and the DPO's **already** (measured against the regenerated fixture). ⛔ No second grant was
 * needed or taken for the notices.
 *
 * ## ⛔ AND IT IS IDEMPOTENT BY READ, NOT BY A FLAG
 *
 * A consent text is APPEND-ONLY by design — every publish is a new immutable version (189) — so a
 * second run would stack a second identical version rather than fail. It reads what is there
 * first and skips, which is the only shape that is safe on a database somebody has already topped
 * up. The run-once guard above is about the whole script; this is about this row class.
 */
async function seedSampleTexts(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<{ consentVersions: number; notices: number }> {
  /*
   * The count ON FILE, read after the act rather than a flag for «this run published one».
   * The summary line below reports a state, so a boolean there said «not published» about an
   * office that had one -- its own two lines disagreeing in one run's output.
   */
  let consentVersions = 0;
  if (!actors.officeAdmin) {
    tally.errors.push(
      '[sampleTexts] no officeAdmin actor — `consent-text.publish` is that role alone (decision 196), so no consent text was published',
    );
  } else {
    const existing = await rawPrisma.consentTextVersion.count({
      where: { organizationId: orgId },
    });
    if (existing > 0) {
      console.log(
        `- consent text: ${existing} version(s) already published in this office — left alone`,
      );
    } else {
      await attempt(tally, 'sampleConsentText', () =>
        postAs(
          app,
          actors.officeAdmin.token,
          '/consent-text',
          SAMPLE_CONSENT_TEXT,
        ),
      );
    }
    consentVersions = await rawPrisma.consentTextVersion.count({
      where: { organizationId: orgId },
    });
  }

  let notices = 0;
  if (!actors.compliance) {
    tally.errors.push(
      '[sampleTexts] no compliance actor — `privacy-notice.publish` is COMPLIANCE/DPO (measured), so no notice was published',
    );
    return { consentVersions, notices };
  }
  for (const touchpoint of PRIVACY_NOTICE_TOUCHPOINTS) {
    const already = await rawPrisma.privacyNotice.count({
      where: { organizationId: orgId, touchpoint },
    });
    if (already > 0) continue;
    const ok = await attempt(tally, 'samplePrivacyNotice', () =>
      postAs(app, actors.compliance.token, '/privacy-notices', {
        touchpoint,
        ...sampleNoticeFor(touchpoint),
      }),
    );
    if (ok) notices += 1;
  }
  return { consentVersions, notices };
}

async function seedGeneralManagerName(
  orgId: string,
  orgSlug: string,
  tally: Tally,
): Promise<string | null> {
  const org = await rawPrisma.organization.findUnique({
    where: { id: orgId },
    select: { generalManagerName: true, dataProtectionOfficerName: true },
  });
  if (!org) return null;
  if (org.generalManagerName) {
    console.log(`- ${orgSlug}: general manager already recorded — left alone`);
    return org.generalManagerName;
  }
  // Drawn again when it is the recorded data-protection officer's own name: one person in both
  // posts is the combined state of decision 167/2, which needs a written reason nobody gave.
  let name: string;
  do {
    const parts = personName();
    name = `${parts.given} ${parts.father} ${parts.family}`;
  } while (name === org.dataProtectionOfficerName?.trim());
  await rawPrisma.organization.update({
    where: { id: orgId },
    data: { generalManagerName: name },
  });
  bump(tally, 'created', 'generalManagerName');
  return name;
}

/*
 * 🔴 THE `sample.` ACCOUNTS' ARABIC NAMES ARE NOT APPLIED HERE, AND THAT IS A CORRECTION.
 *
 * The names themselves are built: they live in `packages/db/prisma/seed-data/sample-users.ts`,
 * each one its role's ratified Arabic name plus the single engineer-written «(حساب تجربة)», with
 * `sample-users.spec.ts` pinning all eleven against the web dictionary in both directions
 * (decision 194 ruling 2).
 *
 * What this script tried to do was APPLY them to rows an earlier seed had already created with
 * the old English names — by importing `SAMPLE_USERS` from `packages/db`. ⟶ **CI refused it, and
 * it was right twice over:**
 *
 *   `scripts/seed-demo-topup.script.ts:19:30 - error TS6059: File
 *    '.../packages/db/prisma/seed-data/sample-users.ts' is not under 'rootDir' '.../apps/api'`
 *
 * ⚠️ AND `npx tsc -p apps/api/tsconfig.json --noEmit` PASSED IT LOCALLY, every time. `rootDir` is
 * only enforced when the compiler EMITS, so `--noEmit` is structurally blind to this whole class
 * of error — and CI's own «Typecheck» step runs `npm run build`, which emits. A local `--noEmit`
 * is not the same check as the build, and this is the difference.
 *
 * ⛔ And the fix is NOT a copy of the eleven strings into this file, which would be a THIRD home
 * for names that already live in two.
 *
 * ⟶ **The base seed owns this.** `ensureSampleUsers` in `packages/db/prisma/seed.ts` already
 * writes `update: { fullName: sampleUser.fullName }` on EVERY run, by design — so
 * `npm run db:seed` applies the Arabic names to existing rows with nothing new built. That is
 * also the right layer: these are base-seed accounts, not demo data, and a demo top-up reaching
 * across a workspace boundary to rename them was wrong about ownership as well as about
 * `rootDir`.
 */

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

it(
  'tops up the demo data this database is missing, without resetting anything',
  async () => {
    /*
     * TWO OFFICES ARE THE EXPECTED STATE HERE, exactly as in `seed-demo.script.ts` — and this
     * call is the one line that refused the owner's first run of the top-up.
     *
     * Measured 2026-12-07 on her freshly seeded database: this failed in 246ms at
     * `createTestApp`, BEFORE writing anything, with «2 Organizations exist in the database
     * "ibms" … Leftover: Al-Hayat Insurance Office (demo-office-b)». The guard was right and the
     * question was wrong: `seed:demo` creates office A AND office B by design, so a top-up that
     * runs after it meets two offices by construction. ⛔ Al-Hayat is not a leak and must never
     * be deleted to make this pass.
     *
     * It is safe for the SAME reason it is safe in the seeder, not as a favour: the guard exists
     * to catch a caller that will hit `POST /auth/signup`, and nothing on this path does. Every
     * account here comes from `ensureActor` in `seed-demo-core.ts`, which creates through
     * `rawPrisma` precisely BECAUSE signup refuses once a second Organization exists. The
     * guard's premise is absent, so skipping it conceals nothing.
     *
     * ⚠️ AND THE POSITION OF THIS LINE IS LOAD-BEARING, which is why it is not inside the `try`
     * below. A refusal here propagates out of the test body before the run-once guard, before
     * `ensureActors` re-hashes a password or clears an MFA credential, and before any write —
     * which is why the owner's failed run changed nothing at all. Anything moved above it would
     * run on a database the boot is about to refuse.
     */
    const app = await createTestApp({ multipleOrganizationsAreExpected: true });
    const tally = newTally();
    let fatal: Error | null = null;

    try {
      /*
       * 🔴 THE GUARD IS GONE — OWNER DECISION 197 RULING 5 (message 71 item 12).
       *
       * It refused a second run keyed on `PaymentChannel`, and the effect was that **every step
       * added after the owner's 7 December run was unreachable to her**: she had already run it,
       * so the refusal stood between her database and the rest of the seed data, and
       * `DEMO_TOPUP_AGAIN=yes` would have duplicated part B rather than topping it up.
       *
       * ⟶ Every step reads before it writes now. ⛔ Nothing is deleted, reset or emptied — that
       * property is unchanged and is what makes a re-run safe on a live demo.
       *
       * ⚠️ It is REPORTED rather than silent: the line below says what the database already holds,
       * so a reader of the output can tell «nothing to do» from «it did not run».
       */
      const demoOrgIds = DEMO_ORGS.map((o) => o.orgId);
      const existingChannels = await rawPrisma.paymentChannel.count({
        where: { organizationId: { in: demoOrgIds } },
      });
      console.log('');
      console.log(
        existingChannels === 0
          ? 'This database holds no demo payment channels — a first top-up.'
          : `This database already holds ${existingChannels} demo payment channel(s): every step ` +
              'below reads what exists and adds only what is missing.',
      );

      /*
       * 🔴 PART 0 — OWNER DECISION 220: A THIRD DEMO OFFICE, ON THE COMBINED MODE.
       *
       * Her reason is the whole of it: «بدل ما ادخل ع ال 9 حسابات بدخل ع حساب واحد» — a walk
       * today needs nine sign-ins and she wants one. ⛔ Offices A and B are untouched by every
       * line of this part, which is ruling 4: what each role sees, and the separation between two
       * people, are tried only from them.
       *
       * ⚠️ IT IS IN THE TOP-UP RATHER THAN IN `seed:demo`, by ruling 4 of the engineer's message:
       * «it arrives through the existing top-up command, on her present database, with no reset».
       * A database built from nothing still gets it, because the walk runs the seeder and then
       * this.
       *
       * ⛔ AND THE PIPELINE RUNS ONCE. Every other step in this script reads before it writes;
       * `seedOrganization` CREATES customers, so the guard is the office's own customer count —
       * «a second run adds nothing».
       */
      console.log('');
      console.log(
        '=== PART 0 — owner decision 220: the third demo office, on the combined mode ===',
      );
      await ensureOfficeC(tally);
      // Every office and every company, so one an earlier run created without it has it from now on.
      for (const { id } of await rawPrisma.organization.findMany({
        where: { type: { in: ['BROKERAGE_OFFICE', 'INSURANCE_COMPANY'] } },
        select: { id: true },
      })) {
        await ensureSystemAccount(id);
      }
      await ensureOfficeAdministrator(ORG_C_ID);
      await ensureQuoteResponsePeriod(ORG_C_ID);
      await ensureDefaultDurations(ORG_C_ID);
      // Walk 3, row 1 — the retention table, for the three offices; office D writes its own.
      for (const orgId of [ORG_A_ID, ORG_B_ID, ORG_C_ID]) {
        await ensureRetentionDefaults(orgId);
      }
      const officeCActors = await ensureOfficeCActors(app, tally);
      if (!officeCActors.manager || !officeCActors.officeAdmin) {
        throw new Error(
          "Office C needs both of decision 220's accounts and at least one could not be " +
            'provisioned — see the errors above. ⛔ Nothing below is attempted, because a ' +
            'half-built demo office is worse than none: the walk would open screens that are ' +
            'empty for a reason nobody can see.',
        );
      }
      const mode = await declareCombinedMode(
        app,
        officeCActors.officeAdmin.token,
        tally,
      );
      console.log(
        `- ${ORG_C_SLUG}: two accounts ready; combined mode ${mode === 'declared' ? 'declared this run, with its reason' : 'already declared — left alone'}`,
      );

      /*
       * 🔴 ONE PERSON IN EVERY SEAT, AND THAT IS WHAT THE DECLARATION MEANS.
       *
       * Eighteen maker/checker pairs forbid one person doing both halves of an act — unless the
       * office has DECLARED merged duties, which this one just did, with a reason kept in the
       * audit trail. ⟶ So the actors map hands the manager every key, and each such act is
       * permitted AND recorded with its reason, exactly as a reader of `/internal-controls`
       * should see it.
       *
       * ⛔ IT IS NOT A GRANT AND NOT A SECOND ROLE. The manager holds every code a brokerage
       * office may hold because decision 220 ruling 1 asks for one account «فيه كل الشاشات و
       * الصلاحيات», and that set is DERIVED from the catalogue rather than written down.
       */
      const officeCAll = Object.fromEntries(
        ACTOR_ROLE_DEFS.map((def) => [
          def.key,
          def.key === 'officeAdmin'
            ? officeCActors.officeAdmin
            : officeCActors.manager,
        ]),
      ) as Actors;

      const officeCCustomers = await rawPrisma.customer.count({
        where: { organizationId: ORG_C_ID },
      });
      if (officeCCustomers === 0) {
        console.log(
          `- ${ORG_C_SLUG}: no customers yet — running the same stages offices A and B run, small`,
        );
        await seedOrganization(
          app,
          ORG_C_ID,
          ORG_C_SLUG,
          ORG_C_LEGAL_NAME_AR,
          tally,
          {
            actors: officeCAll,
            /*
             * 🔴 WITHOUT THIS THE CHAIN STOPS AT THE NEEDS ASSESSMENT. Declaring the combined
             * mode makes the act PERMISSIBLE; the act must still CARRY its reason, and the first
             * run produced 8 needs assessments and ZERO opportunities for want of it.
             */
            combinedDutyReason: COMBINED_MODE_REASON,
            /*
             * ⚠️ ONE DINAR, so the first chain's recommendation certainly crosses it. The
             * figure is the SMALLEST that makes the flag true rather than a guess at what an
             * office would set — and a demo office's threshold is not a business figure.
             */
            approvalThresholdOnce: '1.000',
            /*
             * ⚠️ «حوالي عشرة عملاء … وبيانات صغيرة ومقروءة» — her own size. ⛔ Not the 250 offices
             * A and B carry: a walk reads these rows, and a list of 250 invented names is a list
             * nobody reads. Every other count follows from it.
             */
            counts: {
              customersPerOrg: 8,
              leadsPerOrg: 4,
              employeesPerOrg: 4,
              fullPipelinePerOrg: 4,
              complaintsPerOrg: 2,
              incidentsPerOrg: 2,
              vendorsPerOrg: 2,
            },
          },
        );
      } else {
        console.log(
          `- ${ORG_C_SLUG}: already holds ${officeCCustomers} customer(s) — the pipeline is not re-run`,
        );
      }

      /*
       * ⚠️ AFTER THE PIPELINE, because both states are things the pipeline does NOT leave — see
       * `leaveWalkableStatesForOfficeC`'s own header for the two counts that measured it.
       */
      const walkable = await leaveWalkableStatesForOfficeC(
        app,
        officeCActors,
        tally,
      );
      console.log(
        `- ${ORG_C_SLUG}: KYC file left waiting ${walkable.kycAwaiting} · complaint moved to ` +
          `RESOLVED ${walkable.complaintResolved} (0 means this office already had one)`,
      );

      const claims = await leaveClaimsInEveryStateForOfficeC(
        app,
        officeCActors,
        tally,
      );
      console.log(
        `- ${ORG_C_SLUG}: claims added — reported ${claims.REPORTED} · sent ${claims.SENT_TO_COMPANY} · ` +
          `decided ${claims.COMPANY_DECIDED} · closed ${claims.CLOSED} (0 means it already had one)`,
      );

      /*
       * MODULE 15, «LEFT FROM MODULE 13» ITEM 8 — the fourth demo office, whose licence is
       * suspended, so the list of contracts served after a licence stops has real rows. It needs
       * the catalogue companies and the insurance lines, both of which exist by now, and nothing
       * of offices A, B or C. A second run adds nothing.
       */
      console.log('');
      console.log(
        '=== PART 0-D — the fourth demo office: a suspended licence and three contracts ===',
      );
      const officeD = await seedOfficeD(app, tally);
      console.log(
        officeD
          ? `- ${ORG_D_SLUG}: one account ready; licence term, three contracts, the suspension and one arrangement are in place`
          : `- ${ORG_D_SLUG}: the account could not be provisioned — see the errors above`,
      );

      console.log('');
      console.log('=== PART A — carrying forward the chains 193/1 stopped ===');
      const carried: (CarriedForward & { actors: Actors })[] = [];
      for (const { orgId, orgSlug } of DEMO_ORGS) {
        const one = await carryForwardOneOffice(app, orgId, orgSlug, tally);
        carried.push(one);
        if (one.policies.length > 0) {
          console.log(
            `- ${orgSlug}: invoices/claims/commission on ${one.policies.length} issued policies...`,
          );
          const counts = await driveIssuedPolicies(
            app,
            one.actors,
            one.policies,
            tally,
          );
          console.log(
            `  commission ${counts.commissionRecorded} · invoices ${counts.invoicesCreated} ` +
              `· receipts ${counts.receiptsRecorded} · claims ${counts.claimsCreated} ` +
              `· settled ${counts.claimsSettled}`,
          );
        }
        /*
         * The follow-up sweep is otherwise NIGHTLY, so without this the SLA screens hold no
         * alert on a database minutes old. ⛔ After the claims, never before: a sweep run first
         * has nothing to scan. Idempotent by its own design.
         *
         * ⚠️ OUTSIDE the block above: a second run carries no policy forward, and the two late
         * claims are wanted then too — an earlier walk may have answered one of them.
         */
        if (one.actors.claims) {
          await leaveTwoLateClaims(app, orgId, one.actors, tally);
          await attempt(tally, 'claimFollowUpSweep', () =>
            postAs(app, one.actors.claims.token, '/claims/follow-up-sweep', {}),
          );
        }
      }

      /*
       * 🔴 EVERY DEMO OFFICE FROM HERE DOWN — AND OFFICE C IS ONE OF THEM.
       *
       * Parts B to F each walked `DEMO_ORGS` by index and took `carried[i].actors`, which is the
       * two offices part A carried forward. Office C has no chain to carry — its pipeline ran in
       * part 0, in this same process — so it joins the list here with its own actors instead.
       *
       * ⛔ THE ALTERNATIVE WAS A SECOND COPY OF PARTS B TO F, which is about four hundred lines
       * of office-level seeding, and the first module that touched one of them would have left
       * office C behind. ⚠️ And that is not hypothetical: `README-SEED-DEMO.md` records
       * `apps/api/scripts/` being a THIRD population a sweep missed, which is how the demo wrote
       * nothing past the comparison for eight days.
       */
      const offices: {
        orgId: string;
        orgSlug: string;
        actors: Actors;
        /* ⚠️ Absent for an office that separates duties, which is A and B. */
        combinedDutyReason?: string;
      }[] = [
        ...DEMO_ORGS.map((org, i) => ({
          orgId: org.orgId,
          orgSlug: org.orgSlug,
          actors: carried[i].actors,
        })),
        {
          orgId: ORG_C_ID,
          orgSlug: ORG_C_SLUG,
          actors: officeCAll,
          combinedDutyReason: COMBINED_MODE_REASON,
        },
      ];

      console.log('');
      console.log(
        '=== PART B — the rows message 68 §4 measured as missing ===',
      );
      for (const { orgId, orgSlug, actors, combinedDutyReason } of offices) {
        /*
         * ⚠️ THE REASON THIS OFFICE'S ONE PERSON GIVES, set per office — the checker acts below
         * (disposal, data-sharing approvals, recertification) need it exactly as the pipeline did.
         * ⛔ `undefined` for an office that separates duties, which overwrites the previous one.
         */
        setCombinedDutyReason(combinedDutyReason);
        const files = await completeDemoCustomerFiles(
          app,
          actors,
          orgId,
          tally,
        );
        console.log(
          `- ${orgSlug}: ${files.completed} customer file(s) completed · ${files.leftIncomplete} left ` +
            `incomplete on purpose · ${files.insured} insured person(s) added`,
        );
        const channels = await seedPaymentChannels(app, actors, orgId, tally);
        const findings = await seedAuditFindings(app, actors, orgId, tally);
        const scores = await seedInsurerScores(app, actors, orgId, tally);
        const manager = await seedGeneralManagerName(orgId, orgSlug, tally);
        const texts = await seedSampleTexts(app, actors, orgId, tally);
        console.log(
          `- ${orgSlug}: ${channels} payment channel(s) · ${findings} audit finding(s) · ` +
            `${scores} insurer score(s) · general manager ${manager ? 'recorded' : 'NOT recorded'} · ` +
            `consent text ${texts.consentVersions} version(s) on file · ` +
            `${texts.notices} privacy notice(s)`,
        );
        // After the sample texts: the changed notice is a second version of one of them.
        console.log(
          `- ${orgSlug}: ${await seedDemoMandates(app, orgId, actors, tally)} customer(s) with a mandate`,
        );
        console.log(
          `- ${orgSlug}: ${await seedDemoOpeningBalances(app, orgId, actors, tally)} opening balance(s)`,
        );
        // Modules 11, 12 and 16 reach a database seeded before them through here. Each leaves an
        // office that already has its rows alone.
        await seedDemoModule12(app, orgId, actors, tally);
        await seedDemoModule16(app, orgId, orgSlug, actors, tally);
        await seedDemoModule11Life(app, orgId, actors, tally);
        await seedDemoModule11Dpia(app, orgId, orgSlug, actors, tally);
        await seedDemoModule11Rights(app, orgId, actors, tally);
      }

      console.log('');
      // MODULE 14 — the provider's four legal periods, before any screen asks what is due or late.
      console.log(
        `- the provider entered ${await seedDemoLegalPeriods(app, tally)} legal period(s)`,
      );
      console.log(
        '=== PART C — the money the accounting screens read, and the rows her walk asked for ===',
      );
      for (const { orgId, orgSlug, actors, combinedDutyReason } of offices) {
        /*
         * ⚠️ THE REASON THIS OFFICE'S ONE PERSON GIVES, set per office — the checker acts below
         * (disposal, data-sharing approvals, recertification) need it exactly as the pipeline did.
         * ⛔ `undefined` for an office that separates duties, which overwrites the previous one.
         */
        setCombinedDutyReason(combinedDutyReason);
        /*
         * 🔴 THE REMITTANCES FIRST, because they are the one accounting figure that was ZERO
         * by construction rather than by arithmetic — message 70 §3 finding 6 measured the
         * `Remittance` table at ZERO rows while `collectInvoice` drove invoices to `RECONCILED`,
         * which is exactly the state the remit route needs.
         */
        const money = await remitReconciledInvoices(app, actors, orgId, tally);
        // ط١٢١ — before the money is asked for: a request keeps the chain that stood when it was asked.
        await seedDemoApprovalChain(app, actors, tally);
        // MODULE 8 — after the remittances above, so its own receipts still wait for theirs.
        const trust = await seedDemoModule8(app, orgId, orgSlug, actors, tally);
        console.log(
          `- ${orgSlug}: the trust account — ${Object.entries(trust)
            .map(([step, n]) => `${step} ${n}`)
            .join(' · ')}`,
        );
        // MODULE 9 — the commission of the premiums collected above, asked for and settled.
        const commission = await seedDemoModule9(
          app,
          orgId,
          orgSlug,
          actors,
          tally,
        );
        console.log(
          `- ${orgSlug}: the commission — ${Object.entries(commission)
            .map(([step, n]) => `${step} ${n}`)
            .join(' · ')}`,
        );
        // MODULE 13 PART 2 — the partners' shares of what was received above. Its own file.
        const shared = await seedDemoModule13b(
          app,
          orgId,
          orgSlug,
          actors,
          tally,
        );
        console.log(
          `- ${orgSlug}: shared commissions — ${Object.entries(shared)
            .map(([step, n]) => `${step} ${n}`)
            .join(' · ')}`,
        );
        // MODULE 14 — one life annuity in the first office, for its free-look days. Its own file.
        if (orgSlug === offices[0].orgSlug) {
          await seedDemoLifeAnnuity(app, orgId, actors, tally);
        }
        const renewals = await seedRenewalCases(app, actors, orgId, tally);
        // MODULE 18 — the renewals in every state, after the sweep above. Its own file.
        const renewalParts = await seedDemoModule18(
          app,
          orgId,
          orgSlug,
          actors,
          tally,
        );
        console.log(
          `- renewals: ${renewalParts.open} open, parts given: ${Object.keys(renewalParts.parts).length}`,
        );
        // MODULE 19, PART 2 — policies the demo companies issued through the portal. Its own file.
        const portal = await seedDemoModule19Issuing(
          app,
          orgId,
          orgSlug,
          actors,
          tally,
        );
        console.log(
          `- policies through the portal, by state: ${JSON.stringify(portal.states)}`,
        );
        // MODULE 17 — after both: transfers and notices on those policies, and the statements. Its own file.
        const customerPapers = await seedDemoModule17(
          app,
          orgId,
          orgSlug,
          actors,
          tally,
        );
        console.log(
          `- ${orgSlug}: what the customer receives — ${JSON.stringify(customerPapers)}`,
        );
        // THE CLOSING STAGE — the office's own questions, and what decision 252 added. Its own file.
        const closing = await seedDemoClosing1(app, orgId, actors, tally);
        console.log(
          `- ${orgSlug}: what decision 252 added — ${JSON.stringify(closing)}`,
        );
        // THE CLOSING STAGE, SECOND MESSAGE — what decision 253 added. Its own file.
        const closing2 = await seedDemoClosing2(app, orgId, actors, tally);
        console.log(
          `- ${orgSlug}: what decision 253 added — ${JSON.stringify(closing2)}`,
        );
        // REQUEST 185 — a government body, a non-profit and another entity. Its own file.
        const entities = await seedDemoClosing2Entities(
          app,
          orgId,
          actors,
          tally,
        );
        console.log(
          `- ${orgSlug}: a customer of each kind of entity — ${JSON.stringify(entities)}`,
        );
        // DECISION 213/2 — the policies an office had before the system. Its own file.
        console.log(
          `- ${orgSlug}: policies brought in — ${JSON.stringify(
            await seedDemoBroughtInPolicies(app, orgId, actors, tally),
          )}`,
        );
        const dsrs = await seedDsrs(app, actors, orgId, tally);
        // After the office's other requests: one begins while its own holiday falls in the month.
        console.log(
          `- ${orgSlug}: the second closing message — ${JSON.stringify(
            await seedDemoClosing2b(app, orgId, actors, tally),
          )}`,
        );
        const shares = await seedDataSharingApprovals(
          app,
          actors,
          orgId,
          tally,
        );
        const piRisk = await seedOperationalPiRisk(app, actors, orgId, tally);
        const recon = await seedReconciliationExceptions(
          app,
          actors,
          orgId,
          tally,
        );
        const requests = await seedServiceRequests(app, actors, orgId, tally);
        await handOverOneServiceRequest(app, orgId, actors, tally);
        const consents = await seedConsents(app, actors, orgId, tally);

        /*
         * PART D — THE FOUR TABLES THAT HELD ZERO ROWS ON HER OWN DATABASE (message 72 item 15).
         * Measured rather than guessed; the counts and the reason each screen was empty are in
         * `seed-demo-part-d.ts`'s own header.
         */
        const assets = await seedInformationAssets(app, actors, orgId, tally);
        const bcp = await seedBcpDrPlans(app, actors, orgId, tally);
        const kb = await seedKnowledgeBase(app, actors, orgId, tally);
        const recert = await seedRecertificationCycle(
          app,
          actors,
          orgId,
          tally,
        );

        console.log(
          `- ${orgSlug}: remitted ${money.remitted} (already ${money.alreadyRemitted}) · ` +
            `renewal cases ${renewals.detected} of which advanced ${renewals.advanced} · ` +
            `DSRs ${dsrs} · data shares ${shares} · risks ${piRisk.risks} · ` +
            `PI policies ${piRisk.piPolicies} · PI events ${piRisk.events} · ` +
            `recon exceptions ${recon} · service requests ${requests} · ` +
            `consents ${consents.created} ` +
            `(withdrawn ${consents.withdrawn})`,
        );
        console.log(
          `  and the four empty screens: information assets ${assets} · ` +
            `BCP/DR plans ${bcp.plans} (tested ${bcp.tested}) · ` +
            `knowledge base ${kb} · recertification cycles ${recert}`,
        );

        /*
         * PART E — THE CALENDAR, IN EVERY STATE A READER CAN MEET (message 73 row 18).
         *
         * Owner decision 200 gave each office a working week, two holiday calendars and an
         * inspection book, and four panes arrive empty: an empty calendar screen is
         * indistinguishable from a broken one. See `seed-demo-part-e.ts`'s own header for what
         * each step does and what it deliberately does NOT write.
         */
        console.log('=== PART E — the calendar (owner decision 200) ===');
        const week = await seedWorkingWeek(app, actors, orgId, tally);
        const holidays = await seedOfficeHolidays(app, actors, orgId, tally);
        const calendar = await reportCalendarReach(orgId);
        console.log(
          `- ${orgSlug}: working-week links ${calendar.weekLinks} ` +
            `(declared this run ${week.declared}) · official holidays ` +
            `${calendar.officialHolidays} (ours, one row per date for every office) · ` +
            `office holidays ${calendar.officeHolidays} ` +
            `(declared this run ${holidays.declared}, already there ${holidays.alreadyThere})`,
        );
        /*
         * ⚠️ THE INSPECTION BOOK IS REPORTED, NOT SEEDED. An entry there is a deadline an office
         * holiday actually MOVED, recorded on the timer at the moment the deadline was produced —
         * so writing one directly would invent a record of an extension that never happened, on
         * the one screen an inspector reads.
         */
        console.log(
          `  inspection book: ${calendar.extendedDeadlines} deadline(s) extended by a declared ` +
            'holiday so far. Entries appear as deadlines are started while one falls in their window.',
        );

        /*
         * PART F — THE THREE TABLES NO SEEDER HAD EVER WRITTEN.
         *
         * Measured on the owner's own database on 2026-12-16: `salesTarget` 0, `legalHold` 0,
         * `disposalBatch` 0, and no step in this directory had ever posted to any of the three.
         * Two of them are the DPO's alone and the demo offices had no DPO account until this part.
         * See `seed-demo-part-f.ts`'s own header for what it writes, what it confirms exactly once,
         * and the three things it refuses to invent.
         */
        console.log('=== PART F — sales targets, legal holds, destruction ===');
        /*
         * 🔴 FIRST, BECAUSE EVERYTHING AFTER IT HANGS OFF A POLICY. Measured 2026-12-16: office B
         * held 20 opportunities at `NEEDS_CONFIRMED` and ZERO RFQs, quotations, policies, invoices
         * and claims, where office A held 18 · 57 · 16 · 10 · 7. ⚠️ Stranded, not halted — the halt
         * plan's chains are counted and reported, and these twenty are in no plan. See
         * `resumeStrandedOpportunities` for why no number of re-runs would have reached them.
         */
        /* ⚠️ Resolved here rather than carried from part A's loop: this is a SECOND pass over the
           offices, so `carryForwardOneOffice`'s locals are long out of scope. `ensureInsurersForOrg`
           reads what the office has and returns it. */
        const insurersForF = await ensureInsurersForOrg(orgId, tally);
        const revived = await resumeStrandedOpportunities(
          app,
          actors,
          orgId,
          orgSlug,
          insurersForF,
          tally,
        );
        console.log(
          `- ${orgSlug}: ${revived.stranded} opportunity(ies) at NEEDS_CONFIRMED, ` +
            `${revived.issued} driven to an issued policy ` +
            '(the halt plan’s own chains are left where they are, on purpose)',
        );
        const targets = await seedSalesTargets(app, actors, orgId, tally);
        const holds = await seedLegalHolds(app, actors, orgId, tally);
        const disposal = await seedDisposalBatches(app, actors, orgId, tally);
        /* MESSAGE 75 — a FIFTH table no seeder had ever written; see part F's own header. */
        const feedback = await seedCustomerFeedback(app, actors, orgId, tally);
        /* ⚠️ AND A FLOOR UNDER `/claims`: the pipeline's 0.4 draw can leave it empty by luck. */
        const claimFloor = await ensureOneClaim(app, actors, orgId, tally);
        console.log(
          `- ${orgSlug}: customer feedback ${feedback} · claims floor ${claimFloor} ` +
            '(0 means this office already had one)',
        );
        console.log(
          `- ${orgSlug}: sales targets ${targets} · legal holds ${holds} · ` +
            `disposal batches nominated ${disposal.nominated} ` +
            `(manager-approved ${disposal.managerApproved} · ` +
            `DPO-approved ${disposal.dpoApproved}; the erasure itself waits its seven days)`,
        );
        console.log(
          disposal.confirmedCategory === null
            ? '  retention periods: none confirmed by this run — a batch names no category. ' +
                'Only `Quotation` is confirmable here; see part F’s header for the other eight.'
            : `  retention period confirmed by this run: ${disposal.confirmedCategory} — ` +
                'the office’s own default, which is the one the template allows. ' +
                '⛔ `AuditLogEntry` needs a cited figure first and is untouched.',
        );

        /*
         * 🔴 AND THE AGEING REACH IS REPORTED RATHER THAN FAKED — message 71 item 10's own
         * instruction: «if the API refuses a past due date, take the honest route the API allows
         * and say which. Never write around a guard.»
         *
         * `invoice.service.ts` refuses a due date in the past («an invoice is due today or
         * later») and offers no correction path, so the OVERDUE ageing buckets cannot be filled
         * through the api at all. ⛔ And `rawPrisma` is not used to backdate one: that is writing
         * around a guard, and the guard is a business rule about raising an invoice.
         *
         * ⟶ So the figure appears in the RUN'S OWN OUTPUT instead of in a comment nobody reads.
         */
        /*
         * 🔴 TWELVE MONTHS OF VARIED DATA — message 77 part 3, row 43, and walk finding M5's
         * «بيانات التجربة مسطّحة». It runs AFTER everything else in this office's block, because
         * it derives each bookkeeping timestamp from a domain date the steps above have set.
         *
         * ⛔ IT TOUCHES NO GUARDED BUSINESS DATE — see `seed-demo-trend-dates.ts`, which quotes
         * the paragraph below and keeps its rule.
         */
        const trend = await spreadTrendDates(orgId);
        console.log(
          `  dates spread for the boards: ${trend.opportunities} opportunity(ies), ` +
            `${trend.invoices} invoice(s), ${trend.claims} claim(s)`,
        );
        console.log(
          `  claims now fall in ${trend.monthsCovered} distinct month(s) — a trend needs more than one`,
        );
        if (trend.monthsCovered < 2) {
          console.log(
            '  NOTE: every claim still falls in ONE month, so a claims trend is one bar. That is',
          );
          console.log(
            '  what walk finding M5 reported, and it means the loss dates this office was seeded',
          );
          console.log('  with do not span a year either. Reported, not faked.');
        }

        const ageing = await reportAgeingReach(orgId);
        console.log(
          `  money on the books: ${ageing.invoices} invoice(s), ${ageing.receipts} receipt(s), ` +
            `${ageing.remittances} remittance(s)`,
        );
        if (ageing.overdue === 0 && ageing.invoices > 0) {
          console.log(
            '  NOTE: 0 invoices are past their due date, so every OVERDUE ageing bucket on',
          );
          console.log(
            '  /client-accounting reads zero. That is correct arithmetic on a book whose invoices',
          );
          console.log(
            '  were all raised recently — and it cannot be seeded through the api: the create',
          );
          console.log(
            '  route refuses a past due date and there is no correction path. Reported, not faked.',
          );
        }
      }

      // What the provider keeps for every office, once, after the offices: no request above begins on it.
      console.log(
        `- the provider: ${JSON.stringify(await seedDemoClosing2Provider(app, tally))}`,
      );

      console.log('');
      console.log('=== WHAT THIS RUN WROTE ===');
      for (const [key, n] of Object.entries(tally.created).sort()) {
        console.log(`  ${key.padEnd(34)} ${n}`);
      }
      if (Object.keys(tally.failed).length > 0) {
        console.log('--- failed ---');
        for (const [key, n] of Object.entries(tally.failed).sort()) {
          console.log(`  ${key.padEnd(34)} ${n}`);
        }
      }
      if (Object.keys(tally.expected).length > 0) {
        console.log('--- expected ---');
        for (const [key, n] of Object.entries(tally.expected).sort()) {
          console.log(`  ${key.padEnd(34)} ${n}`);
        }
      }
      console.log('');
      for (const one of carried) {
        console.log(
          `  ${one.orgSlug}: resumed ${one.resumed} · policies ${one.policies.length} · halted ${one.halted}`,
        );
      }
      if (tally.errors.length > 0) {
        console.log('');
        console.log(`--- ${tally.errors.length} error(s) ---`);
        for (const err of tally.errors.slice(0, 40)) console.log(`  ${err}`);
        if (tally.errors.length > 40) {
          console.log(`  ... and ${tally.errors.length - 40} more`);
        }
      }
    } catch (err) {
      fatal = err instanceof Error ? err : new Error(String(err));
    }

    /*
     * Reached on every path — see `seed-demo.script.ts`'s own note on why this is not a `finally`.
     * The logins are released because part A signs in as every actor, and an actor this script
     * enrolled in MFA is an actor nobody can sign in as afterwards.
     */
    console.log('');
    console.log('Releasing actor logins for human sign-in (MFA reset)...');
    await releaseActorsForHumanLogin();
    const stillLocked = await findLockedDemoActors();
    console.log(
      stillLocked.length === 0
        ? 'All demo accounts released — password-only sign-in, MFA enrolment on first login.'
        : `!!! ${stillLocked.length} demo account(s) STILL LOCKED: ${stillLocked.join(', ')}`,
    );

    await app.close();
    await rawPrisma.$disconnect();

    if (fatal) throw fatal;
    if (stillLocked.length > 0) {
      throw new Error(
        `The top-up finished, but ${stillLocked.length} demo account(s) are behind a six-digit ` +
          `prompt nobody can answer: ${stillLocked.join(', ')}. Their TOTP secret was generated ` +
          'in this process and never shown to anyone. Run `npm run demo:release -w api`.',
      );
    }
    assertEveryStepWorked(tally);
  },
  30 * 60_000,
);
