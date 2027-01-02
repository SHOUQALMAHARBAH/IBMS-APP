'use client';

import { useCallback, useEffect, useState } from 'react';
import { CombinedDutyOnRecord } from '../../../../components/ui/CombinedDutyOnRecord';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getNeedsAssessment,
  getQuestionnaire,
  needsAssessmentPaper,
  submitNeedsAssessment,
  type NeedsAssessment,
  type NeedsAssessmentQuestion,
} from '../../../../lib/needs-assessment/needs-assessment-api';
import {
  answerInWords,
  isAsked,
} from '../../../../lib/needs-assessment/answers';
import {
  listInsurancePrograms,
  type InsuranceProgram,
} from '../../../../lib/insurance-program/insurance-program-api';
import { NeedsAssessmentForm } from '../../../../components/needs-assessment/NeedsAssessmentForm';
import { NeedsAssessmentReviewPanel } from '../../../../components/needs-assessment/NeedsAssessmentReviewPanel';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import { buttonStyle, errorStyle } from '../../../../components/auth/auth-form.styles';
import { Button, ErrorState, type BadgeTone } from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
import { initialsFrom } from '../../../../lib/i18n/initials';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  answerListStyle,
  awaitingNoteStyle,
  coveragePreviewStyle,
  coverageTagListStyle,
  coverageTagStyle,
} from '../../../../components/needs-assessment/needs-assessment.styles';
import {
  CountedTabs,
  NextStepButton,
  useJourneySteps,
} from '../../../../components/record/RecordFileFrame';
import {
  getNeedsAssessmentFile,
  type FileTabKind,
  type JourneyStage,
  type JourneyStep,
  type RecordFile,
} from '../../../../lib/record-file/record-file-api';
import { saveBlob } from '../../../../lib/download-blob';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { ConsentCaptureWidget } from '../../../../components/pdpl/ConsentCaptureWidget';
import { PrivacyNoticeDisplay } from '../../../../components/pdpl/PrivacyNoticeDisplay';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  loadIndependently,
  namedFailures,
} from '../../../../lib/load-independently';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/** One declaration for the two branches of §P2's control — see `check:screen-pass`. */
const programButtonStyle = { ...buttonStyle, marginTop: '1.5rem' };

/**
 * THE STATUS AS A BADGE TONE — owner decision 182 ruling 4's second «most important fact».
 *
 * ⚠️ IT WAS FADED WITH `opacity: 0.8`, which is the defect `check:opacity-muting` ratchets: the
 * status is one of the two facts a head exists to carry, and muting it made the record's own
 * state among the faintest things on the screen. A `Badge` states it in a declared colour.
 *
 * ⛔ AND `REJECTED` IS A `danger` WHILE `PENDING_REVIEW` IS A `neutral`: a review that has not
 * happened yet is the ordinary path through this record, and a `warning` there would tell a
 * reader something is wrong with an assessment that is simply waiting its turn.
 *
 * A TOTAL `Record` over the closed union, so a sixth status is a compile error rather than a head
 * carrying no state at all — the mechanism `TAB_LABEL` relies on one file over.
 */
const STATUS_TONE: Record<NeedsAssessment['status'], BadgeTone> = {
  DRAFT: 'neutral',
  PENDING_REVIEW: 'neutral',
  REVIEWED: 'info',
  APPROVED: 'success',
  REJECTED: 'danger',
};

/**
 * ⚠️ A STABLE EMPTY ARRAY, because `useJourneySteps` is a hook and cannot be called conditionally
 * while the file is still loading. A fresh `[]` at the call site would be a new reference every
 * render and the hook's `useMemo` would recompute for ever.
 */
const NO_JOURNEY: readonly JourneyStep[] = [];

export default function NeedsAssessmentDetailPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();

  const [assessment, setAssessment] = useState<NeedsAssessment | null>(null);
  /*
   * §P2 — the programme this assessment already produced, if any. `null` means «none, or not
   * known yet, or this caller may not read programmes», and all three render the same control,
   * so the screen never claims something it has not established.
   */
  const [existingProgram, setExistingProgram] =
    useState<InsuranceProgram | null>(null);
  const [questions, setQuestions] = useState<NeedsAssessmentQuestion[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  /*
   * ── owner message 66 §6: this assessment's own record file (decision 182 ruling 8) ─────────
   *
   * ⛔ `null` IS THE ONLY FAILURE STATE AND IT IS SWALLOWED, which is the opportunity file's own
   * established rule: the frame is an ADDITION to a screen that already works, so a failed file
   * read must not take the assessment down with it. ⚠️ And `getNeedsAssessmentFile` CHECKS the
   * shape — `apiGet<RecordFile>` is a cast, and message 65 §5 produced a blank page by trusting
   * one.
   */
  const [file, setFile] = useState<RecordFile | null>(null);
  const [activeTab, setActiveTab] = useState<FileTabKind | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  /*
   * ITEM 8 — the two reads are NOT equally load-bearing, and the old `Promise.all` treated them
   * as if they were.
   *
   * The assessment IS the page: without it there is nothing to show, so its failure keeps the
   * not-found sentence exactly as before. The QUESTIONNAIRE only supplies the question text, and
   * losing it used to take down an assessment that had arrived — so a refused questionnaire now
   * leaves the record on screen and says which list is missing.
   */
  const load = useCallback(async () => {
    const { values, failures } = await loadIndependently([
      {
        key: 'assessment',
        label: t('nadListAssessment'),
        load: () => getNeedsAssessment(params.id),
      },
      {
        key: 'questionnaire',
        label: t('nadListQuestionnaire'),
        load: () => getQuestionnaire({ needsAssessmentId: params.id }),
      },
    ]);
    if (values.assessment) setAssessment(values.assessment as NeedsAssessment);
    if (values.questionnaire)
      setQuestions(
        (values.questionnaire as { questions: NeedsAssessmentQuestion[] })
          .questions,
      );

    const assessmentFailure = failures.find((f) => f.key === 'assessment');
    if (assessmentFailure) {
      const err = assessmentFailure.error;
      setLoadError(
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
          ? t('nadNotFound')
          : actionErrorText(err, t, 'nadLoadError'),
      );
      return;
    }
    setLoadError(
      failures.length === 0
        ? null
        : `${t('commonListsMissing')} ${namedFailures(failures)}`,
    );
  }, [params.id, t]);

  /*
   * The programme is found through the CUSTOMER's list and matched on `needsAssessmentId`,
   * because there is no route from an assessment to its programme — which is itself part of
   * what §P2 found. A refusal is swallowed: this is a NAVIGATION convenience, and a caller
   * without `program.read` simply sees the control they saw before.
   */
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      try {
        const next = await getNeedsAssessmentFile(params.id);
        if (cancelled) return;
        setFile(next);
        // The first tab THIS reader holds — the api's order, filtered by their codes.
        setActiveTab((current) => current ?? next.tabs[0]?.kind ?? null);
      } catch {
        /* ⛔ Swallowed — see the state's own note. The frame does not render; the screen does. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, params.id]);

  /*
   * «العملاء › شركة النور › تقييم الاحتياج» — owner message 66 §6.
   *
   * ⚠️ THE CUSTOMER CRUMB IS A LINK ONLY WHERE THE READER CAN OPEN IT. The journey's own
   * `customer` step already carries a null href for a reader without `customer.360-view.read`,
   * so that one decision is read from there rather than made a second time here — which is what
   * stops the crumb and the journey bar disagreeing about the same permission.
   */
  usePublishRecordTrail(
    assessment?.customer
      ? [
          {
            label: assessment.customer.legalName,
            href:
              file?.journey.find((step) => step.stage === 'customer')?.href ??
              undefined,
          },
          { label: t('customerNeedsAssessmentHeading') },
        ]
      : [],
  );

  useEffect(() => {
    if (!assessment || assessment.status !== 'APPROVED') return;
    let cancelled = false;
    void (async () => {
      try {
        const programs = await listInsurancePrograms(assessment.customerId);
        if (cancelled) return;
        setExistingProgram(
          programs.find((p) => p.needsAssessmentId === assessment.id) ?? null,
        );
      } catch {
        /* see above — no programme link, and nothing said about it */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [assessment]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function handlePrint() {
    if (!assessment) return;
    setPrintError(null);
    setPrinting(true);
    try {
      saveBlob(
        await needsAssessmentPaper(assessment.id),
        `${t('nadHeading')}.pdf`,
      );
    } catch (err) {
      setPrintError(actionErrorText(err, t, 'c1PaperError'));
    } finally {
      setPrinting(false);
    }
  }

  async function handleSubmitForReview() {
    if (!assessment) return;
    setActionError(null);
    setSubmitting(true);
    try {
      setAssessment(await submitNeedsAssessment(assessment.id));
    } catch (err) {
      setActionError(actionErrorText(err, t, 'nadSubmitError'));
    } finally {
      setSubmitting(false);
    }
  }

  /*
   * The journey's own steps, mapped by the piece that owns the stage words.
   *
   * ⚠️ ABOVE THE EARLY RETURN, because a hook called after one is called in a different order
   * on the render that takes it — `react-hooks/rules-of-hooks` named this by line, and it is the
   * same trap message 70 §3 recorded for a `useState` written 40 lines below a guard.
   */
  const journeySteps = useJourneySteps(file?.journey ?? NO_JOURNEY);

  if (isLoading || !user) return null;

  const isCreator = assessment?.createdByUserId === user.id;
  const isManager = hasPermission(user, 'needs-assessment.approve');
  const isPlacement = hasPermission(user, 'program.assemble');
  const inReview =
    assessment?.status === 'PENDING_REVIEW' ||
    assessment?.status === 'REVIEWED';

  return (
    <main style={pageStackStyle}>
      <button
        type="button"
        onClick={() => router.push('/needs-assessments')}
        style={{ cursor: 'pointer' }}
      >
        {t('nadBackToList')}
      </button>

      {loadError ? <ErrorState title={loadError} /> : null}

      {assessment ? (
        <>
          {/* ⛔ The decision-163 note that stood here is not lost: it moved onto the `name` prop
              it is about, which is where a reader looking at that title will find it. Two copies
              of one argument is how one of them goes stale. */}
          {/*
           * `RecordPage` — owner decision 195 ruling 1, over the record-file frame decision 182
           * ruling 8 asked for. The four pieces this screen already mounted map onto the
           * template's own slots one for one: the responsible employee is a head FACT, the
           * journey bar is `journey`, the ONE next step is `primaryAction`, and the state
           * history link is `moreActions`.
           *
           * ## ⛔ AND THE COUNTED TABS ARE NOT `RecordPage`'s TABS, WHICH IS MEASURED
           *
           * `RecordPage.tabs` switches PANES of this record. `file.tabs` are the record file's
           * counted links to OTHER routes — `/opportunities?customerId=`, `/rfqs?customerId=` —
           * each gated on its own permission by the api. Putting them in the tab strip would
           * make a tablist whose tabs navigate away, and there are no such sections here to
           * select: this screen's panes would be the answers and the coverage lines, which
           * `file.tabs` says nothing about.
           *
           * ⚠️ AND THE FRAME'S COMMENT HERE WAS WRONG ABOUT THEM. It read «the tabs select among
           * sections this screen already mounts», and measured, NOTHING READS `activeTab` on
           * this screen or on the other three that mount the strip — so pressing a counted tab
           * recolours it and changes nothing. Reported in `docs/message-70-report.md` rather
           * than fixed here, because the api's own hrefs are a MIX of other routes and
           * self-references and the right repair is not the same on all four screens.
           *
           * ⛔ AND `tabs={[]}`: this screen has exactly ONE shipped `<h2>` («nadAnswers»), so a
           * second tab would need a heading nobody has written — decision 125's own prohibition,
           * and the `/retention-disposal` refusal applied one screen down.
           */}
          <RecordPage
            /* The CUSTOMER's initials, by the helper the navbar already uses — an initial from an
               Arabic name is not `name[0]`. The em dash where the parent risk profile carries no
               customer, which is a reachable state this screen's own title already branches on. */
            monogram={
              assessment.customer
                ? initialsFrom(assessment.customer.legalName)
                : '—'
            }
            /* 🔴 OWNER DECISION 163 RULING 1 — the customer's name, not eight characters of a
               uuid. The wire has carried `customer` since message 45 §4 (resolved off the parent
               risk profile and flattened), so no query changed for this. ⛔ Both branches are kept
               BYTE FOR BYTE: the no-customer state is real and has its own ratified sentence. */
            name={
              assessment.customer
                ? t('nadHeadingWithCustomer', {
                    customer: assessment.customer.legalName,
                  })
                : t('nadHeading')
            }
            status={{
              label: t(ENUM_LABEL.NeedsAssessmentStatus[assessment.status]),
              tone: STATUS_TONE[assessment.status],
            }}
            /*
              THE THREE FACTS — decision 182 ruling 4's «two most important facts», which on an
              assessment are who is responsible for the file and who signed it off.

              ⚠️ THE COMBINED-DUTY MARKS TRAVEL WITH THEIR OWN ROW, not merged: part 4 step 5's
              own note says the reviewer row and the approver row are two different facts, and
              decision 193 ruling 1 added a THIRD pair that reads under the approver. A fact's
              value is a `ReactNode`, so each mark stays exactly where it was argued to belong.

              ⛔ AND `ResponsibleEmployee` IS GONE AS AN ELEMENT, not as a fact: it rendered
              `null` for a deactivated owner, and a head fact must still say something. The em
              dash is what every other absent name on this screen already reads.
            */
            facts={[
              /*
                ⛔ OMITTED WHEN THE OWNER IS GONE, never filled with an em dash. That is a REAL
                state — a `User` can be deactivated while the customers they signed up keep their
                `ownerUserId` — and `record-file.spec.ts` asserts BY NAME that nothing renders for
                it, in its own words: «a placeholder would have the system assert something untrue
                about who is responsible for a named person's file».

                ⚠️ AND `data-responsible-employee` TRAVELS WITH THE FACT. The hook was published by
                `ResponsibleEmployee` and is read at FOUR spec sites — two assert the name through
                it and one asserts its absence — so dropping it while moving the fact would have
                retired a test rather than moved it.
              */
              ...(file?.ownerName
                ? [
                    {
                      label: t('commonResponsibleEmployee'),
                      value: (
                        <bdi data-responsible-employee={file.ownerName}>
                          {file.ownerName}
                        </bdi>
                      ),
                    },
                  ]
                : []),
              {
                label: t('nadReviewedBy'),
                value: (
                  <>
                    <bdi>
                      {assessment.reviewedByName ?? t('commonNameNotResolved')}
                    </bdi>
                    <CombinedDutyOnRecord
                      act={assessment.reviewerCombinedDutyAct}
                      testId="combined-duty-assessment-reviewer"
                    />
                  </>
                ),
              },
              {
                label: t('nadApprovedBy'),
                /* The hook is what lets a test assert the uuid is ABSENT from THIS cell rather
                   than page-wide — `check:absence` refuses the page-wide form, and it is right
                   to: a role-name loop once matched a nav label. */
                value: (
                  <span data-approver-value>
                    <bdi>
                      {assessment.approvedByName ?? t('commonNameNotResolved')}
                    </bdi>
                    <CombinedDutyOnRecord
                      act={assessment.approverCombinedDutyAct}
                      testId="combined-duty-assessment-approver"
                    />
                    <CombinedDutyOnRecord
                      act={assessment.reviewerApproverCombinedDutyAct}
                      testId="combined-duty-assessment-reviewer-approver"
                    />
                  </span>
                ),
              },
            ]}
            primaryAction={
              file ? (
                <NextStepButton
                  stage={file.nextStep}
                  onStart={(stage: JourneyStage) => {
                    const start: Record<JourneyStage, string> = {
                      /*
                       * 🛔 OWNER DECISION 204 RULING 4 — THE LEAD STAGE IS NEVER THE NEXT
                       * STEP ON THIS SCREEN, so this entry is unreachable by construction: a
                       * customer either came from a lead (`done`) or was added directly
                       * (`skipped`), and neither is `current`. It is here because the map is TOTAL
                       * over the union, which is what made adding a stage a compile error in four
                       * files rather than four silent gaps.
                       *
                       * ⚠️ `/leads` AND NOT A LEAD'S OWN PAGE: there is no id to point at
                       * when there is no lead, and this map answers «where does the act that
                       * creates this stage happen».
                       */
                      lead: '/leads',
                      customer: `/customers/${assessment.customerId}`,
                      needs_assessment: `/needs-assessments/${assessment.id}`,
                      opportunity: `/opportunities?customerId=${assessment.customerId}`,
                      rfq: `/rfqs?customerId=${assessment.customerId}`,
                      /* ⛔ The opportunity's own screen — there is no `/quotations` screen, which
                       `scripts/measurements/api-hrefs-resolve.py` now refuses. */
                      quotations: `/opportunities?customerId=${assessment.customerId}`,
                      comparison: `/opportunities?customerId=${assessment.customerId}`,
                      recommendation: `/opportunities?customerId=${assessment.customerId}`,
                      decision: `/opportunities?customerId=${assessment.customerId}`,
                      /*
                       * 🔴 WALK FINDING M19's THREE — the chain's new tail.
                       *
                       * This map answers «where does the act that creates this stage happen».
                       * ⚠️ A RENEWAL CASE OPENS BY ITSELF (`/renewal-cases` says so in its own
                       * shipped sentence), so the honest destination is the screen where a reader
                       * can run the sweep — ⛔ not a create form that does not exist.
                       */
                      policy: `/policies?customerId=${assessment.customerId}`,
                      claim: `/claims?customerId=${assessment.customerId}`,
                      renewal: '/renewal-cases',
                    };
                    router.push(start[stage]);
                  }}
                />
              ) : null
            }
            /* Owner decision 41 — this record's state history, without a pasted uuid. Renders
               nothing without `workflow-history.read`. ⚠️ It loses its own margin `<p>`: the
               template owns the spacing of its action area. */
            moreActions={
              <>
                <WorkflowHistoryLink
                  entityType="NeedsAssessment"
                  entityId={assessment.id}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={printing}
                  onClick={() => void handlePrint()}
                  data-testid="assessment-paper"
                >
                  {t('c1PaperButton')}
                </Button>
                {printError ? (
                  <p role="alert" style={errorStyle}>
                    {printError}
                  </p>
                ) : null}
              </>
            }
            journey={journeySteps}
            journeyLabels={{
              pathLabel: t('commonNextStep'),
              stageStates: {
                done: t('commonStageDone'),
                current: t('commonStageCurrent'),
                todo: t('commonStageTodo'),
              },
            }}
            tabs={[]}
            activeTab={null}
            onSelectTab={() => undefined}
            tabStripLabel={
              assessment.customer
                ? assessment.customer.legalName
                : t('nadHeading')
            }
          >
            {/*
              THE API'S COUNTED LINKS — ✅ LIVE since owner decision 197 ruling 1, where they were
              DEAD (measured 2026-12-12: nothing read `activeTab`).

              🔴 AND TWO OF THE THREE HREFS NAMED THIS PAGE WHILE COUNTING THE CUSTOMER'S RECORDS.
              `opportunities` counts `countOpportunitiesFor(CUSTOMER)` and `activity` counts
              `countInteractionsFor(CUSTOMER)` — neither list is on this screen, and both hrefs
              said `/needs-assessments/:id`. So a tab read «12» and had nowhere to send anybody.
              ⟶ The api sends the customer's own routes now, the activity one opening the
              customer file ON its activity pane. All three navigate, so `onSelect` has nothing
              to do here.
            */}
            {file ? (
              <CountedTabs
                tabs={file.tabs}
                active={activeTab}
                currentPath={`/needs-assessments/${assessment.id}`}
                label={
                  assessment.customer
                    ? assessment.customer.legalName
                    : t('nadHeading')
                }
                onSelect={setActiveTab}
              />
            ) : null}

            <ConsentCaptureWidget
              customerId={assessment.customerId}
              formAddress={`/needs-assessments/${assessment.id}`}
              purpose="UNDERWRITING"
              label={t('nadConsent')}
            />
            <PrivacyNoticeDisplay
              touchpoint="needs_risk_assessment"
              canRead={hasPermission(user, 'privacy-notice.read')}
            />

            <div style={coveragePreviewStyle}>
              <strong>{t('nadRecommendedCoverage')}</strong>
              {assessment.recommendedCoverageLines.length === 0 ? (
                <p
                  style={{
                    color: 'var(--ink-secondary)',
                    margin: '0.5rem 0 0',
                  }}
                >
                  {t('nadNoCoverageLines')}
                </p>
              ) : (
                <ul style={coverageTagListStyle}>
                  {/* 🔴 CONTENTS §ج ROW ٢١ — THIS PRINTED «Property All Risks (Fire)» AND
                    «Group Medical» ON AN OTHERWISE-ARABIC SCREEN, while the programme and the
                    quote request both show their line in Arabic.

                    ⚠️ The name comes from the SERVER, keyed on the stored string. It cannot be
                    looked up here: `GET /insurance-lines` does not admit `needs-assessment.read`,
                    and these thirteen values are NOT the catalogue's vocabulary — 7 of them
                    differ from its `nameEn` deliberately, which is why the api bridges them
                    through the pairing that already exists rather than by name.

                    ⛔ A line with no Arabic name keeps its English, and the KEY stays the stored
                    string so the list order and React's identity are unchanged. */}
                  {assessment.recommendedCoverageLines.map((line) => (
                    <li key={line} style={coverageTagStyle}>
                      {language === 'AR'
                        ? (assessment.recommendedCoverageLineNamesAr[line] ??
                          line)
                        : line}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/*
              ⚠️ THE REVIEWED-BY AND APPROVED-BY BLOCK IS GONE FROM HERE, not deleted: both
              rows and all THREE combined-duty marks are head FACTS now, which is where decision
              182 ruling 4 puts «the two most important facts».

              🔴 AND LEAVING IT AS WELL RENDERED EVERY MARK TWICE, which is how this was found:
              `getByTestId('combined-duty-assessment-reviewer')` reported a strict-mode violation
              naming two identical `<p>` elements, on a screen that looked right. Four tests
              failed by name — and all four had PASSED minutes earlier against a stale `.next`,
              which is this repository's own recorded trap and the reason the build is proven by
              `BUILD_ID` rather than by a wrapper's exit code.
            */}

            {assessment.status === 'DRAFT' && isCreator ? (
              <>
                <NeedsAssessmentForm
                  mode="edit"
                  assessmentId={assessment.id}
                  initialAnswers={assessment.questionnaireAnswers}
                  onSaved={(updated) => setAssessment(updated)}
                />
                <button
                  type="button"
                  disabled={submitting}
                  style={buttonStyle}
                  onClick={() => void handleSubmitForReview()}
                >
                  {submitting ? t('nadSubmitting') : t('nadSubmitButton')}
                </button>
                {actionError ? <ErrorState title={actionError} /> : null}
              </>
            ) : null}

            {inReview && isManager ? (
              <NeedsAssessmentReviewPanel
                assessment={assessment}
                onChanged={(updated) => setAssessment(updated)}
              />
            ) : null}

            {inReview && !isManager ? (
              /* ⚠️ `opacity: 0.7` IS GONE. This sentence is the whole answer to «why can I not
               act on this?» for a reader who is not the manager, and fading it made the one line
               that explains the screen among the least legible things on it. */
              <p style={awaitingNoteStyle}>{t('nadAwaitingManager')}</p>
            ) : null}

            {/*
            🔴 §P2 — THE BUTTON USED TO OFFER A SECOND PROGRAMME THE SERVER REFUSES.

            It always pushed to `/insurance-programs/new`, and the server allows ONE live
            programme per risk profile — so on every assessment that already produced one, the
            only control on the screen led to a refusal. The owner's walk found exactly that:
            a placement officer with no way through.

            ⟶ When a programme exists, the control OPENS IT. The label is that screen's own
              heading (`iprogdHeading`), because a link named after where it goes needs no new
              Arabic — ⛔ and decision 125 forbids composing one.

            `existingProgram` is null while the list is loading AND when the caller cannot read
            programmes (`program.read`, which the placement and sales officers both hold). In
            both cases the assemble button is what shows, which is what showed before.
          */}
            {assessment.status === 'APPROVED' && isPlacement ? (
              existingProgram ? (
                <button
                  type="button"
                  style={programButtonStyle}
                  onClick={() =>
                    router.push(`/insurance-programs/${existingProgram.id}`)
                  }
                >
                  {t('iprogdHeading')}
                </button>
              ) : (
                <button
                  type="button"
                  style={programButtonStyle}
                  onClick={() =>
                    router.push(
                      `/insurance-programs/new?needsAssessmentId=${assessment.id}`,
                    )
                  }
                >
                  {t('nadAssembleProgramButton')}
                </button>
              )
            ) : null}

            {assessment.status === 'APPROVED' && !isPlacement ? (
              <p style={awaitingNoteStyle}>{t('nadApprovedPlacementNote')}</p>
            ) : null}

            <section style={{ marginTop: '2rem' }}>
              <h2>{t('nadAnswers')}</h2>
                {/* Addressable because `main ul` is also the recommended-coverage list. */}
              <ul data-testid="assessment-answers" style={answerListStyle}>
                {questions
                  .filter((q) => isAsked(q, assessment.questionnaireAnswers))
                  .map((q) => (
                    <li key={q.id}>
                      {language === 'AR' ? q.promptAr : q.prompt}{' '}
                      <strong>
                        {answerInWords(
                          q,
                          assessment.questionnaireAnswers[q.id],
                          language,
                          t,
                        )}
                      </strong>
                    </li>
                  ))}
              </ul>
            </section>
          </RecordPage>
        </>
      ) : null}
    </main>
  );
}
