/*
 * THE DEMO SEEDER'S CORE — every helper, every stage, and `seedOrganization` itself.
 *
 * 🔴 WHY THIS FILE EXISTS, AND IT IS NOT TIDINESS.
 *
 * `seed-demo.script.ts` is a vitest FILE: its body is one `it(...)`, so importing it REGISTERS
 * AND RUNS the full two-office seed. That made the machinery here unreachable from any second
 * script — and message 69 needed exactly that, to carry forward the 48 chains decision 193/1
 * stopped (see `seed-demo-topup.script.ts`).
 *
 * ⛔ The alternative was a second hand-maintained copy of the pipeline, which is this
 * repository's named recorded defect class: message 68 §29ب paid for it twice in one message
 * («This file was the SECOND hand-maintained copy of that sweep and it delegates now»). A
 * 650-line chain carrying art. 15/d, the maker/checker pairs and five deliberate halt stages is
 * the last thing that should exist twice.
 *
 * ⟶ So the split is: the vitest harness stays in `seed-demo.script.ts` and everything it drives
 * lives here. The move was MECHANICAL — no logic changed, no line reordered — and it is in the
 * same directory precisely so that not one relative import path had to be rewritten.
 *
 * ⚠️ AND EVERY DECLARATION IS EXPORTED, deliberately rather than only the 24 the harness reads.
 * This is a library now; a helper that has to be re-exported before a second caller may use it
 * invites that caller to copy it instead, which is the defect above arriving one level down.
 *
 * Module-level side effects are the same two this file always had: `DEMO_PASSWORD` throws if the
 * operator set none, and `prisma` opens a client. Both scripts need both, so neither moved.
 */
import {
  followDemoClaim,
  leaveTwoLateClaims,
  seedDemoClaimSettings,
  sendDemoClaimToCompany,
} from './seed-demo-claims';
import { seedDemoBrokerRelations } from './seed-demo-broker-relations';
import {
  attempt,
  bump,
  type ExpectedRefusal,
  type Tally,
} from './demo-seed-steps';
import { seedDemoModule15 } from './seed-demo-module-15';
import { seedDemoMandates } from './seed-demo-mandates';
import { seedDemoModule12 } from './seed-demo-module-12';
import { seedDemoOpeningBalances } from './seed-demo-opening-balances';
import { moneyDay } from './seed-demo-trend-dates';
import { seedDemoModule11Dpia } from './seed-demo-module-11-dpia';
import { seedDemoModule11Life } from './seed-demo-module-11-life';
import { seedDemoModule11Rights } from './seed-demo-module-11-rights';
import { seedDemoModule16 } from './seed-demo-module-16';
import { SAMPLE_CONSENT_TEXT } from './seed-demo-sample-texts';
import { lineCodeForProgrammeLine } from '../src/modules/insurance-program/insurance-program.config';
import {
  RATIONALE_FACTOR_KEYS,
  type RationaleFactorKey,
} from '../src/modules/recommendation/recommendation.config';
import { reasonCodesFor } from '../src/modules/recommendation/recommendation-reasons';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
// Message 53 §2 item 7 — the PRODUCT's own line-family classifier, imported rather than
// re-implemented: a second copy would disagree the first time a line was renamed, and the
// disagreement would surface as exactly the defect it is here to fix.
import { classifyInsuranceLine } from '../src/modules/claim/claim.config';
// Message 69 — the renewal window the policy dashboard itself uses, so a seed meant to put
// policies inside it cannot disagree with the screen that reports them.
import { DEFAULT_RENEWAL_WINDOW_DAYS } from '../src/modules/management-reporting/policy-dashboard.config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { randomInt as cryptoRandomInt } from 'node:crypto';

/*
 * THE PURE LAYER, WHICH DELIBERATELY LIVES OUTSIDE THIS FILE — see `seed-draw.ts` for why.
 *
 * ⚠️ RE-EXPORTED rather than merely imported, so that every existing caller is untouched:
 * `seed-demo-topup.script.ts` imports `randomInt` and `isoDateDaysAgo` from HERE and still does.
 * Moving them without the re-export would have been a rename of this module's public surface
 * dressed up as a refactor.
 */
import {
  adjusterProgressDates,
  isoDateDaysAgo,
  isoDateDaysFromNow,
  randomInt,
} from './seed-draw';

export { adjusterProgressDates, isoDateDaysAgo, isoDateDaysFromNow, randomInt };
import { authenticator } from 'otplib';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ensurePremiumCollectionBarredKinds,
  ensureRetentionTemplate,
  plantOfficeForms,
  prisma as rawPrisma,
  RoleName,
  type CustomerType,
  type LanguagePreference,
} from '@ibms/db';
import {
  DEMO_OFFICE_NAMES,
  haltedChainSchedule,
  type HaltedStage,
} from './demo-chain-plan';
import {
  completeDemoCustomerFiles,
  demoIdentity,
  isLeftIncomplete,
} from './seed-demo-customer-files';

/**
 * Demo/dummy-data seed script — NOT part of the automated test suite.
 *
 * Run with `npm run seed:demo` from `apps/api/` (or `npm run seed:demo -w api`
 * from the repo root). It targets the DEV database (`../../.env`'s
 * DATABASE_URL / APP_DATABASE_URL), never `.env.test` — running it does not
 * touch anything `npm run test:e2e` uses.
 *
 * What it does, end to end, through the REAL HTTP API (the same path the
 * frontend and the e2e suite use — so every row it creates has passed the
 * same business-rule validation a real user's action would):
 *   - Ensures a second Organization ("Office B") exists alongside the
 *     default one, so every screen can be checked for tenant isolation too.
 *   - For each Organization: one login account per RBAC role actually needed
 *     to drive the pipelines below (Sales, Placement, Policy-Checking,
 *     Claims, Finance, Compliance, Manager, Admin) — created directly via
 *     Prisma (there is no HTTP endpoint to create the FIRST account in an
 *     Organization once a second Organization exists — see
 *     `AuthService.signup`), then logged in through the real
 *     `POST /auth/login`.
 *   - A shared pool of Insurers (global `InsurerMaster` + one `Insurer`
 *     relationship row per Organization — the platform has no HTTP endpoint
 *     to create these either; every e2e fixture creates them the same way).
 *   - Employee HR records via `POST /employees`.
 *   - Leads (some left at each pipeline stage, some fully converted) via
 *     `POST /leads` (+ transitions) and `POST /prospects`.
 *   - Customers via `POST /customers` (individual + corporate).
 *   - For a subset of customers, the FULL sales-to-active-policy pipeline:
 *     Risk Profile -> Needs Assessment (submit/review/approve) -> Insurance
 *     Program (assemble/finalize) -> Opportunity -> RFQ -> Quotation ->
 *     Comparison -> Recommendation (draft/send) -> Client Decision (ACCEPT)
 *     -> Policy (place/issuance/checking/delivery/acknowledge-receipt) ->
 *     Invoice and/or Claim on the resulting ACTIVE policy.
 *   - A handful of standalone Complaints, Incidents and Vendors.
 *
 * Every step that can fail on one item (a single customer, a single policy)
 * is caught and logged rather than aborting the whole run — see `attempt()`
 * below and the tally printed at the end.
 *
 * Scale is configurable via environment variables so this can be smoke-tested
 * small before committing to a full run (see README-SEED-DEMO.md):
 *   DEMO_EMPLOYEES_PER_ORG      (default 10  -> 20 total)
 *   DEMO_CUSTOMERS_PER_ORG      (default 250 -> ~500+ total, see report)
 *   DEMO_LEADS_PER_ORG          (default 20)
 *   DEMO_FULL_PIPELINE_PER_ORG  (default 15  -> up to 30 full policies)
 *   DEMO_COMPLAINTS_PER_ORG     (default 6)
 *   DEMO_INCIDENTS_PER_ORG      (default 5)
 *   DEMO_VENDORS_PER_ORG        (default 6)
 *
 * Safe to re-run: every unique field (emails, national IDs, registration
 * numbers, policy numbers, ...) is randomized per run, so re-running ADDS
 * more demo data rather than colliding with the previous run's rows. Actor
 * accounts (one per role per Organization) are the exception — they are
 * upserted by a fixed email so credentials stay stable across runs.
 */

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

/**
 * Set BEFORE `createTestApp()` boots the real `AppModule`, because
 * `ScheduledJobsGuard.onApplicationBootstrap` reads it at boot.
 *
 * `.env.test` carries this flag; `.env` (which this script runs against) does
 * not, so without it all 19 `@Cron` jobs register and fire on wall-clock time
 * during a run that takes minutes. Two of them matter here: `WATCHLIST_SYNC`
 * would perform a REAL multi-megabyte sanctions download against the dev
 * database mid-seed, and the 4-hourly re-screen batch would start screening
 * the hundreds of customers this script is still in the middle of creating.
 * Neither is a failure exactly, but both make a seed run slow, non-repeatable
 * and network-dependent for no benefit.
 */
process.env.SCHEDULED_JOBS = 'disabled';

export function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const NUM = {
  employeesPerOrg: envInt('DEMO_EMPLOYEES_PER_ORG', 10),
  customersPerOrg: envInt('DEMO_CUSTOMERS_PER_ORG', 250),
  leadsPerOrg: envInt('DEMO_LEADS_PER_ORG', 20),
  fullPipelinePerOrg: envInt('DEMO_FULL_PIPELINE_PER_ORG', 15),
  complaintsPerOrg: envInt('DEMO_COMPLAINTS_PER_ORG', 6),
  incidentsPerOrg: envInt('DEMO_INCIDENTS_PER_ORG', 5),
  vendorsPerOrg: envInt('DEMO_VENDORS_PER_ORG', 6),
  /*
   * MESSAGE 53 §2 ITEM 2 — the share of customers whose KYC is completed.
   *
   * ⚠️ A SHARE RATHER THAN ALL, by the owner's own words («جزء من العملاء»): a list where
   * every row reads «نشِط» has no KYC queue to show, and `/customers/kyc-queue` is in the
   * scenario. Expressed as a fraction here rather than a count so it scales with
   * `customersPerOrg`, and overridable for a quick run.
   */
  kycShare: envInt('DEMO_KYC_PERCENT', 70) / 100,
};

/**
 * The password every demo account gets, from the environment — with NO default.
 *
 * It used to be a literal string right here. That string is deliberately not repeated even in this
 * comment: a password in a source file is a password in every clone, every diff and every search
 * result, and the accounts on existing dev databases are still hashed with it. It had additionally
 * been copied into a requirements document, which is how it stopped being a secret at all.
 * Requiring it from the environment means the only place it exists is the shell that ran the seed.
 *
 * Refusing to run without it is deliberate rather than defaulting to something generated: a
 * generated password nobody recorded strands sixteen accounts, and this script has already
 * stranded sixteen accounts once (see README-SEED-DEMO.md). The operator chooses it, so the
 * operator has it.
 */
export const DEMO_PASSWORD = (() => {
  const fromEnv = process.env.DEMO_PASSWORD?.trim();
  if (!fromEnv) {
    throw new Error(
      [
        'DEMO_PASSWORD is not set. This script no longer carries a password in its source.',
        'Set one for this run and keep it:',
        '  PowerShell:  $env:DEMO_PASSWORD = "<choose a password>"',
        '  bash:        export DEMO_PASSWORD="<choose a password>"',
        'It must satisfy the same policy a real sign-up does: at least 12 characters with upper case, lower case, a digit and a symbol. Every demo login this script prints will use it.',
      ].join('\n'),
    );
  }
  return fromEnv;
})();

/** Matches `packages/db/prisma/seed.ts`'s `DEFAULT_ORGANIZATION_ID` — kept as
 * a literal (not imported) because that module opens its own PrismaClient
 * and runs seeding side effects on import, same reasoning as
 * `test/tenant-prisma.ts`. */
export const ORG_A_ID = '00000000-0000-0000-0000-000000000001';
export const ORG_A_SLUG = 'office-a';

export const ORG_B_ID = '00000000-0000-0000-0000-0000000000b1';
export const ORG_B_SLUG = 'office-b';
export const ORG_B_SUBDOMAIN = 'demo-office-b';

/*
 * 🔴 BOTH OFFICES ARE NAMED BY OWNER DECISION 150 RULING 6 — message 46 §2.3.
 *
 * Office A was `Default Brokerage Office` (the base seed's own placeholder, visible on every
 * screen of a demonstration) and office B was `Rawabi Insurance Brokerage (demo)`, which this
 * script invented. Neither is hers; both are now.
 *
 * ⛔ The strings live in `demo-chain-plan.ts` and are SLICED from `docs/decision-150-ratified-
 * strings.md` §٦, re-sliced byte-for-byte by `demo-chain-plan.spec.ts`. Nothing is retyped here.
 *
 * ⛔ DEMO DATA ONLY, which is her own instruction («لبيانات العرض وحدها»). `packages/db/prisma/
 * seed.ts` is untouched, so a real install still gets its own default office name — renaming an
 * office for a demonstration must never reach a real one.
 */
export const ORG_A_LEGAL_NAME = DEMO_OFFICE_NAMES['office-a'].en;
export const ORG_A_LEGAL_NAME_AR = DEMO_OFFICE_NAMES['office-a'].ar;
export const ORG_B_LEGAL_NAME = DEMO_OFFICE_NAMES['office-b'].en;
export const ORG_B_LEGAL_NAME_AR = DEMO_OFFICE_NAMES['office-b'].ar;

/** Both offices in one place: the MFA release and its post-condition check run
 * after any office-level abort, so they cannot read the loop variable that
 * seeds them. */
export const DEMO_ORGS = [
  { orgId: ORG_A_ID, orgSlug: ORG_A_SLUG },
  { orgId: ORG_B_ID, orgSlug: ORG_B_SLUG },
] as const;

/**
 * 🔴 OWNER DECISION 220 — THE THIRD DEMO OFFICE, AND WHY IT IS A SECOND LIST RATHER THAN A THIRD
 * ENTRY ABOVE.
 *
 * `DEMO_ORGS` means «the offices that run the FULL eleven-account pipeline», and three callers
 * read it with exactly that meaning: `seed-demo.script.ts`'s own loops and the top-up's part A.
 * Office C has TWO accounts and runs the same STAGES at a smaller scale with a supplied actors
 * map, so adding it there would have put it through `carryForwardOneOffice` and
 * `ensureActors` — eleven accounts in an office the owner asked to have two.
 *
 * ⟶ This list means «every demo office», and it is what the MFA release and its post-condition
 *   read. ⚠️ That matters: her message 79 names it — «use the existing `actorEmail` pattern, so
 *   `demo:release` covers both accounts» — and a release that missed them would strand the one
 *   account the whole walk signs in with behind a six-digit prompt nobody can answer, which is
 *   the failure `README-SEED-DEMO.md` records sixteen times over.
 *
 * ⛔ Office C's slug is written here rather than imported from `seed-demo-office-c.ts`: that file
 * imports from this one, and a cycle between them is how a module-load order becomes load-bearing.
 */
export const EVERY_DEMO_OFFICE = [
  ...DEMO_ORGS,
  { orgId: '00000000-0000-0000-0000-0000000000c1', orgSlug: 'office-c' },
  // MODULE 15 (left from module 13, item 8) — the fourth, whose licence is suspended. Its slug is
  // a literal for the same reason office C's is, and being here is what lets `demo:release`
  // reach its one account.
  { orgId: '00000000-0000-0000-0000-0000000000d1', orgSlug: 'office-d' },
] as const;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/**
 * 🔴 THE REASON THIS OFFICE'S ONE PERSON GIVES — AND A RUN FROM AN EMPTY DATABASE IS WHAT ASKED
 * FOR IT.
 *
 * Measured on the walk database, 25 December, after office C was first seeded: **9 customers, 6
 * KYC files, 8 needs assessments — and 0 opportunities, 0 RFQs, 0 quotations, 0 policies**. The
 * chain stopped at the needs assessment's approval, which is message 69's own finding arriving by
 * a different road.
 *
 * ⚠️ AND DECLARING THE COMBINED MODE IS NOT ENOUGH, which is the thing worth writing down: the
 * declaration makes the act PERMISSIBLE, and every such act must still CARRY its reason —
 * `assertDifferentActors` refuses a self-approval unless the write supplies a `combinedDutyActId`,
 * and the services build that row from `combinedDutyReason`. The seeder sent `{}`.
 *
 * ⛔ A MODULE-LEVEL VALUE, SET PER OFFICE AND CLEARED AFTER IT, rather than a seventh parameter
 * threaded through `runFullPipeline`, `approveKycForShare` and four call sites below them. The
 * offices are seeded in sequence, so one value is unambiguous — and `seedOrganization` sets it
 * from its own `overrides` and clears it in a `finally`, so an office that throws cannot leave its
 * reason behind for the next one.
 *
 * ⚠️ AND AN UNNEEDED REASON IS HARMLESS: in a two-person act the field is simply not read, so the
 * failure mode of a missed reset is a value nobody looks at rather than a wrong record.
 */
/**
 * 🔴 ONE CHAIN THAT STOPS AT THE RECOMMENDATION'S APPROVAL — AND THE STATE IS MISSING FROM *EVERY*
 * OFFICE, WHICH IS A MEASUREMENT RATHER THAN A GUESS.
 *
 * «approve a recommendation alone» needs a recommendation whose `approvalRequired` is TRUE and
 * which nobody has approved. That flag is **snapshotted at draft** from
 * `approvalRequired(premium, opportunity.targetPremiumThreshold)` — and `targetPremiumThreshold`
 * appeared NOWHERE in this directory, so no seeded opportunity in office A or B has ever carried
 * one and the flag has always been false. ⟶ The approval route has never been reachable from
 * seeded data at all.
 *
 * ⚠️ AND A THRESHOLD SET AFTERWARDS CHANGES NOTHING, which is why the first attempt at this was
 * thrown away: the flag is on the `Recommendation` row, written when it was drafted, and
 * rewriting it would assert a decision nobody made. ⟶ So it is set on the opportunity BEFORE the
 * recommendation is drafted, which is inside the pipeline.
 *
 * ⛔ ONCE, AND FOR ONE OFFICE. Offices A and B pass nothing and are unchanged (decision 220 ruling
 * 4). Office C sets it for its FIRST chain only, so exactly one of its four stops at the approval
 * and the other three run through to a policy — a book where every chain is stuck is as false as
 * one where none is.
 */
let APPROVAL_THRESHOLD_ONCE: string | undefined;

export function setApprovalThresholdOnce(threshold: string | undefined): void {
  APPROVAL_THRESHOLD_ONCE = threshold;
}

let COMBINED_DUTY_REASON: string | undefined;

export function setCombinedDutyReason(reason: string | undefined): void {
  COMBINED_DUTY_REASON = reason;
}

/** Spread into a checker act's body. `{}` where the office separates duties, which is every
 *  office unless it has declared otherwise. */
export function combinedDuty(): { combinedDutyReason?: string } {
  return COMBINED_DUTY_REASON
    ? { combinedDutyReason: COMBINED_DUTY_REASON }
    : {};
}

export let seq = 0;
export function nextSeq(): number {
  seq += 1;
  return seq;
}

/*
 * 🔴 THE GENERATORS DRAW FROM `node:crypto`, AND CODE SCANNING IS WHAT ASKED FOR IT.
 *
 * These four read `Math.random()` until 2026-12-07, and had done since the seeder was written.
 * Splitting the seeder into a library and a vitest harness surfaced three HIGH
 * `js/insecure-randomness` alerts on the identical, relocated lines — because CodeQL classifies a
 * file that imports `vitest` as TEST code and suppresses the rule there, and the library no
 * longer imports it. Measured: the alert's own `classifications` is `[]`.
 *
 * ⚠️ SO THE ALERTS WERE ALWAYS TRUE OF THIS CODE, and the only thing that changed is that
 * something could finally see them. A suppression that depends on which file a function happens
 * to live in is not a security argument.
 *
 * ⟶ `crypto.randomInt` instead, which in a seed script costs nothing measurable: this makes a few
 * thousand draws by hand, once, against a dev database. ⛔ Not a dismissal of the three alerts:
 * the engineer cannot substantiate «false positive» about a taint path he cannot see, and a HIGH
 * alert waved away on a guess is exactly the record this repository keeps so nobody has to guess.
 * ⛔ And not a `paths-ignore` in `.github/`, which this message forbids touching and which would
 * silence the rule for every future file in the directory.
 *
 * ⚠️ `crypto.randomInt(min, max)` is HALF-OPEN where this `randomInt` is INCLUSIVE, so the `+ 1`
 * is load-bearing; and it THROWS on an empty range where `Math.random()` quietly returned
 * `undefined`, which is why `pick` now states what it does with an empty list instead of
 * returning a value whose type lies.
 *
 * ⛔ The 14 remaining `Math.random() < p` share decisions are NOT converted, and that is
 * deliberate rather than overlooked: none is flagged, none feeds a value anything reads as
 * sensitive, each is a «what fraction of policies get an invoice» demonstration choice, and
 * rewriting them would be unverified churn in a script this host cannot run. Reported, not swept.
 */
export function pick<T>(arr: readonly T[]): T {
  // An empty list has nothing to pick. `crypto.randomInt` refuses a zero-width range outright,
  // where `Math.random()` indexed past the end and handed back `undefined` typed as `T` — so the
  // old shape could put `undefined` into a request body and fail two layers away.
  if (arr.length === 0) {
    throw new Error('pick() was given an empty list — nothing to choose from');
  }
  return arr[cryptoRandomInt(0, arr.length)];
}

export function pickN<T>(arr: readonly T[], n: number): T[] {
  const copy = [...arr];
  const out: T[] = [];
  while (out.length < n && copy.length > 0) {
    const i = cryptoRandomInt(0, copy.length);
    out.push(copy.splice(i, 1)[0]);
  }
  return out;
}

/** A coin weighted `percentTrue` out of 100, drawn from the same CSPRNG as the rest. */
export function chance(percentTrue: number): boolean {
  return cryptoRandomInt(0, 100) < percentTrue;
}

export function money(n: number): string {
  return n.toFixed(3);
}

export function jordanianNationalId(): string {
  return String(randomInt(1_000_000_000, 9_899_999_999));
}

export function jordanianPhone(): string {
  const prefix = pick(['77', '78', '79']);
  const rest = String(randomInt(1_000_000, 9_999_999));
  return `+962${prefix}${rest}`;
}

export function uniqueEmail(local: string): string {
  /*
   * 🔴 MESSAGE 69 — SHORT AND READABLE, WHICH IS WHAT THE OWNER ASKED FOR IN MESSAGE 53 ALREADY.
   *
   * It was `corp-customer.1795519941693.558@demo-seed.ibms.test`. Message 53 §2 item 4 records
   * her words — «عناوين قصيرة ومعقولة» — and that batch fixed the two addresses in the POLICY
   * SECTION and left the generator every customer and lead contact address comes out of. So the
   * 13-digit epoch was still on the one field a presenter reads beside a customer's name.
   *
   * ⚠️ The epoch was buying uniqueness. `nextSeq()` alone is unique per PROCESS, which is what
   * this script is — one run, one process — and the run now refuses to repeat itself, so the
   * epoch was paying for a collision that cannot happen. Zero-padded so a list of them sorts.
   */
  return `${local}-${String(nextSeq()).padStart(4, '0')}@demo-seed.ibms.test`;
}

/**
 * A readable mail domain from a company's own English name — message 69.
 *
 * `info@1a351c1e.demo.test` told a reader nothing and could not be matched to the company it
 * belonged to on the screen above it. Every insurer seeded here carries a `legalName`, so the
 * address can simply say who it is.
 *
 * ⛔ `.test` STAYS. It is reserved by RFC 2606 precisely so fake data cannot reach a real
 * mailbox, and swapping it for something prettier would point demo addresses at a domain
 * somebody owns. What changes is the part that was a hex slice.
 *
 * ⛔ And it is never used for a CUSTOMER: their names are Arabic, and transliterating one into a
 * latin domain would be inventing a name — which decision 180's amendment does not cover and
 * decision 194 ruling 2 authorises for the `sample.` accounts alone.
 */
export function readableMailDomain(legalName: string): string {
  const slug = legalName
    .toLowerCase()
    .replace(/\(demo\)/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  // A name with no latin letters at all would slug to '' and produce `info@.demo.test`, which is
  // not an address. Named rather than left to chance, because `LOCAL_INSURER_SEEDS` is edited by
  // hand and an Arabic-only `legalName` is a plausible edit.
  return `${slug || 'insurer'}.demo.test`;
}

/*
 * 🔴 MESSAGE 53 §2 ITEM 4 — THE POLICY SECTION'S TWO ADDRESSES, AND THE SHAPE WAS WRONG BEFORE
 * THE LENGTH WAS.
 *
 * The walk read `client-acceptance.1795519941693.558@demo-seed.ibms.test` under the client's
 * acceptance evidence, and the same shape beside the delivery recipient. The owner asked for
 * «عناوين قصيرة ومعقولة».
 *
 * ⟶ AND WHAT EACH FIELD SHOULD HOLD IS WRITTEN IN ITS OWN DTO, so neither of these is invented:
 *
 *   `CaptureClientDecisionDto.evidenceRef`  «a document id, an e-signature envelope id, or an
 *                                            email message reference. Not the evidence content.»
 *   `RecordDeliveryDto.recipient`           «a name, an email address, or a courier reference.»
 *
 * So `evidenceRef` was not merely long — a mailbox address is not an email MESSAGE reference,
 * which is the `<local@host>` form a mail client shows. And `recipient` ignored the `method`
 * beside it, so a policy delivered `in_person` or by `courier` recorded an email address as the
 * person who took it.
 *
 * ⛔ NEITHER FIELD IS UNIQUE-CONSTRAINED and neither is validated as an email (both are
 * `@IsString()` with a length bound), so the timestamp and sequence were buying nothing. Both
 * carry the record's own id instead, which is short, stable across a re-run, and traceable.
 *
 * ⚠️ AND THE `<local@host>` SENTENCE ABOVE IS HISTORY, NOT CURRENT GUIDANCE — decision 165 ruling 3
 * took that shape off the screen. Read the block directly below before copying it.
 */
/*
 * 🔴 DECISION 165 RULING 3 — AND THE ANGLE BRACKETS WERE RIGHT ABOUT THE FORMAT AND WRONG
 * ABOUT THE SCREEN.
 *
 * The walk read `<accept.0e7cd2c5@mail.demo.test>` under «الإثبات:». The brackets were not a
 * slip: this field held an email MESSAGE reference, `evidenceType` beside it said
 * `email_confirmation`, and RFC 5322 writes a Message-ID as `<id-left@id-right>` — so the value
 * matched its own type, which is the rule the `recipient`/`method` pair above learned the hard
 * way. What it did not match is a reader: beside an Arabic label, `<…>` reads as markup.
 *
 * ⛔ AND THE RENDER IS NOT WHERE THIS IS FIXED. `ClientDecisionSection.tsx` prints
 * `decision.evidenceRef` AS STORED, which is correct — the field is `@IsString()` with a length
 * bound and no format validation, so an office may type a real bracketed Message-ID, and
 * stripping characters on the way to the screen would mangle it and misreport the record.
 *
 * ⛔ AND THE BRACKETS ARE NOT SIMPLY DROPPED, either: without them the value is a MAILBOX
 * address, which is precisely the thing the paragraph above says a message reference is not.
 *
 * ⟶ SO THE SHAPE CHANGES WITH ITS TYPE, and both come from the screen rather than from here.
 * `ClientDecisionSection`'s form DEFAULTS to `evidenceType: 'e-signature'`, and its own
 * `cdEvidenceRefPlaceholder` names the three shapes this field accepts — «معرّف المستند /
 * مغلف التوقيع الإلكتروني / مرجع البريد الإلكتروني» — whose SECOND is an e-signature envelope.
 * An envelope id carries no bracket convention. ⚠️ And all three Arabic type labels already ship
 * (`cdEvidenceESignature` «توقيع إلكتروني»), so no word is invented and none is left blank.
 *
 * The shape is `deliveryRecipient`'s courier branch, which already ships in this file: a prefix
 * and eight uppercase characters of the record's own id — short, stable across a re-run,
 * traceable, and ⛔ not unique-constrained, so nothing here needs a timestamp.
 */
export function eSignatureEnvelopeRef(seed: string): string {
  return `ESIG-${seed.slice(0, 8).toUpperCase()}`;
}

/** The delivery recipient, in the shape the `method` beside it implies. */
export function deliveryRecipient(
  method: string,
  customerLabel: string,
  policyId: string,
  /**
   * 🔴 MESSAGE 69 — THE POLICY'S OWN NUMBER, AND ⛔ DELIBERATELY NOT THE CUSTOMER'S REAL ADDRESS.
   *
   * The email branch synthesised `insurance@<6 hex of the policy id>.demo.test`, which a reader
   * could not match to anything on the screen above it. The obvious fix — deliver to the address
   * the customer row already holds — WAS WRITTEN AND REVERTED, because it is a PDPL defect:
   *
   *   • `Customer.contactEmail` does not exist. The column is **`contactEmailEnc`**, encrypted at
   *     rest, and `tsc` is what said so.
   *   • `PolicyDelivery.recipient` is PLAINTEXT. So copying the one into the other would take a
   *     real person's address out of an encrypted column and write it into an unencrypted one —
   *     exactly what `ibms-brain/meta/lex/sensitive-data-handling.md` forbids, in a seed script,
   *     512 times.
   *
   * ⛔ And the customer's NAME cannot build a domain either: it is Arabic, and transliterating it
   * would be inventing a name — outside decision 180's amendment, and authorised by decision 194
   * ruling 2 for the `sample.` accounts alone.
   *
   * ⟶ So the address stays SYNTHETIC and becomes readable from the policy number, which is this
   * record's own identifier and carries no personal data. `.test` is reserved by RFC 2606, so it
   * cannot reach a real mailbox.
   */
  policyNumber: string,
): string {
  // ⚠️ `customerLabel` defaults to '' on a pipeline called without one, so every branch that
  // wants a name has a fallback that is still a plausible value rather than an empty string —
  // which `@MinLength(2)` would refuse, turning a cosmetic choice into a failed delivery.
  const who = customerLabel.trim() || 'مسؤول التأمين';
  switch (method) {
    case 'email':
      return `insurance@${policyNumber.toLowerCase()}.demo.test`;
    case 'courier':
      return `ARAMEX-${policyId.slice(0, 8).toUpperCase()}`;
    default:
      // `portal` and `in_person` are both a PERSON taking the document.
      return who;
  }
}

// Module 11: how a step fails lives in its own file, so a unit test can hold it.
export {
  assertEveryStepWorked,
  attempt,
  bump,
  newTally,
  type Tally,
} from './demo-seed-steps';

export function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

export async function postAs<T = Record<string, unknown>>(
  app: INestApplication<App>,
  token: string,
  urlPath: string,
  body: unknown,
): Promise<T> {
  const res = await request(app.getHttpServer())
    .post(urlPath)
    .set(bearer(token))
    .send(body as object);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      `POST ${urlPath} -> ${res.status}: ${JSON.stringify(res.body)}`,
    );
  }
  return res.body as T;
}

/** The PATCH sibling of `postAs`. Added for Module 0 item (g)'s approval route, which is a PATCH. */
export async function patchAs<T = Record<string, unknown>>(
  app: INestApplication<App>,
  token: string,
  urlPath: string,
  body: unknown,
): Promise<T> {
  const res = await request(app.getHttpServer())
    .patch(urlPath)
    .set(bearer(token))
    .send(body as object);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      `PATCH ${urlPath} -> ${res.status}: ${JSON.stringify(res.body)}`,
    );
  }
  return res.body as T;
}

