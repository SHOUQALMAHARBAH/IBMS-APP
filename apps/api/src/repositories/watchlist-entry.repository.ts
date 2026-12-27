import { Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  WatchlistEntry,
  WatchlistSource,
  WatchlistSyncRun,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { OrgContextService } from '../common/org-context/org-context.service';
import type { ParsedWatchlistRecord } from '../modules/compliance-risk/watchlist-sync.config';
import {
  MIN_ENTRY_TOKENS_FOR_FUZZY,
  canonicalNameTokens,
} from '../modules/compliance-risk/watchlist-match.config';

export interface WatchlistMatch {
  source: WatchlistSource;
  sourceRecordId: string;
  fullName: string;
  listProgram: string | null;
}

const WATCHLIST_UPSERT_CHUNK_SIZE = 100;

/** Upper bound on candidates returned for one subject name. A real name
 * yields a handful; a pathological one (many very common tokens) must not be
 * able to pull thousands of rows into the review queue in one go. */
const WATCHLIST_CANDIDATE_LIMIT = 50;

/**
 * Process 49 — owns `WatchlistEntry` (the synced sanctions/PEP cache) and
 * `WatchlistSyncRun` (the sync job's own operational log). Wraps
 * `PrismaService` (services depend on repositories in this codebase, never
 * on Prisma directly). Provided directly by both `ComplianceRiskModule`
 * (owns the sync) and `CustomerModule` (`ScreeningService` reads it) —
 * a stateless wrapper around the shared `PrismaService` singleton, so two
 * independent instances still operate on the same rows; simpler than an
 * inter-module export/import for a single narrow read.
 */
@Injectable()
export class WatchlistEntryRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly orgContext?: OrgContextService,
  ) {}

  /**
   * MODULE 15 item 4 — WHICH PUBLISHED GENERATIONS THIS OFFICE SCREENS AGAINST.
   *
   * The lists that update themselves (OFAC, UN) are one generation for every office and carry no
   * importing office. The Jordanian national list is IMPORTED BY HAND by an office, from a file
   * that office holds, so its generation belongs to the office that imported it: one office's
   * file is never the list another office is screened against.
   */
  private publishedForThisOffice(): Prisma.WatchlistDatasetVersionWhereInput {
    const organizationId = this.orgContext?.currentOrNull() ?? null;
    return {
      status: 'PUBLISHED',
      OR: [
        { importedByOrganizationId: null },
        ...(organizationId
          ? [{ importedByOrganizationId: organizationId }]
          : []),
      ],
    };
  }

  /** The match `ScreeningService` needs: an exact `normalizedName` hit,
   * indexed. Not fuzzy — see `watchlist-sync.config.ts`'s
   * `normalizeWatchlistName`. Refuses an empty `normalizedName` outright — a
   * `@code-reviewer` BLOCKER on the first pass: `normalizeWatchlistName`
   * reduces an all-non-Latin-script name (a plausible `Customer.legalName`
   * for this Jordan-based broker, whose default `languagePreference` is
   * `AR`) to `""`; without this guard, that would become a universal
   * wildcard the moment even one synced entry also normalized to `""`. The
   * caller (`ScreeningService`) already checks this too — belt and
   * suspenders, since this method has no other caller to rely on that. */
  async findByNormalizedName(
    normalizedName: string,
  ): Promise<WatchlistMatch | null> {
    if (!normalizedName) return null;
    const row = await this.prisma.client.watchlistEntry.findFirst({
      // Part B §6 — only the PUBLISHED generation is visible to a screening.
      where: { normalizedName, datasetVersion: this.publishedForThisOffice() },
      select: {
        source: true,
        sourceRecordId: true,
        fullName: true,
        listProgram: true,
      },
    });
    return row;
  }

  /**
   * MODULE 15 item 4 — the run row a hand import hangs its entries on (`syncRunId` is required).
   * Written already finished: nothing is fetched, so there is no «running» state to hold, and
   * the one-running-per-source index is global — two offices importing at once must not meet it.
   */
  createImportRun(recordCount: number): Promise<WatchlistSyncRun> {
    return this.prisma.client.watchlistSyncRun.create({
      data: {
        source: 'JO_NATIONAL',
        status: 'succeeded',
        completedAt: new Date(),
        recordCount,
        addedCount: 0,
      },
    });
  }

  /** The reference of every entry of one generation — to count what a new one adds. */
  async sourceRecordIdsOf(datasetVersionId: string): Promise<Set<string>> {
    const rows = await this.prisma.client.watchlistEntry.findMany({
      where: { datasetVersionId },
      select: { sourceRecordId: true },
    });
    return new Set(rows.map((row) => row.sourceRecordId));
  }

  /** The first rows of one generation, by name — what an importer reads before publishing. */
  previewOf(datasetVersionId: string, take: number) {
    return this.prisma.client.watchlistEntry.findMany({
      where: { datasetVersionId },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take,
      select: { sourceRecordId: true, fullName: true, remarks: true },
    });
  }

  createSyncRun(source: WatchlistSource): Promise<WatchlistSyncRun> {
    return this.prisma.client.watchlistSyncRun.create({ data: { source } });
  }

  /** The most recent `succeeded` run for `source`, or `null` if none —
   * the plausibility baseline `WatchlistSyncService` checks a fresh parse's
   * record count against before pruning (a `@code-reviewer` BLOCKER: a 200
   * response carrying the wrong content — a WAF page, a captcha, a changed
   * redirect target — parses to near-zero records and, with no check,
   * would have replaced the entire prior cache for that source). */
  findLastSuccessfulRun(
    source: WatchlistSource,
  ): Promise<WatchlistSyncRun | null> {
    return this.prisma.client.watchlistSyncRun.findFirst({
      where: { source, status: 'succeeded' },
      orderBy: { startedAt: 'desc' },
    });
  }

  completeSyncRun(
    id: string,
    result:
      { recordCount: number; addedCount?: number } | { errorMessage: string },
  ): Promise<WatchlistSyncRun> {
    return this.prisma.client.watchlistSyncRun.update({
      where: { id },
      data:
        'errorMessage' in result
          ? {
              status: 'failed',
              completedAt: new Date(),
              errorMessage: result.errorMessage,
            }
          : {
              status: 'succeeded',
              completedAt: new Date(),
              recordCount: result.recordCount,
              addedCount: result.addedCount,
            },
    });
  }

  /** The single latest `WatchlistSyncRun` per source — the status view. */
  async findLatestSyncRuns(): Promise<WatchlistSyncRun[]> {
    const sources: WatchlistSource[] = ['OFAC_SDN', 'UN_CONSOLIDATED'];
    const runs = await Promise.all(
      sources.map((source) =>
        this.prisma.client.watchlistSyncRun.findFirst({
          where: { source },
          orderBy: { startedAt: 'desc' },
        }),
      ),
    );
    return runs.filter((r): r is WatchlistSyncRun => r !== null);
  }

  /** Upserts every parsed record for `source` under this `syncRunId` (the
   * "still on the list" stamp), against the generation supplied — every
   * row of this `source` NOT stamped with `syncRunId` — i.e. every entry
   * that existed before this sync but was not seen in it, because the
   * source list dropped it. Two passes over the DB, not a single
   * transaction: this is a cache refresh from an external, non-transactional
   * source, not a financial or workflow write — a sync that dies partway
   * leaves a mix of old and new rows, which the NEXT sync (or `findLatest
   * SyncRuns` showing a `failed` run) will simply supersede or retry, never
   * a stranded invariant the way `race-safe-invariants.md` guards against
   * for e.g. a `Refund`.
   *
   * Chunked with bounded concurrency (`WATCHLIST_UPSERT_CHUNK_SIZE`
   * upserts in flight at once) — OFAC SDN alone is ~19,000 records; a fully
   * sequential await-per-row loop would take unnecessarily long for a
   * background job with no user waiting on it, but 19,000 fully concurrent
   * connections would be worse. Not a raw-SQL bulk upsert: this stays in
   * Prisma's normal query builder, consistent with every other write in
   * this codebase — a 12-hourly sync job taking well under a minute either
   * way is not a case that calls for hand-rolled SQL. */
  async upsertMany(
    source: WatchlistSource,
    syncRunId: string,
    records: readonly (ParsedWatchlistRecord & {
      normalizedName: string;
      canonicalTokens: string[];
    })[],
    /** Part B §6 — the generation these rows belong to. Rows written against a
     * generation that is not yet PUBLISHED are invisible to every screening,
     * which is what makes the write phase safe to do incrementally. */
    datasetVersionId: string,
  ): Promise<void> {
    for (let i = 0; i < records.length; i += WATCHLIST_UPSERT_CHUNK_SIZE) {
      const chunk = records.slice(i, i + WATCHLIST_UPSERT_CHUNK_SIZE);
      await Promise.all(
        chunk.map((record) =>
          this.prisma.client.watchlistEntry.upsert({
            where: {
              source_sourceRecordId_datasetVersionId: {
                source,
                sourceRecordId: record.sourceRecordId,
                datasetVersionId,
              },
            },
            create: {
              source,
              sourceRecordId: record.sourceRecordId,
              fullName: record.fullName,
              normalizedName: record.normalizedName,
              canonicalTokens: record.canonicalTokens,
              listProgram: record.listProgram,
              remarks: record.remarks,
              syncRunId,
              datasetVersionId,
            },
            update: {
              fullName: record.fullName,
              normalizedName: record.normalizedName,
              canonicalTokens: record.canonicalTokens,
              listProgram: record.listProgram,
              remarks: record.remarks,
              syncRunId,
            },
          }),
        ),
      );
    }
  }

  /**
   * Is the synced sanctions cache actually usable for a screening decision?
   *
   * This exists because a CLEAR result must mean "we checked a list and this
   * subject was not on it" — NOT "we checked an empty table". Those are
   * indistinguishable to every consumer, and the second one is false
   * assurance on a sanctions control, which is the worst thing this module
   * can produce.
   *
   * It matters right now, not theoretically: `WatchlistEntry` is EMPTY on
   * every deployment of this system, because the sync has never been run
   * anywhere. Until someone triggers `POST /watchlist-sync/run` or the
   * 12-hourly scheduler fires, every real-list check has nothing to match
   * against.
   *
   * Cheap: a bounded existence check, not a count of 19,000 rows.
   */
  async hasUsableEntries(): Promise<boolean> {
    // Part B §6 — rows belonging to a generation that is still DOWNLOADED do
    // NOT make the cache usable. Counting them would report a screening as
    // possible while the only readable generation is empty, which is the
    // false-assurance this check exists to prevent.
    const first = await this.prisma.client.watchlistEntry.findFirst({
      where: { datasetVersion: this.publishedForThisOffice() },
      select: { id: true },
    });
    return first !== null;
  }

  /**
   * Process 49 — fill `canonicalTokens` for entries written before that column
   * existed. Idempotent, and a cheap no-op once there are none.
   *
   * The column shipped `NOT NULL DEFAULT '{}'` with no backfill. `array_length`
   * of an empty array is NULL, and `NULL >= 2` is NULL, so every such row is
   * invisible to the FUZZY branch of `findMatchCandidates` — it would silently
   * stop being a fuzzy candidate until a sync happened to rewrite it, which is
   * up to 12 hours on the scheduler and indefinitely if a fetch fails or
   * `WATCHLIST_MIN_ACCEPTABLE_RATIO` rejects the parse.
   *
   * (Those rows are still reachable by the EXACT branches, so no database ever
   * goes fully CLEAR — that is what the `normalizedName` floor is for. This
   * closes the remaining fuzzy-coverage window rather than a blackout.)
   *
   * The canonicalisation is TypeScript (a curated table plus a greedy phrase
   * scan), not expressible in SQL, so this pages through in the application
   * rather than living in the migration.
   */
  async backfillCanonicalTokens(): Promise<number> {
    let filled = 0;
    let cursor: string | undefined;

    // Cursor-paged, NOT a repeated `where: {canonicalTokens: []}` scan. A name
    // made only of punctuation canonicalises to `[]` and can never leave that
    // filter, so a re-query loop would revisit it on every pass for ever and
    // report a phantom backfill on every sync. The cursor advances past it.
    for (;;) {
      const batch = await this.prisma.client.watchlistEntry.findMany({
        where: { canonicalTokens: { equals: [] } },
        select: { id: true, fullName: true },
        orderBy: { id: 'asc' },
        take: WATCHLIST_UPSERT_CHUNK_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (batch.length === 0) break;
      cursor = batch[batch.length - 1].id;

      const fillable = batch
        .map((entry) => ({
          id: entry.id,
          canonicalTokens: canonicalNameTokens(entry.fullName),
        }))
        .filter((entry) => entry.canonicalTokens.length > 0);

      await Promise.all(
        fillable.map((entry) =>
          this.prisma.client.watchlistEntry.update({
            where: { id: entry.id },
            data: { canonicalTokens: entry.canonicalTokens },
          }),
        ),
      );
      filled += fillable.length;
    }
    return filled;
  }

  /**
   * Process 49 — every watchlist entry that is a CANDIDATE for one subject
   * name, by three ORed branches. Returns `truncated` when the cap bit.
   *
   * Raw SQL because Prisma cannot express the array-containment operator, and
   * `<@` is what the GIN index on `canonicalTokens` answers — doing this by
   * loading 19,000 entries and filtering in JS would work but would scan the
   * whole table on every screening of every customer.
   *
   * ## The three branches, and why the first two are not optional
   *
   *  1. `normalizedName = <subject's>` — the ORIGINAL exact matcher, kept as
   *     a FLOOR. The first version of this feature deleted it and made
   *     containment the only rule; a `@code-reviewer` pass proved that
   *     regressed the control to CLEAR for every entry below the fuzzy floor
   *     (a real UN entity is listed under the single token "ADF"). Whatever
   *     the pre-change matcher found, this branch still finds. It is a single
   *     indexed equality read, so it costs nothing to keep.
   *  2. `canonicalTokens = <subject's>` — exact match AFTER transliteration
   *     collapsing, which is how a single-token entry ("MOHAMMED") still
   *     reaches a subject recorded in Arabic ("محمد"). Set equality, not
   *     containment, so it cannot over-fire: the subject must be that name and
   *     nothing else. Both sides are stored sorted and de-duplicated, so `=`
   *     is a sound set comparison here.
   *  3. `canonicalTokens <@ <subject's>` with `array_length >= MIN_ENTRY_TOKENS_FOR_FUZZY`
   *     — the fuzzy subset rule. The floor keeps single-token entries out of
   *     SUBSET matching (matching one token against a four-part name is a
   *     substring search over the whole list, not screening); branches 1 and 2
   *     are what keep those entries reachable at all.
   *
   * ## Why the cap reports itself
   *
   * `LIMIT` alone was a silent miss: with no tiebreaker on a non-unique
   * `ORDER BY`, Postgres may return a DIFFERENT 50 rows on each execution, so
   * a queue item could appear on one 4-hourly batch pass and vanish on the
   * next. `"id" ASC` makes the page deterministic, and fetching one row past
   * the cap tells the caller the truth instead of quietly dropping evidence a
   * human was supposed to adjudicate.
   */
  async findMatchCandidates(input: {
    subjectTokens: readonly string[];
    normalizedName: string;
  }): Promise<{ entries: WatchlistEntry[]; truncated: boolean }> {
    const { subjectTokens, normalizedName } = input;
    if (subjectTokens.length === 0 && !normalizedName) {
      return { entries: [], truncated: false };
    }

    // An empty `normalizedName` must never match: `normalizeWatchlistName`
    // reduces an all-non-Latin-script name to `""`, and any synced entry that
    // also normalized to `""` would become a universal wildcard. The same
    // guard `findByNormalizedName` has carried since its own review.
    const exactName = normalizedName || null;
    // MODULE 15 item 4 — a hand-imported national generation is the importing office's only.
    const organizationId = this.orgContext?.currentOrNull() ?? null;

    const rows = await this.prisma.client.$queryRaw<
      WatchlistEntry[]
    >(Prisma.sql`
      SELECT e.*
      FROM "WatchlistEntry" e
      -- Part B §6: an INNER JOIN onto the published generation, so a screening
      -- can only ever see one complete list. A generation still being written
      -- is not PUBLISHED and is therefore invisible here — which is what makes
      -- a sync atomic from the reader's side without locking anything.
      JOIN "WatchlistDatasetVersion" v
        ON v."id" = e."datasetVersionId" AND v."status" = 'PUBLISHED'
       AND (v."importedByOrganizationId" IS NULL
            OR v."importedByOrganizationId" = ${organizationId})
      WHERE ((e."normalizedName" = ${exactName})
         OR (e."canonicalTokens" <@ ${subjectTokens}
             AND (e."canonicalTokens" @> ${subjectTokens}
                  OR array_length(e."canonicalTokens", 1) >= ${MIN_ENTRY_TOKENS_FOR_FUZZY})))
      ORDER BY array_length(e."canonicalTokens", 1) DESC, e."id" ASC
      LIMIT ${WATCHLIST_CANDIDATE_LIMIT + 1}
    `);

    const truncated = rows.length > WATCHLIST_CANDIDATE_LIMIT;
    return {
      entries: truncated ? rows.slice(0, WATCHLIST_CANDIDATE_LIMIT) : rows,
      truncated,
    };
  }

  /** Names the set of published generations, so a reader can tell when the lists changed. */
  async publishedGenerationKey(): Promise<string> {
    const rows = await this.prisma.client.watchlistDatasetVersion.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((r) => r.id).join('|');
  }

  /** Module 3 — the published entries whose free text mentions a passport. */
  findPublishedNamingAPassport(): Promise<
    { id: string; remarks: string | null }[]
  > {
    return this.prisma.client.watchlistEntry.findMany({
      where: {
        datasetVersion: { status: 'PUBLISHED' },
        remarks: { contains: 'passport', mode: 'insensitive' },
      },
      select: { id: true, remarks: true },
    });
  }

  findPublishedByIds(ids: readonly string[]): Promise<WatchlistEntry[]> {
    return this.prisma.client.watchlistEntry.findMany({
      where: { id: { in: [...ids] }, datasetVersion: { status: 'PUBLISHED' } },
      orderBy: { id: 'asc' },
    });
  }

  /** Rows still held by one generation. Zero means retention has reclaimed it
   * and it can no longer be rolled back to, however healthy its metadata is. */
  countByDatasetVersion(datasetVersionId: string): Promise<number> {
    return this.prisma.client.watchlistEntry.count({
      where: { datasetVersionId },
    });
  }

  /** Rows in the PUBLISHED generation for a source — what a screening can
   * actually see, not what the table happens to hold. */
  countBySource(source: WatchlistSource): Promise<number> {
    return this.prisma.client.watchlistEntry.count({
      where: { source, datasetVersion: this.publishedForThisOffice() },
    });
  }

  /**
   * Part B §21 — how many entries this run saw for the FIRST time.
   *
   * `upsertMany` stamps every still-listed row with the current `syncRunId`
   * but only sets `syncedAt` on CREATE (the update branch deliberately leaves
   * it alone), so `syncedAt` is genuinely "first seen" rather than "last
   * confirmed". A row carrying this run's id AND a `syncedAt` at or after the
   * run started is therefore new, and one carrying this run's id with an
   * older `syncedAt` is a row that was already there.
   *
   * Counted rather than tracked during the upsert loop: `upsert` does not
   * report whether it created or updated, and pre-checking every one of
   * ~19,000 records would double the round trips to learn something one
   * COUNT can answer.
   */
  countAddedInRun(
    source: WatchlistSource,
    syncRunId: string,
    runStartedAt: Date,
  ): Promise<number> {
    return this.prisma.client.watchlistEntry.count({
      where: { source, syncRunId, syncedAt: { gte: runStartedAt } },
    });
  }

  /**
   * Part B §21 — the most recent successful sync that actually ADDED
   * something, across all sources.
   *
   * Only additions matter: an entry leaving a list cannot create a match that
   * did not exist before, but one arriving can. A run that added nothing is
   * not a reason to re-screen anybody, and treating it as one would hold every
   * pending file twice a day for no finding.
   */
  findLatestAddingSyncRun(): Promise<WatchlistSyncRun | null> {
    return this.prisma.client.watchlistSyncRun.findFirst({
      // A hand import of the national list belongs to ONE office (module 15 item 4); it is
      // not «the list changed» for every office, and its own office reads its publication.
      where: {
        status: 'succeeded',
        addedCount: { gt: 0 },
        source: { not: 'JO_NATIONAL' },
      },
      orderBy: { completedAt: 'desc' },
    });
  }
}
