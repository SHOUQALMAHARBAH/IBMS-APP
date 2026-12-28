import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  Customer,
  Prisma,
  RiskLevel,
  ScreeningOutcome,
  ScreeningResult,
} from '@ibms/db';
import { KycRecordRepository } from '../../repositories/kyc-record.repository';
import type { CreateScreeningResultInput } from '../../repositories/kyc-record.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { WatchlistEntryRepository } from '../../repositories/watchlist-entry.repository';
import { AuditService } from '../audit/audit.service';
import { matchesSampleWatchlist } from './sample-watchlist';
import {
  MATCHING_ALGORITHM_VERSION,
  canonicalNameTokens,
  classifyMatch,
  type WatchlistMatchType,
} from '../compliance-risk/watchlist-match.config';
import { ScreeningMatchRepository } from '../../repositories/screening-match.repository';
import { normalizeWatchlistName } from '../compliance-risk/watchlist-sync.config';
import { EncryptionService } from '../security/encryption.service';
import { readScreeningConfig } from '../screening-providers/screening-provider.config';
import type { ScreeningSubject } from '../screening-providers/screening-provider.types';
import { ProviderScreeningService } from './provider-screening.service';
import { WatchlistPassportService } from './watchlist-passport.service';
import type { ScreeningExecution } from './provider-screening.service';
import { buildScreeningSubjects } from './screening-subjects.util';
import { SlaTimerService } from '../sla/sla-timer.service';
import { ScreeningListAgeService } from './screening-list-age.service';
import { PepDeclarationService } from './pep-declaration.service';
import type { ListAgeFinding } from './screening-list-age.config';

import {
  RATING_REASON_CLEAR,
  RATING_REASON_HIT,
  RATING_REASON_NOT_SCREENABLE,
} from './screening-rating-reasons';

export {
  RATING_REASON_CLEAR,
  RATING_REASON_HIT,
  RATING_REASON_NOT_SCREENABLE,
} from './screening-rating-reasons';

/** Registry workflow for adjudicating a queued sanctions match. */
const SANCTIONS_MATCH_REVIEW_WORKFLOW = 'sanctions_match_review';

/**
 * 🔴 MODULE 15 PART 0 ITEM 1 — ONE CHECK IS WRITTEN AS ONE CHECK.
 *
 * This list was `['SANCTIONS', 'PEP', 'AML']`, and the loop below wrote the SAME outcome three
 * times: one comparison against sanctions lists, recorded as a sanctions check, a check of
 * politically exposed persons and a money-laundering check. No list of politically exposed
 * persons is consulted here and no money-laundering check is performed, so two of the three
 * rows claimed a check that never happened.
 *
 * Only «فحص العقوبات» is claimed now. The rows already written are NOT deleted: the migration
 * marks each PEP and AML row `recordedWithoutACheck` and every reader says what it was.
 */
export const SCREENING_TYPES = ['SANCTIONS'] as const;

/** MODULE 15 item 6 — why a check ran. Stored on the result. */
export type ScreeningTrigger =
  | 'FILE_SUBMITTED'
  | 'PERSON_ASKED'
  | 'IDENTITY_CHANGED'
  | 'NEW_LIST_PUBLISHED'
  | 'RECURRING_BATCH'
  | 'LEGACY_IMPORT';

interface WatchlistHit {
  listSource: string;
  /** How the real-list candidate was found. Absent for a fixture hit, which
   * is a literal substring match and has no canonical-token notion. */
  matchType?: WatchlistMatchType;
}

export interface ScreeningRunResult {
  results: ScreeningResult[];
  riskLevel: RiskLevel;
  isEdd: boolean;
  /** True when THIS run produced at least one HIT — distinct from `isEdd`
   * (the record's flag, which only ever escalates and is never cleared by a
   * later CLEAR re-scan). Used by the recurring batch for its hit counter. */
  newHit: boolean;
  /** How many real-list entries were queued for review by this run. */
  matchCandidates: number;
  /** False when NO populated list could be consulted, so `results` are
   * PENDING_INVESTIGATION rather than CLEAR. */
  screenable: boolean;
  /** True when candidates for at least one subject name hit the per-name cap,
   * so the review queue for this KYC file is INCOMPLETE. Surfaced rather than
   * swallowed: a reviewer working a truncated queue has no other way to know
   * that evidence was dropped. */
  matchesTruncated: boolean;
}