export async function getAs<T = Record<string, unknown>>(
  app: INestApplication<App>,
  token: string,
  urlPath: string,
): Promise<T> {
  const res = await request(app.getHttpServer())
    .get(urlPath)
    .set(bearer(token));
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      `GET ${urlPath} -> ${res.status}: ${JSON.stringify(res.body)}`,
    );
  }
  return res.body as T;
}

// ---------------------------------------------------------------------------
// Name / content pools (Arabic-first — this system's primary language)
// ---------------------------------------------------------------------------

export const GIVEN_NAMES_M = [
  'محمد',
  'أحمد',
  'عمر',
  'خالد',
  'يوسف',
  'إبراهيم',
  'عبدالله',
  'سامي',
  'فادي',
  'مراد',
  'زيد',
  'قصي',
  'باسل',
  'هاني',
  'رامي',
  'طارق',
  'ماجد',
  'نضال',
  'وليد',
  'سعد',
];
export const GIVEN_NAMES_F = [
  'فاطمة',
  'مريم',
  'سارة',
  'رنا',
  'هبة',
  'لينا',
  'ريم',
  'دانة',
  'نور',
  'رهف',
  'ياسمين',
  'دعاء',
  'سلمى',
  'آية',
  'لبنى',
  'هالة',
  'منى',
  'غادة',
  'إيمان',
  'شذى',
];
export const MIDDLE_NAMES = [
  'محمود',
  'حسين',
  'سالم',
  'فهد',
  'رشيد',
  'منصور',
  'جميل',
  'كريم',
  'عادل',
  'ناصر',
];
export const FAMILY_NAMES = [
  'الخطيب',
  'العبدالله',
  'النابلسي',
  'القاسم',
  'الحوراني',
  'السعدي',
  'المصري',
  'الزعبي',
  'الشوابكة',
  'التميمي',
  'العدوان',
  'الرفاعي',
  'الخوالدة',
  'الحياري',
  'البدور',
  'العمري',
  'السرحان',
  'القرالة',
  'الطراونة',
  'الزيود',
];

export const COMPANY_PREFIXES = [
  'شركة الأمل',
  'شركة النخبة',
  'شركة الرواد',
  'مجموعة الأفق',
  'شركة الوفاء',
  'شركة المستقبل',
  'شركة الاتحاد',
  'شركة النور',
  'شركة الرياض',
  'مجموعة السلام',
  'شركة الفا',
  'شركة الياسمين',
];
export const COMPANY_SUFFIXES = [
  'للتجارة العامة',
  'للمقاولات',
  'للصناعات الغذائية',
  'للاستشارات',
  'لتكنولوجيا المعلومات',
  'للنقل والشحن',
  'للتوزيع',
  'للخدمات اللوجستية',
  'للتصنيع',
  'للاستثمار العقاري',
];
export const SECTORS = [
  'التصنيع',
  'تجارة التجزئة',
  'المقاولات',
  'الرعاية الصحية',
  'النقل والخدمات اللوجستية',
  'تقنية المعلومات',
  'الأغذية والمشروبات',
  'العقارات',
  'الخدمات المهنية',
  'الضيافة والفنادق',
];
export const CITIES = [
  'عمّان، الأردن',
  'إربد، الأردن',
  'الزرقاء، الأردن',
  'العقبة، الأردن',
  'السلط، الأردن',
  'مادبا، الأردن',
  'الكرك، الأردن',
];
export const LEAD_SOURCES = [
  'referral',
  'website',
  'social_media',
  'campaign',
  'tender',
  'bank_partner',
  'strategic_partner',
  'ex_customer',
  'renewal',
] as const;

/**
 * Every `lines` entry below MUST be one of `COVERAGE_LINES`
 * (`insurance-program.config.ts`) verbatim: an RFQ's `insuranceLine` is
 * validated against the lines the Opportunity's Insurance Programme actually
 * designed, and those come from that canonical list. A near-miss like
 * "Property All Risks (Fire)" is not a different spelling, it is a line that
 * does not exist, and every RFQ naming it 422s.
 */
export interface InsurerSeed {
  legalName: string;
  legalNameAr: string;
  lines: string[];
}
/**
 * Companies an office registered ITSELF — no row in the global catalogue.
 *
 * This is the case the whole insurer feature exists for (`Insurer.insurerMasterId` is nullable),
 * and until now the demo data had none: every seeded insurer was catalogue-linked, so the
 * "registered locally" badge and the local-name-editing path were invisible.
 *
 * The LAST entry of each office is the same real company under two different spellings — extra
 * spaces and the Arabic definite article moved. `canonical_name_key()` folds both to one key, so
 * the cross-office DIRECTORY shows them as ONE entry while each office keeps its own row. That is
 * the directory's headline behaviour and it cannot be demonstrated with one office.
 *
 * Registering the second spelling into the SAME office is refused with a 409 — deliberately NOT
 * seeded, because a refusal is worth seeing happen rather than reading about. `docs/first-run.md`
 * walks it.
 */
/**
 * Locally registered insurers — no `InsurerMaster` row behind them, which is the second of the two
 * registration paths and the one a real office reaches for when a company the catalogue never heard
 * of turns up.
 *
 * The Yarmouk entry appears in BOTH offices, spelled differently, and the exact spellings are
 * load-bearing rather than decorative. The directory groups on `canonicalName`, which the database
 * generates from `legalName` alone — the Arabic name does not participate — so the strings below
 * were measured against `canonical_name_key()` on the dev database rather than reasoned about:
 *
 *   'Yarmouk Insurance (demo)'   -> 'demo insurance yarmouk'
 *   'YARMOUK   insurance (demo)' -> 'demo insurance yarmouk'   same key, so ONE directory entry
 *
 * The first draft of this pair used 'al-yarmouk   insurance' against 'Yarmouk Insurance' and would
 * have produced TWO entries under a comment claiming one: the key is token-SORTED and strips the
 * Arabic article 'ال' but keeps a Latin 'al' as a token of its own ('al insurance yarmouk'). The
 * walkthrough makes a promise about what this looks like on screen, so the promise is measured.
 *
 * The Arabic names differ the way a second typist would actually differ — 'شركة' against 'شركه',
 * 'للتأمين' against 'للتامين' — so the merged directory entry visibly covers two spellings.
 */
export const LOCAL_INSURER_SEEDS: Record<
  'a' | 'b',
  { legalName: string; legalNameAr: string; lines: string[] }[]
> = {
  a: [
    {
      legalName: 'Petra Takaful (demo)',
      legalNameAr: 'بترا للتكافل',
      lines: ['Group Medical', 'Group Life'],
    },
    {
      legalName: 'Yarmouk Insurance (demo)',
      legalNameAr: 'شركة اليرموك للتأمين',
      lines: ['Motor Fleet', 'Property All Risks'],
    },
  ],
  b: [
    {
      legalName: 'Zarqa Mutual (demo)',
      legalNameAr: 'الزرقاء التعاونية',
      lines: ['Public Liability'],
    },
    // The same company as office A's second entry. Same canonical key, different spelling — which
    // is what makes the cross-office directory show one company rather than two.
    {
      legalName: 'YARMOUK   insurance (demo)',
      legalNameAr: 'شركه اليرموك للتامين',
      lines: ['Motor Fleet'],
    },
  ],
};

/**
 * The duplicate the walkthrough asks her to type, and the office it must be refused in.
 *
 * `docs/first-run.md` tells her to register this name in office A and watch it refused. That is a
 * promise about a running system, so the seed makes the attempt itself and fails if the refusal
 * does not come — an instruction nobody re-checks is exactly the kind that rots into "it just let
 * me save it".
 */
/**
 * Promises `docs/first-run.md` makes that this run could not confirm.
 *
 * Collected rather than thrown at the point of discovery, and the difference is not stylistic.
 * The first version threw, the throw reached `seedOrganization`'s caller, and the console read
 * "Default Brokerage Office FAILED entirely" — one wrong assertion about a documentation step had
 * skipped that office's employees, customers, pipelines and claims. A check on the DOCS must not
 * be able to cost the DATA; the run still fails at the end, where failing is free.
 */
export const brokenPromises: string[] = [];

export function recordBrokenPromise(detail: string): void {
  brokenPromises.push(detail);
  console.log(`  !!! walkthrough promise NOT confirmed: ${detail}`);
}

/**
 * 🔴 OWNER DECISION 158 §٤ — THE WALKTHROUGH NAMES THE OFFICES THIS RUN ACTUALLY CREATES.
 *
 * `docs/first-run.md` listed `Default Brokerage Office` and `Rawabi Insurance Brokerage (demo)`
 * long after decision 150 ruling 6 gave the two offices the owner's own names. A presenter
 * reading that paragraph and then looking at the screen sees two offices neither of which is
 * named in the guide, and has no way to tell a stale document from a failed seed.
 *
 * ⛔ IT COMPARES, IT DOES NOT WRITE. The guide is the thing that was wrong and the names in
 * `demo-chain-plan.ts` are the owner's; this reads both and reports a disagreement the way
 * every other walkthrough promise here is reported — collected, never thrown, because a check
 * on the DOCS must not be able to cost the DATA.
 *
 * It looks for the ARABIC name, which is the one she ratified; the English beside it in the
 * guide is this repository's transliteration and is not pinned.
 */
export function verifyWalkthroughNamesTheOffices(): void {
  const guidePath = path.resolve(
    __dirname,
    '..',
    '..',
    '..',
    'docs',
    'first-run.md',
  );
  let guide: string;
  try {
    guide = fs.readFileSync(guidePath, 'utf8');
  } catch (err) {
    recordBrokenPromise(
      `docs/first-run.md could not be read at ${guidePath}: ${(err as Error).message}. ` +
        'The walkthrough is what a presenter follows, so a missing one is a broken promise ' +
        'rather than a missing nicety.',
    );
    return;
  }
  for (const slug of ['office-a', 'office-b'] as const) {
    const { ar, en } = DEMO_OFFICE_NAMES[slug];
    if (!guide.includes(ar)) {
      recordBrokenPromise(
        `docs/first-run.md does not name ${slug} as ${JSON.stringify(ar)} (${en}), which is ` +
          'what this run creates. Either the guide is stale or the name moved; correct the ' +
          'guide before this seed is used for a demo.',
      );
    }
  }
  for (const stale of [
    'Default Brokerage Office',
    'Rawabi Insurance Brokerage (demo)',
  ]) {
    if (guide.includes(stale)) {
      recordBrokenPromise(
        `docs/first-run.md still names ${JSON.stringify(stale)}, which no demo office has ` +
          'been called since decision 150 ruling 6.',
      );
    }
  }
}

/**
 * 🔴 OWNER DECISION 158 TABLE ك, CHECKED AT THE END AGAINST WHAT IS ACTUALLY ON THE ROWS.
 *
 * ⚠️ AND THIS EXISTS BECAUSE A RUN FOUND WHAT EVERY STATIC CHECK MISSED. The demo numbers were
 * in the source and `decision-158-seed-arabic.spec.ts` was green, but after a complete run from
 * an EMPTY database office A's licence still read `CBJ-SEED-DEFAULT`: it already held a term
 * from `db:seed`, so the creation path returned early and the demo values were never applied.
 * A test that reads the SOURCE cannot see that; only reading the DATABASE at the end can.
 *
 * ⛔ It asserts, it does not write — `applyDemoLicenceValues` is what writes, on both branches.
 * Reported through `recordBrokenPromise` like every other walkthrough promise: collected, never
 * thrown, because this runs after all the data is in place and failing here must not cost it.
 */
export async function verifyBothOfficesCarryTheDemoLicence(): Promise<void> {
  /*
   * 🔴 THE OFFICES *THIS SCRIPT* BUILDS — AND A RUN FROM AN EMPTY DATABASE IS WHAT ASKED FOR THE
   * NARROWING, on 25 December.
   *
   * `DEMO_LICENCE_NUMBER` gained office C with owner decision 220, and this loop read the whole
   * map — so a complete `seed:demo` run reported «office-c holds no licence term at all» and
   * FAILED. ⚠️ The report was TRUE and the question was wrong: office C is built by the TOP-UP
   * (her ruling «it arrives through the existing top-up command»), which runs AFTER this script,
   * so at this moment the office does not exist and neither does its licence.
   *
   * ⟶ This is `seed:demo`'s own post-condition, so it checks `seed:demo`'s own offices. ⛔ And it
   *   is scoped by the DEMO_ORGS list rather than by excluding a slug by name: a fourth demo
   *   office added to the top-up tomorrow must not silently re-break this, and one added to THIS
   *   script must be checked by it.
   *
   * ⚠️ Office C's own licence is not left unchecked — `ensureBrokerLicenseTermForOffice` records
   * it through the same path during the top-up, and `docs/message-79-walk.md` row 6 is what a
   * reader walks it by.
   */
  const builtHere = new Set<string>(DEMO_ORGS.map((o) => o.orgSlug));
  for (const [slug, expected] of Object.entries(DEMO_LICENCE_NUMBER)) {
    if (!builtHere.has(slug)) continue;
    const terms = await rawPrisma.brokerLicense.findMany({
      // BY ID, for the reason `applyDemoLicenceValues` records: `orgSlug` is this script's name
      // for an office and the database `subdomain` is a different string.
      where: { organizationId: DEMO_ORG_ID_BY_SLUG[slug] },
      select: { licenseNumber: true },
    });
    if (terms.length === 0) {
      recordBrokenPromise(
        `${slug} holds no licence term at all, so decision 158 table ك's number ` +
          `${JSON.stringify(expected)} is on nothing. Every pipeline in that office is ` +
          'refused by the art. 21/a/9 gate, which is the guard working.',
      );
      continue;
    }
    const wrong = terms
      .map((t) => t.licenseNumber)
      .filter((number) => number !== expected);
    if (wrong.length > 0) {
      recordBrokenPromise(
        `${slug} carries licence number(s) ${JSON.stringify(wrong)} where decision 158 ` +
          `table ك says ${JSON.stringify(expected)}. The certificate a customer receives ` +
          'prints this under the office name (decision 153 ruling 2), so a presenter opening ' +
          'one in front of the brokers would show a number that looks like a real CBJ licence.',
      );
    }
  }
}

export const DUPLICATE_SPELLING_DEMO = {
  attempt: 'yarmouk insurance (Demo)',
  attemptAr: 'شركة اليرموك للتامين',
  collidesWith: 'Yarmouk Insurance (demo)',
} as const;

export const INSURER_SEEDS: InsurerSeed[] = [
  {
    legalName: 'Jordan Insurance Company (demo)',
    legalNameAr: 'الشركة الأردنية للتأمين',
    lines: [
      'Motor Fleet',
      'Property All Risks',
      'Marine Cargo / Goods in Transit',
    ],
  },
  {
    legalName: 'Middle East Insurance Company (demo)',
    legalNameAr: 'الشركة الشرق أوسطية للتأمين',
    lines: [
      'Motor Fleet',
      'Motor Comprehensive',
      'Public Liability',
      'Group Medical',
      'Individual Medical',
    ],
  },
  {
    legalName: 'Arabia Insurance Jordan (demo)',
    legalNameAr: 'شركة العربية للتأمين - الأردن',
    lines: [
      'Property All Risks',
      'Machinery Breakdown',
      'Marine Cargo / Goods in Transit',
    ],
  },
  {
    legalName: 'Jordan French Insurance (demo)',
    legalNameAr: 'الأردنية الفرنسية للتأمين',
    lines: [
      'Motor Fleet',
      'Motor Comprehensive',
      'Group Medical',
      'Individual Medical',
      'Group Life',
      'Individual Life',
    ],
  },
  {
    legalName: 'National Ahlia Insurance (demo)',
    legalNameAr: 'الأهلية الوطنية للتأمين',
    lines: [
      'Property All Risks',
      'Public Liability',
      'Motor Fleet',
      'Motor Comprehensive',
      'Travel',
      'Personal Accident',
    ],
  },
  {
    legalName: 'Al-Manara Insurance (demo)',
    legalNameAr: 'شركة المنارة للتأمين',
    lines: ['Group Medical', 'Group Life', 'Public Liability'],
  },
];

/**
 * Ordered four-part names already handed out by this run, so the generator cannot draw one twice.
 *
 * ## Why this exists — a finding about the GENERATOR, not about the data
 *
 * Measured on dev: **135 employees, 134 distinct ordered name keys, exactly one collision.** Two
 * separately-generated people drew `آية ناصر عادل الخوالدة` ten days apart — different positions,
 * different hire dates, two independent runs.
 *
 * That is not bad luck, it is arithmetic. Four independent `pick()` calls over these pools give roughly
 * twenty-four thousand combinations, so at 135 draws the birthday problem puts a collision at about one
 * in three. **A generator whose collision rate is the collision rate of its pool will keep producing
 * these, and the next one lands on whichever table gets a unique key next.** Fixing it once is cheaper
 * than resolving it per table — which is why this is a `Set` and not a rename of one row.
 *
 * The UNIQUENESS IS ON THE ORDERED KEY, matching `canonical_person_key` rather than the sorted company
 * key: the generator must not produce two people whose names differ only in word order either, since
 * for a person that IS a different person and the demo data should not contain accidental cousins of
 * itself.
 */
export const USED_PERSON_NAMES = new Set<string>();

export function personName(): {
  given: string;
  father: string;
  grandfather: string;
  family: string;
  gender: 'M' | 'F';
} {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    // 60% male, from the CSPRNG — see `chance`. A demo person's NAME is identity-shaped, so it
    // draws from the same source as everything else rather than from `Math.random()`.
    const gender: 'M' | 'F' = chance(60) ? 'M' : 'F';
    const given = gender === 'M' ? pick(GIVEN_NAMES_M) : pick(GIVEN_NAMES_F);
    const father = pick(MIDDLE_NAMES);
    // A person is not their own father's namesake twice over: "X Y Y Z" reads as a data error rather
    // than a name, and it halves the usable space for no gain.
    const withoutFather = MIDDLE_NAMES.filter((n) => n !== father);
    // The bound is the FILTERED length, which is what `MIDDLE_NAMES.length - 1` was computing —
    // written out, because `crypto.randomInt` throws on a zero-width range where the old index
    // would have read past the end and produced `undefined`.
    const grandfather = withoutFather[cryptoRandomInt(0, withoutFather.length)];
    const family = pick(FAMILY_NAMES);
    const key = [given, father, grandfather, family].join(' ');
    if (!USED_PERSON_NAMES.has(key)) {
      USED_PERSON_NAMES.add(key);
      return { given, father, grandfather, family, gender };
    }
  }
  // The pool is exhausted rather than unlucky. A DISTINGUISHING FAMILY NAME beats a silent duplicate:
  // the demo data stays plausible, the uniqueness holds, and the suffix says plainly that the generator
  // ran out rather than pretending it did not.
  const gender: 'M' | 'F' = chance(60) ? 'M' : 'F';
  const given = gender === 'M' ? pick(GIVEN_NAMES_M) : pick(GIVEN_NAMES_F);
  const father = pick(MIDDLE_NAMES);
  const grandfather = pick(MIDDLE_NAMES);
  const family = `${pick(FAMILY_NAMES)}-${USED_PERSON_NAMES.size + 1}`;
  const key = [given, father, grandfather, family].join(' ');
  USED_PERSON_NAMES.add(key);
  return { given, father, grandfather, family, gender };
}

/*
 * 🔴 MESSAGE 53 §2 ITEM 3 — «أسماء بدون أرقام»: THE «#NN» SUFFIX GOES.
 *
 * It read «شركة النور للصناعات #77» on every corporate customer card, including the ones in the
 * rehearsed path.
 *
 * ⛔ AND IT WAS NEVER LOAD-BEARING, MEASURED RATHER THAN ASSUMED. A company's identity in this
 * product is its COMMERCIAL REGISTRATION NUMBER: `customer.service.ts` pre-checks
 * `findCanonicalCollision` on `{ customerType: 'CORPORATE', registrationNumber }` and the
 * database constraint beneath it is keyed the same way. The legal NAME carries no corporate
 * uniqueness at all — its own comment says a name collision is answered by the create screen's
 * question rather than by a 409, and that half is about INDIVIDUALS. `registrationNumber` here
 * stays `REG-<timestamp>-<seq>`, so nothing that was unique has stopped being unique.
 *
 * ⚠️ SO TWO CUSTOMERS MAY NOW SHARE A NAME, and that is reported rather than hidden: the pool is
 * 12 prefixes × 10 suffixes = 120 combinations against about 112 corporate customers an office,
 * so a repeat is likely and looks exactly like what it is — two similarly-named companies, which
 * is what a real book holds. ⛔ A third word axis would be new Arabic, which is the owner's.
 */
export function companyName(): string {
  return `${pick(COMPANY_PREFIXES)} ${pick(COMPANY_SUFFIXES)}`;
}

export function randomQuestionnaire(): Record<string, boolean | number> {
  // 55%, from the CSPRNG — see `chance`. This was `Math.random() < 0.55` and is one of the
  // three lines code scanning named.
  const yes = () => chance(55);
  const premises = yes();
  const medical = yes();
  return {
    ownsOrLeasesPremises: premises,
    holdsPhysicalStock: yes(),
    revenueDependsOnPremises: yes(),
    operatesSpecialisedMachinery: yes(),
    employeeCount: randomInt(3, 300),
    publicVisitsPremises: yes(),
    manufacturesOrSuppliesProducts: yes(),
    providesProfessionalAdvice: yes(),
    // At least one line three demo companies write, as an individual always has a vehicle: a company
    // that drew none of these ended its chain at the quote request (art. 15/d), and since module 11 a
    // failed step fails the seed. ⚠️ And the seed stops one company on purpose: property and group
    // medical have three writers and may be left with two, never both; a fleet has four.
    operatesVehicleFleet: yes() || !(premises && medical),
    movesGoodsByTransport: yes(),
    handlesPersonalOrPaymentData: yes(),
    wantsStaffMedicalCover: medical,
    wantsStaffLifeCover: yes(),
  };
}

/** What a demo individual answers — module 3 item 0. A vehicle every time, so a chain always has a
 *  line three companies write; the rest is drawn. */
export function randomIndividualQuestionnaire(): Record<
  string,
  boolean | string | string[]
> {
  const wants = [
    'vehicle',
    ...['health', 'life', 'home', 'travel', 'personal_accident'].filter(() =>
      chance(35),
    ),
  ];
  const insured = chance(50);
  return {
    wantsToInsure: wants,
    whoIsCovered: [
      'customer',
      ...['spouse', 'children', 'parents'].filter(() => chance(40)),
    ],
    vehicleTypeAndYear: pick([
      'تويوتا كورولا، 2021',
      'كيا سبورتاج، 2019',
      'هيونداي أيونيك، 2022',
    ]),
    ...(wants.includes('home')
      ? {
          homeOwnership: chance(60) ? 'owned' : 'rented',
          homeApproximateValue: money(randomInt(50, 250) * 1000),
        }
      : {}),
    hasCurrentInsurance: insured,
    ...(insured
      ? {
          currentInsurerName: 'الشركة الأردنية للتأمين',
          currentInsuranceEndsOn: isoDateDaysFromNow(randomInt(20, 300)),
        }
      : {}),
    claimedInLastThreeYears: chance(25),
    travelsRegularly: chance(30),
    wantsRegularIncome: chance(25),
    annualBudget: money(randomInt(2, 15) * 100),
  };
}

// ---------------------------------------------------------------------------
// Actors (one login account per RBAC role, per Organization)
// ---------------------------------------------------------------------------

export interface ActorRoleDef {
  key: ActorKey;
  /*
   * A PLAIN STRING, NOT `RoleName`, and that widening is the whole fix for the insurer 403s.
   *
   * `RoleName` is the LEGACY eleven-member enum from before office-scoped roles, and it cannot name
   * `OFFICE_ADMINISTRATOR` — the role that actually holds `insurer.create` and `insurer.deactivate`.
   * So while this field was typed `RoleName` the script could not create the actor those two routes
   * require, however the calls were written. `ensureRole` already takes a plain `string` for exactly
   * this reason; this is the same lesson one layer up.
   *
   * MEASURED before changing anything, because the two possible fixes are opposites:
   *
   *   POST /insurers              requires `insurer.create`      -> held by OFFICE_ADMINISTRATOR alone
   *   POST /insurers/:id/deactivate requires `insurer.deactivate`-> held by OFFICE_ADMINISTRATOR alone
   *   SYSTEM_SECURITY_ADMINISTRATOR holds insurer.company.link, insurer.company.unlink,
   *                               insurer.form.map, insurer.office-form.map — and neither of the above
   *
   * So the ROUTES ARE RIGHT. Registering a company and withdrawing it from dealing is office
   * administration, not security administration, and the grid says so. The script was using
   * `actors.admin` as a general-purpose administrator when the capability it needed belongs to a
   * different role. Granting the security administrator `insurer.create` would have made this seed
   * pass by widening a security role into the commercial register — and those codes sit OUTSIDE the
   * office administrator's strict-subset-at-migration set deliberately (`ADDED_AFTER_THE_MIGRATION`).
   */
  role: string;
  label: string;
}
export type ActorKey =
  | 'sales'
  | 'placement'
  | 'policyCheck'
  | 'claims'
  | 'finance'
  | 'compliance'
  | 'manager'
  /*
   * 🔴 THE SECOND MANAGER — OWNER DECISION 193 RULING 1, AND THIS ACCOUNT IS WHY THE DEMO HAS
   * POLICIES AT ALL.
   *
   * The eighteenth maker/checker pair (`reviewedByUserId` / `approvedByUserId`) landed in message
   * 68 and forbids one manager recording a review and then approving their own review. This
   * script passed `actors.manager.token` to BOTH `/review` and `/approve` — so on the owner's
   * first run after that merge, **all 48 needs assessments stopped at `REVIEWED` with 48
   * `SECOND_PERSON_REQUIRED` refusals**, and every chain behind them halted: 0 programmes, 0
   * opportunities, 0 RFQs, 0 quotations, 0 policies, 0 invoices, 0 claims. Measured on her
   * database on 2026-12-06, which is how it was found.
   *
   * ⚠️ Message 68 §29ب swept this rule through the e2e suite and `apps/web` «BY ROUTE, not by
   * variable name» — and `apps/api/scripts/` was a THIRD population that sweep did not cover.
   * A sweep is only as wide as the directories it reads.
   *
   * ⛔ AND IT IS A SECOND ACCOUNT, NOT A SECOND ROLE AND NOT A GRANT. Measured:
   * `needs-assessment.approve` declares `roles: [MANAGER]`, so BRANCH_DEPARTMENT_MANAGER is the
   * only role that holds it and no other seeded actor could stand in. Granting it to a second
   * role to make this script pass is the one thing the standing rule forbids (module 1 §7 item
   * 3), and decision 131 reserves the grant to the office.
   *
   * ⛔ AND NOT A `CombinedDutyAct` EITHER, which is the other way the pair permits one person to
   * do both halves. Message 68 §3 row 14 already refused that reasoning for the migration's
   * back-fill: declaring merged duties here would «invent a declaration nobody made AND assert a
   * mode the office never declared». The office's mode is the office's to declare.
   *
   * ⟶ So the demo office employs two branch managers, which is what an office that separates
   * these duties actually has. `manager` reviews, `managerApprover` approves.
   */
  | 'managerApprover'
  | 'admin'
  | 'officeAdmin'
  /*
   * 🔴 THE DATA PROTECTION OFFICER — ADDED FOR PART F, AND TWO SECTIONS OF `/retention-disposal`
   * WERE EMPTY FOR WANT OF THIS ONE ACCOUNT.
   *
   * MEASURED on the owner's own database on 2026-12-16: `legalHold` 0 rows and `disposalBatch` 0
   * rows, which is her walk sentence «اقسام فاضية» exactly. Both codes that fill them are the
   * DPO's and nobody else's:
   *
   *   legal-hold.manage          -> DATA_PROTECTION_OFFICER alone
   *   retention.dispose.approve  -> DATA_PROTECTION_OFFICER alone
   *
   * So there was no actor on this list who could post either one, and no amount of seeding code
   * would have changed that.
   *
   * ⛔ AND IT IS AN ACCOUNT, NOT A GRANT — the `managerApprover` precedent one entry above, and
   * the standing rule it exists under. Granting `legal-hold.manage` to a role that already has an
   * account would make this script pass by widening a role into the privacy register, and owner
   * decision 131 reserves a grant to the office. The role itself is one of the eleven the platform
   * already seeds; what was missing is a person holding it.
   *
   * ⚠️ AND IT CHANGES WHAT DESTRUCTION MEANS IN THE DEMO, which is the point. M06 makes disposal
   * ALWAYS dual control — the manager nominates, the DPO approves — so an office with no DPO
   * cannot complete a single disposal, and the screen that shows the chain had nothing to show.
   */
  | 'dpo';

/** The ONE definition of a demo actor's address. `ensureActor` creates the
 * account under it and `releaseActorsForHumanLogin` finds it again by it, so a
 * rename cannot leave the release hunting for accounts that no longer answer
 * to that name — which would strand them behind MFA, silently. */
export function actorEmail(orgSlug: string, key: ActorKey): string {
  return `demo.${key}@${orgSlug}.ibms.internal`;
}

export const ACTOR_ROLE_DEFS: ActorRoleDef[] = [
  {
    key: 'sales',
    role: RoleName.SALES_RELATIONSHIP_OFFICER,
    label: 'Sales Relationship Officer',
  },
  {
    key: 'placement',
    role: RoleName.PLACEMENT_TECHNICAL_OFFICER,
    label: 'Placement Technical Officer',
  },
  {
    key: 'policyCheck',
    role: RoleName.POLICY_CHECKING_OFFICER,
    label: 'Policy Checking Officer',
  },
  { key: 'claims', role: RoleName.CLAIMS_OFFICER, label: 'Claims Officer' },
  {
    key: 'finance',
    role: RoleName.FINANCE_COLLECTIONS_OFFICER,
    label: 'Finance & Collections Officer',
  },
  {
    key: 'compliance',
    role: RoleName.COMPLIANCE_OFFICER,
    label: 'Compliance Officer',
  },
  {
    key: 'manager',
    role: RoleName.BRANCH_DEPARTMENT_MANAGER,
    label: 'Branch / Department Manager',
  },
  /*
   * The SAME role, a different person — see the `managerApprover` note on `ActorKey`. The label
   * says «second» because it appears in the run's report and in the login list a presenter reads,
   * and two rows reading «Branch / Department Manager» would leave them unable to tell which
   * account to sign in as for which half of a two-person approval.
   */
  {
    key: 'managerApprover',
    role: RoleName.BRANCH_DEPARTMENT_MANAGER,
    label:
      'Branch / Department Manager (second — approves what the first reviewed)',
  },
  {
    key: 'admin',
    role: RoleName.SYSTEM_SECURITY_ADMINISTRATOR,
    label: 'System Security Administrator',
  },
  /*
   * THE OFFICE ADMINISTRATOR, added 2026-10-16 because two steps of this script were 403ing.
   *
   * Not in `RoleName` — see the note on `ActorRoleDef.role`. It is named as a string, which is what
   * `ensureRole` has always taken, and `ensureActor` mirrors the role out of the default office, where
   * the main seed creates it.
   *
   * It holds `insurer.create` and `insurer.deactivate`, which are the two the duplicate-name proof and
   * the deactivation step need, so neither of those steps grants anybody anything new.
   */
  {
    key: 'officeAdmin',
    role: 'OFFICE_ADMINISTRATOR',
    label: 'Office Administrator',
  },
  /*
   * See the `dpo` note on `ActorKey`. ⚠️ The label says what this account is FOR, because a
   * presenter reading the login list needs to know which of the twenty-two signs the approval half
   * of a destruction — and «Data Protection Officer» alone does not say that.
   */
  {
    key: 'dpo',
    role: RoleName.DATA_PROTECTION_OFFICER,
    label:
      'Data Protection Officer (approves destruction and holds the register)',
  },
];

