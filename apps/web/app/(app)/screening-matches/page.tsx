"use client";

import { errorStyle } from '../../../components/auth/auth-form.styles';
import { clearanceProposalLineStyle } from './screening-matches.styles';
import {
  ErrorState,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { useCallback, useEffect, useState } from "react";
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


export default function ScreeningMatchesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canReview = hasPermission(user, 'sanctions-pep.screen');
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
            ? permissionRefusal(t, 'smRefusalAct', 'sanctions-pep.screen')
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

  return (
    <main style={pageStackStyle}>
      <h1>
        {t('smSanctionsMatchReview')}
      </h1>
      {/* CONDITIONAL, because the sentence is FALSE when the list is empty. It reads "Names are checked
          against the synced OFAC and UN sanctions lists" in the present tense, and it used to render
          unconditionally — so with an empty list the screen asserted it and then retracted it in the
          alert below, relying on the reader reaching the second. The alert being louder is not a reason
          to leave a false sentence standing.
          `null` means not yet known, and says nothing rather than guessing — the same default the
          `watchlistReady` fetch itself takes. */}
      {watchlistReady === true ? (
        <p style={{ opacity: 0.75, maxWidth: "46rem" }}>
          {t('smNamesAreCheckedAgainstThe')}
        </p>
      ) : null}

      <div style={{ display: "flex", gap: 'var(--space-2)', margin: "1rem 0" }}>
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            disabled={busy}
            style={{ fontWeight: s === status ? 700 : 400 }}
          >
            {/* Decision 59 — «لم يُبَتَّ فيه» · «مؤكَّد» · «مُستبعَد». The label map
                already shipped all three; this screen rendered the stored value. */}
            {t(ENUM_LABEL.ScreeningMatchStatus[s])}
          </button>
        ))}
      </div>

      {watchlistReady === false ? (
        <p
          role="alert"
          style={{
            ...errorStyle,
            padding: "0.75rem",
            border: "1px solid currentColor",
            borderRadius: 4,
          }}
        >
          {t('smTheLocalSanctionsListIs')}
        </p>
      ) : null}

      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            {status === "pending"
              ? t('smNothingAwaitingReview')
              : t('smNoRecords')}
          </p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('smCustomer')}</Th>
                <Th>
                  {t('smMatchedName')}
                </Th>
                <Th>
                  {t('smListEntry')}
                </Th>
                <Th>{t('smType')}</Th>
                <Th>{t('smDetected')}</Th>
                <Th>{t('smCaseColumn')}</Th>
                <Th>
                  {status === "pending"
                    ? t('smDecision')
                    : t('smReview')}
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Tr key={r.id}>
                  <Td>
                    {r.customerLegalName}
                    {r.isEdd ? (
                      <div style={{ fontSize: "0.8rem", opacity: 0.7 }}>
                        {t('smEdd')}
                      </div>
                    ) : null}
                  </Td>
                  <Td>
                    {r.subjectName}
                    {/*
                      DOOR FOUR'S WAY IN. An open screening case assigned to this officer opens
                      that customer's RFQ chain, and until this link existed the system admitted
                      her to a record no screen told her the id of. It goes to the CUSTOMER-FILTERED
                      list, never to `/customers/[id]`: the customer page is not what the anchor
                      opens, so linking it would answer 404 from the ownership layer about a
                      record that exists.
                    */}
                    <div style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>
                      <a
                        href={`/rfqs?customerId=${encodeURIComponent(r.customerId)}`}
                        data-customer-rfqs={r.customerId}
                      >
                        {t('smViewCustomerRfqs')}
                      </a>
                    </div>
                  </Td>
                  <Td>
                    {r.listEntryName}
                    {/* 🔴 WHICH LIST, IN THE READER'S OWN LANGUAGE. This printed the
                        stored source (`OFAC_SDN`, `UN_CONSOLIDATED`…) while
                        `ENUM_LABEL.WatchlistSource` has carried both languages all along.

                        ⚠️ AND IT WAS FADED WITH `opacity: 0.7` — on a sanctions queue, the
                        line saying WHICH list an entry came from, made the least legible
                        thing in the cell. `--ink-secondary` is measurable; opacity on an
                        ancestor is invisible to a contrast check. */}
                    <div style={matchSourceStyle}>
                      {watchlistSourceWord(r.listSource, language)}
                    </div>
                    {r.listEntryDelisted ? (
                      <div style={{ fontSize: "0.8rem", opacity: 0.7 }}>
                        {t('smNoLongerOnTheSource')}
                      </div>
                    ) : null}
                  </Td>
                  {/* ⛔ THE MATCH TYPE IS MACHINE TEXT, AND THAT IS A MEASUREMENT RATHER
                      THAN A GAP. `ScreeningMatch.matchType` is a bare `string` with NO
                      label map and no enum behind it — the matcher writes what it matched
                      on — so there is nothing to look up and a word invented here would
                      be the product naming somebody else's algorithm. ⟶ Decision 49's
                      declared fallback: rendered AS STORED, in monospace, visibly machine
                      text rather than dressed up as a name. */}
                  <Td>
                    <span style={machineTextStyle}>{r.matchType}</span>
                  </Td>
                  <Td>{formatDate(r.detectedAt, language)}</Td>
                  <Td>
                    {canReview && r.status === "pending" ? (
                      <ScreeningCasePanel
                        match={r}
                        reviewers={reviewers}
                        onChanged={() => load(status)}
                      />
                    ) : (
                      t(screeningCaseStatusKey(r.caseStatus))
                    )}
                  </Td>
                  <Td>
                    {r.status !== "pending" ? (
                      <div style={{ fontSize: "0.85rem" }}>
                        <strong>{t(ENUM_LABEL.ScreeningMatchStatus[r.status])}</strong>
                        <div style={{ opacity: 0.75 }}>{r.reviewReason}</div>
                      </div>
                    ) : canReview ? (
                      <div style={{ display: "grid", gap: 'var(--space-2)' }}>
                        <textarea
                          aria-label={t('smReviewReasonAria', { name: r.subjectName })}
                          value={reasons[r.id] ?? ""}
                          onChange={(e) =>
                            setReasons((prev) => ({
                              ...prev,
                              [r.id]: e.target.value,
                            }))
                          }
                          rows={2}
                          placeholder={
                            t('smReasonForTheDecisionMin')
                          }
                          style={{ minWidth: "18rem" }}
                        />
                        {/*
                          * OWNER DECISION 167/6 — WHERE THIS CLEARANCE HAS GOT TO.
                          *
                          * ⛔ The screen states the position; it does NOT decide it. Whether one
                          * person may do both halves is the office's declared duty-segregation
                          * mode, read in exactly one place on the api, and the refusal is what a
                          * reader sees. A screen that re-derived it would be a seventeenth copy
                          * of a rule that must have exactly one answer — and would disagree with
                          * the api the first time an office changed the setting mid-session.
                          */}
                        {r.clearanceProposedByUserId !== null && (
                          <div
                            style={clearanceProposalLineStyle}
                            data-testid={`clearance-state-${r.id}`}
                          >
                            <p>
                              {r.clearanceProposedByUserId === meId
                                ? t('smClearanceWaitingForASecondPerson')
                                : t('smClearanceProposedByColleague')}
                            </p>
                            {r.clearanceProposalReason !== null && (
                              <p data-testid={`clearance-basis-${r.id}`}>
                                {t('smClearanceProposalBasis')}:{' '}
                                {r.clearanceProposalReason}
                              </p>
                            )}
                          </div>
                        )}
                        <div style={{ display: "flex", gap: 'var(--space-2)' }}>
                          <button
                            type="button"
                            disabled={
                              busy ||
                              !caseCanBeDecided(r.caseStatus) ||
                              (reasons[r.id]?.trim().length ?? 0) < MIN_REASON
                            }
                            onClick={() => void clearFalsePositive(r)}
                          >
                            {t('smClearFalsePositive')}
                          </button>
                          {/* Only the person who recorded it may withdraw it, so only they are
                            * offered the control — the frontend directive's rule that a control a
                            * reader cannot use does not exist on their screen. */}
                          {r.clearanceProposedByUserId === meId && (
                            <button
                              type="button"
                              data-testid={`clearance-withdraw-${r.id}`}
                              disabled={busy}
                              onClick={() => void withdrawMine(r.id)}
                            >
                              {t('smClearanceWithdrawMine')}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={
                              busy ||
                              !caseCanBeDecided(r.caseStatus) ||
                              (reasons[r.id]?.trim().length ?? 0) < MIN_REASON
                            }
                            onClick={() => void decide(r.id, "confirmed")}
                          >
                            {t('smConfirmMatch')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--ink-secondary)' }}>
                        {t('smComplianceOfficerOnly')}
                      </span>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )
      ) : loadError ? null : (
        // The loading state directive §2 requires; this page rendered
        // nothing at all while fetching. Guarded on loadError so an error
        // and a "Loading…" line never appear together.
        <p>{t('smLoading')}</p>
      )}
    </main>
  );
}