export interface ScreeningBatchResult {
  screened: number;
  hits: number;
  failed: number;
  /** Processed without error, matched nothing — but consulted no populated
   * list, so the result is PENDING_INVESTIGATION rather than CLEAR. */
  unscreenable: number;
}

const ACTIVE_CUSTOMER_RESCREEN_STATUSES = [
  'APPROVED',
  'PERIODIC_REVIEW_DUE',
] as const;

/** Process 3.1/47/49 — sanctions/PEP/AML screening. Checks the Customer's
 * `legalName` and every UBO's `fullName` on the same KYCRecord's Customer
 * against TWO sources: `sample-watchlist.ts` (a fictional, dev/test-only
 * fixture, disabled in production — see that file's header) and the real,
 * synced `WatchlistEntry` cache (Process 49 — two free public sanctions
 * lists, OFAC SDN + UN Consolidated, kept current by `WatchlistSyncService`
 * every 12 hours; matched by `watchlist-match.config.ts` — exact on
 * `normalizeWatchlistName`'s form OR on the transliteration-collapsed
 * canonical token set, PLUS a fuzzy containment rule for entries of two or
 * more tokens. Every candidate is queued for human review; nothing here
 * blocks a customer. See `watchlist-match.config.ts` and
 * `ibms-brain/meta/context/sanctions-pep-screening.md`). The real check runs
 * in every environment, including production; the fixture never does. All
 * three `ScreeningType`s are checked against the same combined result here
 * (a real integration would call three distinct lists/providers per type);
 * this is a deliberate simplification, not a claim that sanctions/PEP/AML
 * are the same list. */
@Injectable()
export class ScreeningService {
  private readonly logger = new Logger(ScreeningService.name);

  constructor(
    private readonly kycRecords: KycRecordRepository,
    private readonly customers: CustomerRepository,
    private readonly watchlistEntries: WatchlistEntryRepository,
    private readonly screeningMatches: ScreeningMatchRepository,
    private readonly sla: SlaTimerService,
    private readonly providerScreening: ProviderScreeningService,
    private readonly audit: AuditService,
    private readonly watchlistPassports: WatchlistPassportService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly listAge?: ScreeningListAgeService,
    @Optional() private readonly pep?: PepDeclarationService,
  ) {}