export interface Actor {
  id: string;
  email: string;
  token: string;
  label: string;
  /** This actor's TOTP secret, generated by `enrolMfa` in this process and held only so
   *  `stepUpActor` can answer `@RequireStepUp()`. ⛔ Never printed, never written to the report,
   *  and deleted with the credential by `releaseActorsForHumanLogin`. */
  totpSecret: string;
  /** The four parts of THIS person's name — so the `Employee` row linked to this account is the
   *  same person rather than a second one. See `ensureActor`'s header. */
  nameParts: {
    given: string;
    father: string;
    grandfather: string;
    family: string;
  };
}
export type Actors = Record<ActorKey, Actor>;

/** The TOTP secret out of the `otpauth://` URI the enrolment endpoint
 * returns — the same one-liner every e2e spec uses. */
export function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error(`No secret in otpauth URI: ${uri}`);
  return match[1];
}

/**
 * Install a role into a demo office by MIRRORING the default office's row of the
 * same name — its display names, its security attributes, its `isSystem` flag,
 * and its permission grants.
 *
 * ## Why mirroring rather than a bare upsert
 *
 * This used to be a bare `role.upsert` that created the row with the machine
 * name in all three name fields and NO grants at all, relying on Phase 1's
 * migration having copied the grants across. That left a real drift: `seed.ts`
 * grants permissions to the DEFAULT organization's roles only, so every code
 * added after the demo office was created never reached it. It was measured, not
 * theorised — Office B's `SYSTEM_SECURITY_ADMINISTRATOR` was three codes behind
 * the grid (`employee.create`, `employee.update`, `role.update`), so the demo
 * office's administrator silently could not do things the default office's could.
 *
 * The default office is the right source because `preflight()` already refuses to
 * run without it, and because "the demo offices behave like the seeded one" is
 * exactly the property the demo exists to show.
 *
 * Grants are added, never removed: a role in a demo office that somehow holds
 * something extra keeps it rather than being silently narrowed mid-demo.
 */
export async function ensureRoleMirroringDefaultOffice(
  orgId: string,
  roleName: string,
): Promise<{ id: string }> {
  const template = await rawPrisma.role.findUnique({
    where: {
      organizationId_name: { organizationId: ORG_A_ID, name: roleName },
    },
    include: { permissions: { select: { permissionId: true } } },
  });
  if (!template) {
    throw new Error(
      `Role "${roleName}" does not exist in the default organization, so there is nothing to mirror into ${orgId}. ` +
        'Run `npm run db:seed` against the DEV .env first.',
    );
  }

  // Office A IS the template, so mirroring it onto itself is a no-op by
  // definition — but going through the same path keeps one code path for both
  // offices rather than a branch that only one of them exercises.
  const role = await rawPrisma.role.upsert({
    where: { organizationId_name: { organizationId: orgId, name: roleName } },
    update: {
      nameAr: template.nameAr,
      nameEn: template.nameEn,
      description: template.description,
      requiresMfaAlways: template.requiresMfaAlways,
      requiresHardwareToken: template.requiresHardwareToken,
      isSystem: template.isSystem,
    },
    create: {
      organizationId: orgId,
      name: roleName,
      nameAr: template.nameAr,
      nameEn: template.nameEn,
      description: template.description,
      requiresMfaAlways: template.requiresMfaAlways,
      requiresHardwareToken: template.requiresHardwareToken,
      isSystem: template.isSystem,
    },
  });

  for (const { permissionId } of template.permissions) {
    // `organizationId` named explicitly: on the raw client the column default
    // is NULL, which the composite FK to `Role(id, organizationId)` rejects
    // rather than accepting an unattributed grant.
    await rawPrisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId } },
      update: {},
      create: { organizationId: orgId, roleId: role.id, permissionId },
    });
  }
  return role;
}

/**
 * The rule for a NEW office: it gets an `OFFICE_ADMINISTRATOR` and no business
 * roles at all — its administrator defines whatever the office needs.
 *
 * This script and `packages/db/prisma/seed.ts` are the only two writers that
 * create an Organization anywhere in the codebase (verified: no endpoint, no
 * service, no screen). So the rule cannot live in a provisioning service that
 * does not exist; it lives in both writers, and
 * `office-administrator.e2e-spec.ts` asserts that an Organization without a role
 * granting `user.manage` is a defect. Whenever real org provisioning lands, it
 * therefore cannot ship without one.
 *
 * The demo office also gets its eight business roles, because the demo's whole
 * point is two offices running the same pipelines. That is not a contradiction of
 * the rule: the rule is about what a new office gets BY DEFAULT, and this script
 * is explicitly building a populated demo.
 */
export async function ensureOfficeAdministrator(orgId: string): Promise<void> {
  await ensureRoleMirroringDefaultOffice(orgId, 'OFFICE_ADMINISTRATOR');
}

/**
 * OWNER DECISION 211 ANSWER 5 (module 5) — office B's general quote-response period.
 *
 * `POST /rfqs` used to start every request on the schema's `@default(9)`. That default is gone:
 * the figure is a row in the per-office durations table, and a request for quotes in an office
 * with no row is REFUSED rather than given a number from the code. `db:seed` writes the default
 * office's row and migration `20270120130000` every office that existed when it ran — but on a
 * database built from nothing, office B is created by THIS seeder, after every migration.
 *
 * ⚠️ Without this, office B's whole chain would stop at the request for quotes: the exact
 * «stranded, not halted» state message 75 measured (20 opportunities and zero RFQs), arriving by
 * a different road.
 *
 * MIRRORED from the default office's row, the way `ensureRoleMirroringDefaultOffice` mirrors a
 * role — so this file types no figure, and an office A that changed its own period hands office
 * B the same one. Idempotent: an office that already holds a row for the process is left alone,
 * whatever its figure.
 */
export async function ensureQuoteResponsePeriod(orgId: string): Promise<void> {
  const PROCESS = 'rfq_quote_response';
  const held = await rawPrisma.slaPolicy.count({
    where: { organizationId: orgId, processType: PROCESS },
  });
  if (held > 0) return;
  const template = await rawPrisma.slaPolicy.findFirst({
    where: { organizationId: ORG_A_ID, processType: PROCESS, status: 'ACTIVE' },
    orderBy: { effectiveFrom: 'desc' },
  });
  if (!template) {
    throw new Error(
      `The default office holds no "${PROCESS}" duration, so there is nothing to mirror into ${orgId}. ` +
        'Run `npm run db:migrate:dev` and `npm run db:seed` against the DEV .env first.',
    );
  }
  await rawPrisma.slaPolicy.create({
    data: {
      organizationId: orgId,
      policyCode: template.policyCode,
      policyName: template.policyName,
      processType: template.processType,
      description: template.description,
      durationValue: template.durationValue,
      durationUnit: template.durationUnit,
      calendarType: template.calendarType,
      calendarOwner: template.calendarOwner,
      sourceType: template.sourceType,
      sourceReference: template.sourceReference,
      sourceDocument: template.sourceDocument,
      sourceSection: template.sourceSection,
      status: 'ACTIVE',
      createdByUserId: template.createdByUserId,
    },
  });
}

/**
 * OWNER DECISION 137 §9 — office B starts on the default durations, like any registered office.
 *
 * Office B is created by THIS seeder and not by the registration route, so it is given here what
 * a registration writes: every default row it does not already hold, none of them marked legal
 * (`officeDefaultDurationRows` — the one definition, shared with `office-registration.service`).
 * Runs AFTER `ensureQuoteResponsePeriod`, so the quote-response period stays the one mirrored
 * from office A. Idempotent, and it never touches a row the office already has.
 */
export async function ensureDefaultDurations(orgId: string): Promise<void> {
  const held = new Set(
    (
      await rawPrisma.slaPolicy.findMany({
        where: { organizationId: orgId },
        select: { processType: true },
      })
    ).map((row) => row.processType),
  );
  const author = await rawPrisma.slaPolicy.findFirst({
    where: { organizationId: ORG_A_ID },
    select: { createdByUserId: true },
  });
  if (!author) {
    throw new Error(
      'The default office holds no duration rows. Run `npm run db:seed` against the DEV .env first.',
    );
  }
  for (const { escalations, ...row } of officeDefaultDurationRows()) {
    if (held.has(row.processType)) continue;
    await rawPrisma.slaPolicy.create({
      data: {
        organizationId: orgId,
        ...row,
        createdByUserId: author.createdByUserId,
        escalations: {
          create: escalations.map((stage) => ({
            organizationId: orgId,
            ...stage,
          })),
        },
      },
    });
  }
}

/**
 * WALK 3, ROW 1 — a demo office is created by these seeders and not by the registration route, so
 * it is given the retention table a registration writes. Missing rows only.
 */
export async function ensureRetentionDefaults(orgId: string): Promise<void> {
  await ensureRetentionTemplate(rawPrisma, orgId);
  // Module 8 — and the eleven kinds of art. 16/ي/٨ a registration writes.
  await ensurePremiumCollectionBarredKinds(rawPrisma, orgId);
  // Closing stage 1 — and the owner's fourteen forms, which a registration plants too.
  await plantOfficeForms(rawPrisma, orgId);
}

/** Direct-Prisma account creation, exactly like `packages/db/prisma/seed.ts`'s
 * `ensureSampleUsers` and every e2e spec's cross-org fixtures: there is no
 * HTTP endpoint to create the FIRST account in an Organization once a second
 * Organization exists (`AuthService.signup` refuses once there is more than
 * one).
 *
 * Two flags decide whether this account can actually be used, and they pull in
 * OPPOSITE directions — which is why the account is reset here on every run
 * rather than created once and reused:
 *
 *   - `mustChangePassword` must be FALSE, or `AuthService.login` returns an
 *     onboarding token instead of a session (§4.3.1). The schema defaults it
 *     to true.
 *   - `mfaEnabled` must be FALSE **at login** — otherwise login returns an
 *     `mfaRequired` challenge rather than a session — and TRUE **for every
 *     request after it**, because `MfaRequiredGuard` is a global APP_GUARD
 *     that throws `MFA_REQUIRED` on `!user.mfaEnabled` for EVERY role, not
 *     just the three always-MFA ones.
 *
 * There is therefore no single value of `mfaEnabled` that works: the account
 * has to log in without MFA and then enrol over that session, which is exactly
 * what every e2e spec's `makeUser` does. On a re-run the actor already has
 * `mfaEnabled = true` from last time, so the reset below puts it back to the
 * only state login accepts, and the enrolment that follows raises it again.
 * Old `MfaCredential` rows are deleted rather than reused because their secret
 * is encrypted at rest and cannot be recovered here to generate a code from.
 */
/**
 * 🔴 ONE PERSON, ONE NAME — message 46 §2.4, and the mechanism is not what the brief says.
 *
 * ## What was actually measured, 2026-11-18
 *
 * The brief reports that the seed «writes a fresh random `fullName` on every run». It does not:
 * that write is inside the `if (!user)` branch below, and the update that follows re-hashes the
 * password and clears the MFA state without touching `fullName`. An actor's user row keeps the
 * name it was created with, across every re-run.
 *
 * The real defect is one layer over: **`seedEmployees` called `personName()` AGAIN** for each
 * Employee row and then linked that row to an actor through `userId`. So one account carried two
 * independently generated people — a three-part name on `User.fullName` and a different
 * four-part name on the linked `Employee`.
 *
 * ⚠️ AND THE SPLIT THE BRIEF POINTS AT IS A DECISION, NOT A DEFECT. `common/display-name.util.ts`
 * says in its own words that a register showing «who did this» resolves through the HR record
 * while an AUDIT ROW keeps the name as stored — *«rewriting them through a display rule would
 * make the trail disagree with the row it describes»* — and both halves are pinned by a test
 * with two committed plants. ⛔ So nothing in the product is touched here. The two names are made
 * to AGREE in the demo data, which is the seed's own bug and is where the brief's requirement
 * lands: *«the same name in every place a screen reads one»*.
 *
 * ⟶ `User.fullName` carries the FULL four-part composition, the same string `composeFullName`
 * builds server-side from the parts handed to `POST /employees`, so the two are byte-identical.
 *
 * Re-runs heal rather than drift: an account created by an earlier version holds a three-part
 * name, which is re-split and completed instead of being left disagreeing forever. No name part
 * in this script's pools contains a space (measured: 20/20/10/20 entries, zero), so splitting a
 * composed name back into its parts is unambiguous for data this script wrote.
 */
export function namePartsFromStoredFullName(
  stored: string,
): ReturnType<typeof personName> | undefined {
  const parts = stored.trim().split(/\s+/);
  if (parts.length !== 4) return undefined;
  return {
    given: parts[0],
    father: parts[1],
    grandfather: parts[2],
    family: parts[3],
    gender: 'M',
  };
}

export async function ensureActor(
  orgId: string,
  orgSlug: string,
  def: ActorRoleDef,
): Promise<{
  id: string;
  email: string;
  label: string;
  nameParts: ReturnType<typeof personName>;
}> {
  const email = actorEmail(orgSlug, def.key);
  let user = await rawPrisma.user.findFirst({
    where: { organizationId: orgId, email },
  });
  let nameParts: ReturnType<typeof personName> | undefined = user
    ? namePartsFromStoredFullName(user.fullName)
    : undefined;
  if (!user) {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
    nameParts = personName();
    user = await rawPrisma.user.create({
      data: {
        organizationId: orgId,
        // A person's name, not their job title. This used to read
        // `Demo ${def.label}` — so every demo account showed "Demo Sales
        // Relationship Officer" in the navbar, with initials to match, while
        // the linked Employee row held the real four-part Arabic name.
        //
        // ALL FOUR PARTS, so this is the same string `composeFullName` will build for the
        // Employee row linked to this account. Three parts here is what made one person two.
        fullName: `${nameParts.given} ${nameParts.father} ${nameParts.grandfather} ${nameParts.family}`,
        email,
        passwordHash,
        mustChangePassword: false,
        languagePreference: 'AR',
      },
    });
  }
  if (!nameParts) {
    // An account from before this change: a three-part name, or one edited by hand. Give it a
    // whole person rather than leaving the two records disagreeing for the life of the database.
    nameParts = personName();
    user = await rawPrisma.user.update({
      where: { id: user.id },
      data: {
        fullName: `${nameParts.given} ${nameParts.father} ${nameParts.grandfather} ${nameParts.family}`,
      },
    });
  }

  // Idempotent reset — see this function's header. Also re-asserts
  // `mustChangePassword: false` in case an earlier run (or an administrator)
  // left the account owing a password change.
  //
  // AND re-hashes the password, which the create branch above cannot do for an account that
  // already exists. Accounts are looked up by a FIXED email and reused, so without this a run with
  // a different `DEMO_PASSWORD` would print credentials that do not work — the script would be
  // claiming something untrue about sixteen accounts, and the person reading the output has no way
  // to tell. Rehashing every run costs one bcrypt per actor and makes the printed password the
  // real one by construction.
  await rawPrisma.mfaCredential.deleteMany({ where: { userId: user.id } });
  user = await rawPrisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
      mfaEnabled: false,
      mustChangePassword: false,
      lockedUntil: null,
      failedLoginAttempts: 0,
    },
  });

  const role = await ensureRoleMirroringDefaultOffice(orgId, def.role);
  const existingGrant = await rawPrisma.userRoleAssignment.findFirst({
    where: { userId: user.id, roleId: role.id, revokedAt: null },
  });
  if (!existingGrant) {
    await rawPrisma.userRoleAssignment.create({
      data: { organizationId: orgId, userId: user.id, roleId: role.id },
    });
  }
  return { id: user.id, email, label: def.label, nameParts };
}

export async function loginActor(
  app: INestApplication<App>,
  email: string,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: DEMO_PASSWORD });
  if (res.status !== 200) {
    throw new Error(
      `Login failed for ${email} -> ${res.status}: ${JSON.stringify(res.body)}`,
    );
  }
  const body = res.body as {
    accessToken?: string;
    mfaRequired?: boolean;
    outcome?: string;
  };
  if (!body.accessToken) {
    throw new Error(
      `Login for ${email} returned no session (${JSON.stringify(body)}) — ` +
        `ensureActor's reset of mfaEnabled/mustChangePassword did not take effect.`,
    );
  }
  return body.accessToken;
}

/** Enrol TOTP over the session just issued, so the account clears the global
 * `MfaRequiredGuard` on every subsequent call. Both enrolment endpoints are
 * `@SkipMfaRequired()`, which is what makes this bootstrap possible at all —
 * they are the only two routes reachable by an enrolled-but-not-yet-verified
 * account. The session token issued BEFORE enrolment stays valid afterwards
 * (same as every e2e spec), so nothing needs to log in twice. */
export async function enrolMfa(
  app: INestApplication<App>,
  token: string,
): Promise<string> {
  const enroll = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(token));
  if (enroll.status < 200 || enroll.status >= 300) {
    throw new Error(
      `MFA enrol failed -> ${enroll.status}: ${JSON.stringify(enroll.body)}`,
    );
  }
  const { credentialId, otpAuthUri } = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  const secret = secretFromOtpAuthUri(otpAuthUri);
  const verify = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(token))
    .send({
      credentialId,
      code: authenticator.generate(secret),
    });
  if (verify.status < 200 || verify.status >= 300) {
    throw new Error(
      `MFA verify failed -> ${verify.status}: ${JSON.stringify(verify.body)}`,
    );
  }
  /*
   * ⚠️ RETURNED RATHER THAN DISCARDED, SO A STEP-UP ROUTE IS REACHABLE AT ALL — see `stepUpActor`.
   * It was already generated in this process; the change is that the caller keeps it in memory
   * until `releaseActorsForHumanLogin` deletes the credential it belongs to.
   *
   * ⛔ IT IS NEVER PRINTED, NEVER WRITTEN AND NEVER RETURNED TO A CALLER OUTSIDE THIS FILE'S OWN
   * `Actors` MAP. A TOTP secret is credential material: the run's report, the tally and every
   * `console.log` in this directory are read by a person and copied into a chat, and one of them
   * carrying this string is the only way this change could cost anything.
   */
  return secret;
}

/**
 * Re-prove this actor's password and code, so the next call clears `@RequireStepUp()`.
 *
 * 🔴 WITHOUT THIS, THREE ROUTE GROUPS ARE UNREACHABLE FROM EVERY SEEDER. `StepUpGuard` asks
 * `SessionService.isStepUpFresh(sessionId)` and refuses otherwise, and `enrolMfa` used to throw
 * the one secret away that could answer it — so `POST /disposal-batches/:id/dpo-approve`,
 * `/endorsements/:id/apply` and the planning export could not be driven at all. The demo was
 * missing the APPROVAL half of M06's dual control for that reason and no other.
 *
 * ⚠️ IT RE-PROVES THE PASSWORD TOO, because `/auth/step-up` verifies both — which is also why this
 * takes `DEMO_PASSWORD` from the same place `loginActor` does rather than inventing one.
 */
export async function stepUpActor(
  app: INestApplication<App>,
  actor: Actor,
): Promise<void> {
  const ask = () =>
    request(app.getHttpServer())
      .post('/auth/step-up')
      .set(bearer(actor.token))
      .send({
        password: DEMO_PASSWORD,
        code: authenticator.generate(actor.totpSecret),
      });
  let res = await ask();
  if (res.status === 401) {
    // A code is taken once. This person has already used the one of this half minute.
    await new Promise((done) =>
      setTimeout(done, 30_000 - (Date.now() % 30_000) + 500),
    );
    res = await ask();
  }
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      /* ⛔ The body, never the code or the secret. */
      `Step-up failed for ${actor.email} -> ${res.status}: ` +
        `${JSON.stringify(res.body)}`,
    );
  }
}

/**
 * Hand the actor accounts back in a state a HUMAN can log into.
 *
 * The enrolment above exists only so the script's own HTTP calls clear
 * `MfaRequiredGuard`. Its TOTP secret is generated inside this process and
 * never shown to anyone, so leaving `mfaEnabled = true` at the end would put
 * every demo account behind a six-digit prompt that nobody alive can answer —
 * the accounts would be permanently locked out, which for a script whose whole
 * purpose is "log in and demo the screens" is the opposite of working.
 *
 * So MFA is switched back off and the credential deleted once the seeding is
 * done. That is the same state `packages/db/prisma/seed.ts` leaves its sample
 * users in, and it is a state the app has a real path out of: `/auth/me` and
 * both TOTP-enrolment endpoints are `@SkipMfaRequired()`, so a demo user logs
 * in with the password alone, lands on `/settings/security`, scans the QR and
 * enrols their own authenticator. Every other screen 403s until they do —
 * which is Part II §4.3.2's forced-enrolment rule doing its job, not a fault.
 *
 * Two things about HOW this runs are load-bearing, and both are here because
 * the first version got them wrong and handed back sixteen unusable accounts.
 *
 * It runs after the whole seed, never at the end of the happy path. An actor
 * is locked from the moment `enrolMfa` returns, so every line between there
 * and here is a window in which a throw strands eight real accounts — and
 * `seedOrganization`'s caller catches office-level failures and carries on,
 * so that damage would surface as one line about an office and never as "and
 * nobody can sign in any more".
 *
 * It finds the accounts by EMAIL rather than from the in-memory `Actors` map.
 * That map holds only the actors whose whole create-login-enrol attempt
 * succeeded, and `enrolMfa` is two HTTP calls: an actor that enrolled and then
 * failed to verify owns a credential the map never recorded. Keying on the
 * address the account is created under reaches those too, and reaches an
 * office whose seeding never started.
 */
export async function releaseActorsForHumanLogin(): Promise<void> {
  for (const { orgId, orgSlug } of EVERY_DEMO_OFFICE) {
    const emails = ACTOR_ROLE_DEFS.map((def) => actorEmail(orgSlug, def.key));
    const users = await rawPrisma.user.findMany({
      where: { organizationId: orgId, email: { in: emails } },
      select: { id: true },
    });
    if (users.length === 0) continue;
    const ids = users.map((u) => u.id);
    await rawPrisma.mfaCredential.deleteMany({
      where: { userId: { in: ids } },
    });
    await rawPrisma.user.updateMany({
      where: { id: { in: ids } },
      data: { mfaEnabled: false, mustChangePassword: false },
    });
  }
}

/** The post-condition the release above never had: every demo actor that would
 * still meet a prompt it cannot answer. Checked at the end of every run and
 * treated as a failure, because the damage is otherwise silent — a run can
 * report "1,292 rows, 0 failures" and hand back sixteen accounts nobody can
 * sign into, which is exactly what happened once. */
export async function findLockedDemoActors(): Promise<string[]> {
  const locked: string[] = [];
  for (const { orgId, orgSlug } of EVERY_DEMO_OFFICE) {
    const emails = ACTOR_ROLE_DEFS.map((def) => actorEmail(orgSlug, def.key));
    const users = await rawPrisma.user.findMany({
      where: { organizationId: orgId, email: { in: emails } },
      select: {
        id: true,
        email: true,
        mfaEnabled: true,
        mustChangePassword: true,
      },
    });
    const credentials = await rawPrisma.mfaCredential.findMany({
      where: { userId: { in: users.map((u) => u.id) } },
      select: { userId: true },
    });
    const credentialled = new Set(credentials.map((c) => c.userId));
    for (const user of users) {
      if (
        user.mfaEnabled ||
        user.mustChangePassword ||
        credentialled.has(user.id)
      ) {
        locked.push(user.email);
      }
    }
  }
  return locked;
}

export async function ensureActors(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  tally: Tally,
): Promise<Actors> {
  const actors = {} as Actors;
  for (const def of ACTOR_ROLE_DEFS) {
    // Create + login as ONE attempt: if either half fails, this actor is
    // simply absent from `actors` (logged, not fatal) rather than the whole
    // script crashing on an unhandled rejection from a bare `loginActor` call.
    const actor = await attempt(tally, 'actor', async () => {
      const created = await ensureActor(orgId, orgSlug, def);
      const token = await loginActor(app, created.email);
      // Without this every later call from this actor 403s MFA_REQUIRED.
      const totpSecret = await enrolMfa(app, token);
      return {
        id: created.id,
        email: created.email,
        token,
        label: created.label,
        totpSecret,
        nameParts: created.nameParts,
      };
    });
    if (actor) actors[def.key] = actor;
  }
  return actors;
}

// ---------------------------------------------------------------------------
// Insurers (global InsurerMaster + one Insurer relationship per Organization)
// ---------------------------------------------------------------------------

export interface OrgInsurer {
  id: string;
  /** NULL for a company this office registered itself — the case the insurer feature exists for.
   *  Widened from `string` when local insurers were added to the demo data. */
  insurerMasterId: string | null;
  name: string;
  lines: string[];
}

/** No HTTP endpoint creates Insurer/InsurerMaster (confirmed against
 * `organization`/`insurer-master` controllers) — every e2e fixture
 * (`test/insurer-fixture.ts`) writes them directly via Prisma. Masters are
 * global (Part I §5 — "one row per real company, shared across offices"),
 * so they are upserted once and then given one `Insurer` relationship row
 * PER Organization, exactly like `tenant-isolation.e2e-spec.ts`'s "an
 * insurer form mapped once serves every office" test. */
/**
 * Attaches the MANAGED lines an insurer writes, and the company-level facts the directory shows.
 *
 * Both were missing until now, and their absence was visible on screen: every insurer card read
 * "no lines recorded yet", and the cross-office directory had nothing to display but a name —
 * no structure, no switchboard, no mailbox. The line strings are resolved to catalogue ids
 * through `lineCodeForProgrammeLine`, so this script does not carry a second copy of "which
 * catalogue line is `Motor Fleet`".
 *
 * A line string with no mapping is SKIPPED and counted, never guessed: an insurer described
 * against a line the catalogue does not have would be invisible to the directory's line filter,
 * which is the one question that screen exists to answer.
 */
export async function attachCompanyFactsAndLines(
  insurerId: string,
  orgId: string,
  lines: string[],
  tally: Tally,
  /**
   * The company's own English name — message 69, so `companyEmail` and `companyWebsite` can say
   * who the company IS. Both callers already hold it; it is a parameter rather than a second read
   * of the row this function is about to update.
   */
  legalName: string,
): Promise<void> {
  const codes = lines
    .map((l) => ({ line: l, code: lineCodeForProgrammeLine(l) }))
    .filter((x) => {
      if (x.code === null) {
        tally.errors.push(
          `insurer line "${x.line}" has no catalogue code — skipped`,
        );
        return false;
      }
      return true;
    });
  const catalogue = await rawPrisma.insuranceLine.findMany({
    where: { code: { in: codes.map((c) => c.code as string) } },
    select: { id: true, code: true },
  });
  const idByCode = new Map(catalogue.map((l) => [l.code, l.id]));

  await rawPrisma.insurer.update({
    where: { id: insurerId },
    data: {
      // COMPANY-level only — these are the fields the directory is allowed to show. The
      // relationship-level terms (credit days, rating, named contacts) are set separately and
      // never cross an office boundary.
      structure: pick(['CONVENTIONAL', 'TAKAFUL', 'TAKAFUL_WINDOW'] as const),
      companyPhone: `+962 6 5${String(100000 + Math.floor(Math.random() * 899999)).slice(0, 6)}`,
      // Message 69 — the company's own name rather than eight characters of its row id.
      companyEmail: `info@${readableMailDomain(legalName)}`,
      companyWebsite: readableMailDomain(legalName),
      companyCorrespondenceAddress: pick([
        'عمان - شارع الملكة رانيا',
        'عمان - العبدلي',
        'إربد - شارع الجامعة',
      ]),
    },
  });

  for (const { code } of codes) {
    const lineId = idByCode.get(code as string);
    if (!lineId) continue;
    const already = await rawPrisma.insurerOfferedLine.findFirst({
      where: { insurerId, insuranceLineId: lineId },
    });
    if (already) continue;
    await rawPrisma.insurerOfferedLine.create({
      data: { organizationId: orgId, insurerId, insuranceLineId: lineId },
    });
    bump(tally, 'created', 'insurerOfferedLine');
  }
}

/**
 * Stops the office dealing with ONE insurer that has live commitments behind it.
 *
 * Without this the deactivation screen is demonstrable but meaningless: an insurer with nothing
 * outstanding shows five zeroes, and the whole point of that screen is the two policy counts —
 * cover still running, versus work the INSURER still owes. Both need real rows.
 *
 * Chosen AFTER the pipeline, and chosen as an insurer that actually holds policies, because
 * deactivating an unused one proves nothing. Driven through the real endpoint rather than an
 * `isActive = false` write: that endpoint records the act with its impact counts in the audit
 * trail, and a direct write would produce a deactivated insurer with no record of who or why —
 * which is exactly the difference the feature is built around.
 */
/**
 * Proves the sentence `docs/first-run.md` puts in front of a person: register this spelling in this
 * office and the system refuses it.
 *
 * Asserted here rather than trusted because the refusal depends on a chain no reader can see — a
 * database-side `canonical_name_key()`, a STORED generated column, and a per-office unique index —
 * and any link in it could change without the instruction changing. A walkthrough step that has
 * quietly stopped being true is worse than a missing one: she would conclude the name matching does
 * not work, when what broke was the sentence.
 *
 * Runs in office A only, which is where the doc sends her.
 */
export async function proveDuplicateSpellingIsRefused(
  app: INestApplication<App>,
  adminToken: string,
): Promise<void> {
  const res = await request(app.getHttpServer())
    .post('/insurers')
    .set(bearer(adminToken))
    .send({
      legalName: DUPLICATE_SPELLING_DEMO.attempt,
      legalNameAr: DUPLICATE_SPELLING_DEMO.attemptAr,
      // `structure`, `companyPhone` and `companyEmail` are REQUIRED by `RegisterInsurerDto` on
      // both registration paths. Sending only the two names — which is what the first version of
      // this function did — is a 400 from the ValidationPipe, and the collision check never runs:
      // the assertion then reports "the refusal did not come" about a request the endpoint never
      // considered. Found by running the seed, which is the only way it could have been found.
      structure: 'CONVENTIONAL',
      companyPhone: '+962 6 000 0000',
      companyEmail: 'duplicate.check@example.invalid',
    });

  if (res.status !== 409) {
    recordBrokenPromise(
      [
        `The walkthrough promises that registering ${JSON.stringify(DUPLICATE_SPELLING_DEMO.attempt)} in office A is refused`,
        `because ${JSON.stringify(DUPLICATE_SPELLING_DEMO.collidesWith)} is already registered there, but POST /insurers answered`,
        `${res.status}, not 409: ${JSON.stringify(res.body)}.`,
        'Either the canonical name key changed, or the office A seed no longer holds the colliding',
        'name, or this request never reached the collision check at all — a 400 means the payload',
        'itself was refused by the DTO.',
        'Fix the step in docs/first-run.md (§ the duplicate she is asked to try) before this seed is used for a demo.',
      ].join(' '),
    );
    return;
  }

  // A 409 is the right status for several distinct collisions on this endpoint, so check it is THIS
  // one: the message names the spelling that was attempted, and points at reactivation because an
  // insurer is never deleted and the existing row may be one the office deactivated. Both
  // properties are pinned independently by `insurer-crud.e2e-spec.ts`, so this stays a check on the
  // demo rather than a second copy of that test.
  const message = String((res.body as { message?: unknown }).message ?? '');
  const namesTheAttempt = message
    .toLowerCase()
    .includes(DUPLICATE_SPELLING_DEMO.attempt.toLowerCase());
  if (!namesTheAttempt || !message.includes('reactivate')) {
    recordBrokenPromise(
      [
        'POST /insurers refused with 409, but not recognisably for the name collision the walkthrough',
        `describes — the message neither quotes ${JSON.stringify(DUPLICATE_SPELLING_DEMO.attempt)} nor mentions reactivation:`,
        JSON.stringify(res.body),
      ].join(' '),
    );
    return;
  }
  console.log(
    `  - duplicate-spelling demo verified: ${JSON.stringify(DUPLICATE_SPELLING_DEMO.attempt)} -> 409`,
  );
}

