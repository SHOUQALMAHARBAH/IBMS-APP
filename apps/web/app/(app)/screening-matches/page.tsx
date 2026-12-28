"use client";

import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  customerRfqsLineStyle,
  matchQuietLineStyle,
  watchlistNotReadyStyle,
} from '../../../components/compliance/screening-match.styles';
import { ErrorState, SidePanel } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import {
  ScreeningDecisionControls,
  ScreeningDecisionPanel,
} from '../../../components/compliance/ScreeningDecisionControls';
import { Fragment, useCallback, useEffect, useState } from "react";
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { watchlistSourceWord } from '../../../lib/i18n/stored-value-words';
import {
  machineTextStyle,
  matchSourceStyle,
} from '../../../components/compliance/audit-finding.styles';
import { useRouter } from "next/navigation";
import { useAuth } from "../../../lib/auth/auth-context";
import {
  caseCanBeDecided,
  getPendingMatchCount,
  listScreeningMatches,
  listScreeningReviewers,
  proposeScreeningClearance,
  reviewScreeningMatch,
  withdrawScreeningClearanceProposal,
  type ScreeningMatch,
  type ScreeningMatchStatus,
  type ScreeningReviewer,
} from "../../../lib/screening/screening-match-api";
import {
  screeningCaseStatusKey,
  ScreeningCasePanel,
} from "../../../components/screening/ScreeningCasePanel";
import { ApiError } from "../../../lib/auth/api-client";
import { pageStackStyle } from "../../../components/lead/lead.styles";
import { useLanguage } from "../../../lib/i18n/language-context";
import { formatDate } from "../../../lib/i18n/format";
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from "../../../lib/i18n/action-error";

const STATUSES: ScreeningMatchStatus[] = ["pending", "confirmed", "cleared"];
/** Mirrors the DTO's own floor, so the button disables instead of the server
 * rejecting a too-short reason after a round trip. */
const MIN_REASON = 10;

const MATCH_TYPE_LABEL: Readonly<Record<string, TranslationKey>> = {
  exact: 'm3MatchExact',
  fuzzy: 'm3MatchFuzzy',
  passport: 'm3MatchPassport',
};