  async run(
    kycRecordId: string,
    actorUserId: string,
    trigger?: ScreeningTrigger,
  ): Promise<ScreeningRunResult> {
    const kyc = await this.kycRecords.findById(kycRecordId);
    if (!kyc) throw new NotFoundException('KYCRecord not found');
    const customer = await this.customers.findById(kyc.customerId);
    if (!customer) throw new NotFoundException('Customer not found');
    const ubos = await this.customers.findUbosByCustomerId(kyc.customerId);

    const insuredPersons = await this.customers.findInsuredPersons(
      kyc.customerId,
    );

    // ONE list of people for every reader below: the fixture, the synced lists and the provider.
    const subjects = buildScreeningSubjects(customer, ubos, insuredPersons);
    const subjectNames = subjects.map((s) => s.fullName);

    const results: ScreeningResult[] = [];
    const now = new Date();

    // subjectNames is fixed for this run, so the match result is identical
    // for every ScreeningType — compute it once rather than re-scanning the
    // same names 3 times for the same answer. The fixture (dev/test only)
    // and the real synced list are both checked; the fixture wins if both
    // somehow match (it never fires in production, so in practice at most
    // one of the two ever does).
    const fixtureHit = subjectNames
      .map((name) => matchesSampleWatchlist(name))
      .find((match) => match !== null);
    const real = await this.findRealWatchlistMatches(
      kycRecordId,
      subjects,
      actorUserId,
    );
    const { candidates: matchCandidates, truncated: matchesTruncated } = real;

    // WHICH PROVIDER answered, and what it concluded.
    //
    // This is the seam: `ScreeningService` no longer knows how matching works,
    // only what the attempt concluded. Swapping the built-in cache for a
    // commercial PEP provider changes the configuration, not this method.
    const execution = await this.providerScreening.execute({
      kycRecordId,
      subjects: await this.withIdentifiersIfSent(
        subjects,
        customer,
        ubos,
        insuredPersons,
        actorUserId,
      ),
      requestedByUserId: actorUserId,
    });

    const screenable =
      execution.outcome === 'NO_MATCH' || anyHitFromProvider(execution);
    const hit: WatchlistHit | undefined =
      fixtureHit ?? real.hit ?? providerHit(execution);
    const anyHit = hit !== undefined;

    // The five-value attempt outcome collapses onto the three-value
    // `ScreeningOutcome` — but ONLY `NO_MATCH` may become CLEAR. Every
    // unresolved outcome becomes PENDING_INVESTIGATION, and the attempt
    // outcome is stored alongside so the reason stays recoverable. A DB CHECK
    // (`ScreeningResult_clear_requires_no_match`) makes the wrong mapping
    // impossible to write from any path.
    const outcome: ScreeningOutcome = anyHit
      ? 'HIT'
      : screenable
        ? 'CLEAR'
        : 'PENDING_INVESTIGATION';

    // MODULE 15 item 5 — how old each list was, said ON the result (owner decision 224/3).
    // A failure to read the lists' ages must not stop a screening; it is logged and the result
    // then carries no finding, which the screen words as «not recorded».
    let listAgeFindings: ListAgeFinding[] | undefined;
    try {
      listAgeFindings = await this.listAge?.findings(now);
    } catch (err) {
      this.logger.error(
        `Screening ${kycRecordId}: the lists' ages could not be read (${(err as Error).message}).`,
      );
    }

    for (const screeningType of SCREENING_TYPES) {
      const result = await this.kycRecords.createScreeningResult({
        kycRecordId,
        screeningType,
        result: outcome,
        listSource: hit?.listSource,
        screeningRequestId: execution.requestId,
        provider: execution.provider as CreateScreeningResultInput['provider'],
        attemptOutcome: execution.outcome,
        datasetVersion: execution.datasetVersion ?? undefined,
        // An un-screenable file is escalated too: somebody has to notice that
        // this customer was never actually checked.
        escalatedToComplianceAt: anyHit || !screenable ? now : undefined,
        listAgeFindings: listAgeFindings as unknown as
          Prisma.InputJsonValue | undefined,
        trigger,
      });
      results.push(result);

      await this.audit.record({
        userId: actorUserId,
        action: 'CREATE',
        entityType: 'ScreeningResult',
        entityId: result.id,
        afterValue: {
          kycRecordId,
          screeningType,
          result: result.result,
          // listSource identifies which fixture/provider list matched —
          // never the matched subject's own PII (sensitive-data-handling.md
          // "log identifiers instead").
          listSource: result.listSource,
        },
      });
    }

    // A re-screen (KycService.rerunScreening, or the 4-hourly
    // ScreeningBatchScheduler) must never silently DOWNGRADE a
    // classification: a CLEAR result on a later scan does not undo whatever
    // drove a prior HIT-based escalation — that call is a deliberate
    // Compliance decision, not an automatic side effect. So the level and
    // the isEdd flag only ever escalate here (a retained HIGH is a no-op,
    // handled below by not re-writing the row at all).
    const existingRating =
      await this.kycRecords.findRiskRatingByKycRecordId(kycRecordId);
    const riskLevel: RiskLevel =
      anyHit || existingRating?.level === 'HIGH' ? 'HIGH' : 'STANDARD';
    // MODULE 15 part 0 item 1 — the reason names the one check that ran. It used to say
    // «sanctions/PEP/AML», and it said «were CLEAR» for a run that could consult no list at
    // all, which is the opposite of what happened.
    const ratingReason = anyHit
      ? RATING_REASON_HIT
      : screenable
        ? RATING_REASON_CLEAR
        : RATING_REASON_NOT_SCREENABLE;

    // Only write the RiskRating when the classification actually changes
    // (first assessment, or an escalation) — and audit every such write.
    // `upsertRiskRating`'s update branch bumps `ratedAt` and rewrites
    // `reason` unconditionally, so calling it on a re-screen that keeps the
    // same level would silently mutate the row (a reviewer reads `ratedAt`
    // as "when this rating was last assessed") with nothing in the audit
    // trail. The per-run "we screened again and it was CLEAR" evidence is
    // the ScreeningResult rows above; RiskRating is the classification,
    // which only moves on escalation.
    //
    // MODULE 12 leftovers (decision 235 item 2) — AND ONCE MORE, WHEN A REAL CHECK FIRST ANSWERS.
    // A run that could consult no list leaves STANDARD with `RATING_REASON_NOT_SCREENABLE`: a
    // level nobody assessed. The first later run that DID consult a list and found nothing keeps
    // the same level, so the rule above would write nothing and the history would never say a
    // check ran. That one run writes its line, and its reason replaces the stored one, so it is
    // written once.
    const firstRealCheck =
      existingRating !== null &&
      existingRating.level === riskLevel &&
      screenable &&
      !anyHit &&
      existingRating.reason === RATING_REASON_NOT_SCREENABLE;
    if (
      !existingRating ||
      existingRating.level !== riskLevel ||
      firstRealCheck
    ) {
      const rating = await this.kycRecords.upsertRiskRating({
        kycRecordId,
        level: riskLevel,
        reason: ratingReason,
      });
      // MODULE 15 item 10 — every setting of the rating is a line of its history.
      await this.kycRecords.createRiskRatingReview({
        kycRecordId,
        riskRatingId: rating.id,
        level: riskLevel,
        trigger: 'AUTOMATIC_SCREENING',
        reason: ratingReason,
      });
      await this.audit.record(
        existingRating
          ? {
              userId: actorUserId,
              action: 'UPDATE',
              entityType: 'RiskRating',
              entityId: rating.id,
              beforeValue: { level: existingRating.level },
              afterValue: { level: riskLevel, reason: ratingReason },
            }
          : {
              userId: actorUserId,
              action: 'CREATE',
              entityType: 'RiskRating',
              entityId: rating.id,
              afterValue: { kycRecordId, level: riskLevel },
            },
      );
    }

    // isEdd only ever goes false -> true (on a HIT); a subsequent CLEAR
    // re-scan never clears it.
    const currentIsEdd = kyc.isEdd ?? false;
    // MODULE 15 item 8 (224/2) — a customer who ANSWERED «yes» about a prominent public position
    // is under enhanced due diligence. It is his answer that is read; no list is consulted.
    const answeredYes = (await this.pep?.latestIsYes(kyc.customerId)) ?? false;
    const nextIsEdd = currentIsEdd || anyHit || answeredYes;
    if (nextIsEdd !== currentIsEdd) {
      await this.kycRecords.update(kycRecordId, { isEdd: nextIsEdd });
      await this.audit.record({
        userId: actorUserId,
        action: 'UPDATE',
        entityType: 'KYCRecord',
        entityId: kycRecordId,
        beforeValue: { isEdd: currentIsEdd },
        afterValue: { isEdd: nextIsEdd },
      });
    }

    return {
      results,
      riskLevel,
      isEdd: nextIsEdd,
      newHit: anyHit,
      screenable,
      matchCandidates,
      matchesTruncated,
    };
  }