/**
 * MODULE 0-ب ITEM (c) — give this office a licence term, so its pipelines are not refused.
 *
 * ## WHY THIS EXISTS, AND WHY IT IS NOT A WEAKENED GUARD
 *
 * All fifteen of office B's pipelines were refused by the art. 21/a/9 gate: an office with no licence
 * term on record may not place new business. **The guard is right and is untouched.** What was wrong
 * is that office B had no term, which is an ORDER problem rather than a design one:
 * `ensureBrokerLicenseTerms` in the main seed covers EVERY brokerage office
 * (`findMany({ type: 'BROKERAGE_OFFICE' })`) and is idempotent — but it runs during `db:seed`, when
 * office B does not exist yet, and `seed:demo` then created the office and never gave it one.
 *
 * ## WHY A TERM RATHER THAN A DOCUMENTED ABSENCE
 *
 * The alternative was to declare office B deliberately unlicensed so the owner meets the guard on
 * purpose. Rejected, for three measured reasons:
 *
 *   1. This script's own INTENT is fifteen pipelines in office B. Declaring the absence would mean
 *      rewriting what the seed is for, not documenting what it does.
 *   2. `docs/phase-2-walkthrough.md` routes entries 1-4 and 9 to office B precisely because office A's
 *      accounts are MFA-bound, and its literal values are written for office B. With no policies,
 *      invoices or claims there, those entries can be walked in neither office.
 *   3. The guard is already demonstrable without sacrificing an office: `/regulatory-compliance`
 *      renders the no-term state, and a reader who wants to meet the refusal can mark a term lapsed.
 *
 * ## THROUGH THE REAL ROUTE, AS THE COMPLIANCE OFFICER
 *
 * `POST /broker-license` requires `license.manage`, held by COMPLIANCE_OFFICER — an actor this script
 * already creates. So this grants nobody anything new either. Going over HTTP rather than writing the
 * row directly is this script's standing rule, and it matters here: the route is what attaches the
 * certificate `Document` and writes the audit row, and a direct insert would produce a licence with
 * no evidence behind it — the exact thing the NOT NULL certificate column exists to prevent.
 *
 * The placeholder is unmistakable, following the main seed's own convention: a `CBJ-DEMO-` number and
 * a certificate named so it cannot be read as a real filing. Three calendar years ending 31 December
 * (art. 10/b), derived from the current year so a later run cannot seed an already-expired term.
 */
/** Slug -> organization id, derived from `DEMO_ORGS` so the two cannot drift. This script's
 *  own `orgSlug` is NOT the database `subdomain` — office A's subdomain is `default`. */
export const DEMO_ORG_ID_BY_SLUG: Record<string, string> = Object.fromEntries(
  /*
   * ⚠️ `EVERY_DEMO_OFFICE`, NOT `DEMO_ORGS` — AND THIS LINE IS WHY THE MAP EXISTS AT ALL.
   *
   * `applyDemoLicenceValues` reports a count of zero rather than failing when the slug resolves
   * to nothing, which is the recorded defect this map was built to close: office A's licence read
   * `CBJ-SEED-DEFAULT` through a whole green run. Office C is a demo office with a demo licence
   * number, so leaving it out would reproduce that silence one office over.
   */
  EVERY_DEMO_OFFICE.map((o) => [o.orgSlug, o.orgId]),
);

/**
 * 🔴 OWNER DECISION 158 TABLE ك — THE DEMO OFFICES' LICENCE NUMBER SAYS IT IS A DEMO.
 *
 * Item 12 was left to this session's judgement («اختار الاحسن برأيك»), and the paper records
 * the reasoning: the number is PRINTED ON THE CERTIFICATE under the office name (decision 153
 * ruling 2), and the presenter may open that certificate in front of the brokers. A number
 * that says «تجريبي» is safer than one that looks like a real CBJ licence.
 *
 * ⛔ `packages/db/prisma/seed.ts` IS NOT TOUCHED. `CBJ-SEED-<subdomain>` is what a REAL
 * install's placeholder term carries, and changing it would put a demo word into every office
 * anybody ever creates. The demo seeder puts demo values on its own two offices, which is the
 * whole division her «ما لا يتغيّر» section draws.
 *
 * ⚠️ A SLUG NOT IN THIS MAP KEEPS THE OLD GENERATED NUMBER rather than taking a demo one by
 * default: the two demo offices are named, and a third office added later is not silently
 * stamped «تجريبي».
 */
/** ⛔ A literal, like `EVERY_DEMO_OFFICE`'s entry — `seed-demo-office-c.ts` imports THIS file. */
const ORG_C_SLUG = 'office-c';

export const DEMO_LICENCE_NUMBER: Record<string, string> = {
  [ORG_A_SLUG]: 'تجريبي/001',
  [ORG_B_SLUG]: 'تجريبي/002',
  /*
   * 🔴 OFFICE C — THE THIRD IN HER OWN SERIES, AND IT IS RECORDED AS A QUESTION.
   *
   * Decision 158 table ك names «تجريبي/001» and «تجريبي/002»; decision 220 created a third demo
   * office and did not name its licence. ⚠️ So this VALUE is the engineer continuing her series,
   * not a value she wrote — and `docs/questions-for-owner-message-79.md` records it with the
   * default built, which is this repository's own shape for an empty cell.
   *
   * ⛔ AND THE FALLBACK WAS NOT LEFT IN PLACE. Without a row here the office takes
   * `CBJ-DEMO-OFFICE-C-<year>`, and decision 158's own reasoning refuses exactly that: the number
   * is PRINTED ON THE CERTIFICATE under the office name (decision 153 ruling 2), the presenter may
   * open one in front of the brokers, and «a number that says تجريبي is safer than one that looks
   * like a real CBJ licence». A generated `CBJ-…` is the second kind.
   */
  [ORG_C_SLUG]: 'تجريبي/003',
  // The owner's own value (module 15's message, «Left from module 13» item 8).
  'office-d': 'تجريبي/004',
};

/** The certificate every demo licence term is filed with. It says what it is inside. */
const DEMO_LICENCE_CERTIFICATE = Buffer.from(
  '%PDF-1.4\n% ورقة تجريبية (وهمية) — ليست شهادة ترخيص حقيقية\n%%EOF\n',
  'utf8',
);

/** Table ك's third row — the scope text, on both demo offices. */
export const DEMO_LICENCE_SCOPE = 'وساطة تأمين عامّة (بيانات تجريبية)';

/**
 * 🔴 OWNER DECISION 158 TABLE ك ON AN OFFICE THAT ALREADY HAS A TERM — AND A RUN FOUND THIS.
 *
 * `ensureBrokerLicenseTermForOffice` returns early when the office already holds a term, which
 * is right: a second term would change which one `pickCurrentTerm` calls current. But office A
 * ALWAYS holds one by then — `db:seed`'s `ensureBrokerLicenseTerms` gives every brokerage
 * office a placeholder — so the early return meant the demo number was applied to office B and
 * NEVER to office A.
 *
 * ⚠️ MEASURED ON A REAL RUN FROM AN EMPTY DATABASE, not reasoned about: after the whole seeder
 * finished, office A's licence still read `CBJ-SEED-DEFAULT` and only office B carried
 * «تجريبي/002». Every static check passed — the paper's values ARE in the file, which is all a
 * source-reading test can see. This is message 46's own lesson arriving again: run the seeder
 * before believing it.
 *
 * ⟶ So the demo values are applied to the TERM THAT IS ALREADY THERE rather than by creating a
 *   second one. ⛔ Nothing else on the row is touched: not the dates, not the certificate, not
 *   the renewal fields that office B's expiry path writes.
 *
 * ⛔ AND ONLY FOR A SLUG IN THE MAP. An office this seeder did not create keeps whatever its
 * licence says.
 *
 * 🔴 IT ADDRESSES THE OFFICE BY ID, AND THE FIRST VERSION DID NOT — WHICH A SECOND RUN CAUGHT.
 *
 * `orgSlug` is THIS SCRIPT'S OWN name for an office (`office-a`, `office-b`); the database
 * `subdomain` is `default` and `demo-office-b`. A `where: { organization: { subdomain:
 * orgSlug } }` therefore matched NOTHING for either, and `updateMany` reports a count of zero
 * rather than failing — so the run stayed green and office A's licence still read
 * `CBJ-SEED-DEFAULT`. ⟶ Addressing by `organizationId` is the only shape where a wrong key
 * cannot look like a successful no-op; `DEMO_ORG_ID_BY_SLUG` is derived from `DEMO_ORGS` so the
 * two cannot drift.
 */
export async function applyDemoLicenceValues(
  orgSlug: string,
  tally: Tally,
): Promise<void> {
  const licenseNumber = DEMO_LICENCE_NUMBER[orgSlug];
  const organizationId = DEMO_ORG_ID_BY_SLUG[orgSlug];
  if (licenseNumber === undefined || organizationId === undefined) return;
  const updated = await rawPrisma.brokerLicense.updateMany({
    where: { organizationId },
    data: { licenseNumber, scopeOfAuthorization: DEMO_LICENCE_SCOPE },
  });
  if (updated.count > 0) bump(tally, 'created', 'demoLicenceNumberApplied');
}

export async function ensureBrokerLicenseTermForOffice(
  app: INestApplication<App>,
  orgSlug: string,
  complianceToken: string,
  tally: Tally,
  /** The day the office was licensed already. ⚠️ A term begins on the first of January: a suspension of last
   * December is not an act on a term that began this year. */
  licensedOn: Date = new Date(),
): Promise<void> {
  const existing = await request(app.getHttpServer())
    .get('/broker-license')
    .set(bearer(complianceToken));
  if (existing.status === 200) {
    const body = existing.body as { terms?: unknown[] };
    // Idempotent, like the seeder it stands in for: a second run must not append a second term,
    // which would also change which term `pickCurrentTerm` calls current.
    if (Array.isArray(body.terms) && body.terms.length > 0) {
      await applyDemoLicenceValues(orgSlug, tally);
      return;
    }
  }

  const year = licensedOn.getUTCFullYear();
  try {
    const certificate = await request(app.getHttpServer())
      .post('/papers')
      .set('Authorization', `Bearer ${complianceToken}`)
      .attach('file', DEMO_LICENCE_CERTIFICATE, {
        filename: `not-a-real-cbj-document--demo-seed-${orgSlug}.pdf`,
        contentType: 'application/pdf',
      });
    if (certificate.status !== 201)
      throw new Error(
        `the certificate was not stored (${certificate.status}): ${JSON.stringify(certificate.body)}`,
      );
    await postAs(app, complianceToken, '/broker-license', {
      licenseNumber:
        DEMO_LICENCE_NUMBER[orgSlug] ??
        `CBJ-DEMO-${orgSlug.toUpperCase()}-${year}`,
      scopeOfAuthorization: DEMO_LICENCE_SCOPE,
      issuedAt: new Date(Date.UTC(year, 0, 1)).toISOString(),
      expiresAt: new Date(Date.UTC(year + 2, 11, 31)).toISOString(),
      certificatePaperId: (certificate.body as { id: string }).id,
    });
    bump(tally, 'created', 'brokerLicenseTerm');
  } catch (err) {
    tally.errors.push(
      `could not record a licence term for ${orgSlug}: ${(err as Error).message}. ` +
        'Every pipeline in this office will be refused by the art. 21/a/9 gate, which is the guard ' +
        'working — the missing term is the defect, not the refusal.',
    );
  }
}

/**
 * 🔴 OFFICE B'S LICENCE HAS EXPIRED, THE RENEWAL IS FILED AND PROVEN, AND NOBODY HAS DECLARED —
 * message 46 §2.2.
 *
 * ## The state this reaches, and why it is the interesting one
 *
 * `deriveRenewalUnderStudy` returns `AWAITING_DECLARATION` when four things hold: the term is past
 * its printed expiry, the renewal was filed on time (art. 11's 45 days), the filing proof and the
 * Central Bank's reference are both attached, and no deficiency notice or renewal refusal has
 * landed since. The ONLY thing missing is the standing declaration — and `license-renewal.declare`
 * is held by NO role, by OWNER DECISION 131.
 *
 * So every issuance in office B is refused with decision 136(ب)'s own sentence, which tells the
 * employee what is missing and who to see rather than «your licence expired». The presenter then
 * creates a role, grants the code in front of the brokers, assigns it and declares — and issuance
 * opens. ⛔ **No seeded role holds that code** (decision 151 ruling 6: «لا يُزرَع دور يحملها»);
 * the live grant IS the demonstration, and seeding it would delete the thing being shown.
 *
 * ## Why it runs AFTER office B is seeded, and why office A is untouched
 *
 * An office past expiry with no declaration issues nothing — so running this before the pipelines
 * would refuse every one of them and leave office B with no policies, no invoices and no claims.
 * That is the exact failure `ensureBrokerLicenseTermForOffice`'s own header records from the other
 * direction. Office A keeps a valid term so the rest of the demonstration is not blocked.
 *
 * ## What is written through Prisma, and why
 *
 * The EXPIRY is moved directly. There is no route that expires a licence and there should not be:
 * a term expires by the passage of time, not by anybody's act, and an endpoint that could expire
 * one on demand would be a way to disable an office. This script's documented rule applies — HTTP
 * where an endpoint exists, Prisma where none does, with the reason named.
 *
 * The FILING and its proof go through `POST /broker-license/renewal-requested`, the real route, on
 * the real `license.manage` permission. The proof `Document` is written through Prisma because no
 * endpoint creates a bare document either — the same reason every `Insurer` row here is.
 */
export async function expireOfficeLicenceAwaitingDeclaration(
  app: INestApplication<App>,
  summary: OrgSeedSummary,
  tally: Tally,
): Promise<void> {
  const compliance = summary.actors.compliance;
  if (!compliance) {
    tally.errors.push(
      `[expiredLicence] ${summary.orgSlug} has no compliance actor, so its licence could not be ` +
        'put past expiry — the whole §2.2 demonstration is missing from this run.',
    );
    return;
  }

  /*
   * ⚠️ EVERY TERM MOVES, NOT JUST THE LATEST — the lesson `license-renewal-awaiting-declaration.
   * e2e-spec.ts` paid for.
   *
   * `pickCurrentTerm` chooses among ALL of an office's terms, so expiring one only promotes the
   * next. Measured 2026-11-18, dev holds exactly ONE term per office and db-test holds 51 for its
   * one office — so the single-term assumption is true here today and is not a property of the
   * schema. The whole series is SHIFTED by one interval, which keeps its relative order intact
   * and therefore keeps `pickCurrentTerm`'s answer predictable whatever the count.
   */
  const terms = await rawPrisma.brokerLicense.findMany({
    where: { organizationId: summary.orgId },
    orderBy: { expiresAt: 'desc' },
  });
  if (terms.length === 0) {
    tally.errors.push(
      `[expiredLicence] ${summary.orgSlug} has no licence term to expire.`,
    );
    return;
  }

  // Already in the state: a re-run must not try to file twice (the route is write-once and
  // answers 409), and must not move the expiry again.
  if (terms.some((t) => t.renewalProofDocumentId !== null)) {
    bump(tally, 'created', 'expiredLicenceAlreadyInPlace');
    return;
  }

  /*
   * 🔴 MESSAGE 53 §2 ITEM 6 — THE EXPIRY LANDS ON A 31 DECEMBER, AND THE ISSUE DATE MOVES WITH IT.
   *
   * This used to shift the expiry to «thirty days ago», which on the walk was 25/10/2026 — and
   * the licence screen then showed TWO yellow warnings reading «تاريخ الانتهاء المُدخل ليس
   * الحادي والثلاثين من كانون الأول…», on the screen the presenter's whole demonstration happens
   * on.
   *
   * ⟶ AND THEY WERE RIGHT. Art. 10/b: «يُمنح الترخيص لمدة ثلاث سنوات ميلادية تنتهي في الحادي
   *   والثلاثين من شهر كانون الأول», and `expiryMatchesThreeYearTerm` asks exactly whether
   *   `expiresAt === Date.UTC(issuedAt.year + 2, 11, 31)`. The term was CREATED satisfying that
   *   (1 January to 31 December two years on) and this function then moved ONE of the two dates.
   *   So the warning was not a cosmetic problem with the screen — it was a true statement about
   *   data this seed had made inconsistent.
   *
   * ⛔ SO BOTH DATES MOVE. The expiry goes to the most recent 31 December strictly in the past
   * and the issue date to the 1 January three calendar years before it, which is the relation
   * art. 10/b states. The licence still reads «منتهي», the filing is still inside art. 11's
   * window, and the declaration still lifts the block — all three measured by
   * `licence-demo-dates.spec.ts`.
   *
   * ⚠️ AND THE WHOLE SERIES STILL SHIFTS BY ONE INTERVAL, which is the lesson
   * `license-renewal-awaiting-declaration.e2e-spec.ts` paid for: `pickCurrentTerm` chooses among
   * ALL of an office's terms, so moving one only promotes the next. Each term's issue date is
   * re-derived from its OWN new expiry, so a many-term series keeps both its order and art. 10/b.
   */
  /*
   * The most recent 31 December STRICTLY in the past, which is always last year's: this year's
   * has either not arrived or is today, and today is not past. Written as one expression rather
   * than a ternary over the two cases, because both answers are the same and a ternary that
   * returns one value twice reads as though it had found a distinction.
   */
  const targetExpiry = new Date(
    Date.UTC(new Date().getUTCFullYear() - 1, 11, 31),
  );
  const shiftMs = terms[0].expiresAt.getTime() - targetExpiry.getTime();
  if (shiftMs <= 0) {
    // Already past expiry with nothing filed — leave the dates alone and just file.
    bump(tally, 'created', 'expiredLicenceAlreadyPastExpiry');
  } else {
    for (const t of terms) {
      const expiresAt = new Date(t.expiresAt.getTime() - shiftMs);
      await rawPrisma.brokerLicense.update({
        where: { id: t.id },
        data: {
          expiresAt,
          // Art. 10/b, re-derived from this term's own new expiry rather than shifted by the
          // same milliseconds — a shifted 1 January is not a 1 January.
          issuedAt: new Date(Date.UTC(expiresAt.getUTCFullYear() - 2, 0, 1)),
        },
      });
    }
  }

  // Art. 11 measures its 45 days from THIS term's expiry, so the filing date comes off the
  // shifted expiry rather than off today — 60 days before it, which is on time under any legal
  // figure up to 60.
  const currentExpiry = new Date(
    Math.max(
      ...terms.map((t) =>
        shiftMs > 0 ? t.expiresAt.getTime() - shiftMs : t.expiresAt.getTime(),
      ),
    ),
  );
  const filedAt = new Date(currentExpiry.getTime() - 60 * 24 * 60 * 60 * 1000);

  /*
   * OWNER DECISION 242 — THE PROOF IS UPLOADED, THE WAY THE SCREEN DOES IT. This wrote a
   * `Document` row by hand and passed its id as `proofDocumentId`; the filing names an uploaded
   * paper now (`proofPaperId`) and files it itself, so the seed goes through `POST /papers` as
   * the same compliance officer — which is also what makes the proof OPEN on the licence screen,
   * where the hand-written row was a name with no file behind it.
   */
  const proofPaper = await request(app.getHttpServer())
    .post('/papers')
    .set('Authorization', `Bearer ${compliance.token}`)
    .attach('file', DEMO_LICENCE_CERTIFICATE, {
      filename: `not-a-real-cbj-document--renewal-filing-proof-${summary.orgSlug}.pdf`,
      contentType: 'application/pdf',
    });
  if (proofPaper.status !== 201) {
    tally.errors.push(
      `[expiredLicence] ${summary.orgSlug}: the renewal filing proof was not stored ` +
        `(${proofPaper.status}): ${JSON.stringify(proofPaper.body)}`,
    );
    return;
  }

  const filed = await attempt(tally, 'licenceRenewalFiled', () =>
    postAs(app, compliance.token, '/broker-license/renewal-requested', {
      requestedAt: filedAt.toISOString().slice(0, 10),
      proofPaperId: (proofPaper.body as { id: string }).id,
      referenceNumber: `CBJ-IN-${summary.orgSlug.toUpperCase()}-${filedAt.getUTCFullYear()}-0417`,
    }),
  );
  if (!filed) {
    tally.errors.push(
      `[expiredLicence] ${summary.orgSlug}: the term is past expiry but the renewal filing was ` +
        'not recorded, so the office reads EXPIRED rather than awaiting its declaration — which ' +
        'is a different screen and a different sentence.',
    );
    return;
  }

  /*
   * ⛔ AND NOTHING DECLARES. `POST /broker-license/renewal-declaration` exists, is enforced on
   * `license-renewal.declare`, and is deliberately not called: calling it here would finish the
   * demonstration before the presenter starts it.
   */
  bump(tally, 'created', 'expiredLicenceAwaitingDeclaration');
}

export async function deactivateOneInsurerWithCommitments(
  app: INestApplication<App>,
  orgId: string,
  adminToken: string,
  tally: Tally,
): Promise<string | null> {
  const withPolicies = await rawPrisma.policy.groupBy({
    by: ['insurerId'],
    where: { organizationId: orgId },
    _count: { _all: true },
    orderBy: { _count: { id: 'desc' } },
    take: 1,
  });
  const insurerId = withPolicies[0]?.insurerId;
  if (!insurerId) {
    tally.errors.push(
      'no insurer in this office holds a policy — nothing deactivated, so the impact counts would all read zero',
    );
    return null;
  }
  const already = await rawPrisma.insurer.findUnique({
    where: { id: insurerId },
    select: { isActive: true },
  });
  if (already?.isActive === false) return insurerId;

  try {
    await postAs(app, adminToken, `/insurers/${insurerId}/deactivate`, {
      reason: 'إيقاف تجريبي للتعامل — لبيان أثر الإيقاف على الالتزامات القائمة',
    });
    bump(tally, 'created', 'insurerDeactivation');
    return insurerId;
  } catch (err) {
    tally.errors.push(
      `could not deactivate insurer ${insurerId}: ${(err as Error).message}`,
    );
    return null;
  }
}

export async function ensureInsurersForOrg(
  orgId: string,
  tally: Tally,
): Promise<OrgInsurer[]> {
  const out: OrgInsurer[] = [];
  for (const seed of INSURER_SEEDS) {
    const master = await rawPrisma.insurerMaster.upsert({
      where: { legalName: seed.legalName },
      update: {},
      create: {
        legalName: seed.legalName,
        legalNameAr: seed.legalNameAr,
        linesOffered: seed.lines,
      },
    });
    let relationship = await rawPrisma.insurer.findFirst({
      where: { organizationId: orgId, insurerMasterId: master.id },
    });
    if (!relationship) {
      relationship = await rawPrisma.insurer.create({
        data: {
          organizationId: orgId,
          insurerMasterId: master.id,
          rfqContactName: 'قسم الاكتتاب',
          // Message 69 — readable, from the company's own name.
          rfqContactEmail: `underwriting@${readableMailDomain(seed.legalName)}`,
          claimsContactEmail: `claims@${readableMailDomain(seed.legalName)}`,
          underwriterContact: 'قسم الاكتتاب',
          creditTermsDays: pick([30, 45, 60]),
        },
      });
    }
    await attachCompanyFactsAndLines(
      relationship.id,
      orgId,
      seed.lines,
      tally,
      seed.legalName,
    );
    out.push({
      id: relationship.id,
      insurerMasterId: master.id,
      name: seed.legalName,
      lines: seed.lines,
    });
  }

  // Companies this office registered ITSELF — no catalogue row. The case the feature exists for,
  // and the only way the "registered locally" badge and the local-name path appear on screen.
  const localSeeds = LOCAL_INSURER_SEEDS[orgId === ORG_A_ID ? 'a' : 'b'];
  for (const seed of localSeeds) {
    let local = await rawPrisma.insurer.findFirst({
      where: { organizationId: orgId, legalName: seed.legalName },
    });
    if (!local) {
      local = await rawPrisma.insurer.create({
        data: {
          organizationId: orgId,
          // NULL master link, named explicitly rather than omitted: the column is nullable now and
          // a seed that relied on the default would stop proving anything the day one appeared.
          insurerMasterId: null,
          legalName: seed.legalName,
          legalNameAr: seed.legalNameAr,
          rfqContactName: 'قسم الاكتتاب',
          creditTermsDays: pick([30, 45, 60]),
        },
      });
      bump(tally, 'created', 'insurerLocal');
    }
    await attachCompanyFactsAndLines(
      local.id,
      orgId,
      seed.lines,
      tally,
      seed.legalName,
    );
    out.push({
      id: local.id,
      insurerMasterId: null,
      name: seed.legalName,
      lines: seed.lines,
    });
  }

  /**
   * Deactivated insurers are dropped from the list the PIPELINES use, and only from that list.
   *
   * This run deactivates one insurer on purpose, at the end, so the deactivation screen has real
   * impact counts. The next run then picked that same company for an RFQ shortlist and `POST /rfqs`
   * refused it — correctly, with a 422 naming the company. Measured: three such failures in one
   * run, all the same insurer, and they will recur on every run after a deactivation.
   *
   * The refusal is right and the seed was wrong to ask. The rows stay in the database and on the
   * screens, which is the point of showing a deactivated insurer in the list at all — they are just
   * not offered to code that is about to place NEW business with them.
   */
  const activeIds = new Set(
    (
      await rawPrisma.insurer.findMany({
        where: {
          organizationId: orgId,
          id: { in: out.map((i) => i.id) },
          isActive: true,
        },
        select: { id: true },
      })
    ).map((i) => i.id),
  );
  const placeable = out.filter((i) => activeIds.has(i.id));
  if (placeable.length < out.length) {
    console.log(
      `  - ${out.length - placeable.length} deactivated insurer(s) held back from placement (still registered, still on the screens)`,
    );
  }
  return placeable;
}

/** `CommissionAgreement` also has no HTTP create endpoint exercised anywhere
 * in the e2e suite either — `tenant-isolation.e2e-spec.ts`'s own "two
 * offices' commercial terms" test writes it directly via Prisma with this
 * exact field shape, which this mirrors. Non-blocking: invoices work
 * (commission simply computes to a smaller/zero deduction) even if this
 * fails, so failures here are logged but never abort the run. */