export default function ScreeningMatchesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canReview = hasPermission(user, 'sanctions.screen');
  /*
   * OWNER DECISION 167/6 — whose half is whose.
   *
   * Used ONLY to choose which sentence a row shows and whether the withdraw control exists. ⛔ It
   * is NOT an authorization check: the api refuses a self-clearance, and a screen that decided it
   * would disagree with the api the moment an office changed its duty-segregation setting while
   * somebody had this page open.
   */
  const meId = user?.id ?? null;

  const [status, setStatus] = useState<ScreeningMatchStatus>("pending");
  const [rows, setRows] = useState<ScreeningMatch[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /*
   * 🔴 WALK FINDING Q4, PATTERN ن٣ — the match whose decision form is open.
   *
   * ⛔ ONE PANEL FOR THE WHOLE PAGE, HELD HERE, and not one per row. A `SidePanel` inside
   * each row would give every row its own `open` state, so pressing «المراجعة» on a second
   * row while the first was open would stack two panels and two Escape listeners — the
   * defect walk finding A24 records one screen over.
   *
   * ⚠️ THE ID IS HELD, NOT THE ROW. `load()` replaces every row object on each refresh, so a
   * held object would be a stale copy of a match the reader is deciding on.
   */
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  // null = not yet known. false = the synced sanctions cache is EMPTY.
  const [watchlistReady, setWatchlistReady] = useState<boolean | null>(null);
  // Who a case may be assigned to. Loaded once: the eligible set does not change
  // while somebody works a queue, and re-fetching it per row would be one request
  // per match for an answer that is the same every time.
  const [reviewers, setReviewers] = useState<ScreeningReviewer[]>([]);

  const load = useCallback(
    async (next: ScreeningMatchStatus) => {
      try {
        setRows(await listScreeningMatches(next));
        setLoadError(null);
      } catch (err) {
        setRows(null);
        setLoadError(
          err instanceof ApiError && err.status === 403
            ? permissionRefusal(t, 'smRefusalAct', 'sanctions.screen')
            : actionErrorText(err, t, 'smCouldNotLoadTheMatch'),
        );
      }
    },
    [t],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load(status);
    })();
  }, [user, status, load, t]);

  useEffect(() => {
    if (!user || !canReview) return;
    void (async () => {
      try {
        setReviewers(await listScreeningReviewers());
      } catch {
        // A picker that cannot load is a picker that offers nobody, and the
        // panel says so. Deliberately not surfaced as a page-level error: the
        // queue itself is still readable and the decision still recordable.
        setReviewers([]);
      }
    })();
  }, [user, canReview]);

  // An EMPTY queue is ambiguous: "nothing matched" and "nothing was ever
  // checked" look identical on this screen, and the second is the state every
  // deployment of this system is actually in — the sync has never been run.
  // Without this the page quietly reassures a Compliance Officer.
  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        setWatchlistReady((await getPendingMatchCount()).watchlistReady);
      } catch {
        setWatchlistReady(null); // unknown; say nothing rather than guess
      }
    })();
  }, [user, t]);

  /**
   * OWNER DECISION 167/6 — «مطابقة خاطئة» is ONE act for the officer and TWO halves for the system.
   *
   * ⛔ The button's word does not change, and neither does what the officer means by pressing it.
   * What the screen does is send the half that is actually missing: nobody has recorded this as a
   * false positive yet, so record theirs; somebody has, so confirm it. A second control reading
   * «record a proposal» would be asking a compliance officer to learn a word for a mechanism.
   *
   * ⚠️ AND THE CHOICE IS MADE ON THE ROW THE SERVER SENT, not on a boolean this screen keeps.
   * Two officers on the same queue is ordinary; the loser of that race gets the api's own
   * conflict refusal rather than a silently wrong call.
   */
  async function clearFalsePositive(row: ScreeningMatch): Promise<void> {
    if (row.clearanceProposedByUserId === null) {
      await runDecision(row.id, async () => {
        await proposeScreeningClearance(row.id, reasons[row.id] ?? '');
      });
      return;
    }
    await runDecision(row.id, async () => {
      await reviewScreeningMatch(row.id, 'cleared', reasons[row.id] ?? '');
    });
  }

  /** OWNER DECISION 167/6 — take back what you recorded, so a typed-wrong basis does not strand
   *  the match in an office whose other officer may not confirm their own colleague's entry. */
  async function withdrawMine(id: string): Promise<void> {
    await runDecision(id, async () => {
      await withdrawScreeningClearanceProposal(id);
    });
  }

  /** The shared shape of every decision control on this row: busy, clear the reason box, reload,
   *  and render the api's own refusal rather than a generic one. */
  async function runDecision(
    id: string,
    act: () => Promise<void>,
  ): Promise<void> {
    setBusy(true);
    setActionError(null);
    try {
      await act();
      setReasons((r) => ({ ...r, [id]: '' }));
      await load(status);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'smRecordingThatDecisionFailedTry'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function decide(
    id: string,
    decision: "cleared" | "confirmed",
  ): Promise<void> {
    setBusy(true);
    setActionError(null);
    try {
      await reviewScreeningMatch(id, decision, reasons[id] ?? "");
      setReasons((r) => ({ ...r, [id]: "" }));
      await load(status);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'smRecordingThatDecisionFailedTry'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  /* ⟶ RESOLVED FROM THE CURRENT ROWS, not held: see the state's own note. `undefined` from
     `find` becomes `null` so the panel has one absent value rather than two. */
  const reviewingMatch =
    (rows ?? []).find((r) => r.id === reviewingId) ?? null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, and her note names the one cell that was worst:
        * «الجدول تاعها بخزي و عمود حالة الملف فيه الف زر».
        *
        * ## 🔴 THE STATUS FILTER WAS A HAND-ROLLED STAGE STRIP
        *
        * Three bare `<button>`s in a flex row, each setting its own `fontWeight` inline to say
        * which was selected — so the selected state was a WEIGHT and the row sized itself. ⟶ Those
        * three ARE this list's stages: `GET /screening/matches` takes the status as its filter and
        * every row carries one, which is exactly the `/sla-policies` call.
        *
        * ⛔ NOT a `FilterBar` select, which would hide the chosen state inside a closed control on
        * the one screen whose subject is which names are still awaiting a decision.
        *
        * ⚠️ AND NO COUNTS ON THE STRIP: the response holds only the rows for the status ASKED FOR,
        * so there is no count for the other two — `PipelineStage.count` is optional for exactly
        * this, and computing one client-side would be a figure the server never sent.
        */}
      <ListPage
        title={t('smSanctionsMatchReview')}
        /* ⚠️ CONDITIONAL, because the sentence is FALSE when the watchlist is not synced. It reads
           «Names are checked against the synced OFAC and UN sanctions lists» in the PRESENT TENSE,
           and it used to render unconditionally — so with no synced list the screen asserted it and
           then retracted it in the alert below, relying on the reader reaching the second. The
           alert being louder is not a reason to leave a false sentence standing.
           `null` means not yet known and says nothing rather than guessing, which is the same
           default the `watchlistReady` fetch itself takes.
           🔴 And it was faded with `opacity: 0.75`; `PageHeader` owns this line's look now. */
        description={
          watchlistReady === true
            ? `${t('smNamesAreCheckedAgainstThe')} ${t('smThirdListToo')}`
            : undefined
        }
        /* ⛔ NO CREATE CONTROL: a screening match is RAISED by the matcher against a synced list,
           never typed in. A disabled «+ new» would say «you may not» about an act nobody performs
           on this screen. */
        createAction={null}
        above={
          <>
            {watchlistReady === false ? (
              <p role="alert" style={watchlistNotReadyStyle}>
                {t('smTheLocalSanctionsListIs')}
              </p>
            ) : null}
            {/* 🔴 WALK 2 ROW 19 — ONE REFUSAL, IN ONE PLACE. While the panel is open the
                sentence is INSIDE it (see its `error` prop) and this copy stands down: the page
                is behind the scrim, and two copies also make every locator naming it ambiguous. */}
            {actionError && reviewingMatch === null ? (
              <ErrorState title={actionError} />
            ) : null}
          </>
        }
        list={{
          testId: 'screening-matches',
          stages: STATUSES.map((s) => ({
            key: s,
            /* Decision 59 — «لم يُبَتَّ فيه» · «مؤكَّد» · «مُستبعَد». The label map already shipped
               all three; this screen rendered the stored value. */
            label: t(ENUM_LABEL.ScreeningMatchStatus[s]),
          })),
          selected: status,
          onSelectStage: (key) => setStatus(key as ScreeningMatchStatus),
          columns: [
            t('smMatchedName'),
            t('smListEntry'),
            t('smType'),
            t('smDetected'),
            t('smCaseColumn'),
          ],
          rows:
          /*
           * 🔴 `null`, NOT `[]` — AND THAT WAS A FOUR-STATES DEFECT IN EVERY CONVERSION
           * THIS MESSAGE MADE. `Pipeline` renders `labels.busy` while `rows` is `null` and
           * the empty sentence when it is an empty ARRAY, so passing `[]` for a list that
           * has not arrived told the reader THERE ARE NONE — a false claim, and the
           * loading state the frontend directive requires, gone.
           *
           * ⚠️ Found by eslint naming `SkeletonList` as an unused import on `/complaints`:
           * the old render had a loading branch, the new one had quietly dropped it.
           */
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  name: r.customerLegalName,
                  /* 🔴 THE ENHANCED-DUE-DILIGENCE MARK WAS FADED WITH `opacity: 0.7` — on a
                     sanctions queue, the line saying this customer is already under enhanced
                     diligence. It is the row's `meta` line at the declared `--ink-secondary`. */
                  ...(r.isEdd ? { meta: t('smEdd') } : {}),
                  cells: [
                    <Fragment key="subject">
                      {r.subjectName}
                      {/*
                        DOOR FOUR'S WAY IN. An open screening case assigned to this officer opens
                        that customer's RFQ chain, and until this link existed the system admitted
                        her to a record no screen told her the id of. It goes to the
                        CUSTOMER-FILTERED list, never to `/customers/[id]`: the customer page is not
                        what the anchor opens, so linking it would answer 404 from the ownership
                        layer about a record that exists.
                      */}
                      <div style={customerRfqsLineStyle}>
                        <a
                          href={`/rfqs?customerId=${encodeURIComponent(r.customerId)}`}
                          data-customer-rfqs={r.customerId}
                        >
                          {t('smViewCustomerRfqs')}
                        </a>
                      </div>
                    </Fragment>,
                    <Fragment key="entry">
                      {r.listEntryName}
                      {/* 🔴 WHICH LIST, IN THE READER'S OWN LANGUAGE. This printed the stored
                          source (`OFAC_SDN`, `UN_CONSOLIDATED`…) while `ENUM_LABEL.WatchlistSource`
                          has carried both languages all along.

                          ⚠️ AND IT WAS FADED WITH `opacity: 0.7` — on a sanctions queue, the line
                          saying WHICH list an entry came from, made the least legible thing in the
                          cell. `--ink-secondary` is measurable; opacity on an ancestor is invisible
                          to a contrast check. */}
                      <div style={matchSourceStyle}>
                        {watchlistSourceWord(r.listSource, language)}
                      </div>
                      {r.listEntryDelisted ? (
                        <div style={matchQuietLineStyle}>
                          {t('smNoLongerOnTheSource')}
                        </div>
                      ) : null}
                    </Fragment>,
                    /* Module 3 — the matcher's three answers in words. A fourth one it may learn later
                       is shown as stored rather than given a word nobody chose. */
                    MATCH_TYPE_LABEL[r.matchType] ? (
                      t(MATCH_TYPE_LABEL[r.matchType])
                    ) : (
                      <span key="type" style={machineTextStyle}>
                        {r.matchType}
                      </span>
                    ),
                    formatDate(r.detectedAt, language),
                    /*
                     * 🔴 WALK FINDING Q4's FIRST CLAUSE, PATTERN ن٣ — «صفّ واحد فيه قائمة إسناد
                     * وزرّ …». The assignment picker and its button were in THIS cell, and the
                     * first repair moved only the decision half, so the row still measured
                     * **289px against a 200px ceiling** — which the act e2e said and no fixture
                     * could.
                     *
                     * ⟶ The cell states the case's status in words for every reader; the
                     *   assignment moved into the SAME review panel as the decision, which is
                     *   where a reviewer needs them together.
                     */
                    t(screeningCaseStatusKey(r.caseStatus)),
                  ],
                  action: (
                    <ScreeningDecisionControls
                      match={r}
                      reason={reasons[r.id] ?? ''}
                      onReason={(value) =>
                        setReasons((prev) => ({ ...prev, [r.id]: value }))
                      }
                      canReview={canReview}
                      canBeDecided={caseCanBeDecided(r.caseStatus)}
                      minReason={MIN_REASON}
                      meId={meId}
                      busy={busy}
                      onOpen={(m) => setReviewingId(m.id)}
                      onClearFalsePositive={(m) => void clearFalsePositive(m)}
                      onWithdrawMine={(id) => void withdrawMine(id)}
                      onConfirm={(id) => void decide(id, 'confirmed')}
                    />
                  ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /screening/matches` returns the array for one status. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('smCustomer'),
            /* ⛔ NO `stage` COLUMN AND NO `daysInStage`: the status IS the strip above, so a column
               repeating it is decision 153 ruling 1's two copies in one viewport — and nothing
               records when a match entered its status. */
            /* ⚠️ THE ACTION HEADING FOLLOWS THE OPEN STAGE, which is what shipped and is right: on
               the pending list the column asks for a decision, and on the other two it reports the
               one already made. */
            action: status === 'pending' ? t('smDecision') : t('smReview'),
            /* TWO EMPTY SENTENCES, because there are two true things to say: nothing is awaiting
               review is a different fact from this status holding no records. */
            empty:
              status === 'pending'
                ? t('smNothingAwaitingReview')
                : t('smNoRecords'),
            stripLabel: t('smSanctionsMatchReview'),
            terminalStripLabel: t('smSanctionsMatchReview'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('smLoading'),
          },
        }}
      />

      {/*
        THE DECISION FORM, OUT OF THE CELL — walk finding Q4, pattern ن٣.

        ⚠️ THE MATCH IS LOOKED UP FROM `rows` EVERY RENDER, so the panel shows what the last
        refresh returned rather than a copy taken when the button was pressed. ⛔ And if the match
        is gone from the list — decided by somebody else, or the status filter moved — the panel
        closes itself rather than rendering a form against nothing.
      */}
      {reviewingMatch === null ? null : (
        <SidePanel
          open
          onClose={() => setReviewingId(null)}
          heading={reviewingMatch.subjectName}
          /* 🔴 WALK 2 ROW 19 — the refusal is INSIDE the panel that raised it: a panel
             dims the page behind it, so a sentence rendered out there is unreadable. */
          error={actionError}
          closeLabel={t('commonClose')}
          testId={`review-panel-${reviewingMatch.id}`}
        >
          {/*
            ⟶ THE CASE ASSIGNMENT, above the decision — walk finding Q4. It was in the
              case-status cell; a reviewer deciding a match needs to see and change who owns the
              case in the same place, and the row needs to stop being a form.
          */}
          {canReview && reviewingMatch.status === 'pending' ? (
            <ScreeningCasePanel
              match={reviewingMatch}
              reviewers={reviewers}
              onChanged={() => load(status)}
            />
          ) : null}
          <ScreeningDecisionPanel
            match={reviewingMatch}
            reason={reasons[reviewingMatch.id] ?? ''}
            onReason={(value) =>
              setReasons((prev) => ({ ...prev, [reviewingMatch.id]: value }))
            }
            canBeDecided={caseCanBeDecided(reviewingMatch.caseStatus)}
            minReason={MIN_REASON}
            meId={meId}
            busy={busy}
            onClearFalsePositive={(m) => void clearFalsePositive(m)}
            onWithdrawMine={(id) => void withdrawMine(id)}
            onConfirm={(id) => void decide(id, 'confirmed')}
          />
        </SidePanel>
      )}
    </main>
  );
}