  /**
   * The real (non-fixture) watchlist check against the synced
   * `WatchlistEntry` cache. Runs in every environment, production included.
   *
   * Matching is exact OR containment (Process 49) — see
   * `WatchlistEntryRepository.findMatchCandidates` for the three ORed
   * branches. Containment ADDS to exact matching, it never replaces it: an
   * earlier version made containment the only rule and regressed every entry
   * below the fuzzy token floor to CLEAR. The pure exact-equality version
   * before that silently missed the two
   * commonest real shapes for this Jordan-based broker — a different
   * romanisation of the same Arabic name, and a four-part national-ID name
   * against a two/three-part list entry — and a missed sanctions match
   * surfaces as CLEAR, which is the worst failure mode this control has.
   *
   * Every candidate becomes a `ScreeningMatch` for a human to work, and the
   * screening result is a HIT so the existing HIGH-risk / EDD escalation
   * still fires. Nothing here blocks or suspends the customer: fuzzy
   * matching by construction produces false positives, so the decision is
   * explicitly a person's, not the system's.
   *
   * A name with no usable characters yields no tokens and is skipped rather
   * than queried — an empty token set is contained in nothing, but skipping
   * avoids a pointless round trip for every subject whose name is entirely
   * punctuation.
   */
  private async findRealWatchlistMatches(
    kycRecordId: string,
    subjects: readonly ScreeningSubject[],
    actorUserId: string,
  ): Promise<{
    hit: WatchlistHit | undefined;
    candidates: number;
    truncated: boolean;
  }> {
    let hit: WatchlistHit | undefined;
    let candidates = 0;
    let truncated = false;

    for (const subject of subjects) {
      const name = subject.fullName;
      const subjectTokens = canonicalNameTokens(name);
      const normalizedName = normalizeWatchlistName(name);

      // The PASSPORT is read too (module 3 item 2). It matches whatever name the list carries, so a
      // person entered under another spelling is still found by their document.
      const byPassport = subject.documentKey
        ? await this.watchlistPassports.findByDocumentKey(subject.documentKey)
        : [];
      if (
        subjectTokens.length === 0 &&
        !normalizedName &&
        byPassport.length === 0
      ) {
        continue;
      }

      const found = await this.watchlistEntries.findMatchCandidates({
        subjectTokens,
        normalizedName,
      });

      if (found.truncated) {
        truncated = true;
        // A capped read is fine; a SILENT one is not. This is evidence a
        // human was supposed to adjudicate, so it is logged at error level
        // rather than dropped — the reviewer is seeing an incomplete queue
        // for this subject and nothing else would tell them.
        this.logger.error(
          `Screening ${kycRecordId}: watchlist candidates for one subject name hit the per-name cap; the review queue for this subject is INCOMPLETE — some candidate entries were not queued for review.`,
        );
      }

      const passportIds = new Set(byPassport.map((entry) => entry.id));
      const entries = [
        ...byPassport,
        ...found.entries.filter((entry) => !passportIds.has(entry.id)),
      ];
      for (const entry of entries) {
        const matchType = passportIds.has(entry.id)
          ? 'passport'
          : classifyMatch(name, entry.fullName);
        candidates += 1;

        // The `@@unique(kycRecordId, watchlistEntryId, subjectName)` is the
        // real guard, not a findFirst check: the 4-hourly recurring batch
        // re-screens every active customer, and without it each pass would
        // mint a duplicate queue item. A concurrent duplicate is a no-op.
        const recorded = await this.screeningMatches.recordCandidate({
          kycRecordId,
          watchlistEntryId: entry.id,
          subjectName: name,
          // What the match was actually made on, and what the duplicate
          // suppression keys on — the raw name would let a re-cased or
          // re-spaced legal name mint a second item past a cleared decision.
          subjectCanonical: subjectTokens.join(' '),
          matchType,
          // Snapshot: generation retention deletes the entry when the subject is
          // de-listed, and a confirmed match has to outlive that.
          // Part B §13 — which matcher raised this, and the review threshold
          // it was judged against. The built-in matcher is deterministic set
          // logic with no score, so it records the configured review band for
          // context rather than a fabricated similarity fraction.
          algorithmVersion: MATCHING_ALGORITHM_VERSION,
          reviewThreshold: this.providerScreening.reviewThreshold(),
          entrySource: entry.source,
          entrySourceRecordId: entry.sourceRecordId,
          entryFullName: entry.fullName,
          entryListProgram: entry.listProgram,
        });

        // A NEW pending item starts a tracked deadline. Fuzzy matching only
        // works as a control because a person adjudicates the output, and
        // without a deadline "a person decides" quietly becomes "a pending
        // row nobody owns". Only on creation: the 4-hourly batch re-screens
        // the same customer, and re-arming the timer each pass would mean the
        // item was never actually late.
        //
        // Best-effort, like KycService's own screening timer: the match is
        // already durably queued, and a missing timer must not turn a
        // successful screening run into a failure.
        if (recorded.created) {
          try {
            const baseDate = new Date();
            await this.sla.startTimer({
              entityType: 'ScreeningMatch',
              entityId: recorded.id,
              workflowName: SANCTIONS_MATCH_REVIEW_WORKFLOW,
              dueAt: await this.sla.computeDueAt(
                SANCTIONS_MATCH_REVIEW_WORKFLOW,
                baseDate,
              ),
              baseDate,
              actorUserId,
            });
          } catch (err) {
            this.logger.error(
              `ScreeningMatch ${recorded.id}: queued, but its ${SANCTIONS_MATCH_REVIEW_WORKFLOW} SLA timer failed to start: ${(err as Error).message}`,
            );
          }
        }

        // First candidate wins for the ScreeningResult's own listSource; an
        // exact one is preferred over a fuzzy one so the headline result
        // names the strongest evidence.
        if (!hit || (matchType !== 'fuzzy' && hit.matchType === 'fuzzy')) {
          hit = {
            listSource: entry.listProgram
              ? `${entry.source} (${entry.listProgram})`
              : entry.source,
            matchType,
          };
        }
      }
    }

    return { hit, candidates, truncated };
  }