export async function ensureCommissionAgreements(
  orgId: string,
  insurers: OrgInsurer[],
  tally: Tally,
): Promise<void> {
  for (const insurer of insurers) {
    // The lines an insurer offers can be two DIFFERENT strings resolving to ONE catalogue line —
    // "Property All Risks" and "Property All Risks (Fire)" are the real pair that motivated the
    // variant axis. Only one open agreement may exist per (insurer, line, variant), so the second
    // is skipped deliberately rather than attempted and failed.
    const claimedLineIds = new Set<string>();
    for (const line of insurer.lines) {
      await attempt(tally, 'commissionAgreement', async () => {
        // Resolve the managed line, because the live constraint is keyed on the FK and NOT on the
        // free-text column beside it: UNIQUE (insurerId, insuranceLineId, variantKey) NULLS NOT
        // DISTINCT WHERE effectiveTo IS NULL. Writing NULL there — which this function did until it
        // was actually RUN — means every agreement for one insurer is the tuple (insurer, NULL,
        // NULL), so the FIRST line got an agreement and every later one failed the constraint.
        // Measured on the dev database: two such failures in one run, silent in a green exit.
        // This is § 1.40's lesson landing on one more writer: the column was added, the rows were
        // backfilled, and this writer was never changed.
        const code = lineCodeForProgrammeLine(line);
        const managed = code
          ? await rawPrisma.insuranceLine.findUnique({
              where: { code },
              select: { id: true },
            })
          : null;

        if (managed && claimedLineIds.has(managed.id)) {
          // Not an error: the invariant is correct and this is the second string for a line that
          // already has an open agreement. Saying so beats a constraint violation in the tally.
          console.log(
            `  - skipping a second open agreement for ${insurer.id} on "${line}" — the same managed line is already covered`,
          );
          return null;
        }

        // Matched on EITHER key, because this table now has two live partial unique indexes and a
        // row can be caught by the one the lookup did not check:
        //   (insurerId, insuranceLine)                        WHERE effectiveTo IS NULL
        //   (insurerId, insuranceLineId, variantKey) NULLS NOT DISTINCT, same predicate
        // A row written before the FK existed carries the STRING and a NULL FK. Looking it up by
        // FK alone misses it, the create then collides on the string index, and the failure reads
        // as a duplicate when the real problem is that the lookup and the constraints disagree.
        const existing = await rawPrisma.commissionAgreement.findFirst({
          where: {
            organizationId: orgId,
            insurerId: insurer.id,
            effectiveTo: null,
            OR: managed
              ? [{ insuranceLineId: managed.id }, { insuranceLine: line }]
              : [{ insuranceLine: line }],
          },
        });
        if (existing) {
          if (managed) claimedLineIds.add(managed.id);
          // Backfill rather than leave it: this is the writer, and a row it can see with a
          // resolvable line and a NULL FK is exactly the decay § 1.40 is about. The money crossing
          // (policy -> governing rate) matches on the FK, so a NULL here is a rate that cannot be
          // found by the code that pays the broker.
          if (managed && existing.insuranceLineId === null) {
            return rawPrisma.commissionAgreement.update({
              where: { id: existing.id },
              data: { insuranceLineId: managed.id },
            });
          }
          return existing;
        }

        const created = await rawPrisma.commissionAgreement.create({
          data: {
            organizationId: orgId,
            insurerId: insurer.id,
            insuranceLine: line,
            insuranceLineId: managed?.id ?? null,
            ratePercent: money(randomInt(10, 20)).replace(/\.000$/, '.00'),
            vatRatePercent: '16.00',
            effectiveFrom: new Date(isoDateDaysAgo(365)),
          },
        });
        if (managed) claimedLineIds.add(managed.id);
        return created;
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Employees
// ---------------------------------------------------------------------------

export async function seedEmployees(
  app: INestApplication<App>,
  actors: Actors,
  count: number,
  tally: Tally,
): Promise<void> {
  if (!actors.admin) return;
  // Only actors NOT already tied to an Employee row. `POST /employees` 409s on
  // a second link for the same account, and on a re-run every actor is still
  // linked from the previous one — which made the "safe to re-run" claim in
  // this file's header false for exactly this step. The check is a query, not
  // a flag: an Employee may also have been linked by hand between runs.
  const alreadyLinked = new Set(
    (
      await rawPrisma.user.findMany({
        where: {
          id: { in: Object.values(actors).map((a) => a.id) },
          employeeId: { not: null },
        },
        select: { id: true },
      })
    ).map((u) => u.id),
  );
  // By person, not by job: one account does every job in the third office.
  const linkableActors = [
    ...new Map(Object.values(actors).map((a) => [a.id, a])).values(),
  ].filter((a) => !alreadyLinked.has(a.id));
  for (let i = 0; i < count; i += 1) {
    await attempt(tally, 'employee', async () => {
      const linkUser =
        i < linkableActors.length ? linkableActors[i] : undefined;
      /*
       * 🔴 ONE PERSON, ONE NAME — message 46 §2.4.
       *
       * This used to call `personName()` unconditionally, so an Employee row LINKED to an actor
       * carried a completely different randomly generated person from the one on `User.fullName`.
       * The account then read as two people: the HR record named one, the audit trail — which
       * keeps the stored `User.fullName` BY DECISION, see `common/display-name.util.ts` — named
       * the other.
       *
       * ⛔ The product rule is untouched. The two names simply AGREE now, which is the seed's
       * own bug to fix and not the resolver's.
       *
       * An UNLINKED employee is still a fresh person: there is no account for them to disagree
       * with, and an office of nine people all named after its nine logins would be worse data.
       */
      const name = linkUser ? linkUser.nameParts : personName();
      return postAs(app, actors.admin.token, '/employees', {
        givenName: name.given,
        fatherName: name.father,
        grandfatherName: name.grandfather,
        familyName: name.family,
        nationalId: jordanianNationalId(),
        position: pick([
          'مسؤول حسابات العملاء',
          'مساعد اكتتاب',
          'موظف مطالبات',
          'محلّل التزام',
          'إداري مكتب',
          'مدير فرع',
        ]),
        hireDate: isoDateDaysAgo(randomInt(60, 2000)),
        /*
         * MODULE 0 ITEM (g). This used to read 'CBJ Licensed Insurance Broker', and the api now
         * REFUSES CBJ-ish text here with a 400 — so ~40% of seeded employees would have failed.
         * The CBJ approval is a STRUCTURED marker now; `licensedRole` is for other certifications,
         * which is what this line seeds.
         */
        licensedRole:
          Math.random() < 0.4
            ? pick([
                'دبلوم مهني في التأمين',
                'شهادة مهنية متقدّمة في التأمين',
                'شهادة مهنية في التأمين',
              ])
            : undefined,
        userId: linkUser?.id,
      });
    });
  }

  await seedCbjApprovals(app, actors, tally);
}

/**
 * MODULE 0 ITEMS (g) AND (f) — give the demo office enough CBJ-approved people to be licensed for
 * both insurance types.
 *
 * Not decoration: an office licensed for both types is asked for two people holding a CURRENT
 * approval, and a shortfall is declared on `/office-staff` (module 16 item 11). Seeding every
 * employee would leave nothing for that screen to show.
 *
 * Through the real routes, like everything else in this script — the refusals and the audit rows are
 * part of what is being demonstrated.
 */
export async function seedCbjApprovals(
  app: INestApplication<App>,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  if (!actors.admin) return;
  // This office's own people: without the office, the third office's run was handed the first one's.
  const { organizationId } = await rawPrisma.user.findUniqueOrThrow({
    where: { id: actors.admin.id },
    select: { organizationId: true },
  });
  const candidates = await rawPrisma.employee.findMany({
    where: { organizationId, terminationDate: null, cbjApprovalStatus: null },
    select: { id: true },
    orderBy: { createdAt: 'desc' },
    take: 3,
  });
  const lines = await rawPrisma.insuranceLine.findMany({
    where: { category: { in: ['GENERAL', 'LIFE'] } },
    select: { id: true, category: true },
    orderBy: { displayOrder: 'asc' },
  });
  const general = lines.find((l) => l.category === 'GENERAL');
  const life = lines.find((l) => l.category === 'LIFE');

  for (const [index, employee] of candidates.entries()) {
    await attempt(tally, 'cbjApproval', async () => {
      await patchAs(
        app,
        actors.admin.token,
        `/employees/${employee.id}/cbj-approval`,
        {
          status: 'CURRENT',
          approvalDate: isoDateDaysAgo(randomInt(200, 1500)),
        },
      );
      // One general branch each, and a life branch for the second person — so the office is staffed
      // for both types and the derived-type display has something to show.
      const line = index === 1 ? (life ?? general) : general;
      if (line) {
        await postAs(
          app,
          actors.admin.token,
          `/employees/${employee.id}/cbj-approval/branches`,
          {
            insuranceLineId: line.id,
          },
        );
      }
      return { id: employee.id };
    });
  }
}

// ---------------------------------------------------------------------------
// Leads -> Prospects -> Customers
// ---------------------------------------------------------------------------

export interface SeededCustomer {
  id: string;
  legalName: string;
}

export async function createLead(
  app: INestApplication<App>,
  actors: Actors,
): Promise<{ id: string }> {
  const name = personName();
  return postAs(app, actors.sales.token, '/leads', {
    fullName: `${name.given} ${name.father} ${name.family}`,
    source: pick(LEAD_SOURCES),
    contactPhone: jordanianPhone(),
    contactEmail: uniqueEmail('lead'),
    marketingConsentGranted: true,
    marketingConsentChannel: 'IN_PERSON',
  });
}

export async function createCorporateCustomer(
  app: INestApplication<App>,
  actors: Actors,
  prospectId?: string,
): Promise<SeededCustomer> {
  const legalName = companyName();
  const body: Record<string, unknown> = {
    customerType: 'CORPORATE',
    legalName,
    registrationNumber: `REG-${Date.now()}-${nextSeq()}`,
    registeredAddress: pick(CITIES),
    natureOfBusiness: pick(SECTORS),
    nationality: 'JO',
    contactPhone: jordanianPhone(),
    contactEmail: uniqueEmail('corp-customer'),
    languagePreference: pick(['AR', 'EN']) as LanguagePreference,
  };
  if (prospectId) body.prospectId = prospectId;
  const created = await postAs<{ id: string }>(
    app,
    actors.sales.token,
    '/customers',
    body,
  );
  return { id: created.id, legalName };
}

export async function createIndividualCustomer(
  app: INestApplication<App>,
  actors: Actors,
  prospectId?: string,
): Promise<SeededCustomer> {
  const name = personName();
  const fullName = `${name.given} ${name.father} ${name.grandfather} ${name.family}`;
  const body: Record<string, unknown> = {
    customerType: 'INDIVIDUAL',
    givenName: name.given,
    fatherName: name.father,
    grandfatherName: name.grandfather,
    familyName: name.family,
    // Module 3 — a nationality, and the one number it asks for: national or passport.
    ...demoIdentity(),
    dateOfBirth: isoDateDaysAgo(randomInt(8000, 20000)),
    contactPhone: jordanianPhone(),
    contactEmail: uniqueEmail('individual-customer'),
    languagePreference: pick(['AR', 'EN']) as LanguagePreference,
  };
  if (prospectId) body.prospectId = prospectId;
  const created = await postAs<{ id: string }>(
    app,
    actors.sales.token,
    '/customers',
    body,
  );
  return { id: created.id, legalName: fullName };
}

/** Runs a Lead through as much of the funnel as `stage` names, using the
 * SAME sales officer throughout — Lead/Prospect ownership checks collapse to
 * 404 for any other officer, so a seed script must not switch actors
 * mid-chain (see lead.controller.ts / prospect.controller.ts). */
export async function seedLeadFunnel(
  app: INestApplication<App>,
  actors: Actors,
  stage: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CONVERTED',
  tally: Tally,
): Promise<SeededCustomer | undefined> {
  const lead = await attempt(tally, 'lead', () => createLead(app, actors));
  if (!lead) return undefined;
  if (stage === 'NEW') return undefined;

  await attempt(tally, 'leadTransition', () =>
    postAs(app, actors.sales.token, `/leads/${lead.id}/transition`, {
      toStatus: 'CONTACTED',
    }),
  );
  if (stage === 'CONTACTED') return undefined;

  await attempt(tally, 'leadTransition', () =>
    postAs(app, actors.sales.token, `/leads/${lead.id}/transition`, {
      toStatus: 'QUALIFIED',
    }),
  );
  if (stage === 'QUALIFIED') return undefined;

  const prospect = await attempt(tally, 'prospect', () =>
    postAs<{ id: string }>(app, actors.sales.token, '/prospects', {
      leadId: lead.id,
      companyName: companyName(),
      sector: pick(SECTORS),
      activity: pick(SECTORS),
      employeeCount: randomInt(3, 250),
      businessSize: pick(['صغيرة', 'متوسطة', 'كبيرة']),
      location: pick(CITIES),
      contactPerson: `${pick(GIVEN_NAMES_M)} ${pick(FAMILY_NAMES)}`,
      productsOfInterest: pickN(
        ['Property', 'Motor Fleet', 'Group Medical', 'Marine', 'Liability'],
        2,
      ),
      expectedPremium: money(randomInt(5_000, 80_000)),
    }),
  );
  if (!prospect) return undefined;

  return attempt(tally, 'customer', () =>
    Math.random() < 0.5
      ? createCorporateCustomer(app, actors, prospect.id)
      : createIndividualCustomer(app, actors, prospect.id),
  );
}

// ---------------------------------------------------------------------------
// Full sales -> active-policy pipeline
// ---------------------------------------------------------------------------

export interface PipelineResult {
  customerId: string;
  policyId: string;
  policyNumber: string;
  premium: number;
  /** So a claim can pick a loss date that actually falls inside cover. */
  inceptionDaysAgo: number;
  /** 🔴 MESSAGE 53 §2 ITEM 7 — so a claim's CAUSE OF LOSS can match the cover it is made on.
   *  See `causeOfLossFor`. */
  insuranceLine: string;
}

/**
 * 🔴 A CHAIN THAT STOPPED BECAUSE IT WAS TOLD TO — message 46 §2.1.
 *
 * ⚠️ Distinguished from one that stopped because it FAILED, and that distinction is the whole
 * reason this type exists. The existing loop prints `(stopped early, see errors)` for a failure,
 * and in the DATA the two look identical: a customer with an approved needs assessment and no
 * programme is the same row either way. A presenter who cannot tell them apart cannot use either.
 *
 * So a halt is RETURNED rather than inferred, the run's report names the customer sitting at each
 * stage, and the run asserts it produced the plan it declared.
 */
export interface HaltedChain {
  halted: HaltedStage;
  customerId: string;
  customerLabel: string;
  /** Only `rfqIssuedAwaitingEvidence` fills these — what the presenter opens. */
  rfqId?: string;
  insurerCount?: number;
  evidenceWaiting?: boolean;
  /** Only `policyAwaitingCheck` fills these — the policy sitting in the checking queue, named so
   *  the report can tell `demo.policy_check` which one to open. */
  policyId?: string;
  policyNumber?: string;
}

export function isHalted(
  r: PipelineResult | HaltedChain | undefined,
): r is HaltedChain {
  return r !== undefined && 'halted' in r;
}

/** The catalogue's motor line, and the offices whose run has already started a full chain on it. */
const MOTOR_FLOOR_LINE = 'Motor Fleet';
/** An office seeded with fewer customers than this has no chain halted at every stage. */
const SMALL_OFFICE_BELOW = 50;
const OFFICES_WITH_A_MOTOR_CHAIN = new Set<string>();

/** The Risk Profile / Policy schedule figures — built once per pipeline run
 * and reused for BOTH the issued schedule and the checking step's requested
 * coverage, so they match exactly (a mismatch drives the policy into
 * DISCREPANCY, which is a realistic state to show but not the default one
 * this script aims for). */
export function buildCoverageFigures(): {
  limits: Record<string, string>;
  sumsInsured: Record<string, string>;
} {
  const amount = randomInt(50_000, 750_000);
  /*
   * 🔴 OWNER DECISION 158 TABLE ي — THE THREE KEYS ARE ARABIC IN DEMO DATA.
   *
   * These are FREE-FORM JSON KEYS an employee types, which message 51 §3 pinned in the
   * NOT-MAPPED direction: there is no vocabulary to map them to and a value with no label
   * renders AS STORED (decision 49). So the English a broker read on the schedule summary was
   * never a missing translation — it was THIS SEED's own word, and her table settles it.
   *
   * ⛔ The renderers are untouched: they still print whatever key the data carries, which is
   * what makes an office's own key work the day one is typed.
   *
   * ⚠️ The local was called `total` too, which would have shadowed nothing but read as though
   * the key and the amount were one thing; it is `amount` now.
   */
  return {
    limits: {
      'لكل حادث': money(amount),
      'الإجمالي السنوي': money(amount * 2),
    },
    sumsInsured: { الإجمالي: money(amount) },
  };
}

/**
 * MODULE 7 ITEMS 9 AND 10 — art. 7 as an employee types it from the paper. One policy in four arrived
 * without its signatures and says so, so the screen shows a declaration beside complete contracts.
 */
function demoContract(
  customerLabel: string,
  inceptionDaysAgo: number,
): Record<string, unknown> {
  const unsigned = nextSeq() % 4 === 0;
  const signedOn = isoDateDaysAgo(inceptionDaysAgo + 2);
  return {
    content: {
      insurerAddress: 'عمّان، شارع الملكة نور (عنوان تجريبي)',
      subjectMatter: 'كما هو مبيَّن في جدول الوثيقة (بيان تجريبي)',
      natureOfRisks: 'الأخطار المذكورة في شروط الوثيقة (بيان تجريبي)',
      concludedOn: signedOn,
      inceptionTime: '12:00',
      lossReportingPeriod: 7,
      lossReportingUnit: 'DAYS',
      ...(unsigned
        ? {}
        : { insurerSignedOn: signedOn, insuredSignedOn: signedOn }),
    },
    parties: customerLabel.trim()
      ? [
          {
            role: 'INSURED',
            fullName: customerLabel.trim(),
            address: 'عمّان (عنوان تجريبي)',
          },
        ]
      : [],
    missingContentReason: 'النسخة وصلت من الشركة قبل استكمالها، وسنطلب الباقي',
    similarPolicyReason: 'غطاء إضافي طلبه العميل نفسه',
  };
}

/** MODULE 18 — the six-month demo policy: began four months ago, ends in two. */
const SHORT_TERM_DAYS = 182;
const SHORT_TERM_BEGAN_DAYS_AGO = 120;

export async function runFullPipeline(
  app: INestApplication<App>,
  actors: Actors,
  orgSlug: string,
  insurers: OrgInsurer[],
  customerId: string,
  tally: Tally,
  /**
   * Stop here ON PURPOSE and return a `HaltedChain`. Omit for a chain that runs to an issued,
   * checked, delivered policy — which is what every chain did before message 46 §2.1.
   */
  stopAfter?: HaltedStage,
  /** The customer's own name, so the run's report can tell the presenter where to look. */
  customerLabel = '',
  /**
   * 🔴 MESSAGE 69 — RESUME A CHAIN THE SEEDER ALREADY STARTED, INSTEAD OF STARTING A SECOND ONE.
   *
   * The owner's 2026-12-06 seed run left 48 assessments at `REVIEWED` (see `ActorKey`'s
   * `managerApprover` member for why). `seed-demo-topup.script.ts` carries those forward, and it
   * has to enter the chain BELOW the two creates: the risk profile and the assessment already
   * exist, and `/submit` and `/review` already succeeded.
   *
   * ⛔ The alternative — calling this function with the same `customerId` and letting it build a
   * SECOND risk profile and a SECOND assessment — would leave 48 orphaned `REVIEWED` rows behind
   * every working chain and put two assessments on one customer. Duplicated demo rows are the
   * complaint that started this whole thread («هكذا صار عندك ٥١٢ عميلاً مكرّراً»), so the top-up
   * finishes what is there rather than laying a second copy beside it.
   *
   * When set, the two creates and the submit/review are skipped; the APPROVAL still runs, because
   * the approval is the step that was refused.
   *
   * `expiringSoon` puts this policy's expiry inside the renewal window — see `inceptionDaysAgo`.
   */
  opts: {
    resumeFrom?: { needsAssessmentId: string };
    /*
     * 🔴 THE SECOND RESUME POINT — AND WITHOUT IT HALF THE DEMO HAS NO POLICY, EVER.
     *
     * MEASURED on the owner's own database on 2026-12-16. The two demo offices are identical up to
     * the programme and then stop being comparable:
     *
     *                        office A                office B
     *   insuranceProgram     22 FINALIZED            22 FINALIZED
     *   opportunity          16 PLACEMENT · 2 RFQ_ISSUED · 2 NEEDS_CONFIRMED
     *                                                20 NEEDS_CONFIRMED
     *   RFQ / quotation / policy / invoice / claim
     *                        18 · 57 · 16 · 10 · 7   0 · 0 · 0 · 0 · 0
     *
     * ⚠️ AND `resumeFrom.needsAssessmentId` CANNOT REACH THEM, which is the part worth reading.
     * `carryForwardOneOffice` looks for assessments at `REVIEWED`, and BOTH offices now hold 24 at
     * `APPROVED` — the resume point has moved past them. So office B's twenty opportunities are
     * invisible to the top-up and a re-run gives them nothing: the chain is not halted at a stage
     * the plan chose, it is stranded at one nothing is watching.
     *
     * ⟶ So the opportunity is a resume point too, and the three creates before it are skipped.
     * ⛔ Not a second copy of the 570 lines after it: this function's own header says it «finishes
     * what is there rather than laying a second copy beside it», and that is exactly this case.
     *
     * ⚠️ `designedLines` COMES WITH IT, because it is derived from the programme's own rows and
     * this path never sees the programme's create response. A resume that guessed the lines would
     * request quotes for cover the programme never designed.
     */
    resumeOpportunity?: {
      opportunityId: string;
      designedLines: string[];
    };
    expiringSoon?: boolean;
    /**
     * MODULE 18 item 6 — a SIX-MONTH policy that began four months ago, so its contract was
     * concluded after Law 11 of 2026 came into force and it ends inside the renewal window.
     * Every other demo policy inside the window is a year old and therefore older than the law,
     * and art. 29/ج is not judged on those.
     */
    shortTerm?: boolean | { beganDaysAgo: number };
    /**
     * MODULE 18 item 8 — this chain is the RENEWAL of a policy that ends in so many days: the new
     * policy begins the day the old one ends, for a year.
     */
    renewsPolicyEndingInDays?: number;
  } = {},
): Promise<PipelineResult | HaltedChain | undefined> {
  const {
    resumeFrom,
    resumeOpportunity,
    expiringSoon,
    shortTerm,
    renewsPolicyEndingInDays,
  } = opts;
  const halt = (stage: HaltedStage, extra: Partial<HaltedChain> = {}) => {
    bump(tally, 'created', `halted:${stage}`);
    return { halted: stage, customerId, customerLabel, ...extra };
  };
  /* ⛔ AND A RESUME CREATES NO SECOND RISK PROFILE. Both resume points reach a customer that
     already has one; posting again would file a second site for the same office under the same
     name, which is a duplicate record rather than a duplicate request. */
  const riskProfile =
    (resumeFrom ?? resumeOpportunity)
      ? { id: '(already recorded)' }
      : await attempt(tally, 'riskProfile', () =>
          postAs<{ id: string }>(app, actors.sales.token, '/risk-profiles', {
            customerId,
            siteLabel: 'المقرّ الرئيسي',
            priorClaimsHistorySummary:
              'لا مطالبات سابقة في السنوات الثلاث الماضية.',
          }),
        );
  if (!riskProfile) return undefined;

  // The api asks each kind of customer its own questions and refuses the other kind's answers.
  const isIndividual =
    (
      await rawPrisma.customer.findUnique({
        where: { id: customerId },
        select: { customerType: true },
      })
    )?.customerType === 'INDIVIDUAL';

  /* ⚠️ A chain resumed AT ITS OPPORTUNITY has an assessment, a programme and an opportunity
     already — all three were written by an earlier run. Nothing before the quote request is
     replayed, and the id is never read on this path. */
  const needsAssessment = resumeOpportunity
    ? { id: '' }
    : resumeFrom
      ? { id: resumeFrom.needsAssessmentId }
      : await attempt(tally, 'needsAssessment', () =>
          postAs<{ id: string }>(
            app,
            actors.sales.token,
            '/needs-assessments',
            {
              riskProfileId: riskProfile.id,
              questionnaireAnswers: isIndividual
                ? randomIndividualQuestionnaire()
                : randomQuestionnaire(),
            },
          ),
        );
  if (!needsAssessment) return undefined;

  const naOk =
    resumeOpportunity !== undefined ||
    (await attempt(tally, 'needsAssessmentApproval', async () => {
      /*
       * A RESUMED chain is already at `REVIEWED` — both of these succeeded on the seeder's own run
       * and would 422 now, because `workflow-state-transitions` permits each move exactly once.
       * Only the approval below was refused, so only the approval is replayed.
       */
      if (!resumeFrom) {
        await postAs(
          app,
          actors.sales.token,
          `/needs-assessments/${needsAssessment.id}/submit`,
          {},
        );
        /*
         * 🔴 THE REVIEW NEEDS THE REASON TOO — MEASURED ON THE WALK DATABASE, 25 December.
         *
         * With the reason on `/approve` alone, office C held **8 needs assessments at
         * `PENDING_REVIEW`, 8 `CombinedDutyAct` rows and ZERO opportunities**: the capturer and
         * the reviewer are also one person here, so `/review` is a self-act as much as `/approve`
         * is. ⚠️ The eight acts were the KYC approvals and the first two reviews — a count that
         * looked like progress and was the step BEFORE the one still refusing.
         */
        await postAs(
          app,
          actors.manager.token,
          `/needs-assessments/${needsAssessment.id}/review`,
          { ...combinedDuty() },
        );
      }
      /*
       * 🔴 A SECOND MANAGER APPROVES — OWNER DECISION 193 RULING 1.
       *
       * Both halves were `actors.manager` until 2026-12-06, and the eighteenth maker/checker pair
       * refuses that: 48 of 48 chains died here with `SECOND_PERSON_REQUIRED`. The full account is
       * on `ActorKey`'s `managerApprover` member — including why this is a second PERSON and
       * neither a grant nor a declared merger of duties.
       */
      await postAs(
        app,
        actors.managerApprover.token,
        `/needs-assessments/${needsAssessment.id}/approve`,
        /* ⚠️ The reason, where this office has declared one person may do both halves. */
        { ...combinedDuty() },
      );
      return true;
    }));
  if (!naOk) return undefined;

  // STAGE 1 — an APPROVED needs assessment that no programme was built from.
  if (stopAfter === 'needsAssessmentApproved') {
    return halt('needsAssessmentApproved');
  }

  const program = resumeOpportunity
    ? {
        id: '',
        lines: resumeOpportunity.designedLines.map((insuranceLine) => ({
          insuranceLine,
        })),
      }
    : await attempt(tally, 'insuranceProgram', () =>
        postAs<{ id: string; lines: { insuranceLine: string }[] }>(
          app,
          actors.placement.token,
          '/insurance-programs',
          { needsAssessmentId: needsAssessment.id },
        ),
      );
  if (!program) return undefined;

  // Which lines this programme actually designed. Derived from the needs
  // assessment's answers, which are randomised per customer, so this differs
  // run to run and customer to customer.
  const designedLines = new Set(
    (program.lines ?? []).map((l) => l.insuranceLine),
  );

  const programFinalized =
    resumeOpportunity !== undefined ||
    (await attempt(tally, 'insuranceProgramFinalize', () =>
      postAs(
        app,
        actors.placement.token,
        `/insurance-programs/${program.id}/finalize`,
        {},
      ),
    ));
  if (!programFinalized) return undefined;

  // STAGE 2 — a FINALIZED programme that no opportunity was opened on.
  if (stopAfter === 'programmeFinalized') return halt('programmeFinalized');

  const opportunity = resumeOpportunity
    ? { id: resumeOpportunity.opportunityId }
    : await attempt(tally, 'opportunity', () =>
        postAs<{ id: string }>(app, actors.placement.token, '/opportunities', {
          insuranceProgramId: program.id,
        }),
      );
  if (!opportunity) return undefined;

  /*
   * 🔴 THE ONE CHAIN THAT WILL STOP AT THE RECOMMENDATION'S APPROVAL — see
   * `setApprovalThresholdOnce`. ⛔ Consumed here, so the next chain in the same office runs
   * through: the value is cleared before the request, not after, so a failed request does not
   * leave the flag armed for a second chain.
   */
  const stopsAtApproval = APPROVAL_THRESHOLD_ONCE !== undefined;
  if (APPROVAL_THRESHOLD_ONCE !== undefined) {
    const threshold = APPROVAL_THRESHOLD_ONCE;
    APPROVAL_THRESHOLD_ONCE = undefined;
    await attempt(tally, 'approvalThreshold', () =>
      patchAs(
        app,
        actors.placement.token,
        `/opportunities/${opportunity.id}/target-premium-threshold`,
        { targetPremiumThreshold: threshold },
      ),
    );
  }

  /*
   * STAGE 3 — an opportunity still at `NEEDS_CONFIRMED`, with no quote request.
   *
   * Before the renewal mark below, deliberately: a renewal opportunity is a different thing to
   * demonstrate, and a halted chain that is also randomly a renewal one time in four would make
   * the stage inconsistent between runs for no gain.
   */
  if (stopAfter === 'opportunityNeedsConfirmed') {
    return halt('opportunityNeedsConfirmed');
  }

  /*
   * ⛔ NO OPPORTUNITY IS MARKED A RENEWAL HERE ANY MORE (module 18 item 1).
   *
   * Until 29 December 2026 one chain in four had `isRenewal` written straight into its row,
   * because the flag had three readers and no writer and the sales board could otherwise only
   * say «100% new business». The writer exists now: a renewal case opens its renewal opportunity
   * (`RenewalCaseRepository.create`), and the demo's renewals come from the sweep in
   * `seed-demo-module-18.ts`. A flag written by hand would be a renewal with no policy behind it.
   */

  /*
   * Pick from the INTERSECTION of what this programme designed and what each
   * insurer actually writes. Picking an insurer first and then one of its own
   * lines (the obvious order) 422s whenever that line is not on the
   * programme — which was ~1 pipeline in 3 before this.
   *
   * 🔴 THE LINE IS PICKED FIRST, AND THAT INVERSION IS THE WHOLE POINT — message 36 §2.
   *
   * Until 2026-11-11 this picked an insurer, then one of ITS lines, and sent to
   * `insurerIds: [insurer.id]` — so **every one of the 89 seeded RFQs reached exactly
   * ONE insurer**, measured on dev. Art. 15/d requires a quote request to reach three
   * insurers or more, and OWNER DECISION 130 rules that the office does so "because that
   * is what the law says". Seeded that way, art. 15/d's window would appear on 100% of
   * quote requests — which is precisely the failure decision 129's second form was
   * corrected for, and the owner's own test is *count the clicks added to the most
   * frequent transaction*.
   *
   * A shortlist of three needs three insurers writing ONE line, so the line has to be
   * chosen before the insurer. Measured on dev the same day: **9 (line, office) pairs
   * have three or more writers and 5 have fewer** — so the minority below three arises
   * from the real line/insurer structure rather than from a contrived ratio, which is a
   * better seed than forcing one. A thin line genuinely has few writers, and that is the
   * case the exemptions exist for.
   */
  const writersByLine = new Map<string, typeof insurers>();
  for (const candidate of insurers) {
    for (const line of candidate.lines) {
      if (!designedLines.has(line)) continue;
      const writers = writersByLine.get(line) ?? [];
      writers.push(candidate);
      writersByLine.set(line, writers);
    }
  }
  if (writersByLine.size === 0) {
    // Possible in principle (a questionnaire designing only lines no demo
    // insurer writes) and worth counting rather than silently dropping.
    bump(tally, 'failed', 'rfqNoEligibleInsurer');
    tally.errors.push(
      `[rfqNoEligibleInsurer] programme designed [${[...designedLines].join(', ')}] — no demo insurer writes any of them`,
    );
    return undefined;
  }
  /*
   * 🔴 MESSAGE 53 §2 — THE LINE IS CHOSEN FOR WHAT THE CHAIN IS MEANT TO DO, AND THAT CLOSES THE
   * 403s DECISION 158 §3 NAMED.
   *
   * This used to `pick(...)` any designed line with a writer. Message 46 §2 then recorded the
   * consequence and left it: «5 of 12 full pipelines ABORT at `POST /rfqs` with a 403 — the line
   * drew fewer than three writers and the placement officer holds no declaration code, so the
   * chain ends with no policy.» Decision 158 §3 asks for those requests to carry three insurers
   * instead.
   *
   * ⛔ AND NOTHING BENDS ART. 15/d TO DO IT. The rule is untouched, no exemption is invented and
   * no permission is granted — what changes is WHICH LINE the chain designs for, which is an
   * ordinary choice an office makes. A chain that must reach three companies asks for a line
   * three companies write.
   *
   * ⚠️ AND THE THIN-LINE CASE IS STILL SEEDED, DELIBERATELY: the `rfqIssuedAwaitingEvidence`
   * stage WANTS a line below the minimum, because its whole subject is the art. 15/d/5 exemption
   * marked «بلا إثبات». So the preference is inverted for that stage rather than dropped — and
   * it falls back to any line rather than refusing, because a run where every line happened to
   * be well served must still produce that stage (the lesson the stage's own header records).
   */
  const minInsurersForFullChain = 3;
  const wellServed = [...writersByLine.keys()].filter(
    (line) => (writersByLine.get(line) ?? []).length >= minInsurersForFullChain,
  );
  const thin = [...writersByLine.keys()].filter(
    (line) => (writersByLine.get(line) ?? []).length < minInsurersForFullChain,
  );
  const preferred =
    stopAfter === 'rfqIssuedAwaitingEvidence'
      ? thin.length > 0
        ? thin
        : [...writersByLine.keys()]
      : wellServed.length > 0
        ? wellServed
        : [...writersByLine.keys()];
  if (stopAfter !== 'rfqIssuedAwaitingEvidence' && wellServed.length === 0) {
    /*
     * Counted and named rather than left to the 403 downstream. This is the honest report the
     * owner's instruction asks for: if it ever prints, the demo insurers' line coverage — not
     * this chooser — is what needs changing.
     */
    bump(tally, 'failed', 'rfqNoWellServedLine');
    tally.errors.push(
      `[rfqNoWellServedLine] programme designed [${[...designedLines].join(', ')}] — no designed ` +
        `line has ${minInsurersForFullChain} writers among the demo insurers, so this chain will ` +
        'be refused by art. 15/d unless an exemption is declared, which it must not be',
    );
  }
  /*
   * MODULE 10 — A FLOOR OF ONE MOTOR POLICY PER OFFICE. The line is a draw, and on 2026-12-25 a
   * database built from nothing gave office A not one motor policy — so the six vehicle-claim
   * periods and the company's fourteen days (which are counted on a MOTOR claim only) had nothing
   * to be shown beside. The FIRST full chain of an office whose programme and insurers allow it
   * takes the motor line; every chain after it is the same draw as before, untouched.
   */
  const motorFloorOwed =
    stopAfter === undefined &&
    !OFFICES_WITH_A_MOTOR_CHAIN.has(orgSlug) &&
    preferred.includes(MOTOR_FLOOR_LINE);
  const insuranceLine = motorFloorOwed ? MOTOR_FLOOR_LINE : pick(preferred);
  if (insuranceLine === MOTOR_FLOOR_LINE && stopAfter === undefined) {
    OFFICES_WITH_A_MOTOR_CHAIN.add(orgSlug);
  }
  const lineWriters = writersByLine.get(insuranceLine) ?? [];
  /*
   * 🔴 STAGE 4 — AN RFQ THAT WENT TO FEWER THAN THREE, MARKED «بلا إثبات» — message 46 §2.1.
   *
   * ## Nothing here bends a rule, and the §2 instruction says to stop if it would
   *
   * Art. 15/d is ENFORCED on this route. A request to fewer than three companies needs an
   * exemption or a declaration, and the exemption this stage uses is the fifth —
   * `AT_CUSTOMER_REQUEST`, art. 15/d/5 — sent with **no evidence at all**.
   *
   * OWNER DECISION 139 is what makes that legitimate rather than a hole: the exemption is
   * ACCEPTED and the row is MARKED «بلا إثبات», because the harm falls on the office and is
   * repaired by attaching the message, so refusing at the last step punished an employee for
   * not having logged a phone call yet. The mark is derived from the row (`exemptionLacksEvidence`),
   * never stored, and ⛔ no permission can clear it — `RfqArticle15DExemption` permits exactly
   * one transition, evidence NULL ⟶ NOT NULL, by trigger.
   *
   * ⟶ So this is the ordinary, intended path through the product, driven over real HTTP by an
   * actor holding the ordinary `rfq.create`. No role is widened, no code is minted, no check is
   * skipped and no row is written behind the API's back.
   *
   * ## And the shortlist is capped rather than hunted for
   *
   * The full-pipeline branch below takes up to FOUR writers so a well-served line reaches the
   * statutory three with one to spare. This branch takes at most TWO, from the same pool — which
   * is what puts the request under the article in the first place. ⛔ It does not search for a
   * thin line: that would make the stage depend on the insurer/line structure and silently
   * produce nothing on a run where every designed line happened to be well served.
   */
  const haltingAtRfq = stopAfter === 'rfqIssuedAwaitingEvidence';
  const shortlist = haltingAtRfq
    ? pickN(lineWriters, Math.min(2, lineWriters.length))
    : pickN(lineWriters, Math.min(4, lineWriters.length));
  const rfq = await attempt(tally, 'rfq', () =>
    postAs<{ id: string }>(app, actors.placement.token, '/rfqs', {
      opportunityId: opportunity.id,
      insuranceLine,
      insurerIds: shortlist.map((i) => i.id),
      ...(haltingAtRfq && shortlist.length < 3
        ? { article15D: { exemption: 'AT_CUSTOMER_REQUEST' } }
        : {}),
    }),
  );
  if (!rfq) return undefined;

  /*
   * 🔴 OWNER DECISION 167/11 — EVERY SHORTLISTED COMPANY IS MARKED SENT, ONE AT A TIME.
   *
   * A new `RFQInsurer` row is «جاهز للإرسال» now, and nothing downstream may treat it as sent:
   * `POST /quotations` REFUSES a quote against an unsent row (`QUOTE_NEEDS_A_SENT_REQUEST`), so
   * without this every demo chain would stop at the quotation step. Which is the correct
   * behaviour and exactly why the seed has to do what an officer does.
   *
   * ⛔ PER COMPANY, not per request, because that is the grain her ruling and decision 180's
   * ruling 5 both name — and because the send time it stamps is what the follow-up clock, the
   * insurer response time and the performance report all read. One call stamping four companies
   * with one instant would seed three wrong times.
   *
   * ⚠️ AND NOT ON THE HALTED STAGE. `rfqIssuedAwaitingEvidence` is a request that was accepted and
   * is waiting on a document; marking it sent would move it past the state the stage exists to
   * demonstrate. It is the one chain that deliberately leaves rows «جاهز للإرسال», which also
   * makes the demo show both states rather than only one.
   */
  if (!haltingAtRfq) {
    const issued = await attempt(tally, 'rfqShortlist', () =>
      getAs<{ insurerSubmissions: { id: string; insurerId: string }[] }>(
        app,
        actors.placement.token,
        `/rfqs/${rfq.id}`,
      ),
    );
    for (const submission of issued?.insurerSubmissions ?? []) {
      /*
       * 🔴 MODULE 6 ITEMS 1–2 (owner decision 218 rulings 1 and 3) — THE CUSTOMER AGREES TO EACH
       * COMPANY BY NAME BEFORE HIS DATA GOES TO IT, and the api refuses the send otherwise
       * (`RFQ_SEND_HELD_NO_CONSENT`). So the seed does what the officer does: one consent per
       * company, naming it, through the real route. Without this every chain stops here —
       * measured, not supposed: the first run after the rule landed wrote no quotation at all.
       */
      await attempt(tally, 'rfqInsurerConsent', () =>
        postAs(app, actors.placement.token, '/consent-records', {
          customerId,
          purpose: 'SHARING_WITH_INSURER',
          insurerId: submission.insurerId,
          granted: true,
          channel: 'IN_PERSON',
        }),
      );
      await attempt(tally, 'rfqMarkSent', () =>
        postAs(
          app,
          actors.placement.token,
          `/rfq-insurers/${submission.id}/mark-sent`,
          {},
        ),
      );
    }
  }

  if (haltingAtRfq) {
    /*
     * The message the presenter attaches. INBOUND, from THIS customer, by an approved means —
     * decision 139's four conditions, unchanged by decision 143. ⛔ Never `WHATSAPP`, which
     * decision 44 excludes, and the route sets `customerId` from the opportunity itself so the
     * log lands where `findApprovedInboundForCustomer` will find it.
     *
     * Created AFTER the request, which is the honest order: the whole point of the stage is a
     * request that was accepted WITHOUT evidence and a message still waiting to be attached.
     * `rfq.communication.log` is the placement officer's — the same code the attach itself
     * carries, so nothing is granted to make this work.
     */
    const evidence = await attempt(tally, 'haltedRfqEvidenceWaiting', () =>
      postAs(app, actors.placement.token, `/rfqs/${rfq.id}/communications`, {
        direction: 'INBOUND',
        channel: 'EMAIL',
        subject: 'طلب التوجّه إلى شركة تأمين بعينها',
        body: 'كتب العميل يطلب أن يُوضَع هذا الفرع لدى شركة واحدة سمّاها.',
        // ⚠️ `occurredAt`, NOT `sentAt`. The first version sent `sentAt` — the COLUMN's name on
        // `CommunicationLog` — and the DTO forbids unknown properties, so all four of these
        // answered `400 property sentAt should not exist`: every halted RFQ shipped with nothing
        // for the presenter to attach, while the run itself stayed green. Found only by running
        // the seeder and reading its own failure tally.
        occurredAt: isoDateDaysAgo(randomInt(2, 20)),
      }),
    );
    return halt('rfqIssuedAwaitingEvidence', {
      rfqId: rfq.id,
      insurerCount: shortlist.length,
      evidenceWaiting: evidence !== undefined,
    });
  }

  /*
   * ONE QUOTATION PER SHORTLISTED INSURER, and the cheapest is what gets recommended.
   *
   * Before 2026-11-11 there was one insurer and therefore one quote, so every seeded
   * comparison matrix compared a field of ONE and every recommendation's *"most
   * competitive premium among the insurers approached"* rationale was true of a set with
   * no alternative in it. A shortlist with one quote on it would have been worse than
   * the old data, not better: the RFQ would say three insurers were approached while the
   * comparison showed one, which is the shape an inspector asks about.
   *
   * A quote is NOT forced from every insurer — `attempt` already tolerates one failing,
   * and a real market has insurers that decline to quote. What matters is that the set
   * is bigger than one and that the recommended quotation is the cheapest in it, so the
   * rationale the seed writes is true of the data it writes.
   */
  const quotes: {
    insurerId: string;
    quotationId: string;
    premium: number;
  }[] = [];
  /*
   * The limits the insurers QUOTE — owner decision 175 ruling 3, message 68 §4 row 9. Drawn here,
   * before the loop, because the quotation POST below reads it inside a callback `attempt` invokes
   * immediately: declared after that point it would be in its temporal dead zone and every seeded
   * quotation would raise, from a line `tsc` accepts.
   */
  const quotedCoverage = buildCoverageFigures();
  for (const target of shortlist) {
    const premium = randomInt(500, 45_000);
    const quoted = await attempt(tally, 'quotation', () =>
      postAs<{ current?: { id: string }; id?: string }>(
        app,
        actors.placement.token,
        '/quotations',
        {
          rfqId: rfq.id,
          insurerId: target.id,
          premium: money(premium),
          currency: 'JOD',
          deductible: money(Math.max(50, Math.round(premium * 0.05))),
          commissionRatePercent: '12.50',
          /*
           * 🔴 OWNER DECISION 175 RULING 3 — THE QUOTE CARRIES ITS LIMITS, SO THE POLICY-CHECK
           * FORM HAS SOMETHING TO PREFILL WITH. Message 68 §4 row 9.
           *
           * Her ruling's third half is *«الزرع يعبّي الحدود في العروض المقبولة، فتظهر تعبئة فحص
           * الوثيقة»* — the seed fills the limits in the accepted quotations so the policy-check
           * form's prefill shows.
           *
           * ## WHY IT WAS EMPTY, AND WHY NOTHING NOTICED
           *
           * `QuotationTermsDto.limits` has always existed and this POST never sent it, so every
           * seeded quotation carried `{}`. Measured by `policy-check-form-population.ts`, which
           * message 60 wrote for exactly this question: the limits were **empty in 225 of 225
           * quotations** on dev. ⟶ So the prefilled table message 60 built could be demonstrated
           * on no row in the database, and decision 188 recorded that the fix belongs to the
           * SEED rather than to the screen.
           *
           * ⛔ AND THE SAME SHAPE AS THE COVERAGE, NOT AN INVENTED ONE. `buildCoverageFigures`
           * is the one place those keys are written, so the prefill matches what the officer is
           * checking against instead of being a second vocabulary.
           *
           * ⚠️ AND ITS OWN CALL, NOT THE SCHEDULE'S OBJECT, FOR TWO REASONS — AND THE FIRST IS A
           * BUG `tsc` COULD NOT SEE. The first version wrote `coverage.limits`, and `const
           * coverage` is declared **135 lines BELOW this point** in the same function: the
           * reference sits inside the `attempt(... () => …)` callback, so TypeScript allows it
           * (it cannot know when a callback runs) while at runtime `attempt` invokes it
           * immediately and the const is still in its temporal dead zone — a `ReferenceError`
           * on every seeded quotation, from a line that type-checks.
           *
           * ⟶ The second reason is why it is not simply hoisted: a quote is the INSURER'S OFFER
           * and the schedule is WHAT WAS ISSUED, and a seed in which the two always agree could
           * not demonstrate a variance at all — which is the state the policy check exists to
           * find. Two independent draws differ, which is the honest shape.
           */
          limits: quotedCoverage.limits,
        },
      ),
    );
    const id = quoted?.current?.id ?? quoted?.id;
    if (id) quotes.push({ insurerId: target.id, quotationId: id, premium });
  }
  if (quotes.length === 0) return undefined;
  // Cheapest, so the recommendation's own stated reason matches the seeded figures.
  quotes.sort((a, b) => a.premium - b.premium);
  const quotationId = quotes[0].quotationId;
  /*
   * The policy downstream is issued at the RECOMMENDED quotation's premium, which used to
   * be true only because there was exactly one quote. With a shortlist it has to be said:
   * `premium` is the figure on the quote the recommendation names, and the compiler is
   * what asked — removing the single `premium` broke `issuedPremium` and the return value,
   * which is the right kind of break, because a policy issued at some OTHER insurer's
   * premium would have been a quiet inconsistency in money.
   */
  /**
   * 🔴 THE SIX FACTORS, BUILT FROM THE API'S OWN LISTS — and this is a REPAIR, measured on
   * 2026-12-22 on a database built from nothing.
   *
   * ## WHAT WAS BROKEN, AND FOR HOW LONG
   *
   * Message 74 row 7k turned each factor from a free-text sentence into `{ code, note? }` — a reason
   * PICKED from that factor's ready list (owner decision 167 ruling 12). It swept `apps/api/test`
   * and `apps/web`. **It did not sweep `apps/api/scripts/`**, and this call still sent six
   * SENTENCES. Every one of them is refused:
   *
   *     POST /recommendations -> 400  nested property coverage must be either object or array
   *
   * ⟶ **32 recommendations failed on every `seed:demo` run from 16 December onward**, in both
   *   offices, and the chain stops there: no recommendation, so no client decision, so no accepted
   *   quotation for the policy checker's «التغطية المطلوبة» to be drawn from. The walk's C5 — «the
   *   checker types the required coverage by hand» — has this as half its cause on a fresh database.
   *
   * ⚠️ AND THE SEEDER REPORTED IT ALL ALONG. `seed-demo-report.json` carried `"recommendation": 32`
   * under `failed` and the run still exited 0, because a demo seeder that halted on one refusal
   * would seed nothing at all. ⛔ The lesson is the one `README-SEED-DEMO.md` already records in its
   * own words — «`apps/api/scripts/` was a third population that sweep never opened» — met again,
   * by the same route, one month on.
   *
   * ## ⛔ WHY THE CODES ARE RESOLVED RATHER THAN WRITTEN
   *
   * A literal `'MATCHES_SURVEY'` here is a seventh home for a vocabulary that already has one, and
   * it fails the same silent way: the api renames a code, the seeder keeps the old string, and the
   * only sign is a number in a report nobody opens. ⟶ Each factor's code is CHECKED against
   * `reasonCodesFor` at run time and the seeder THROWS if it is gone, so a rename is a loud stop on
   * the next run rather than thirty-two quiet refusals.
   */
  const DEMO_RATIONALE_CODES: Record<
    RationaleFactorKey,
    { code: string; note: string }
  > = {
    /*
     * 🔴 THE `note` IS THE OWNER'S RATIFIED SENTENCE, AND IT IS NOT DECORATION — DECISION 158
     * TABLE هـ.
     *
     * ⚠️ THE FIRST DRAFT OF THIS REPAIR DROPPED ALL SEVEN. Message 74 row 7k turned each factor
     * from a free-text sentence into a picked reason, so the obvious fix was `{ code }` alone —
     * and `decision-158-seed-arabic.spec.ts` failed by name: «التغطية تطابق كل فرع أوصى به تقييم
     * الاحتياجات.» is a sentence the OWNER RATIFIED, and a repair that silently removed it would
     * have traded one defect for a quieter one.
     *
     * ⟶ `{ code, note }` is the shape the DTO already has, and the note is exactly where ruling 12
     *   puts «وملاحظة اختيارية». The code is what the screen renders from its ready list; the note
     *   is what a client reads in the recommendation document.
     *
     * ⛔ The seventh ratified sentence — «أفضل توازن بين اتّساع التغطية والسعر…» — is the SUMMARY
     * `rationale`, a different field, and is unchanged.
     */
    coverage: {
      code: 'MATCHES_SURVEY',
      note: 'التغطية تطابق كل فرع أوصى به تقييم الاحتياجات.',
    },
    price: {
      code: 'BEST_VALUE_NOT_LOWEST',
      note: 'أقلّ قسط بين الشركات التي طُلب منها عرض.',
    },
    financialStrength: {
      code: 'RATED_ADEQUATE',
      note: 'للشركة تصنيف قوّة مالية جيّد.',
    },
    claimsService: {
      code: 'SETTLES_PROMPTLY',
      note: 'سجلّها في تسوية المطالبات محلياً جيّد وسريع.',
    },
    deductible: {
      code: 'MATCHES_CAPACITY',
      note: 'مبلغ التحمّل مناسب لحجم العميل.',
    },
    policyConditions: {
      code: 'NO_ONEROUS_CLAUSE',
      note: 'نصّ الوثيقة معتاد في السوق وبلا استثناءات غير مألوفة.',
    },
  };

  function demoRationaleFactors(): Record<
    string,
    { code: string; note: string }
  > {
    const out: Record<string, { code: string; note: string }> = {};
    for (const factor of RATIONALE_FACTOR_KEYS) {
      const { code, note } = DEMO_RATIONALE_CODES[factor];
      if (!reasonCodesFor(factor).includes(code)) {
        throw new Error(
          `seed:demo picks the reason "${code}" for the factor "${factor}" and ` +
            `recommendation-reasons.ts no longer offers it. The ready list moved and this ` +
            `seeder did not; pick one of: ${reasonCodesFor(factor).join(', ')}.`,
        );
      }
      out[factor] = { code, note };
    }
    return out;
  }

  const premium = quotes[0].premium;
  if (!quotationId) {
    bump(tally, 'failed', 'quotationId');
    return undefined;
  }

  const comparisonOk = await attempt(tally, 'comparison', () =>
    postAs(app, actors.placement.token, '/comparison-matrices', {
      rfqId: rfq.id,
    }),
  );
  if (!comparisonOk) return undefined;

  const recommendation = await attempt(tally, 'recommendation', () =>
    postAs<{ id: string }>(app, actors.placement.token, '/recommendations', {
      opportunityId: opportunity.id,
      recommendedQuotationId: quotationId,
      rationale:
        'أفضل توازن بين اتّساع التغطية والسعر ومكانة شركة التأمين لهذا الخطر.',
      rationaleFactors: demoRationaleFactors(),
    }),
  );
  if (!recommendation) return undefined;

  const sent = await attempt(
    tally,
    'recommendationSend',
    () =>
      postAs(
        app,
        actors.placement.token,
        `/recommendations/${recommendation.id}/send`,
        {},
      ),
    stopsAtApproval
      ? [
          {
            code: 'RECOMMENDATION_NEEDS_APPROVAL_FIRST',
            why: 'this chain was given a threshold so that it waits for a manager',
          },
        ]
      : [],
  );
  if (!sent) return undefined;

  const decisionOk = await attempt(tally, 'clientDecision', () =>
    postAs(app, actors.sales.token, '/client-decisions', {
      opportunityId: opportunity.id,
      decision: 'ACCEPT',
      // The pair, never one half: the type is the screen's own default and the reference is the
      // shape that type implies — see `eSignatureEnvelopeRef` for why it is no longer the
      // bracketed email message reference the walk read.
      evidenceType: 'e-signature',
      evidenceRef: eSignatureEnvelopeRef(opportunity.id),
    }),
  );
  if (!decisionOk) return undefined;

  // Inception in the PAST, deliberately. `PlacePolicyDto` allows a future
  // date, but a claim's loss date must fall on or after inception AND must not
  // be in the future — with cover incepting next week there is no valid loss
  // date at all, and every claim below 422s. Back-dating also makes the demo
  // data look like a book that has been running, not one that starts tomorrow.
  /*
   * 🔴 MESSAGE 69 — SOME POLICIES ARE CLOSE TO EXPIRY, AND IT IS CHOSEN RATHER THAN DRAWN.
   *
   * Every seeded policy ran a 365-day term from an inception 45–200 days ago, so every expiry
   * landed 165–320 days out and **not one policy in the demo was inside the renewal window** —
   * measured, and the reason `/dashboards/policy`'s «الوثائق المقاربة للانتهاء» tile and the
   * renewal screens had nothing to show on a freshly seeded database.
   *
   * ⛔ NOT A ONE-IN-THREE `Math.random()`. This file's own halted-chain chooser records why:
   * a stage whose existence depends on a draw «silently produce[s] nothing on a run where every
   * designed line happened to be well served». The CALLER decides which chains expire soon, so
   * the count is deterministic and the run can report it.
   *
   * ⛔ AND THE FLOOR IS DERIVED FROM THE PRODUCT'S OWN CONSTANT, never a literal 280. The term is
   * 365 days and the expiry is `365 - inceptionDaysAgo` days out, so an inception older than
   * `365 - DEFAULT_RENEWAL_WINDOW_DAYS` is what lands it inside the window — and if the dashboard
   * ever widens that window, this seed follows it instead of disagreeing with it. The `+ 5` keeps
   * the expiry clear of the boundary, so a policy meant to be inside the window is not one day
   * outside it; the band's far end keeps `expiryDate` in the FUTURE, which the DTO requires.
   */
  const insideRenewalWindowFloor = 365 - DEFAULT_RENEWAL_WINDOW_DAYS + 5;
  /*
   * 🔴 45–200 BECAME 45–(floor − 10) ON 2026-12-22 — MESSAGE 77 PART 3, ROW 43.
   *
   * Her row: «the demo top-up seeds TWELVE MONTHS of varied data, so no chart is one bar or a
   * flat line». ⚠️ MEASURED on the walk database before changing anything: 45–200 days produced
   * inceptions across EIGHT distinct months, and every board that trends by month showed most of
   * its bars in a handful of them.
   *
   * ⟶ The ceiling is `insideRenewalWindowFloor - 10` rather than a literal, for the same reason
   *   the floor above is derived: an inception older than that lands the expiry INSIDE the renewal
   *   window, and this band must not do that — ⛔ the expiring-soon set is chosen by the CALLER so
   *   the count is deterministic and the run can report it, and an ordinary chain drifting into
   *   the window would silently break that.
   *
   * ⚠️ The ten-day margin is the same kind of clearance as the `+ 5` above, and in the other
   * direction: it keeps an ordinary policy's expiry outside the boundary rather than one day
   * inside it.
   */
  const ordinaryInceptionCeiling = insideRenewalWindowFloor - 10;
  const renews = renewsPolicyEndingInDays !== undefined;
  const inceptionDaysAgo = renews
    ? 0
    : shortTerm
      ? shortTerm === true
        ? SHORT_TERM_BEGAN_DAYS_AGO
        : shortTerm.beganDaysAgo
      : expiringSoon
        ? randomInt(insideRenewalWindowFloor, 340)
        : randomInt(45, ordinaryInceptionCeiling);
  const termDays = shortTerm ? SHORT_TERM_DAYS : 365;
  const beginsInDays = renews ? (renewsPolicyEndingInDays ?? 0) : 0;
  const policy = await attempt(tally, 'policy', () =>
    postAs<{ id: string }>(app, actors.placement.token, '/policies', {
      opportunityId: opportunity.id,
      inceptionDate: renews
        ? isoDateDaysFromNow(beginsInDays)
        : isoDateDaysAgo(inceptionDaysAgo),
      /*
       * 🔴 MESSAGE 53 §2 ITEM 5 — THE EXPIRY DATE, WHICH READ «—» ON EVERY DEMO POLICY.
       *
       * `expiryDate` is OPTIONAL at placement by design — the DTO says «the insurer confirms the
       * exact period at issuance» — and this seed never supplied it, so the policy section
       * printed an em dash where a customer and an inspector both look for the end of cover.
       *
       * A 365-day term from inception, which is the annual period every other figure in this
       * script assumes (the renewal window on `/dashboards/policy`, the 365-day
       * `CommissionAgreement` effectiveFrom). ⛔ The DTO requires it to be AFTER
       * `inceptionDate`, and `inceptionDaysAgo` is 45–200, so this always lands in the FUTURE —
       * which is also what makes the renewal screens have something to show.
       */
      expiryDate: isoDateDaysFromNow(
        beginsInDays + termDays - inceptionDaysAgo,
      ),
    }),
  );
  if (!policy) return undefined;

  /*
   * 🔴 MESSAGE 69 — A POLICY NUMBER A PERSON CAN READ OUT.
   *
   * It was `POL-OFFICE-A-1765098765432-37`: the office name spelled out and a 13-digit epoch
   * nobody can say aloud, on the one identifier a broker quotes to a customer on the telephone.
   * ⟶ The office letter, the year, and a zero-padded sequence.
   *
   * ⚠️ `Policy` carries `@@unique([organizationId, policyNumber])`, and `nextSeq()` is unique per
   * PROCESS rather than per database — so a deliberate second run (`DEMO_SEED_AGAIN=yes`) can
   * collide. That is a LOUD failure, counted in the tally by name, which is the right trade for
   * an identifier whose whole purpose is to be read: the epoch bought uniqueness nobody needed
   * at the price of the one property the number exists for.
   */
  const officeLetter = orgSlug.slice(-1).toUpperCase();
  const policyNumber = `POL-${officeLetter}-${new Date().getFullYear()}-${String(nextSeq()).padStart(4, '0')}`;
  const coverage = buildCoverageFigures();
  const issued = await attempt(tally, 'policyIssuance', () =>
    postAs(app, actors.placement.token, `/policies/${policy.id}/issuance`, {
      policyNumber,
      issuedPremium: money(premium),
      /*
       * ⚠️ MESSAGE 53 §2 ITEM 5 — `namedPerils` AND `extensions` ARE AN EMPTY ARABIC CELL, AND
       * THEY ARE REPORTED RATHER THAN FILLED.
       *
       * `PolicyScheduleInputDto` accepts both as optional `string[]`, so the route is ready and
       * the screen's «الأخطار المسمّاة» and «التوسعات» rows are blank only because nothing is
       * sent. ⛔ What is missing is the WORDS: these are schedule TERMS an underwriter writes,
       * no decision ratifies one, and none ships anywhere in this product (measured across
       * `translations/` and `seed-data/`).
       *
       * ⛔ AND DECISION 158's TABLE و IS NOT A SOURCE FOR THEM, which is the trap worth naming:
       * it ratifies «ضرر حريق في معدّات المكتب.» and «سرقة بضاعة من المخزن.» — CLAIM
       * DESCRIPTIONS, whole sentences about one event. A named peril is a term («حريق»,
       * «سرقة»), and slicing a noun out of her sentence to make one would be composing a word
       * she did not give. The expiry date beside them IS built, because a date is not a word.
       *
       * ⚠️ RE-MEASURED 2026-11-26 ON DECISION 165 RULING 3's OWN ASKING, AND THE ANSWER IS STILL
       * «NO VOCABULARY» — with a SECOND trap found, closer to hand than decision 158's.
       *
       * A sweep of `translations/` and `seed-data/` for peril words returns three kinds of hit and
       * not one vocabulary: the two LABELS over these very rows (`policySectionNamedPerils`), a
       * negotiation PLACEHOLDER mentioning «استثناء الفيضان» inside an example sentence, and
       * ⛔ the managed INSURANCE LINE names — «تأمين الحريق والأخطار الإضافية», «تأمين السرقة
       * والسطو». A LINE IS NOT A PERIL, and slicing «الحريق» out of a line's name is the same
       * composition as slicing it out of her claim sentence, one table further away.
       *
       * ⛔ AND THE SCHEMA ALREADY CARRIES A WRITTEN DECISION AGAINST BUILDING ONE. The docblock on
       * `InsurerAgreement.insuranceLine` calls «a named sub-peril» free text stored for DISPLAY and
       * says a managed catalogue for it is «the closed-list mistake one level down»: a second
       * vocabulary with its own add-flow, invented before the shape is known. So these two rows
       * stay an EMPTY CELL by design and not by omission, and `PolicyScheduleInputDto` accepting
       * both is the office's room to type its own terms rather than a gap to be filled here.
       */
      schedule: { limits: coverage.limits, sumsInsured: coverage.sumsInsured },
      documents: [],
      ...demoContract(customerLabel, inceptionDaysAgo),
    }),
  );
  if (!issued) return undefined;

  /*
   * 🔴 MESSAGE 53 §2 — THE CHAIN THAT STOPS WITH THE POLICY ISSUED AND UNCHECKED.
   *
   * `demo.policy_check` holds `policy.check` and had nothing to open: every policy this seeder
   * produced was checked in the same breath as it was issued. Halting here leaves exactly the
   * work that account exists for.
   *
   * ⛔ RETURNED AS A HALT rather than by skipping the call and carrying on, which is this file's
   * own rule: a chain that stopped because it was TOLD to and one that stopped because it FAILED
   * are identical in the data unless the halt is declared. And because a halt is not pushed into
   * `policies`, this policy is never invoiced and never claimed — which is correct rather than
   * incidental: money must not move against cover nobody has checked.
   */
  if (stopAfter === 'policyAwaitingCheck') {
    return halt('policyAwaitingCheck', { policyId: policy.id, policyNumber });
  }

  // Maker/checker: the checker must be a DIFFERENT user than whoever placed
  // the cover (Placement) — see policy.controller.ts's own comment.
  const checked = await attempt(tally, 'policyChecking', () =>
    postAs(app, actors.policyCheck.token, `/policies/${policy.id}/checking`, {
      requestedCoverage: {
        limits: coverage.limits,
        sumsInsured: coverage.sumsInsured,
      },
      /* ⚠️ The reason, where this office has declared one person may do both halves. */
      ...combinedDuty(),
    }),
  );
  if (!checked) return undefined;

  // The method is chosen FIRST, because the recipient's shape follows from it: an email address
  // recorded against an `in_person` delivery says the wrong thing about who took the document.
  const deliveryMethod = pick(['email', 'portal', 'courier', 'in_person']);
  const delivered = await attempt(tally, 'policyDelivery', () =>
    postAs(app, actors.sales.token, `/policies/${policy.id}/delivery`, {
      method: deliveryMethod,
      recipient: deliveryRecipient(
        deliveryMethod,
        customerLabel,
        policy.id,
        policyNumber,
      ),
    }),
  );
  if (!delivered) return undefined;

  await attempt(tally, 'policyAcknowledgeReceipt', () =>
    postAs(
      app,
      actors.sales.token,
      `/policies/${policy.id}/delivery/acknowledge-receipt`,
      {},
    ),
  );

  return {
    customerId,
    policyId: policy.id,
    policyNumber,
    premium,
    inceptionDaysAgo,
    insuranceLine,
  };
}

/**
 * 🔴 OWNER DECISION 198 — «بيانات العرض تزرع فواتير تستحقّ خلال ١–٧ أيام، فيمتلئ أول عمود تأخّر
 * خلال أيام والباقي مع الوقت».
 *
 * EVERY SEEDED INVOICE WAS DUE IN 30 DAYS, which is why `/client-accounting`'s overdue ageing
 * buckets read zero on a freshly seeded database -- measured in message 70 §3 finding 6: ten
 * invoices, three genuinely outstanding, all due 27 days in the FUTURE. The arithmetic was
 * correct and the book had nothing late in it.
 *
 * ⛔ AND THE GUARD IS NOT WRITTEN ROUND. `POST /invoices` refuses a past due date BY NAME («an
 * invoice is due today or later»), there is no correction path, and message 70 recorded that
 * writing one in raw SQL is refused: a demo row that could not exist through the product
 * demonstrates something the product does not do. ⟶ So the dates are all in the FUTURE and the
 * book ages into the buckets by itself -- which is her own sentence, «والباقي مع الوقت».
 *
 * ⚠️ 1, 3, 5 AND 7 DAYS, CYCLED RATHER THAN DRAWN. A random share «silently produce[s] nothing»
 * on an unlucky run -- this file's own halted-chain chooser records that cost -- so the caller
 * gets the same spread every time and the first bucket fills within a day of the demo being
 * seeded.
 *
 * ⛔ And the old invoices an office carries in (the opening balance) are NOT seeded here: they are
 * `seed-demo-opening-balances.ts`, a different mechanism from raising an invoice (module 7).
 */
const DEMO_DUE_IN_DAYS = [1, 3, 5, 7, 30] as const;

export interface SeededInvoice {
  id: string;
  policyId: string;
  instalments: { id: string; amount: string }[];
}

export async function maybeInvoicePolicy(
  app: INestApplication<App>,
  actors: Actors,
  policyId: string,
  premium: number,
  tally: Tally,
  /** Which of `DEMO_DUE_IN_DAYS` this invoice takes. The caller cycles it; see decision 198. */
  dueIndex = 0,
): Promise<SeededInvoice | undefined> {
  // taxAmount and feesAmount must both be `<= premiumAmount` (server-enforced
  // against Policy.issuedPremium) — keep both as small fractions of the
  // premium rather than an unrelated fixed range, so this never 422s on a
  // small policy.
  const tax = Math.max(1, Math.round(premium * 0.16));
  const fees = Math.max(1, Math.round(premium * 0.02));
  const firstDue = DEMO_DUE_IN_DAYS[dueIndex % DEMO_DUE_IN_DAYS.length];
  /*
   * Module 7 item 5 — every fourth invoice is paid in three parts, so the screens show an invoice whose
   * first part was collected and sent while the others are still to come. Whole fils, and the last part
   * takes what the division left.
   */
  const fils = Math.round((premium + tax + fees) * 1000);
  const third = Math.floor(fils / 3);
  const when =
    dueIndex % 4 === 3
      ? {
          instalments: [third, third, fils - 2 * third].map((part, i) => ({
            amount: money(part / 1000),
            dueDate: isoDateDaysFromNow(firstDue + i * 30),
          })),
          // Kept only where the line is compulsory motor (item 6); not stored on any other.
          splitReason: 'اتفق المكتب مع العميل على ثلاث دفعات (بيانات تجريبية)',
        }
      : { dueDate: isoDateDaysFromNow(firstDue) };
  return attempt(tally, 'invoice', () =>
    postAs<SeededInvoice>(app, actors.finance.token, '/invoices', {
      policyId,
      taxAmount: money(tax),
      feesAmount: money(fees),
      ...when,
    }),
  );
}

/**
 * MODULE 8 — money taken for a premium of the law's eleven kinds (art. 16/ي/٨) goes on only with its
 * declaration, so the refusal that asks for it is answered with one. Every other premium needs none.
 */
export async function postCollecting<T = Record<string, unknown>>(
  app: INestApplication<App>,
  token: string,
  path: string,
  body: object,
): Promise<T> {
  try {
    return await postAs<T>(app, token, path, body);
  } catch (err) {
    if (!String(err).includes('"BARRED_PREMIUM_NEEDS_DECLARATION"')) throw err;
    return postAs<T>(app, token, path, {
      ...body,
      declarationReason:
        'دفع العميل للمكتب مباشرة واتُّفق مع الشركة على تحويله في اليوم نفسه (بيانات تجريبية)',
      declarationAcknowledged: true,
    });
  }
}

/**
 * 🔴 THE MONEY ACTUALLY ARRIVES ON A SHARE OF INVOICES — message 46 §2.5.
 *
 * The seed invoiced and never collected, so every invoice sat at `INVOICED` for ever and the
 * client funds ledger held no `in` entry at all.
 *
 * ⚠️ AND THE SENTENCE THAT USED TO STAND HERE WAS WRONG, CORRECTED 2026-11-25 AFTER A WALK FROM
 * AN EMPTY DATABASE. It said this step was why «the commission-income figure on four dashboards
 * read zero», which made collecting an invoice sound like what puts commission on a screen. It
 * is not. A `CommissionLedgerEntry` is written by `POST /commission/entries` and by nothing
 * else — see `recordCommission` below, which this seed did not call until message 53 — so the
 * executive and financial dashboards read **JOD 0.000** through every run that exited green.
 * ⟶ The two are independent: this one fills the client funds ledger and the ageing report, and
 *   that one fills the commission tiles.
 *
 * ⛔ Nothing about how commission is computed is touched by either.
 *
 * Through `POST /invoices/:id/receipt`, the product's own route, as the FINANCE actor, who is the
 * only seeded role holding `receipt.record`. The first instalment whole — for most invoices that is all
 * of it, and the invoice reaches `RECONCILED`.
 *
 * `reference` is MANDATORY and doubles as the endpoint's idempotency key, so it carries the
 * invoice id — a re-run cannot book the same money twice.
 */
export async function collectInvoice(
  app: INestApplication<App>,
  actors: Actors,
  invoice: SeededInvoice,
  tally: Tally,
): Promise<boolean> {
  const policy = await rawPrisma.policy.findUnique({
    where: { id: invoice.policyId },
    select: { inceptionDate: true },
  });
  const [first, second] = invoice.instalments;
  const at = `/invoices/${invoice.id}`;
  const receipt = await attempt(tally, 'receipt', () =>
    postCollecting(app, actors.finance.token, `${at}/receipt`, {
      instalmentId: first.id,
      amount: first.amount,
      // Module 8: a cheque is recorded on its own screen and is no receipt until it is collected.
      method: pick(['bank_transfer', 'cliq', 'card']),
      receivedAt: moneyDay(
        policy?.inceptionDate ?? new Date(),
        `rcp:${invoice.id}`,
        1,
        45,
      ),
      reference: `DEMO-RCPT-${invoice.id}`,
    }),
  );
  if (!receipt) return false;
  // Collected -> reconciled. The second step is what the finance screens call settled, and leaving it
  // out would show money received against an instalment that still waits to be matched.
  await attempt(tally, 'invoiceReconciled', () =>
    postAs(app, actors.finance.token, `${at}/reconcile`, {
      instalmentId: first.id,
    }),
  );
  if (second && Number(second.amount) > 100) {
    // Module 7 item 8 — a part payment in dollars, with the rate it was taken at. Demo figures.
    await attempt(tally, 'receiptInDollars', () =>
      postCollecting(app, actors.finance.token, `${at}/receipt`, {
        instalmentId: second.id,
        amount: '100.000',
        currency: 'USD',
        exchangeRate: '0.709',
        rateDate: isoDateDaysAgo(1).slice(0, 10),
        rateSource: 'سعر تجريبي للعرض',
        method: 'bank_transfer',
        reference: `DEMO-USD-${invoice.id}`,
      }),
    );
  }
  return true;
}

/**
 * 🔴 MESSAGE 53 §2 ITEM 8 — THE OFFICE'S LICENSED LINES, WHICH MESSAGE 52 §3-A PROMISED AND DID
 * NOT BUILD.
 *
 * The walk read «أنواع التأمين: —» and «لم تُسجّل أي فروع بعد. لا يُحدّد نوع التأمين إلا من
 * فروعه.» on `/regulatory-compliance` — so the office was placing business on lines its own
 * licence scope did not list, which is the state art. 3 and art. 4/a exist to describe.
 *
 * ## IT DEPENDS ON A STEP THAT ALREADY EXISTS, AND THE ORDER IS A GUARD
 *
 * `BrokerLicenseScopeService.addBranch` REFUSES the branch that would give an office BOTH
 * insurance types unless the office records at least two CURRENT CBJ approvals. The demo offices
 * sell both (motor and property are GENERAL, group medical and life are LIFE), so without the
 * approvals the second type is refused and the scope lists one — a different defect wearing the
 * same «—». ⛔ The service's rule is not touched: what changes is that the demo office satisfies
 * it, the way a real office would.
 *
 * 🔴 AND THE FIRST VERSION OF THIS FUNCTION RECORDED THOSE APPROVALS ITSELF, WHICH WAS A SECOND
 * HOME FOR SOMETHING THE SEED ALREADY DID. `seedCbjApprovals` — called at the tail of
 * `seedEmployees`, which runs before this — already approves THREE people per office and gives
 * the second a LIFE branch, with its own docblock explaining why three and not ten. Measured on
 * the from-empty run of 2026-11-25: FIVE employees per office came back `CURRENT`, three from
 * that step and two from mine, which is how the duplication was found.
 *
 * ⟶ So this function records no approval. It depends on `seedEmployees` having run first, and
 *   says so by CHECKING rather than by assuming: a count below two is recorded and named, which
 *   is the only thing that distinguishes «the order changed» from «the branch was refused».
 *
 * ⚠️ AND A SOLE ESTABLISHMENT STILL CANNOT HOLD BOTH (art. 3/a). Measured: both demo offices are
 * created as corporate brokers, so the rule does not bite here — and if an office's `brokerKind`
 * is ever changed, the refusal is recorded by `attempt` with the service's own sentence rather
 * than swallowed.
 *
 * ⛔ AND THE LINES COME FROM WHAT THE OFFICE'S INSURERS ACTUALLY WRITE, read back from
 * `InsurerOfferedLine` — never a hand-written list. A list here would drift from
 * `LOCAL_INSURER_SEEDS` and `DEMO_INSURER_LINES` the first time either moved, and the drift would
 * look exactly like the defect it replaced.
 */
export async function recordLicensedScope(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  if (!actors.compliance) return 0;

  // ---- 1. the precondition `seedEmployees` is responsible for ----------------------------
  const approved = await rawPrisma.employee.count({
    where: {
      organizationId: orgId,
      cbjApprovalStatus: 'CURRENT',
      terminationDate: null,
    },
  });
  if (approved < 2) {
    tally.errors.push(
      `[licensedScope] ${orgId} records ${approved} CURRENT CBJ approval(s). ` +
        'The scope is recorded all the same and the shortfall is DECLARED (module 16 item 11) — ' +
        'check that `seedEmployees` (which calls ' +
        '`seedCbjApprovals`) ran before this.',
    );
  }

  // ---- 2. one licensed branch per catalogue line this office's insurers write -------------
  const offered = await rawPrisma.insurerOfferedLine.findMany({
    where: { organizationId: orgId },
    select: { insuranceLineId: true },
    distinct: ['insuranceLineId'],
  });
  let added = 0;
  for (const { insuranceLineId } of offered) {
    const branch = await attempt(tally, 'licensedBranch', () =>
      postAs(app, actors.compliance.token, '/broker-license/scope', {
        insuranceLineId,
      }),
    );
    if (branch) added += 1;
  }
  return added;
}

/**
 * 🔴 MESSAGE 53 §2 ITEM 9 — THE OBLIGATIONS CALENDAR, AND MOST OF IT IS AN EMPTY ARABIC CELL.
 *
 * `/regulatory-compliance` read «لا توجد بنود في تقويم الالتزامات.» in both offices. Decision 158
 * §2 asked for this and said «seed a few obligations if a route exists, report if none does».
 *
 * ⟶ A ROUTE EXISTS: `POST /compliance-calendar`, on `compliance-calendar.manage`, held by
 *   `COMPLIANCE_OFFICER` alone — measured, and nothing was granted.
 *
 * ## ⛔ AND THE OBLIGATION NAMES ARE WHAT IS MISSING, NOT THE ROUTE
 *
 * `obligationName` is free Arabic text an office types. No decision ratifies one — decision 158's
 * ten tables carry none — and inventing «التقرير الربعي للبنك المركزي» or anything like it would
 * be writing Arabic the owner has not seen, onto a screen an inspector reads.
 *
 * ⟶ SO ONLY THE TWO THIS PRODUCT CAN ALREADY NAME ARE SEEDED, each sliced from a span that ships
 *   for exactly that thing:
 *
 *     «تجديد الترخيص»            `rcRenewButton`  — the licence renewal, and its due date is the
 *                                                   one art. 11 fixes, so the figure is the
 *                                                   product's own rather than a day I chose.
 *     «إعادة اعتماد الصلاحيات»   `acrHeading`     — the periodic access recertification, which is
 *                                                   a real recurring obligation with its own
 *                                                   screen in this product.
 *
 * ⚠️ TWO IS NOT «a few», AND THAT IS REPORTED RATHER THAN PADDED. A third name is the owner's to
 * give; the gap is in `docs/design-pass-register.md`.
 *
 * ⚠️ AND «one near its due date» IS SATISFIED BY THE LICENCE ROW RATHER THAN BY AN OFFSET I
 * PICKED: for office A the renewal falls 45 days before a term expiring this year or next, and
 * for office B — whose term is already past expiry — it is in the past, which is exactly the
 * overdue row the calendar exists to show.
 */
export async function seedComplianceObligations(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  if (!actors.compliance) return 0;

  /*
   * ⛔ THE DUE DATE IS READ OFF THE PRODUCT, NOT COMPUTED HERE, and that is the point rather than
   * convenience: art. 11's span is a `LegalValue` row (decision 123 moved it out of source), and
   * `GET /broker-license` already answers `renewalDueBy` for the current term by passing that row
   * to `renewalApplicationDueBy`. A `- 45 days` in this script would be the figure's second home
   * and would disagree with the screen the day the row moved.
   */
  const licence = await request(app.getHttpServer())
    .get('/broker-license')
    .set(bearer(actors.compliance.token));
  // `BrokerLicenseSeriesView.current` — the term `pickCurrentTerm` chose, which is the one every
  // screen and the issuance gate both read.
  const renewalDueBy = (
    licence.body as { current?: { renewalDueBy?: string } | null }
  )?.current?.renewalDueBy;
  if (!renewalDueBy) {
    tally.errors.push(
      `[complianceCalendar] ${orgId}: GET /broker-license answered ${licence.status} with no ` +
        'current term, so the renewal obligation has no due date to take and the calendar stays ' +
        'empty.',
    );
    return 0;
  }
  const renewalDue = new Date(renewalDueBy);

  const items: { obligationName: string; dueDate: Date }[] = [
    // ⛔ SLICED, never retyped: see the docblock for which shipping key each comes from.
    { obligationName: 'تجديد الترخيص', dueDate: renewalDue },
    {
      obligationName: 'إعادة اعتماد الصلاحيات',
      // The recertification cycle's own quarter, counted forward from today rather than from a
      // licence date: the two obligations are unrelated and sharing a date would imply they are.
      dueDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  ];

  let created = 0;
  for (const item of items) {
    const row = await attempt(tally, 'complianceObligation', () =>
      postAs(app, actors.compliance.token, '/compliance-calendar', {
        obligationName: item.obligationName,
        // The compliance officer owns both: they are the person the screen's own
        // «الجهة المسؤولة» column names, and the only actor holding the code that reads it.
        ownerUserId: actors.compliance.id,
        dueDate: item.dueDate.toISOString().slice(0, 10),
      }),
    );
    if (row) created += 1;
  }
  return created;
}

const KYC_APPROVAL_REFUSALS: readonly ExpectedRefusal[] = [
  {
    code: 'KYC_SCREENING_HOLD_STANDS',
    why: 'nobody sat down and accepted the hold in writing, and the seed does not pretend one did',
  },
  {
    code: 'KYC_HIGH_RISK_NEEDS_EDD_FIRST',
    why: 'a high-risk file waits at enhanced due diligence, which is work the demo leaves to do',
  },
];

/**
 * 🔴 MESSAGE 53 §2 ITEM 2 — KYC, WHICH DECISION 158 §3 ASKED FOR AND MESSAGE 52 DID NOT BUILD.
 *
 * The walk from an empty database found **all 256 customers reading «بانتظار اعرف عميلك»** and
 * the sales account's bell at **258** — two more than the customer count, because every customer
 * is a notification and nothing had ever cleared one. Measured on `main` at `7f7c6a66`:
 * `seed-demo.script.ts` contained the string `kyc` nowhere at all.
 *
 * ## THE FOUR ACTS, EACH THROUGH THE PRODUCT'S OWN ROUTE
 *
 *   POST /customers/:id/kyc              `kyc.capture`   — SALES, who must also OWN the customer
 *   POST /kyc-records/:id/submit         `kyc.capture`   — SALES
 *   POST /kyc-records/:id/run-screening  `screening.run` — COMPLIANCE
 *   POST /kyc-records/:id/approve        `kyc.approve`   — COMPLIANCE
 *
 * ⛔ MEASURED ACROSS THE TWELVE SEEDED ROLES, AND NOTHING WAS GRANTED: `kyc.capture` is
 * `SALES_RELATIONSHIP_OFFICER` alone and `kyc.approve` / `screening.run` are
 * `COMPLIANCE_OFFICER` alone. That split is also what satisfies
 * `KYCRecord_maker_checker_distinct` for free — the capturer and the approver are two different
 * people because they have to be two different ROLES.
 *
 * ⚠️ AND `start` REFUSES ANYONE BUT THE CUSTOMER'S OWNER (`customer.ownerUserId !== actorUserId`
 * is a 404, not a 403). Every demo customer is created through `/customers` as `actors.sales`,
 * so sales is the owner — which is why this cannot be moved to another actor without the
 * customers moving with it.
 *
 * ## 🔴 AND THE SCREENING HOLD IS NOT WAIVED, WHICH IS THE ONE DECISION IN THIS FUNCTION
 *
 * `decide('APPROVED')` runs `ScreeningHoldService.assertClearToProceed`. Three outcomes:
 * `NO_HOLD` proceeds, `BLOCKED` refuses outright, and `REVIEW_REQUIRED` proceeds ONLY against a
 * written acceptance stored as a `ScreeningHoldRelease` row with the accepter's name on it.
 *
 * ⛔ SO NO `screeningHoldReason` IS SENT. A seed that supplies one would write «accepted in
 * writing» into a register an inspector reads, attributed to an account nobody was sitting at,
 * for a sanctions or PEP finding no human ever looked at. That is the exact silent override the
 * whole mechanism exists to make impossible, and it is worse than a short figure on a demo
 * screen.
 *
 * ⟶ A held file is COUNTED AND NAMED instead. `attempt` records the refusal with the server's
 *   own sentence, so the run's own tally says how many files stopped and why — a measurement the
 *   next reader can act on rather than a number I chose.
 *
 * ⚠️ MEASURED FROM EMPTY, 2026-11-25, WITH THE WATCHLIST SYNC AHEAD OF IT: `kycStart 363 ·
 * kycApprove 359 · failed.kycApprove 4`, and all four refusals are the SAME 422 —
 *
 *   «a high-risk result must go through the EDD path first
 *    (POST /kyc-records/:id/trigger-edd) before a decision can be recorded»
 *
 * ⟶ Four customers screened HIGH RISK, and the product routed them to Enhanced Due Diligence
 *   rather than letting them be approved. ⛔ NOT chased: those four files sitting at the EDD gate
 *   are real work for the compliance account and the EDD path has its own screen, so they are
 *   better demo data than four more approvals would be. Reported, not fixed.
 *
 * ## AND IT IS A SHARE, NOT ALL OF THEM
 *
 * The owner's words are «جزء من العملاء مكتمل «اعرف عميلك»». A list where every row reads
 * «نشِط» has no KYC queue to show, and `/customers/kyc-queue` is a screen in the scenario — so
 * the rest stay `PENDING_KYC` deliberately, which is also what leaves the bell a real number
 * rather than zero.
 */
export async function approveKycForShare(
  app: INestApplication<App>,
  actors: Actors,
  customers: { id: string; legalName: string }[],
  share: number,
  tally: Tally,
): Promise<{ started: number; approved: number }> {
  let started = 0;
  let approved = 0;
  if (!actors.compliance) return { started, approved };
  for (const customer of customers) {
    if (Math.random() >= share) continue;
    const record = await attempt(tally, 'kycStart', () =>
      postAs<{ id: string }>(
        app,
        actors.sales.token,
        `/customers/${customer.id}/kyc`,
        {},
      ),
    );
    if (!record) continue;
    started += 1;
    const submitted = await attempt(tally, 'kycSubmit', () =>
      postAs(app, actors.sales.token, `/kyc-records/${record.id}/submit`, {}),
    );
    if (!submitted) continue;
    const screened = await attempt(tally, 'kycScreening', () =>
      postAs(
        app,
        actors.compliance.token,
        `/kyc-records/${record.id}/run-screening`,
        {},
      ),
    );
    if (!screened) continue;
    // Module 3 — the api refuses the approval of an incomplete file and names what it lacks, so
    // these wait in the queue for somebody to complete them.
    if (isLeftIncomplete(customer.id)) continue;
    // ⛔ NO `screeningHoldReason` — see the docblock. The hold doing its job is declared below
    // and counted as expected; any other refusal fails the run.
    const decided = await attempt(
      tally,
      'kycApprove',
      () =>
        postAs(
          app,
          actors.compliance.token,
          `/kyc-records/${record.id}/approve`,
          /* ⚠️ The reason, where this office has declared one person may do both halves. */
          { ...combinedDuty() },
        ),
      KYC_APPROVAL_REFUSALS,
    );
    if (decided) approved += 1;
  }
  return { started, approved };
}

/**
 * 🔴 MESSAGE 53 §2 ITEM 1 — THE COMMISSION LEDGER ENTRY, WHICH NOTHING HAD EVER WRITTEN.
 *
 * Decision 158 §3 asked for this and message 52 reported nothing declined; the walk from an
 * empty database then found **JOD 0.000** on the executive dashboard, the financial dashboard
 * and every profitability table. Measured on `main` at `7f7c6a66`: `seed-demo.script.ts`
 * contained no call to `POST /commission/entries` at all.
 *
 * ⛔ THROUGH THE PRODUCT'S OWN ROUTE, as the actor who holds `commission.calculate`. Measured
 * across the twelve seeded roles, that is `FINANCE_COLLECTIONS_OFFICER` — `actors.finance`, the
 * same actor that invoices and collects. ⛔ No role was granted anything and no code was minted.
 *
 * ⛔ AND NOTHING ABOUT THE COMPUTATION IS TOUCHED. The service resolves the governed rate from
 * the `CommissionAgreement` in force for the policy's (insurer, line) AT INCEPTION and derives
 * the amount itself; this step supplies a policy id and nothing else. `CalculateCommissionDto`
 * has exactly one field, which is what makes that guarantee structural rather than a promise.
 *
 * ## WHY IT IS NOT CONDITIONAL, WHERE THE INVOICE AND THE CLAIM ARE
 *
 * An invoice is raised on about three quarters of policies and a claim on about two fifths,
 * because a book where every policy is invoiced and claimed shows neither an ageing report nor
 * an open-claims queue. Commission is different: an office earns it on EVERY placement, so a
 * policy with no ledger entry is not a demonstration of anything — it is a gap in the figure
 * the brokers are being shown.
 *
 * ⚠️ AND A 422 HERE IS EXPECTED ON SOME POLICIES RATHER THAN A DEFECT. The service refuses when
 * no agreement is in force for that (insurer, line) pair at that date, and
 * `ensureCommissionAgreements` skips a SECOND open agreement where two line strings resolve to
 * one managed line — correctly, since the constraint permits one. So the refusals are counted
 * and named by `attempt` rather than suppressed, and the run prints how many entries landed.
 *
 * The route is WRITE-ONCE by policy (`findLedgerEntryByPolicyId` resolves an existing entry
 * before any input check), so a re-run cannot double the figure.
 */
export async function recordCommission(
  app: INestApplication<App>,
  actors: Actors,
  policyId: string,
  tally: Tally,
): Promise<boolean> {
  const entry = await attempt(
    tally,
    'commissionEntry',
    () =>
      postAs(app, actors.finance.token, '/commission/entries', { policyId }),
    [
      {
        code: 'COMMISSION_NO_AGREEMENT_IN_FORCE',
        why: 'two line names can share one managed line, which keeps one open agreement',
      },
    ],
  );
  return Boolean(entry);
}

/**
 * 🔴 MESSAGE 53 §2 ITEM 7 — THE CAUSE OF LOSS MATCHES THE COVER, AND THE PER-LINE MATRIX WAS
 * RIGHT ALL ALONG.
 *
 * The walk saw a claim described «تصادم مركبة أثناء التوصيل.» whose mandatory-document list
 * demanded «تقرير طبي». The owner asked which of the two was wrong. **MEASURED: the seed.**
 *
 *   `mandatoryDocTypesFor` reads the POLICY's `insuranceLine`, never the description, and
 *   `classifyInsuranceLine` sends a medical/health/life/GPA line to the `medical` family, which
 *   requires `medical_report` and `invoice`. ⟶ For a claim on a GROUP MEDICAL policy, asking for
 *   a medical report is exactly correct.
 *
 *   `maybeClaimPolicy` picked one of decision 158 table و's five descriptions with `pick(...)`
 *   and never looked at the line. ⟶ A vehicle-collision description landed on a medical policy
 *   about a fifth of the time, and the checklist beside it then read as nonsense.
 *
 * ⛔ SO NOTHING IN `claim.config.ts` IS TOUCHED — the matrix, the classifier and the medical
 * report's HIGHLY_CONFIDENTIAL rule all stand. What changed is which of her five sentences this
 * seed puts on which policy.
 *
 * ⛔ AND THE CLASSIFIER IS IMPORTED, NEVER RE-IMPLEMENTED. A second copy of «which family is
 * this line» in a seed script would disagree with the product the first time a line was renamed,
 * and the disagreement would show up as exactly the defect this is fixing.
 *
 * ⚠️ AND THE FIVE SENTENCES ARE HERS, so the families they can cover are limited by what she
 * wrote: her table has a storm, a collision, a burst pipe, a theft and a fire. ⟶ `medical`,
 * `liability` and `marine` have NO sentence of hers that fits, and for those the choice falls
 * back to her whole set rather than inventing one. ⟶ REPORTED as an empty cell: a line where the
 * cover and the cause still disagree is one of those three, and the words for them are hers.
 */
export function causeOfLossFor(insuranceLine: string): string {
  const STORM = 'ضرر في سقف المستودع بسبب عاصفة.';
  const COLLISION = 'تصادم مركبة أثناء التوصيل.';
  const WATER = 'ضرر مياه بسبب انفجار ماسورة.';
  const THEFT = 'سرقة بضاعة من المخزن.';
  const FIRE = 'ضرر حريق في معدّات المكتب.';
  const ALL = [STORM, COLLISION, WATER, THEFT, FIRE];
  switch (classifyInsuranceLine(insuranceLine)) {
    case 'motor':
      // The one sentence of hers about a vehicle.
      return COLLISION;
    case 'property':
      // Everything but the collision: a storm, a burst pipe, a theft and a fire are all losses
      // to premises or contents.
      return pick([STORM, WATER, THEFT, FIRE]);
    default:
      // `medical`, `liability`, `marine` and `other` — see the docblock's empty cell.
      return pick(ALL);
  }
}

export async function maybeClaimPolicy(
  app: INestApplication<App>,
  actors: Actors,
  policyId: string,
  inceptionDaysAgo: number,
  insuranceLine: string,
  tally: Tally,
): Promise<
  | {
      id: string;
      estimatedLoss: number;
      lossDaysAgo: number;
      sentDaysAgo: number;
    }
  | undefined
> {
  const estimatedLoss = randomInt(500, 30_000);
  /*
   * 🔴 HOISTED, AND RETURNED, BECAUSE THE ADJUSTER'S DATES HAVE TO BE AFTER IT.
   *
   * It was computed inline in the request body and thrown away. `settleClaim` then posted
   * `surveyCompletedAt: isoDateDaysAgo(randomInt(2, 10))` with no knowledge of it — so a loss
   * recorded ONE day ago could carry a survey completed TEN days ago, i.e. **the adjuster
   * surveyed the damage before it happened**. That is the date the owner's walk reports, and it
   * is a draw rather than a constant: most runs look fine, which is why it survived.
   *
   * ⟶ The figure is the claim's now, so the posted date and everything derived from it cannot
   *   disagree. See `settleClaim`.
   */
  const lossDaysAgo = randomInt(1, Math.max(1, inceptionDaysAgo - 1));
  const claim = await attempt(tally, 'claim', () =>
    postAs<{ id: string }>(app, actors.claims.token, '/claims', {
      policyId,
      // Strictly inside cover: after inception, and never in the future.
      lossDate: isoDateDaysAgo(lossDaysAgo),
      causeOfLoss: causeOfLossFor(insuranceLine),
      lossLocation: pick(CITIES),
      estimatedLoss: money(estimatedLoss),
    }),
  );
  if (!claim) return undefined;
  /*
   * MODULE 10 — the claim is SENT to its company («قرارات ٩ تشرين الأول» رقم ٤٣). `POST …/registration`,
   * which this used to call with an adjuster, answers a named refusal now: the office does not
   * register a claim, it sends it and follows it. See `seed-demo-claims.ts`.
   */
  const sentDaysAgo = await sendDemoClaimToCompany(
    app,
    actors,
    claim.id,
    lossDaysAgo,
    tally,
  );
  return sentDaysAgo !== undefined
    ? { id: claim.id, estimatedLoss, lossDaysAgo, sentDaysAgo }
    : undefined;
}

/*
 * MODULE 10 — `settleClaim` WAS HERE. It attached documents, submitted the claim for
 * assessment, decided the assessment, recorded a settlement and second-approved it — six routes
 * that all answer a named refusal since «قرارات ٩ تشرين الأول» رقم ٤٣, because the office no longer assesses
 * or settles. What a demo claim does after it is sent is in `seed-demo-claims.ts`
 * (`followDemoClaim`): papers asked and completed, the company's decision, the customer told,
 * the claim closed.
 */

// ---------------------------------------------------------------------------
// Complaints / Incidents / Vendors
// ---------------------------------------------------------------------------

export async function seedComplaints(
  app: INestApplication<App>,
  actors: Actors,
  customerIds: string[],
  count: number,
  tally: Tally,
): Promise<void> {
  const categories = [
    'denied_claim',
    'delayed_issuance',
    'premium_dispute',
    'unanswered_claim',
    'other',
  ];
  for (let i = 0; i < count && customerIds.length > 0; i += 1) {
    await attempt(tally, 'complaint', () =>
      postAs(app, actors.compliance.token, '/complaints', {
        customerId: pick(customerIds),
        issue: pick([
          'مبلغ التسوية المعروض أقلّ بكثير من كلفة الإصلاح المقدَّرة.',
          'تأخّر تسليم مستندات الوثيقة أكثر من ثلاثة أسابيع.',
          'زاد قسط التجديد بلا توضيح.',
          'لم يصل ردّ بعد اتصالات متابعة متكرّرة عن مطالبة مفتوحة.',
        ]),
        category: pick(categories),
      }),
    );
  }
}

export async function seedIncidents(
  app: INestApplication<App>,
  actors: Actors,
  count: number,
  tally: Tally,
): Promise<void> {
  const severities = ['low', 'medium', 'high', 'critical'];
  const samples = [
    {
      title: 'بريد احتيالي استهدف جهاز موظف مطالبات',
      description:
        'أبلغ موظف مطالبات عن بريد مشبوه يطلب بيانات الدخول، ولم يُفتَح الرابط.',
    },
    {
      title: 'حاسوب محمول تُرك بلا رقابة في غرفة اجتماع عميل',
      description:
        'تُرك حاسوب موظف تنسيب بلا رقابة لوقت قصير، والشاشة مقفلة ولم يُطّلَع على بيانات.',
    },
    {
      title: 'بريد أُرسل لغير صاحبه وفيه مستند عميل',
      description:
        'أُرسل جدول وثيقة إلى مستلم خطأ داخل المكتب نفسه، واستُرجع فوراً.',
    },
    {
      title: 'نمط دخول غير معتاد على حساب في المالية',
      description: 'سُجّلت محاولات دخول فاشلة متكرّرة خارج ساعات العمل.',
    },
    {
      title: 'مراجعة صلاحيات مورّد متأخّرة',
      description:
        'تبيّن في فحص التزام دوري أن مراجعة صلاحيات مورّد خارجي تأخّرت عن موعدها.',
    },
  ];
  for (let i = 0; i < count; i += 1) {
    const s = samples[i % samples.length];
    await attempt(tally, 'incident', () =>
      postAs(app, actors.compliance.token, '/incidents', {
        title: s.title,
        description: s.description,
        severity: pick(severities),
        // Module 11 item 10: a report says when the incident was discovered, with its hour.
        discoveredAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
      }),
    );
  }
}

export async function seedVendors(
  app: INestApplication<App>,
  actors: Actors,
  count: number,
  tally: Tally,
): Promise<void> {
  /*
   * 🔴 ONE LIST OF COUPLES, NOT TWO PARALLEL ARRAYS — MESSAGE 68 §4 ROW 3.
   *
   * The owner's sheet: *«أنواع المورّدين مزاحة بخطوة»* — the vendor types are shifted by one.
   * And they were, exactly: `names` began with the loss adjuster while `types` began with the
   * reinsurer, and the two were indexed independently, so FIVE of the six vendors carried the
   * wrong type and only the last one («القمّة للوازم المكتبية» / `other`) happened to line up:
   *
   *   المكتب الإقليمي لتسوية الخسائر   was `reinsurer`             → is `loss_adjuster`
   *   السحابة الآمنة لخدمات الاستضافة  was `loss_adjuster`         → is `it_cloud`
   *   النخبة للطباعة والأرشفة          was `it_cloud`              → is `printing_archiving`
   *   الأفق للتسويق ومركز الاتصال      was `printing_archiving`    → is `marketing_call_centre`
   *   مجمّع إعادة التأمين الأردني       was `marketing_call_centre` → is `reinsurer`
   *
   * ⚠️ AND NOTHING COULD HAVE CAUGHT IT. Both arrays were the right length, both held the right
   * VALUES, `tsc` is happy with two `string[]`, and every vendor was created successfully with a
   * valid type. The only reader who could see it is a person looking at `/vendors` and knowing
   * what a reinsurance pool is — which is how she found it.
   *
   * ⟶ The couple is the fix: a name and its type cannot be indexed apart when they are one
   * object, and ⛔ the two `i % length` reads that allowed the drift are gone.
   */
  const vendors = [
    { name: 'المكتب الإقليمي لتسوية الخسائر', type: 'loss_adjuster' },
    { name: 'السحابة الآمنة لخدمات الاستضافة', type: 'it_cloud' },
    { name: 'النخبة للطباعة والأرشفة', type: 'printing_archiving' },
    { name: 'الأفق للتسويق ومركز الاتصال', type: 'marketing_call_centre' },
    { name: 'مجمّع إعادة التأمين الأردني', type: 'reinsurer' },
    { name: 'القمّة للوازم المكتبية', type: 'other' },
  ] as const;
  for (let i = 0; i < count; i += 1) {
    await attempt(tally, 'vendor', () =>
      postAs(app, actors.compliance.token, '/vendors', {
        /*
         * ⚠️ THE SAME «#NN» ON A SECOND SCREEN, FOUND RATHER THAN NAMED. Message 53 §2 item 3
         * names the customer cards; `/vendors` carried it too. Measured: there are six names
         * and `NUM.vendorsPerOrg` is six, so `i % vendors.length` hands each out exactly once per
         * office, and `Vendor.name` carries no unique constraint — the suffix was distinguishing
         * nothing.
         */
        name: vendors[i % vendors.length].name,
        // ⚠️ ONE index into ONE list — see the note above. Two `i % length` reads over parallel
        // arrays is what let the pairing drift by a step with nothing failing.
        vendorType: vendors[i % vendors.length].type,
      }),
    );
  }
}

// ---------------------------------------------------------------------------
// Preflight
// ---------------------------------------------------------------------------

export async function preflight(): Promise<void> {
  const orgA = await rawPrisma.organization.findUnique({
    where: { id: ORG_A_ID },
  });
  if (!orgA) {
    throw new Error(
      'Default organization not found in this database. Run `npm run db:seed` (against the DEV .env) first — ' +
        'this script only ADDS demo data on top of the base seed, it does not replace it.',
    );
  }
  const permissionCount = await rawPrisma.permission.count();
  if (permissionCount === 0) {
    throw new Error(
      'No RBAC permissions found. Run `npm run db:seed` first — it seeds Roles/Permissions before this ' +
        'script can grant any of them to the demo actor accounts.',
    );
  }

  /*
   * ═════════════════════════════════════════════════════════════════════════════════════════
   * 🔴 AND IT REFUSES TO RUN TWICE ON ONE DATABASE — MESSAGE 68 §4 ROW 1.
   *
   * ## WHAT HAPPENED, IN THE OWNER'S OWN WORDS
   *
   * *«الزرع يرفض أن يشتغل مرّتين على القاعدة نفسها (هكذا صار عندك ٥١٢ عميلاً مكرّراً)»* — the
   * seed must refuse a second run on the same database; that is how she ended up with 512
   * duplicate customers.
   *
   * ## ⛔ AND IT IS A REFUSAL RATHER THAN «MAKE IT IDEMPOTENT», WHICH WAS CONSIDERED
   *
   * Everything this script creates it creates through the real HTTP API as a real officer —
   * `POST /customers`, `POST /leads`, the whole pipeline — which is the entire point of it: the
   * data is reachable because the product put it there. ⛔ There is no `where` to upsert on: two
   * customers of the same name in one office is a LEGITIMATE state the product allows (and the
   * walkthrough deliberately asks her to meet the refusal for a duplicate REGISTRATION NUMBER,
   * which is a different uniqueness). ⟶ So a second run cannot recognise its own first run's
   * rows, and the honest control is to refuse before writing anything.
   *
   * ## WHAT IT COUNTS, AND WHY THIS COUNT
   *
   * The customers of office A whose OWNER is one of this script's own `demo.*` actor accounts.
   *
   * ⛔ NOT «any customer»: a developer who created one by hand through the UI must not be told the
   * demo seed has already run. ⛔ And not the ORGANIZATION's existence, which the base seed
   * creates. ⛔ And not an id prefix — the ids are the API's own and carry no marker, which the
   * first version of this guard assumed and was wrong about.
   *
   * ⚠️ `demo.` IS THE RIGHT MARKER AND THIS FILE ALREADY SAYS SO: `actorEmail` carries a note
   * that `releaseActorsForHumanLogin` finds the accounts again by that exact name, *«so a rename
   * cannot leave the release hunting for accounts that no longer answer to that name»*. The same
   * property is what makes it a reliable signature here.
   *
   * ⚠️ AND THE WAY FORWARD IS NAMED, because a refusal that does not say what to do next is the
   * defect `check:load-error-way-forward` exists for — one gate over, in the product, for exactly
   * this reason.
   * ═════════════════════════════════════════════════════════════════════════════════════════
   */
  /*
   * ⚠️ TWO READS, NOT A NESTED `where`. `Customer.ownerUserId` is a BARE COLUMN with no Prisma
   * relation — the schema says so and message 65 §8 recorded why — so `owner: { email: … }` does
   * not compile. The first version wrote exactly that.
   */
  const demoActorIds = (
    await rawPrisma.user.findMany({
      where: { organizationId: ORG_A_ID, email: { startsWith: 'demo.' } },
      select: { id: true },
    })
  ).map((u) => u.id);
  const alreadySeeded =
    demoActorIds.length === 0
      ? 0
      : await rawPrisma.customer.count({
          where: {
            organizationId: ORG_A_ID,
            ownerUserId: { in: demoActorIds },
          },
        });
  if (alreadySeeded > 0 && process.env.DEMO_SEED_AGAIN !== 'yes') {
    throw new Error(
      `REFUSED: this database already holds ${alreadySeeded} demo customer(s) in office A, so ` +
        'the demo seed has run here before. Running it again would not update them — every row ' +
        'is created through the real API and a second run creates a SECOND set, which is how a ' +
        'database ends up with 512 duplicate customers.\n' +
        '\n' +
        'What to do:\n' +
        '  * to start clean — reset the database, re-migrate, run `npm run db:seed`, then this ' +
        'script. That is the only path that gives the figures `docs/first-run.md` promises.\n' +
        '  * to release demo logins from an MFA prompt without re-seeding — ' +
        '`npm run demo:release -w api` (and `sample:release` for the sample.* accounts).\n' +
        '  * if you really do want a second set on purpose, set DEMO_SEED_AGAIN=yes. ⛔ Nothing ' +
        'in the walkthrough needs that, and the duplicate rows are not distinguishable from the ' +
        'first set afterwards.',
    );
  }
}

// ---------------------------------------------------------------------------
// Per-Organization orchestration
// ---------------------------------------------------------------------------

/**
 * WHAT HAPPENS TO AN ISSUED POLICY — commission, an invoice, a receipt, a claim, a settlement.
 *
 * 🔴 EXTRACTED IN MESSAGE 69, AND THE REASON IS THE SAME ONE THAT SPLIT THIS FILE OFF.
 *
 * `seed-demo-topup.script.ts` has to do exactly this to the policies it carries forward, and the
 * shares below are not arbitrary — each is a measured demonstration decision with a recorded
 * reason (message 46 §2.5 for two of them, message 53 §2 item 1 for the third). ⛔ A second copy
 * would drift from those reasons the first time one was tuned, and the two scripts would then
 * seed two different-looking books while both claiming to seed "the demo".
 *
 * ⟶ One copy, two callers. Nothing in the body changed when it moved.
 */
export async function driveIssuedPolicies(
  app: INestApplication<App>,
  actors: Actors,
  policies: PipelineResult[],
  tally: Tally,
): Promise<{
  invoicesCreated: number;
  claimsCreated: number;
  receiptsRecorded: number;
  claimsSettled: number;
  commissionRecorded: number;
}> {
  let invoicesCreated = 0;
  let claimsCreated = 0;
  let receiptsRecorded = 0;
  let claimsSettled = 0;
  let commissionRecorded = 0;
  for (let i = 0; i < policies.length; i += 1) {
    // MESSAGE 53 §2 ITEM 1 — on EVERY issued policy, not a share: an office earns commission on
    // every placement, so a policy without an entry is a hole in the figure rather than a state
    // worth demonstrating. See `recordCommission`.
    if (await recordCommission(app, actors, policies[i].policyId, tally)) {
      commissionRecorded += 1;
    }
    if (Math.random() < 0.75) {
      /*
       * ⚠️ `invoicesCreated` IS THE CYCLE INDEX — owner decision 198. It counts the invoices this
       * run has raised, so passing it spreads the due dates evenly across 1, 3, 5, 7 and 30 days
       * without a second counter to keep in step. ⛔ Not `i`, which counts POLICIES: only about
       * three quarters of them are invoiced, so `i` would bunch the spread wherever the draw
       * happened to skip.
       */
      const invoice = await maybeInvoicePolicy(
        app,
        actors,
        policies[i].policyId,
        policies[i].premium,
        tally,
        invoicesCreated,
      );
      invoicesCreated += 1;
      /*
       * MESSAGE 46 §2.5 — about two thirds of invoices are actually paid.
       *
       * Not all of them: an ageing report with nothing outstanding has nothing to report, and
       * `/collections` exists to show what has NOT been collected. Two thirds puts a real figure
       * on the commission-income tiles and leaves a real figure on the ageing one.
       */
      // One paid in parts is always collected on, so its first part shows money in and money sent.
      if (invoice && (invoice.instalments.length > 1 || Math.random() < 0.65)) {
        if (await collectInvoice(app, actors, invoice, tally)) {
          receiptsRecorded += 1;
        }
      }
    }
    if (Math.random() < 0.4) {
      const claim = await maybeClaimPolicy(
        app,
        actors,
        policies[i].policyId,
        policies[i].inceptionDaysAgo,
        // Message 53 §2 item 7 — the line the cover is on, so the cause of loss can match it.
        policies[i].insuranceLine,
        tally,
      );
      claimsCreated += 1;
      /*
       * MESSAGE 46 §2.5 — about half of claims settle.
       *
       * The rest stay open, which is what the claims dashboard and the SLA screens are for. A
       * file where every claim is closed shows neither.
       */
      if (claim && Math.random() < 0.5) {
        // «claimsSettled» in the report now counts claims THE COMPANY DECIDED (module 10).
        if (await followDemoClaim(app, actors, claim, tally)) {
          claimsSettled += 1;
        }
      }
    }
  }
  return {
    invoicesCreated,
    claimsCreated,
    receiptsRecorded,
    claimsSettled,
    commissionRecorded,
  };
}

export interface OrgSeedSummary {
  orgId: string;
  orgSlug: string;
  orgLabel: string;
  actors: Actors;
  customersCreated: number;
  leadFunnelCustomers: number;
  fullPipelinesCompleted: number;
  invoicesCreated: number;
  claimsCreated: number;
  /** Message 46 §2.1 — the chains that stop on purpose, so the report can name who sits where. */
  haltedChains: HaltedChain[];
  /** Message 46 §2.5 — how many of each were taken the rest of the way. */
  receiptsRecorded: number;
  claimsSettled: number;
  /** Message 53 §2 item 1 — how many policies got a commission ledger entry. The figure the
   *  executive and financial dashboards read, which was zero through every run before this. */
  commissionRecorded: number;
}

/**
 * 🔴 WHAT A CALLER MAY SUBSTITUTE — ADDED FOR OWNER DECISION 220'S THIRD DEMO OFFICE.
 *
 * Office C has TWO accounts and about ten customers, and both of those are the owner's decision
 * rather than a scale this function should guess. ⛔ AND THE ALTERNATIVE WAS A SECOND COPY OF
 * THIS FUNCTION, which is the thing this repository keeps paying for: every stage below —
 * employees, leads, customers, KYC, the licence term and its scope, the pipelines, the halted
 * chains, complaints, incidents, vendors — would have been written twice and the two would have
 * drifted on the first module that touched one of them.
 *
 * ⚠️ `actors` IS WHAT THE COMBINED MODE MEANS. Office C declares merged duties, so one person
 * lawfully records AND approves; passing a map whose keys all resolve to that person is the
 * faithful expression of it, not a trick. ⛔ Offices A and B pass nothing and keep eleven
 * accounts, which is decision 220 ruling 4: the separation between two people is tried only from
 * them.
 */
export interface SeedOrganizationOverrides {
  /** Every actor key, already created and signed in. Absent ⟶ this function creates all eleven. */
  actors?: Actors;
  /** A per-office scale. Absent keys fall back to `NUM`, so a caller states only what differs. */
  counts?: Partial<typeof NUM>;
  /**
   * 🔴 THE REASON THIS OFFICE'S ONE PERSON GIVES FOR DOING BOTH HALVES — see
   * `setCombinedDutyReason`'s header for the run that asked for it.
   *
   * ⛔ ABSENT FOR AN OFFICE THAT SEPARATES DUTIES, which is every office unless it has declared
   * otherwise. Passing one where two people act is harmless (the field is not read) and passing
   * NONE where one person acts stops the chain at its first checker act, silently, with eight
   * needs assessments and no opportunity behind them.
   */
  combinedDutyReason?: string;
  /**
   * A premium threshold for this office's FIRST chain, so one recommendation stops at its
   * approval — see `setApprovalThresholdOnce`. ⛔ Absent for offices A and B, whose chains and
   * figures decision 220 ruling 4 keeps as they are.
   */
  approvalThresholdOnce?: string;
}

export async function seedOrganization(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  orgLabel: string,
  tally: Tally,
  overrides: SeedOrganizationOverrides = {},
): Promise<OrgSeedSummary> {
  console.log(`\n=== ${orgLabel} (${orgSlug}) ===`);

  /** The counts THIS office runs at. ⛔ `NUM` is still the default and is never mutated. */
  const num = { ...NUM, ...overrides.counts };

  /*
   * ⚠️ SET FOR THIS OFFICE, AND SET AGAIN BY THE NEXT ONE — ⛔ not cleared in a `finally`, and
   * that is a deliberate second thought rather than an omission.
   *
   * A `finally` wrapper around this function's body re-indented three hundred and thirty lines of
   * a file CI has never linted (`apps/api/scripts/` is outside eslint's glob), which is a diff
   * nobody can review for a property one line expresses. ⟶ Every caller sets the value before it
   * seeds an office, so a previous office's reason is always overwritten rather than inherited.
   *
   * ⚠️ AND PARTS B TO F NEED IT SET TOO: they act on each office in turn, after this function has
   * returned, and the disposal and data-sharing approvals are checker acts like these. A value
   * that survived the function is therefore RIGHT for them — the top-up sets it per office in its
   * own loop for exactly that reason.
   */
  setCombinedDutyReason(overrides.combinedDutyReason);
  setApprovalThresholdOnce(overrides.approvalThresholdOnce);

  let actors: Actors;
  if (overrides.actors) {
    console.log('- actors: supplied by the caller');
    actors = overrides.actors;
  } else {
    console.log('- actors...');
    actors = await ensureActors(app, orgId, orgSlug, tally);
    const missing = ACTOR_ROLE_DEFS.map((d) => d.key).filter(
      (key) => !actors[key],
    );
    if (missing.length > 0) {
      throw new Error(
        `Could not provision these actor accounts for ${orgLabel}: ${missing.join(', ')} — see errors above. ` +
          `Every pipeline step below needs all 8.`,
      );
    }
  }

  console.log('- insurers...');
  const insurers = await ensureInsurersForOrg(orgId, tally);
  await ensureCommissionAgreements(orgId, insurers, tally);
  // MODULE 10 — BEFORE any claim: a claim reads its company's response period when it is
  // reported, so an agreement written afterwards would change nothing on it.
  await seedDemoClaimSettings(
    app,
    actors,
    insurers.map((i) => i.id),
    tally,
  );
  if (orgId === ORG_A_ID && actors.admin) {
    /*
     * THE OFFICE ADMINISTRATOR, not the security administrator. `POST /insurers` requires
     * `insurer.create`, which only OFFICE_ADMINISTRATOR holds — so this call used to answer 403 and
     * the assertion below reported that the duplicate-name refusal "did not come", about a request
     * the collision check never reached. A 403 and a 409 are different failures and the old wording
     * could not tell them apart.
     */
    await proveDuplicateSpellingIsRefused(app, actors.officeAdmin.token);
  }

  console.log(`- ${num.employeesPerOrg} employees...`);
  await seedEmployees(app, actors, num.employeesPerOrg, tally);

  /*
   * 🔴 MODULE 6 — THE SAMPLE CONSENT TEXT IS PUBLISHED HERE NOW, BEFORE THE PIPELINE.
   *
   * It was published by the top-up alone (part D, decision 195/3 and 196), which runs AFTER this
   * script. That order was harmless while no step here needed a consent; sending a request for
   * quotes needs one per company now, and a consent cannot be recorded with no published text
   * (`CONSENT_TEXT_NOT_PUBLISHED`, decision 173 row 28). ⛔ Same text, same marker «نصّ تجريبي»,
   * same role (the demo office administrator, decision 196) — the top-up finds a version already
   * there and leaves it alone, which is the branch it has always had.
   */
  if (actors.officeAdmin) {
    const published = await rawPrisma.consentTextVersion.count({
      where: { organizationId: orgId },
    });
    if (published === 0) {
      console.log('- sample consent text (marked تجريبي)...');
      await attempt(tally, 'sampleConsentText', () =>
        postAs(
          app,
          actors.officeAdmin.token,
          '/consent-text',
          SAMPLE_CONSENT_TEXT,
        ),
      );
    }
  }

  console.log(`- ${num.leadsPerOrg} leads across the funnel...`);
  const leadFunnelCustomers: SeededCustomer[] = [];
  for (let i = 0; i < num.leadsPerOrg; i += 1) {
    const stage =
      i < Math.round(num.leadsPerOrg * 0.3)
        ? 'CONVERTED'
        : i < Math.round(num.leadsPerOrg * 0.5)
          ? 'QUALIFIED'
          : i < Math.round(num.leadsPerOrg * 0.75)
            ? 'CONTACTED'
            : 'NEW';
    const customer = await seedLeadFunnel(app, actors, stage, tally);
    if (customer) leadFunnelCustomers.push(customer);
  }

  console.log(`- ${num.customersPerOrg} standalone customers...`);
  const standaloneCustomers: SeededCustomer[] = [];
  for (let i = 0; i < num.customersPerOrg; i += 1) {
    const customer = await attempt(tally, 'customer', () =>
      Math.random() < 0.55
        ? createIndividualCustomer(app, actors)
        : createCorporateCustomer(app, actors),
    );
    if (customer) standaloneCustomers.push(customer);
    if ((i + 1) % 50 === 0) console.log(`  ...${i + 1}/${num.customersPerOrg}`);
  }

  const allCustomers = [...standaloneCustomers, ...leadFunnelCustomers];

  /*
   * MESSAGE 53 §2 ITEM 2 — KYC BEFORE THE PIPELINES, so the rest of the run and every screen
   * after it sees customers in the state a real office's would be in. Measured: nothing outside
   * the KYC module reads `Customer.status`, so the order is about what the screens show rather
   * than about a gate.
   */
  /*
   * 🔴 MEASURED ON A FRESH DATABASE, 2026-11-25 — AND WITHOUT THIS STEP THE KYC ONE APPROVES
   * NOTHING AT ALL.
   *
   * The first run of `approveKycForShare` against an empty database logged, 58 times:
   *
   *   UNABLE_TO_SCREEN via Built-in watchlist cache (OFAC SDN + UN Consolidated). The local
   *   sanctions cache is empty — the watchlist sync has never completed. Run
   *   POST /watchlist-sync/run. This is NOT a clear result — the KYC file is escalated for
   *   compliance review.
   *
   * ⟶ `UNRESOLVED_SCREENING` is a REVIEW_REQUIRED hold, and this seeder does not waive one (see
   *   `approveKycForShare`) — so every file would stop there and the customer list would stay
   *   uniformly «بانتظار اعرف عميلك», which is the defect message 53 §2 item 2 exists to fix.
   *
   * ⛔ THE REMEDY IS THE ROUTE THE ERROR ITSELF NAMES, as the actor holding
   * `sanctions.screen` — `COMPLIANCE_OFFICER` alone, measured, and nothing was granted. The
   * sweep is otherwise nightly, so a database minutes old has never had one.
   *
   * ⚠️ IT REACHES THE NETWORK, so on a machine with no route to the OFAC and UN lists it fails —
   * and that is recorded by `attempt` and said out loud rather than swallowed, because the
   * consequence (no KYC approvals) would otherwise look like a defect in the KYC step.
   */
  if (actors.compliance) {
    const synced = await attempt(tally, 'watchlistSync', () =>
      postAs(app, actors.compliance.token, '/watchlist-sync/run', {}),
    );
    console.log(
      synced
        ? '- watchlist sync run (the sanctions cache is empty on a fresh database)'
        : '- watchlist sync FAILED — screening will answer UNABLE_TO_SCREEN and NO KYC file can ' +
            'be approved without waiving a hold, which this seeder does not do',
    );
  }

  const files = await completeDemoCustomerFiles(app, actors, orgId, tally);
  console.log(
    `- customer files: ${files.completed} completed, ${files.leftIncomplete} left incomplete on purpose, ` +
      `${files.insured} insured person(s) added`,
  );

  console.log(`- KYC on a share of ${allCustomers.length} customers...`);
  const kyc = await approveKycForShare(
    app,
    actors,
    allCustomers,
    num.kycShare,
    tally,
  );
  console.log(
    `  ...${kyc.started} files opened, ${kyc.approved} approved (the rest stay «بانتظار اعرف عميلك», which is what the KYC queue is for)`,
  );

  /*
   * THE LICENCE TERM COMES BEFORE THE PIPELINES, and the order is the whole point.
   *
   * An office with no term on record may not place new business (art. 21/a/9), so recording the term
   * after the pipelines would refuse every one of them and then licence an office with nothing in it —
   * which is exactly what happened to office B before this call existed: fifteen refusals, no
   * policies, no invoices, no claims, and a walkthrough describing an office that could not exist.
   */
  if (actors.compliance) {
    await ensureBrokerLicenseTermForOffice(
      app,
      orgSlug,
      actors.compliance.token,
      tally,
    );
    /*
     * MESSAGE 53 §2 ITEMS 8 AND 9 — the licence SCOPE and the obligations calendar, both of
     * which hang off the term just recorded and so cannot run before it. The scope is also
     * before the pipelines, which is where a real office's would be: an office places business
     * on lines its licence lists.
     */
    const branches = await recordLicensedScope(app, actors, orgId, tally);
    const obligations = await seedComplianceObligations(
      app,
      actors,
      orgId,
      tally,
    );
    console.log(
      `- licence scope: ${branches} licensed branch(es); compliance calendar: ${obligations} obligation(s)`,
    );
  }

  console.log(`- ${num.fullPipelinePerOrg} full sales-to-policy pipelines...`);
  const pipelineTargets = standaloneCustomers.slice(0, num.fullPipelinePerOrg);
  const policies: PipelineResult[] = [];
  for (let i = 0; i < pipelineTargets.length; i += 1) {
    const result = await runFullPipeline(
      app,
      actors,
      orgSlug,
      insurers,
      pipelineTargets[i].id,
      tally,
      undefined,
      pipelineTargets[i].legalName,
      /*
       * 🔴 MESSAGE 69 — EVERY THIRD POLICY EXPIRES INSIDE THE RENEWAL WINDOW.
       *
       * Measured before this existed: 0 of 0 — no seeded policy was ever inside the 90-day
       * window, so `/dashboards/policy`'s expiring tile and the renewal screens opened empty on
       * a database minutes old.
       *
       * ⛔ A SHARE, NOT ALL OF THEM: a book where every policy is about to lapse is as false as
       * one where none is, and the renewal screens are worth reading only when they show a
       * subset. ⛔ And `i % 3` rather than `Math.random() < 0.33`, so the count is the same every
       * run and the report can state it — the halted-chain chooser's own lesson, one stage over.
       */
      /*
       * MODULE 18 item 6 — the second, third and fifth chains are six-month policies concluded
       * after Law 11 of 2026: three, so that one at least is on a line art. 29/ج is derived for
       * (a chain's line is a draw, and compulsory motor is not derived).
       */
      {
        expiringSoon: i % 3 === 0,
        shortTerm: i === 1 || i === 2 || i === 4,
      },
    );
    if (result && !isHalted(result)) policies.push(result);
    console.log(
      `  ...pipeline ${i + 1}/${pipelineTargets.length}${result && !isHalted(result) ? ' -> ' + result.policyNumber : ' (stopped early, see errors)'}`,
    );
  }

  /*
   * 🔴 THE CHAINS THAT STOP ON PURPOSE — message 46 §2.1.
   *
   * AFTER the full pipelines, on their OWN customers, taken from the far end of the standalone
   * list so the two sets cannot overlap: a customer who is both halfway through one chain and
   * the holder of a delivered policy is a worse demonstration than either, and a presenter
   * looking for "the one with no programme" would find a programme.
   */
  const haltedChains: HaltedChain[] = [];
  const schedule = haltedChainSchedule();
  const haltTargets = standaloneCustomers.slice(
    num.fullPipelinePerOrg,
    num.fullPipelinePerOrg + schedule.length,
  );
  if (num.customersPerOrg < SMALL_OFFICE_BELOW) {
    // The third office is ten customers on purpose; the first two carry a chain at every stage.
    if (haltTargets.length < schedule.length) {
      bump(tally, 'expected', `haltedChains: ${orgSlug} is a small office`);
    }
  } else if (haltTargets.length < schedule.length) {
    tally.errors.push(
      `[haltedChains] ${orgSlug} has ${haltTargets.length} customers free for ${schedule.length} ` +
        `halted chains — raise DEMO_CUSTOMERS_PER_ORG or lower HALTED_CHAINS_PER_OFFICE. The ` +
        `stages that got no customer are missing from the demo, which is what this says out loud.`,
    );
  }
  console.log(`- ${haltTargets.length} chains halted on purpose...`);
  for (let i = 0; i < haltTargets.length; i += 1) {
    const stage = schedule[i];
    const result = await runFullPipeline(
      app,
      actors,
      orgSlug,
      insurers,
      haltTargets[i].id,
      tally,
      stage,
      haltTargets[i].legalName,
    );
    if (isHalted(result)) {
      haltedChains.push(result);
      console.log(`  ...halted at ${stage} -> ${haltTargets[i].legalName}`);
    } else {
      /*
       * It ran past its stop, or it failed before reaching it. Either way the stage has one
       * fewer chain than the plan says, and a presenter told to look for it would find nothing.
       * ⛔ Counted and NAMED rather than silently absorbed — a halted-chain seeder whose output
       * nobody checks is indistinguishable from one that never ran.
       */
      bump(tally, 'failed', `halted:${stage}`);
      tally.errors.push(
        `[haltedChains] ${orgSlug}: the chain meant to stop at ${stage} did not — ` +
          `${haltTargets[i].legalName} is not sitting at that stage`,
      );
    }
  }

  console.log(`- invoices/claims on ${policies.length} issued policies...`);
  const {
    invoicesCreated,
    claimsCreated,
    receiptsRecorded,
    claimsSettled,
    commissionRecorded,
  } = await driveIssuedPolicies(app, actors, policies, tally);

  /*
   * 🔴 MESSAGE 53 §2 — THE FOLLOW-UP ALERT, WHICH DECISION 158 §3 ASKED FOR AND NOTHING RAN.
   *
   * Process 27's sweep raises an alert on every REGISTERED claim the insurer has not answered
   * within the configured business days. It is otherwise NIGHTLY, so a presenter running the
   * seed in the morning opened `/claims` and the SLA screens with no alert on any of them — the
   * scheduler had never fired on a database that was minutes old.
   *
   * ⛔ Through `POST /claims/follow-up-sweep`, the route the screen's own control calls, as the
   * CLAIMS actor who holds `claim.followup.manage` — measured, `CLAIMS_OFFICER` alone, and
   * nothing was granted.
   *
   * ⛔ ONCE, AT THE END, AND AFTER THE CLAIMS: a sweep run before them has nothing to scan, which
   * is the ordering failure `ensureBrokerLicenseTermForOffice` records from the other direction.
   * It is idempotent by its own design (an alert already raised is not raised twice), so a
   * re-run costs nothing.
   */
  await leaveTwoLateClaims(app, orgId, actors, tally);
  const sweep = await attempt(tally, 'claimFollowUpSweep', () =>
    postAs(app, actors.claims.token, '/claims/follow-up-sweep', {}),
  );
  console.log(
    sweep
      ? '- claim follow-up sweep run once (otherwise nightly, so a fresh database has no alerts)'
      : '- claim follow-up sweep FAILED — see the error tally; the SLA screens will show no alerts',
  );

  console.log(
    `- ${num.complaintsPerOrg} complaints, ${num.incidentsPerOrg} incidents, ${num.vendorsPerOrg} vendors...`,
  );
  await seedComplaints(
    app,
    actors,
    allCustomers.map((c) => c.id),
    num.complaintsPerOrg,
    tally,
  );
  await seedIncidents(app, actors, num.incidentsPerOrg, tally);
  await seedVendors(app, actors, num.vendorsPerOrg, tally);

  // LAST, because it has to pick an insurer that already holds policies — the deactivation screen
  // is only worth looking at when its five impact counts are not all zero.
  // `insurer.deactivate` is OFFICE_ADMINISTRATOR's, not the security administrator's — so this
  // step produced nothing at all until the actor was corrected, which is why office A's suspension
  // screen read five zeros: the impact counts are computed by the route this never reached.
  if (actors.officeAdmin) {
    console.log('- deactivating one insurer that has live commitments...');
    await deactivateOneInsurerWithCommitments(
      app,
      orgId,
      actors.officeAdmin.token,
      tally,
    );
  }

  // MODULE 13 — customers moving between brokers and the co-brokerage agreements, LAST: it
  // chooses among the customers and the policies in force written above. Its own file.
  console.log('- customers moving between brokers, co-brokerage...');
  await seedDemoBrokerRelations(app, orgId, actors, tally);

  // MODULE 15 — the national list, the screening it causes, the answers about public positions
  // and one risk review. After everything above: it chooses among the approved files. Its own file.
  console.log(
    '- know your customer: national list, screening, public positions...',
  );
  await seedDemoModule15(app, orgId, actors, tally);

  // MODULE 4 — papers, waiting requests and one withdrawal, and one privacy notice that changed.
  console.log('- mandates and a changed privacy notice...');
  await seedDemoMandates(app, orgId, actors, tally);
  // MODULE 12 — complaints and what the Central Bank is given. After everything above: it moves
  // one of the complaints up a level, hands one service request over, and reads the employees
  // and the insurers written above. Its own file.
  console.log('- complaints, training, and what the Central Bank is given...');
  await seedDemoModule12(app, orgId, actors, tally);
  await seedDemoOpeningBalances(app, orgId, actors, tally);
  // MODULE 16 — staff: job titles, the employees' files, vacancies, the data-protection officer
  // and an employee about to leave. LAST: it reads the approved people and the licensed lines
  // written above. Its own file.
  console.log('- staff: files, vacancies, data-protection officer...');
  await seedDemoModule16(app, orgId, orgSlug, actors, tally);
  // MODULE 11 — people who left years ago, so that part F's disposal batches name somebody.
  console.log('- files of customers who left...');
  await seedDemoModule11Life(app, orgId, actors, tally);
  await seedDemoModule11Dpia(app, orgId, orgSlug, actors, tally);
  await seedDemoModule11Rights(app, orgId, actors, tally);

  return {
    orgId,
    orgSlug,
    orgLabel,
    actors,
    customersCreated: allCustomers.length,
    leadFunnelCustomers: leadFunnelCustomers.length,
    fullPipelinesCompleted: policies.length,
    invoicesCreated,
    claimsCreated,
    haltedChains,
    receiptsRecorded,
    claimsSettled,
    commissionRecorded,
  };
}