  /**
   * The same subjects with the plaintext passport attached — ONLY where the deployment has opted in to
   * sending identifiers to its provider (`SCREENING_SEND_IDENTIFIERS`). Otherwise nothing is opened.
   */
  private async withIdentifiersIfSent(
    subjects: readonly ScreeningSubject[],
    customer: Customer,
    ubos: readonly { id: string; passportNumberEnc: string | null }[],
    insuredPersons: readonly { id: string; passportNumberEnc: string | null }[],
    actorUserId: string,
  ): Promise<ScreeningSubject[]> {
    if (!readScreeningConfig().sendIdentifiers) return [...subjects];
    const stored = new Map<string, [string, string, string | null]>([
      [
        `customer:${customer.id}`,
        ['Customer', customer.id, customer.passportNumberEnc],
      ],
      ...ubos.map((u): [string, [string, string, string | null]] => [
        `ubo:${u.id}`,
        ['UltimateBeneficialOwner', u.id, u.passportNumberEnc],
      ]),
      ...insuredPersons.map((p): [string, [string, string, string | null]] => [
        `insured:${p.id}`,
        ['InsuredPerson', p.id, p.passportNumberEnc],
      ]),
    ]);
    return Promise.all(
      subjects.map(async (subject) => {
        const [entityType, entityId, cipher] = stored.get(
          subject.subjectRef,
        ) ?? ['', '', null];
        if (!cipher) return subject;
        return {
          ...subject,
          passportNumber: await this.encryption.decrypt('pii', cipher, {
            userId: actorUserId,
            entityType,
            entityId,
            field: 'passportNumberEnc',
          }),
        };
      }),
    );
  }

  /** Process 49 — "a recurring batch against updated lists" (backlog Part C
   * #49's checkbox). Shared by `ScreeningBatchScheduler` (4-hourly) and the
   * on-demand `POST /screening/recurring-batch`. Re-screens every ACTIVE
   * customer whose latest `KYCRecord` is `APPROVED` *or*
   * `PERIODIC_REVIEW_DUE` — the same customer-selection logic the scheduler
   * used inline before this method existed (moved here, unchanged, so the
   * on-demand endpoint gets the identical selection the schedule does).
   * Per-customer isolation: one customer's screening failure must not
   * abandon the rest of the batch (the #9/#12/#27/#46/#48 shape). A
   * batch-level failure (e.g. `findActive()` itself throwing) is NOT caught
   * here — it propagates to the caller, which for the scheduler means its
   * own try/catch, and for the on-demand endpoint means a 500, both the
   * established shape for a sweep-style method (`RetentionCaseService.
   * runSweep` / `TransactionMonitoringService.runSweep`). */
  async runRecurringBatch(
    actorUserId: string,
    trigger: ScreeningTrigger = 'RECURRING_BATCH',
  ): Promise<ScreeningBatchResult> {
    const activeCustomers: Customer[] = await this.customers.findActive();

    let screened = 0;
    let hits = 0;
    let failed = 0;
    // Counted separately from `hits` and `failed`: these customers were
    // processed without error and matched nothing, but nothing was actually
    // checked. Reporting them inside `screened` alone would tell a Compliance
    // Officer "500 screened, 0 hits" about a run that consulted no list.
    let unscreenable = 0;
    for (const customer of activeCustomers) {
      try {
        const kyc = await this.kycRecords.findLatestByCustomerId(customer.id);
        if (
          !kyc ||
          !ACTIVE_CUSTOMER_RESCREEN_STATUSES.includes(
            kyc.status as (typeof ACTIVE_CUSTOMER_RESCREEN_STATUSES)[number],
          )
        ) {
          continue;
        }
        const { newHit, screenable } = await this.run(
          kyc.id,
          actorUserId,
          trigger,
        );
        screened += 1;
        if (newHit) hits += 1;
        if (!screenable) unscreenable += 1;
      } catch (err) {
        failed += 1;
        // A @code-reviewer MINOR on the first pass: `(err as Error).message`
        // is logged verbatim, the #9/#12/#27/#46/#48 per-row-isolation
        // shape — but unlike those, a failure inside `run()` can originate
        // from a Prisma error whose message embeds query parameter values.
        // Every failure path this loop actually reaches (findLatestByCustomerId
        // / this.run) throws only NotFoundException or a Prisma error keyed
        // on `customer.id` (already an identifier, not PII) — never a
        // message built from the customer's name or a screening list's
        // content. Logged here identifiers-only, matching this file's own
        // audit convention above (never a matched subject's PII).
        this.logger.error(
          `Recurring screening batch: customer ${customer.id} failed (${(err as Error).message}) — continuing.`,
        );
      }
    }
    if (unscreenable > 0) {
      this.logger.error(
        `Recurring screening batch: ${unscreenable} of ${screened} customer(s) could not be screened against any populated list — recorded PENDING_INVESTIGATION, NOT cleared. Run POST /watchlist-sync/run.`,
      );
    }
    return { screened, hits, failed, unscreenable };
  }
}

/**
 * The subjects screened for one KYC file: the customer plus every ultimate
 * beneficial owner.
 *
 * ## What is deliberately NOT sent
 *
 * `Customer.nationalIdEnc` and `UltimateBeneficialOwner.nationalIdEnc` are
 * ENCRYPTED at rest. Decrypting them to hand to a screening provider is a
 * separate, deliberate data-sharing decision with its own PDPL basis — not
 * something to do implicitly because it would improve match quality. The
 * provider contract carries the fields; this mapper does not fill them.
 *
 * `UltimateBeneficialOwner.isPep` is a MANUALLY DECLARED KYC flag, captured
 * during onboarding. It is never sent as though it were a screening input and
 * never treated as a screening determination — conflating a self-declaration
 * with a provider finding would corrupt both.
 *
 * ## S2 OF THE NAMED SHORT PASS — THIS DENIED TWO COLUMNS THAT EXIST
 *
 * It used to say: "the customer model does not currently capture date of birth, nationality or
 * country, so only names are available today ... filling them needs the KYC data model to capture
 * them first." Measured: `Customer.dateOfBirth` and `Customer.nationality` BOTH EXIST, and
 * `buildScreeningSubjects` — one file away, in this module — FILLS BOTH, for the customer and for
 * every UBO. So the claim was false and the conclusion drawn from it was backwards.
 *
 * The damage is specific rather than cosmetic. This is the single largest source of false positives
 * in the product: ~19,000 sanctions entries, where name-only matching manufactures them. A reader
 * deciding whether to improve match quality would have concluded the data model needs extending
 * first — and so would have left in place the very improvement that had already shipped.
 *
 * WHAT IS ACTUALLY SENT: full name, entity type, date of birth and nationality. Null where unknown,
 * never guessed — an absent date of birth is "we do not know", which a reviewer weighs differently
 * from "it does not match". A CORPORATE customer legitimately has neither of its own; those belong
 * to the natural persons behind it, which is what the UBO subjects carry.
 *
 * WHAT IS GENUINELY NOT CAPTURED is `country` — there is no such column on `Customer` (measured, and
 * no `countryId` either). One of the three was true, which is how the sentence survived.
 */
/** True when the provider returned at least one candidate worth a case. */
function anyHitFromProvider(execution: ScreeningExecution): boolean {
  return execution.candidates.length > 0;
}

/** The headline list source for the `ScreeningResult`, taken from the
 * strongest candidate the provider returned. */
function providerHit(execution: ScreeningExecution): WatchlistHit | undefined {
  if (execution.candidates.length === 0) return undefined;
  const strongest = [...execution.candidates].sort(
    (a, b) => b.score - a.score,
  )[0];
  return {
    listSource: strongest.sourceList,
    matchType: strongest.band === 'high' ? 'exact' : 'fuzzy',
  };
}
