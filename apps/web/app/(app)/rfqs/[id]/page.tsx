'use client';

import { ltrIsolate } from '../../../../lib/i18n/bidi';
import {
  ActForm,
  Button,
  ErrorState,
  Field,
  Note,
  SidePanel,
  Table,
  Td,
  TextArea,
  Th,
  Tr,
} from '../../../../components/ui';
import { PickList } from '../../../../components/ui/PickList';
import {
  listDeclineReasons,
  type ReferenceRow,
} from '../../../../lib/provider/office-registration-api';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  addRfqInsurers,
  getRfq,
  listRfqCommunications,
  listSelectableInsurers,
  logRfqCommunication,
  markRfqInsurerSent,
  transitionRfqInsurer,
  type DeclineDetail,
  RFQ_INSURER_TARGET_STATUSES,
  type CommunicationDirection,
  type Rfq,
  type RfqCommunication,
  type RfqInsurerStatus,
  type SelectableInsurer,
} from '../../../../lib/rfq/rfq-api';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import { QuotationsSection } from '../../../../components/quotation/QuotationsSection';
import { ComparisonSection } from '../../../../components/comparison/ComparisonSection';
import { buttonStyle } from '../../../../components/auth/auth-form.styles';
import {
  cardMetaStyle,
  pageStackStyle,
} from '../../../../components/lead/lead.styles';
import {
  commBodyStyle,
  insurerPickerStyle,
  rfqActionsStyle,
  rfqBadgeStyle,
  rfqFieldStyle,
  paneIntroStyle,
  rfqSectionsStyle,
  rfqTableBoxStyle,
  rfqDeclineFieldStyle,
  rfqDeclineReadbackStyle,
} from '../../../../components/rfq/rfq.styles';
import { SendReadinessPanel } from '../../../../components/module6/SendReadinessPanel';
import { OfficeGatePanel } from '../../../../components/gate/OfficeGatePanel';
import {
  useJourneySteps,
  NextStepButton,
} from '../../../../components/record/RecordFileFrame';
import {
  getRfqFile,
  type JourneyStep,
  type JourneyStage,
  type RecordFile,
} from '../../../../lib/record-file/record-file-api';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { PrivacyNoticeDisplay } from '../../../../components/pdpl/PrivacyNoticeDisplay';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDate, formatDateTime } from '../../../../lib/i18n/format';
import type {
  Language,
  TranslationKey,
} from '../../../../lib/i18n/translations';
import { hasPermission } from '../../../../lib/auth/permissions';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { RecordPage } from '../../../../components/templates';
import { Article15DRecord } from '../../../../components/rfq/Article15DRecord';
import {
  insurerDisplayName,
  lineDisplayName,
} from '../../../../lib/i18n/names';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { IssuedFromBranch } from '../../../../components/compliance/IssuedFromBranch';
import { RenewalStudyStamp } from '../../../../components/compliance/RenewalStudyStamp';
import { Select } from '../../../../components/ui/Select';

// The medium of a broker<->insurer exchange. The API accepts the full
// InteractionChannel enum; this is the practical subset for placement work.
// WRITTEN_NOTICE added 2026-11-14: art. 15/d's exemption 5 rests on the customer's request
// having arrived by an approved means (OWNER DECISION 133 section 3), the evidence is an
// INBOUND CommunicationLog on this RFQ, and a paper notice could not be recorded here at all.
const COMM_CHANNELS = [
  'EMAIL',
  'CALL',
  'PORTAL',
  'MEETING',
  'WRITTEN_NOTICE',
  'OTHER',
] as const;
const COMM_DIRECTIONS: CommunicationDirection[] = ['INBOUND', 'OUTBOUND'];

const RFQ_INSURER_STATUS_LABEL_KEY: Record<RfqInsurerStatus, TranslationKey> = {
  // OWNER DECISION 167/11 — «جاهز للإرسال», her own word. The union is CLOSED and the map is
  // `Record<...>`, so a missing member is a compile error rather than a blank cell (decision 148).
  READY_TO_SEND: 'rfqInsurerStatusReadyToSend',
  SENT: 'rfqInsurerStatusSent',
  VIEWED: 'rfqInsurerStatusViewed',
  QUOTED: 'rfqInsurerStatusQuoted',
  DECLINED: 'rfqInsurerStatusDeclined',
  NO_RESPONSE: 'rfqInsurerStatusNoResponse',
};

const COMM_DIRECTION_BADGE_LABEL_KEY: Record<
  CommunicationDirection,
  TranslationKey
> = {
  INBOUND: 'rfqCommDirectionInboundBadge',
  OUTBOUND: 'rfqCommDirectionOutboundBadge',
};

const COMM_CHANNEL_LABEL_KEY: Record<
  (typeof COMM_CHANNELS)[number],
  TranslationKey
> = {
  EMAIL: 'rfqCommChannelEmail',
  CALL: 'rfqCommChannelCall',
  PORTAL: 'rfqCommChannelPortal',
  MEETING: 'rfqCommChannelMeeting',
  // Art. 22/s's FIRST approved means, added by OWNER DECISION 133 section 3 ruling 2. The
  // COMPILER demanded this the moment the channel was added to COMM_CHANNELS, which is the
  // right kind of break: a Record over a closed set cannot silently miss a member.
  WRITTEN_NOTICE: 'rfqCommChannelWrittenNotice',
  OTHER: 'rfqCommChannelOther',
};

/* 🔴 OWNER DECISION 144 §٥ SITE ٢ — «القرار: كلمة لكل عمود», a word per column.
 *
 * This helper served the three date columns below with ONE «—», which is what §٥ names:
 * a reader could not tell «we have not sent it yet» from «they have not replied yet»
 * from «no alert has gone out», because all three printed the same mark.
 *
 * ⛔ The empty word is a REQUIRED argument rather than a default. A default would have
 *   put the shared dash back behind a parameter, and the next column added would have
 *   inherited it silently — which is the defect, not a smaller version of it. */
function fmt(
  value: string | null,
  language: Language,
  whenEmpty: string,
): string {
  return value ? formatDate(value, language) : whenEmpty;
}

/**
 * THE FOUR PANES — owner decision 195 ruling 2's «a page longer than a screen and a half becomes
 * tabs», on a screen that was 786 lines in one column.
 *
 * ## 🔴 AND THREE OF THE FOUR ARE THE API'S OWN COUNTED TABS, WHICH IS MEASURED
 *
 * `customer-file.config.ts`'s RFQ block declares `insurers`, `quotations` and `activity`, and all
 * three carry `href: (id) => `/rfqs/${id}`` — THE PAGE ITSELF. A tab whose destination is the page
 * it is on can only mean «show that section here», which is exactly what these three are: the
 * shortlist table, `QuotationsSection`, and the correspondence log.
 *
 * ⟶ So the strip is `RecordPage`'s now and it is LIVE, where `CountedTabs` recoloured a button and
 * changed nothing (measured 2026-12-12: `activeTab` was written and never read). ⛔ And that is
 * NOT claimed for the other three record screens — on the customer file every tab points at
 * another route, which is a different piece; `docs/message-70-report.md` carries the split.
 *
 * ⚠️ THE COUNTS COME FROM THE API, so the shortlist's «3» and the replies' «0» are still two
 * different numbers on the strip — which is message 64 §1.2's whole point and what that tab
 * config's own header argues: a company asked is not a company that has answered.
 *
 * ⛔ `comparison` HAS NO API TAB and takes `count: null`. It is this screen's own pane rather than
 * a list of records the api gates, and a `0` beside it would be a figure nobody computed.
 */
type PaneKey = 'insurers' | 'quotations' | 'comparison' | 'activity';

/**
 * ⚠️ A STABLE EMPTY ARRAY, because `useJourneySteps` is a hook and cannot be called conditionally
 * while the file is still loading.
 */
const NO_JOURNEY: readonly JourneyStep[] = [];

export default function RfqDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  /*
   * ── owner message 66 §6: this request's own record file (decision 182 ruling 8) ────────────
   *
   * §6: *«The RFQ file shows the three insurers' replies»* — which arrives as TWO counted tabs,
   * the shortlist and the quotations, because a shortlisted company is not a company that has
   * answered (message 64 §1.2). ⛔ The file read FAILING does not take the screen down: the frame
   * is an addition, and the insurer table below is this screen's actual job.
   */
  const [file, setFile] = useState<RecordFile | null>(null);
  /*
   * ⚠️ THE OPEN PANE DEFAULTS TO THE SHORTLIST rather than to `null`. `CountedTabs` opened with
   * nothing selected, which was harmless while nothing read the value; a pane strip with no pane
   * open would render a head and an empty screen.
   */
  const [pane, setPane] = useState<PaneKey>('insurers');
  const [rowError, setRowError] = useState<string | null>(null);
  const [busyRow, setBusyRow] = useState<string | null>(null);

  /*
   * 🔴 MESSAGE 74 ROW 7h — CHOOSING «DECLINED» OPENS A PANEL RATHER THAN RECORDING AT ONCE.
   *
   * Every other target status is a bare fact — the company looked, the company quoted, the
   * company never answered. A DECLINE has a second half the product had no column for until this
   * row, and asking for it after the transition would mean a submission that is DECLINED with no
   * reason for as long as the reader takes to answer.
   *
   * ⚠️ AND THE PANEL CAN BE CONFIRMED EMPTY. A company that declines and says nothing is an
   * ordinary outcome; the register's own `NO_REASON_GIVEN` is for when that silence is what was
   * REPORTED, not a box to fill when nobody asked.
   */
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [declineReasonCode, setDeclineReasonCode] = useState('');
  const [declineNote, setDeclineNote] = useState('');
  const [declineReasons, setDeclineReasons] = useState<ReferenceRow[] | null>(
    null,
  );

  useEffect(() => {
    void (async () => {
      try {
        setDeclineReasons(await listDeclineReasons());
      } catch {
        // The panel still works and still records the note: the reason is optional.
        setDeclineReasons([]);
      }
    })();
  }, []);

  const [adding, setAdding] = useState(false);
  const [insurers, setInsurers] = useState<SelectableInsurer[] | null>(null);
  const [toAdd, setToAdd] = useState<Set<string>>(new Set());
  const [addError, setAddError] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);

  const [comms, setComms] = useState<RfqCommunication[] | null>(null);
  const [commsError, setCommsError] = useState<string | null>(null);
  const [direction, setDirection] =
    useState<CommunicationDirection>('OUTBOUND');
  const [channel, setChannel] = useState<string>('EMAIL');
  const [commInsurerId, setCommInsurerId] = useState<string>('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [commError, setCommError] = useState<string | null>(null);
  const [commBusy, setCommBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRfq(await getRfq(params.id));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
          ? t('rfqDetailNotFound')
          : actionErrorText(err, t, 'rfqDetailLoadError'),
      );
    }
  }, [params.id, t]);

  const loadComms = useCallback(async () => {
    try {
      setComms(await listRfqCommunications(params.id));
      setCommsError(null);
    } catch (err) {
      setCommsError(actionErrorText(err, t, 'rfqDetailCommsLoadError'));
    }
  }, [params.id, t]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const next = await getRfqFile(params.id);
        if (cancelled) return;
        setFile(next);
        /*
         * ⛔ NOTHING SELECTS A PANE HERE ANY MORE. This line read
         * `setActiveTab((current) => current ?? next.tabs[0]?.kind ?? null)` — choosing the first
         * tab the api sent rather than a hard-coded one, which is the right rule where a tab can
         * be ABSENT for a reader who lacks its code.
         *
         * ⚠️ It is not that rule here: the four panes always render (see `paneTabs`), and
         * `insurers` is reachable by every reader of this screen because `rfq.read` is the
         * screen's own gate. So the pane opens at the shortlist and the file read no longer
         * decides what is on screen — which also means a FAILED file read leaves all four panes
         * standing, which `record-file-more.spec.ts` asserts by name.
         */
      } catch {
        /* ⛔ Swallowed — see the state's own note. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  /*
   * «الفرص › فرصة … › طلب العروض» — owner message 66 §6.
   *
   * ⚠️ THE OPPORTUNITY CRUMB TAKES ITS href FROM THE JOURNEY, not from `hasPermission` here: the
   * journey's `opportunity` step already carries null for a reader without `opportunity.read`, so
   * the crumb and the bar cannot disagree about the same permission. ⛔ And the RFQ's own crumb
   * never carries one — it is the page the reader is on.
   */
  usePublishRecordTrail(
    rfq
      ? [
          {
            /*
             * ⚠️ `navOpportunitiesMarket`, NOT `oppListHeading`. Measured: `oppListHeading` is
             * «طلب عروض الأسعار / السوق» — the RFQ heading, not the opportunities one — so the
             * first version of this crumb named the screen the reader was ALREADY on as its
             * parent. The nav's own label for the opportunities destination is the honest word
             * for «where this request came from».
             */
            label: t('navOpportunitiesMarket'),
            href:
              file?.journey.find((step) => step.stage === 'opportunity')
                ?.href ?? undefined,
          },
          { label: t('rfqListHeading') },
        ]
      : [],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
      await loadComms();
    })();
  }, [user, load, loadComms, t]);

  async function changeStatus(
    submissionId: string,
    toStatus: RfqInsurerStatus,
    decline?: DeclineDetail,
  ) {
    setRowError(null);
    setBusyRow(submissionId);
    try {
      await transitionRfqInsurer(submissionId, toStatus, decline);
      await load();
    } catch (err) {
      setRowError(actionErrorText(err, t, 'rfqUpdateStatusError'));
    } finally {
      setBusyRow(null);
    }
  }

  const [held, setHeld] = useState<{
    submissionId: string;
    sentence: string;
  } | null>(null);
  const [readinessSignal, setReadinessSignal] = useState(0);
  /** Companies whose package was handed over with the health answers in it. */
  const [healthHanded, setHealthHanded] = useState<Record<string, boolean>>({});

  /**
   * OWNER DECISION 167/11 — «وضع علامة أُرسل», for ONE company.
   *
   * ⛔ A separate action from `changeStatus`, which records what an INSURER did. This records what
   * the OFFICE did and stamps the send time, and the api keeps them apart for the same reason: a
   * row reaching SENT with no send time is the state the follow-up sweep would pick up with no
   * clock to run.
   */
  async function markSent(submissionId: string): Promise<void> {
    setBusyRow(submissionId);
    setRowError(null);
    setHeld(null);
    try {
      await markRfqInsurerSent(
        submissionId,
        healthHanded[submissionId] === true,
      );
      await load();
      setReadinessSignal((n) => n + 1);
    } catch (err) {
      const sentence = actionErrorText(err, t, 'rfqUpdateStatusError');
      /*
       * 🔴 DECISION 218/3 — THIS COMPANY IS HELD, AND ONLY THIS ONE. The sentence goes on the
       * company's own card, beside its consent box, rather than above a table of several
       * companies where it would read as if the whole request were stopped.
       */
      if (err instanceof ApiError && err.code === 'RFQ_SEND_HELD_NO_CONSENT') {
        setHeld({ submissionId, sentence });
      } else {
        setRowError(sentence);
      }
    } finally {
      setBusyRow(null);
    }
  }

  async function openAdd() {
    setAdding(true);
    setAddError(null);
    if (insurers) return;
    try {
      setInsurers(await listSelectableInsurers());
    } catch (err) {
      setAddError(actionErrorText(err, t, 'rfqAddInsurersLoadError'));
    }
  }

  async function submitAdd() {
    if (!rfq || toAdd.size === 0) return;
    setAddBusy(true);
    setAddError(null);
    try {
      await addRfqInsurers(rfq.id, [...toAdd]);
      setToAdd(new Set());
      setAdding(false);
      await load();
    } catch (err) {
      setAddError(actionErrorText(err, t, 'rfqAddInsurersError'));
    } finally {
      setAddBusy(false);
    }
  }

  async function submitComm() {
    if (!rfq || body.trim().length === 0) return;
    setCommBusy(true);
    setCommError(null);
    try {
      await logRfqCommunication(rfq.id, {
        direction,
        channel,
        body: body.trim(),
        subject: subject.trim() || undefined,
        rfqInsurerId: commInsurerId || undefined,
      });
      setSubject('');
      setBody('');
      setCommInsurerId('');
      await loadComms();
    } catch (err) {
      setCommError(actionErrorText(err, t, 'rfqLogExchangeError'));
    } finally {
      setCommBusy(false);
    }
  }

  /*
   * The journey's own steps, mapped by the piece that owns the stage words.
   *
   * ⚠️ ABOVE THE EARLY RETURN — a hook called after one is called in a different order on the
   * render that takes it, and `react-hooks/rules-of-hooks` named it by line.
   */
  const journeySteps = useJourneySteps(file?.journey ?? NO_JOURNEY);

  if (isLoading || !user) return null;

  /*
   * ROW 12 — ONE BOOLEAN WAS CARRYING THREE PERMISSIONS. Split 2026-11-06 (module 0-c batch 6b).
   *
   * `isPlacement` is CORRECT for this page's own controls — the per-insurer status column and its
   * buttons really do drive `rfq.insurer.update` — and was wrong only where it was passed DOWN:
   * `QuotationsSection` writes through `quotation.capture` and `quotation.negotiate`, and
   * `ComparisonSection` through `comparison.build`. None of those three routes accepts
   * `rfq.insurer.update`.
   *
   * Measured 2026-11-06: all four codes are granted to `[PLACEMENT]` alone, so no seeded role can
   * tell them apart and nothing is visibly broken today. It goes live the first time an office
   * defines a role holding one and not another — which is what office-scoped RBAC is for.
   */
  const isPlacement = hasPermission(user, 'rfq.insurer.update');
  const canCaptureQuotation = hasPermission(user, 'quotation.capture');
  const canNegotiateQuotation = hasPermission(user, 'quotation.negotiate');
  const canBuildComparison = hasPermission(user, 'comparison.build');
  const shortlistedIds = new Set(
    rfq?.insurerSubmissions.map((s) => s.insurerId) ?? [],
  );

  /*
   * THE FOUR PANES, EACH LABELLED BY A HEADING THAT ALREADY SHIPPED — ⛔ not one word of Arabic
   * was written for this strip. They are the four `<h2>`s this screen drew itself, in the order
   * it drew them.
   *
   * ## ⚠️ THE COUNT COMES FROM THE API, AND `null` IS NOT A ZERO
   *
   * `file.tabs` carries a count per kind, gated per permission, so the shortlist's «3» and the
   * replies' «0» stay two different numbers — message 64 §1.2's whole subject. A pane the api
   * sent no tab for takes `null`, which `Tabs` renders as no figure at all: `comparison` is this
   * screen's own pane rather than a list of records, and a reader without `quotation.read` gets
   * no count on the replies rather than a `0` the api never computed.
   *
   * ⛔ AND THE PANE IS NOT REMOVED WHEN ITS TAB IS ABSENT. That was the first version, and it is
   * wrong twice: a file read that FAILS sends no tabs at all — `record-file-more.spec.ts` asserts
   * by name that the screen still stands — so it would have emptied the whole strip; and the four
   * sections already render for every reader today, each doing its own gated read, so dropping
   * one would be this conversion changing what a reader may see.
   */
  const countFor = (key: PaneKey): number | null =>
    file?.tabs.find((tab) => tab.kind === key)?.count ?? null;

  const paneTabs = [
    {
      key: 'insurers',
      label: t('rfqSubmissionsHeading'),
      count: countFor('insurers'),
    },
    {
      key: 'quotations',
      label: t('quoteSectionHeading'),
      count: countFor('quotations'),
    },
    {
      key: 'comparison',
      label: t('comparisonHeading'),
      count: countFor('comparison'),
    },
    {
      key: 'activity',
      label: t('rfqCorrespondenceHeading'),
      count: countFor('activity'),
    },
  ];

  return (
    <main style={pageStackStyle}>
      <button
        type="button"
        onClick={() =>
          router.push(
            rfq ? `/opportunities/${rfq.opportunityId}` : '/opportunities',
          )
        }
        style={{ cursor: 'pointer' }}
      >
        {t('rfqDetailBackButton')}
      </button>

      {loadError ? <ErrorState title={loadError} /> : null}

      {rfq ? (
        <>
          {/*
           * `RecordPage` — owner decision 195 ruling 1, over the record-file frame decision 182
           * ruling 8 asked for.
           *
           * ⚠️ AND THE FRAME'S COMMENT HERE WAS RIGHT ABOUT THE INTENT AND WRONG ABOUT THE FACT.
           * It read «the tabs select among sections this screen already mounts» — and measured
           * 2026-12-12, nothing read `activeTab`, so pressing one recoloured a button and
           * changed nothing. The strip is `RecordPage`'s now and selecting a tab shows that
           * section, which is what the sentence always claimed.
           */}
          <RecordPage
            /* The insurance LINE's own first letters — that is what names this request. */
            monogram={lineDisplayName(rfq, language).trim().slice(0, 2)}
            /* 🔴 §S1 — the heading read «طلب عرض أسعار — Motor Fleet» after the user had chosen
               the Arabic line, because it interpolated `rfq.insuranceLine` as STORED. The wire
               has carried `insuranceLineAr` since message 45 §2; this is the one heading that
               was not reading it. */
            name={t('rfqDetailHeading', {
              line: lineDisplayName(rfq, language),
            })}
            /* ⛔ AN RFQ HAS NO STATUS OF ITS OWN, measured: `status` lives on each `RFQInsurer`
               row, so one word over the request would have to be true of three companies at
               three different points. The shortlist table carries each one. */
            status={null}
            /*
              ⚠️ ONE FACT, OMITTED WHEN THE OWNER IS GONE rather than filled with an em dash —
              `record-file.spec.ts` asserts that absence by name, and `data-responsible-employee`
              is read at four spec sites, so the hook travels with the fact.
            */
            facts={
              file?.ownerName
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
                : []
            }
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
                      customer: `/opportunities/${rfq.opportunityId}`,
                      needs_assessment: '/needs-assessments',
                      opportunity: `/opportunities/${rfq.opportunityId}`,
                      rfq: `/rfqs/${rfq.id}`,
                      /* ⛔ The opportunity's own screen — there is no `/quotations` screen. */
                      quotations: `/opportunities/${rfq.opportunityId}`,
                      comparison: `/opportunities/${rfq.opportunityId}`,
                      recommendation: `/opportunities/${rfq.opportunityId}?pane=recommendation`,
                      decision: `/opportunities/${rfq.opportunityId}?pane=decision`,
                      /*
                       * 🔴 WALK FINDING M19's THREE — the chain's new tail.
                       *
                       * This map answers «where does the act that creates this stage happen».
                       * ⚠️ A RENEWAL CASE OPENS BY ITSELF (`/renewal-cases` says so in its own
                       * shipped sentence), so the honest destination is the screen where a reader
                       * can run the sweep — ⛔ not a create form that does not exist.
                       */
                      policy: `/policies?opportunityId=${rfq.opportunityId}`,
                      claim: `/claims`,
                      renewal: '/renewal-cases',
                    };
                    router.push(start[stage]);
                  }}
                />
              ) : null
            }
            moreActions={null}
            journey={journeySteps}
            journeyLabels={{
              pathLabel: t('commonNextStep'),
              stageStates: {
                done: t('commonStageDone'),
                current: t('commonStageCurrent'),
                todo: t('commonStageTodo'),
              },
            }}
            tabs={paneTabs}
            activeTab={pane}
            onSelectTab={(key) => setPane(key as PaneKey)}
            tabStripLabel={t('rfqDetailHeading', {
              line: lineDisplayName(rfq, language),
            })}
          >
            {pane === 'insurers' ? (
              <div data-testid="rfq-insurers" style={rfqSectionsStyle}>
                {/*
            🔴 OWNER DECISION 173 ROW 23 — «الطلب», the second of her three surfaces. Owner
            decision 124's stamp: frozen at creation, so the quote request keeps the branch it was
            sent from however the office later reorganises.

            ⚠️ IN THE SHORTLIST PANE, which is the `/policies/[id]` precedent exactly: that screen
            keeps its own `IssuedFromBranch` inside its first pane with `facts={[]}`. ⛔ It cannot
            be a head FACT — it renders a `<p>`, and a fact's value lands inside a `<span><bdi>`.
          */}
                <div>
                <IssuedFromBranch branch={rfq.issuedFromBranch} />
                <RenewalStudyStamp stamped={rfq.issuedUnderRenewalStudy} />
                {rfq.responsibleName ? (
                  <div style={cardMetaStyle} data-testid="rfq-responsible">
                    {t('rfqResponsible', { name: rfq.responsibleName })}
                  </div>
                ) : null}
                {rfq.requestNumber ? (
                  <div style={cardMetaStyle} data-testid="rfq-request-number">
                    {t('m6RequestNumber', {
                      الرقم: ltrIsolate(rfq.requestNumber),
                    })}
                  </div>
                ) : null}
                <div style={cardMetaStyle}>
                  {t(
                    rfq.followUpThresholdDays === 1
                      ? 'rfqFollowUpThresholdOne'
                      : 'rfqFollowUpThresholdOther',
                    {
                      date: formatDate(rfq.issuedAt, language),
                      count: rfq.followUpThresholdDays,
                    },
                  )}
                </div>
                </div>

                {/*
            ART. 15/d — what this request rests on, ABOVE the insurer list rather than below it.
            A reader asking "why did this go to one company?" is asking before they read the
            list, not after; and the component renders nothing at all when the request reached
            three or more, which is 84.3% of them.
          */}
                {/*
            🔴 OWNER DECISION 143 — the «إرفاق المراسلة» button's three props, and each is a
            decision rather than plumbing.

            `rfqId` because the attach addresses the REQUEST: the exemption row has no route of
            its own, and the server reads the customer off the RFQ precisely so a caller cannot
            name one.

            `canAttachEvidence` on `rfq.communication.log` — the SAME code the route carries, so
            a compliance reader who may see the mark meets no control they cannot use. It is the
            dismiss button's precedent exactly (`role.update` on the matrix).

            `onEvidenceAttached={load}` and NOT a local flag: the mark is DERIVED by the api, so
            the screen asks the server again rather than deciding the mark has gone.
          */}
                <Article15DRecord
                  exemption={rfq.article15DExemption}
                  alerts={rfq.article15DAlerts}
                  rfqId={rfq.id}
                  canAttachEvidence={hasPermission(
                    user,
                    'rfq.communication.log',
                  )}
                  onEvidenceAttached={() => void load()}
                />

                {/*
            🔴 OWNER DECISION 218 RULING 3 — CONSENT TO DISCLOSE IS PER COMPANY, AND IT LIVES HERE.
            The one consent box this pane carried named no company, so it could not say who the
            customer had agreed to. Each chosen company has its own box now, unticked, with the
            channel and the text version; a company without one is held by the api and the
            others go.
          */}
                {/*
            🔴 MODULE 19 ITEM 8 — WHICH ROUTE EACH COMPANY HAS, BEFORE SENDING. A company linked to
            a portal organization receives inside the system; one this office registered itself
            keeps the download above. What comes back through the portal — a question, an approved
            price, a decline, the two letters — is read on the same card.
          */}
                {/* Once a company received it, its answer is the work: it comes before asking consent. */}
                {(rfq.insurerSubmissions.some((submission) => submission.sentAt)
                  ? ['portal', 'consent']
                  : ['consent', 'portal']
                ).map((part) =>
                  part === 'consent' ? (
                    <SendReadinessPanel
                      key="consent"
                      rfqId={rfq.id}
                      names={Object.fromEntries(
                        rfq.insurerSubmissions.map((submission) => [
                          submission.id,
                          insurerDisplayName(submission.insurer, language),
                        ]),
                      )}
                      heldSubmissionId={held?.submissionId ?? null}
                      heldSentence={held?.sentence ?? null}
                      reloadSignal={readinessSignal}
                      onChanged={() => setHeld(null)}
                      healthHanded={healthHanded}
                      onHealthHanded={(id, yes) =>
                        setHealthHanded((was) => ({ ...was, [id]: yes }))
                      }
                    />
                  ) : (
                    <OfficeGatePanel
                      key="portal"
                      rfqId={rfq.id}
                      names={Object.fromEntries(
                        rfq.insurerSubmissions.map((submission) => [
                          submission.id,
                          insurerDisplayName(submission.insurer, language),
                        ]),
                      )}
                      reloadSignal={readinessSignal}
                      onChanged={() => void load()}
                    />
                  ),
                )}
                <PrivacyNoticeDisplay
                  touchpoint="rfq_market_placement"
                  canRead={hasPermission(user, 'privacy-notice.read')}
                />

                {/* ⛔ The `<h2>` is gone: the tab carries «الشركات المرشَّحة» now, and a panel heading
              repeating its own tab label is decision 153 ruling 1. The HINT stays — it says what
              the three response states mean, which is not the section's name. */}
                <p
                  style={{
                    color: 'var(--ink-secondary)',
                    fontSize: '0.85rem',
                    margin: '0.25rem 0 0',
                  }}
                >
                  {t('rfqSubmissionsHint')}
                </p>
                {rfq.insurerSubmissions.length === 0 ? (
                  <p style={{ color: 'var(--ink-secondary)' }}>
                    {t('rfqSubmissionsNone')}
                  </p>
                ) : (
                  <Table style={rfqTableBoxStyle}>
                    <thead>
                      <tr>
                        <Th>{t('rfqColumnInsurer')}</Th>
                        <Th>{t('commonStatus')}</Th>
                        <Th>{t('rfqColumnSent')}</Th>
                        <Th>{t('rfqColumnResponded')}</Th>
                        <Th>{t('rfqColumnFollowUpAlert')}</Th>
                        {isPlacement ? (
                          <Th>{t('rfqColumnSetStatus')}</Th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {rfq.insurerSubmissions.map((submission) => (
                        <Tr key={submission.id}>
                          <Td>
                            <bdi>
                              {insurerDisplayName(submission.insurer, language)}
                            </bdi>
                          </Td>
                          <Td>
                            <span style={rfqBadgeStyle}>
                              {t(
                                RFQ_INSURER_STATUS_LABEL_KEY[submission.status],
                              )}
                            </span>
                            {/*
                              🔴 MESSAGE 74 ROW 7h — THE REASON IS READ BACK, which is the half a
                              «the panel posts it» test cannot see. A decline reason nobody can
                              find on the screen is a column, not a record.

                              ⚠️ RESOLVED THROUGH THE SAME REGISTER THE PICKER OFFERS, so a
                              retired reason still reads: `declineReasons` holds only the ACTIVE
                              rows, and the stored CODE is shown when no row answers to it rather
                              than nothing at all — a submission whose reason has been retired
                              must not read as a decline with no reason.
                            */}
                            {submission.declineReasonCode ? (
                              <div style={rfqDeclineReadbackStyle}>
                                <bdi>
                                  {(() => {
                                    const row = declineReasons?.find(
                                      (r) =>
                                        r.code === submission.declineReasonCode,
                                    );
                                    if (!row)
                                      return submission.declineReasonCode;
                                    return language === 'AR'
                                      ? row.nameAr
                                      : row.nameEn;
                                  })()}
                                </bdi>
                              </div>
                            ) : null}
                            {submission.declineNote ? (
                              <div style={rfqDeclineReadbackStyle}>
                                <bdi>{submission.declineNote}</bdi>
                              </div>
                            ) : null}
                            {/*
                        Owner decision 41 — `RFQInsurer` is the workflow entity, and these rows are it.
                        In the STATUS cell rather than a column of its own: the last column here is
                        conditional on `isPlacement`, so a link placed there would be invisible to the
                        compliance officer and the external auditor, who are the only holders of
                        `workflow-history.read`. A new always-present column would instead change this
                        table's shape for every reader to serve two.
                      */}
                            <div style={{ marginTop: '0.3rem' }}>
                              <WorkflowHistoryLink
                                entityType="RFQInsurer"
                                entityId={submission.id}
                              />
                            </div>
                          </Td>
                          <Td>
                            {fmt(
                              submission.sentAt,
                              language,
                              t('rfqInsurerNotSentYet'),
                            )}
                          </Td>
                          <Td>
                            {fmt(
                              submission.respondedAt,
                              language,
                              t('rfqInsurerNoResponseYet'),
                            )}
                          </Td>
                          <Td>
                            {fmt(
                              submission.followUpAlertSentAt,
                              language,
                              t('rfqInsurerNoAlertSent'),
                            )}
                          </Td>
                          {isPlacement ? (
                            <Td>
                              {/*
                          🔴 OWNER DECISION 167/11 — WHAT THIS CELL OFFERS DEPENDS ON WHETHER THIS
                          COMPANY HAS BEEN WRITTEN TO.

                          A row that has not been sent cannot be VIEWED, QUOTED, DECLINED or
                          NO_RESPONSE — every one of those is a statement about a company that was
                          asked, and `WORKFLOW_TRANSITIONS.RFQInsurer` has exactly one edge out of
                          READY_TO_SEND. So offering the status picker there would be offering four
                          choices the server refuses, which the frontend directive's own rule
                          forbids: a control a reader cannot use does not exist on their screen.
                        */}
                              {submission.status === 'READY_TO_SEND' ? (
                                <button
                                  type="button"
                                  data-testid={`rfq-mark-sent-${submission.id}`}
                                  disabled={busyRow === submission.id}
                                  onClick={() => void markSent(submission.id)}
                                >
                                  {t('rfqInsurerMarkSent')}
                                </button>
                              ) : (
                                <Select
                                  aria-label={t('rfqSetStatusAria', {
                                    name: insurerDisplayName(
                                      submission.insurer,
                                      language,
                                    ),
                                  })}
                                  disabled={busyRow === submission.id}
                                  value=""
                                  onChange={(e) => {
                                    const next = e.target
                                      .value as RfqInsurerStatus;
                                    if (!next) return;
                                    // ROW 7h — a decline asks why first.
                                    if (next === 'DECLINED') {
                                      setDeclineReasonCode('');
                                      setDeclineNote('');
                                      setDecliningId(submission.id);
                                      return;
                                    }
                                    void changeStatus(submission.id, next);
                                  }}
                                >
                                  <option value="">
                                    {t('rfqInsurerStatusChoose')}
                                  </option>
                                  {RFQ_INSURER_TARGET_STATUSES.map((status) => (
                                    <option key={status} value={status}>
                                      {t(RFQ_INSURER_STATUS_LABEL_KEY[status])}
                                    </option>
                                  ))}
                                </Select>
                              )}
                            </Td>
                          ) : null}
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                )}

                {rowError ? <ErrorState title={rowError} /> : null}

                {isPlacement ? (
                  <div style={rfqActionsStyle}>
                    {adding ? (
                      <div style={{ width: '100%' }}>
                        <strong>{t('rfqAddInsurersHeading')}</strong>
                        {addError ? <ErrorState title={addError} /> : null}
                        {insurers === null ? (
                          <p>{t('commonLoading')}</p>
                        ) : (
                          <div style={insurerPickerStyle}>
                            {insurers
                              .filter((i) => !shortlistedIds.has(i.id))
                              .map((insurer) => (
                                <label
                                  key={insurer.id}
                                  style={{
                                    display: 'flex',
                                    gap: '0.5rem',
                                    alignItems: 'center',
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={toAdd.has(insurer.id)}
                                    onChange={() =>
                                      setToAdd((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(insurer.id))
                                          next.delete(insurer.id);
                                        else next.add(insurer.id);
                                        return next;
                                      })
                                    }
                                  />
                                  <span>
                                    <bdi>
                                      {insurerDisplayName(insurer, language)}
                                    </bdi>
                                  </span>
                                </label>
                              ))}
                            {insurers.filter((i) => !shortlistedIds.has(i.id))
                              .length === 0 ? (
                              <span style={{ color: 'var(--ink-secondary)' }}>
                                {t('rfqAllInsurersAlreadyOnRfq')}
                              </span>
                            ) : null}
                          </div>
                        )}
                        <div
                          style={{
                            marginTop: '0.75rem',
                            display: 'flex',
                            gap: '0.75rem',
                          }}
                        >
                          {/*
                            🔴 WALK 2 ROW 14's OTHER HALF — «يقول ذلك السبب».

                            ⛔ NOT AN `ActForm`: «at least one of these companies» is a SET, and
                            `required` on a checkbox means that box must be ticked — the group
                            semantics exist for radio buttons only. ⟶ It stays disabled and says
                            why, with `errChooseAtLeastOne`, which already ships as the sentence
                            `@ArrayMinSize` produces on the server side of this very act.
                          */}
                          <Button
                            type="button"
                            disabled={addBusy || toAdd.size === 0}
                            disabledReason={
                              toAdd.size === 0
                                ? t('errChooseAtLeastOne')
                                : undefined
                            }
                            onClick={() => void submitAdd()}
                            data-testid="rfq-add-selected"
                          >
                            {addBusy
                              ? t('rfqAddingButton')
                              : t('rfqAddSelectedButton')}
                          </Button>
                          <button
                            type="button"
                            style={{ ...buttonStyle, width: 'auto' }}
                            onClick={() => {
                              setAdding(false);
                              setToAdd(new Set());
                            }}
                          >
                            {t('commonCancel')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        style={{ ...buttonStyle, width: 'auto' }}
                        onClick={() => void openAdd()}
                      >
                        {t('rfqAddInsurersButton')}
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

            {pane === 'quotations' ? (
              <div data-testid="rfq-quotations">
                <QuotationsSection
                  rfqId={rfq.id}
                  canCaptureQuotation={canCaptureQuotation}
                  canNegotiateQuotation={canNegotiateQuotation}
                  submissions={rfq.insurerSubmissions}
                />
              </div>
            ) : null}

            {pane === 'comparison' ? (
              <div data-testid="rfq-comparison">
                <ComparisonSection
                  rfqId={rfq.id}
                  canBuildComparison={canBuildComparison}
                />
              </div>
            ) : null}

            {pane === 'activity' ? (
              <div data-testid="rfq-correspondence">
                {/*
            ⛔ THE `<h2>` IS GONE AND SO IS ITS INTRO PARAGRAPH's FADE. A panel heading that
            repeats its own tab label is decision 153 ruling 1's two copies in one viewport —
            the same call `/bcp-dr-plans` and `/retention-disposal` record. The tab carries the
            word now; `rfqCorrespondenceIntro` stays, because it says what a correspondence
            entry IS rather than naming the section, and it reads at `--ink-secondary` rather
            than at `opacity: 0.7`.
          */}
                <p style={paneIntroStyle}>{t('rfqCorrespondenceIntro')}</p>

                {commsError ? <ErrorState title={commsError} /> : null}

                {comms === null ? (
                  <p>{t('commonLoading')}</p>
                ) : comms.length === 0 ? (
                  <p style={{ color: 'var(--ink-secondary)' }}>
                    {t('rfqCorrespondenceNone')}
                  </p>
                ) : (
                  <Table style={rfqTableBoxStyle}>
                    <thead>
                      <tr>
                        <Th>{t('rfqColumnWhen')}</Th>
                        <Th>{t('rfqColumnDirection')}</Th>
                        <Th>{t('rfqColumnChannel')}</Th>
                        <Th>{t('rfqColumnInsurer')}</Th>
                        <Th>{t('rfqColumnExchange')}</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {comms.map((c) => (
                        <Tr key={c.id}>
                          <Td>{formatDateTime(c.sentAt, language)}</Td>
                          <Td>
                            <span style={rfqBadgeStyle}>
                              {t(COMM_DIRECTION_BADGE_LABEL_KEY[c.direction])}
                            </span>
                          </Td>
                          <Td>
                            {c.channel in COMM_CHANNEL_LABEL_KEY
                              ? t(
                                  COMM_CHANNEL_LABEL_KEY[
                                    c.channel as keyof typeof COMM_CHANNEL_LABEL_KEY
                                  ],
                                )
                              : c.channel}
                          </Td>
                          <Td>
                            <bdi>
                              {c.rfqInsurer
                                ? insurerDisplayName(
                                    c.rfqInsurer.insurer,
                                    language,
                                  )
                                : t('rfqPanelWide')}
                            </bdi>
                          </Td>
                          <Td>
                            {c.subject ? <strong>{c.subject}</strong> : null}
                            <p style={commBodyStyle}>{c.body}</p>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                )}

                {isPlacement ? (
                  /* 🔴 WALK 2 ROW 14 — the body's emptiness moves to `required` on the box. */
                  <ActForm
                    labels={{ body: t('rfqCommBodyLabel') }}
                    onValidSubmit={() => void submitComm()}
                    submitLabel={t('rfqLogExchangeButton')}
                    busyLabel={t('rfqLoggingButton')}
                    busy={commBusy}
                    style={{ marginTop: '1.5rem', maxWidth: '32rem' }}
                    submitTestId="rfq-log-exchange"
                  >
                    <strong>{t('rfqLogExchangeHeading')}</strong>
                    {commError ? <ErrorState title={commError} /> : null}
                    <div style={rfqFieldStyle}>
                      <label htmlFor="comm-direction">
                        {t('rfqDirectionLabel')}
                      </label>
                      <Select
                        id="comm-direction"
                        value={direction}
                        onChange={(e) =>
                          setDirection(e.target.value as CommunicationDirection)
                        }
                      >
                        {COMM_DIRECTIONS.map((d) => (
                          <option key={d} value={d}>
                            {d === 'INBOUND'
                              ? t('rfqDirectionInboundOption')
                              : t('rfqDirectionOutboundOption')}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div style={rfqFieldStyle}>
                      <label htmlFor="comm-channel">
                        {t('rfqChannelLabel')}
                      </label>
                      <Select
                        id="comm-channel"
                        value={channel}
                        onChange={(e) => setChannel(e.target.value)}
                      >
                        {COMM_CHANNELS.map((ch) => (
                          <option key={ch} value={ch}>
                            {t(COMM_CHANNEL_LABEL_KEY[ch])}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div style={rfqFieldStyle}>
                      <label htmlFor="comm-insurer">
                        {t('rfqCommInsurerLabel')}
                      </label>
                      <Select
                        id="comm-insurer"
                        value={commInsurerId}
                        onChange={(e) => setCommInsurerId(e.target.value)}
                      >
                        <option value="">
                          {t('rfqCommInsurerWholePanel')}
                        </option>
                        {rfq.insurerSubmissions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {insurerDisplayName(s.insurer, language)}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div style={rfqFieldStyle}>
                      <label htmlFor="comm-subject">
                        {t('rfqCommSubjectLabel')}
                      </label>
                      <input
                        id="comm-subject"
                        value={subject}
                        maxLength={200}
                        onChange={(e) => setSubject(e.target.value)}
                      />
                    </div>
                    <div style={rfqFieldStyle}>
                      <label htmlFor="comm-body">{t('rfqCommBodyLabel')}</label>
                      <textarea
                        id="comm-body"
                        name="body"
                        required
                        value={body}
                        rows={4}
                        maxLength={4000}
                        onChange={(e) => setBody(e.target.value)}
                      />
                    </div>
                  </ActForm>
                ) : null}
              </div>
            ) : null}
          </RecordPage>

          {/*
            🔴 MESSAGE 74 ROW 7h — THE DECLINE PANEL.

            ⛔ A PANEL RATHER THAN TWO MORE CONTROLS IN THE ROW (195/2): the submissions table is
            already a row per company with a status control in it, and two more boxes on every
            row would put a reason field beside companies that have not declined.

            ⚠️ AND IT CAN BE CONFIRMED EMPTY. A company that declines and says nothing is an
            ordinary outcome; `NO_REASON_GIVEN` is for when that silence is what was REPORTED,
            not a box to fill when nobody asked.
          */}
          <SidePanel
            open={decliningId !== null}
            heading={t('rfqDeclineHeading')}
            closeLabel={t('commonClose')}
            onClose={() => setDecliningId(null)}
            /* 🔴 WALK 2 ROW 19 — the decline's own refusal, inside the panel that raised it.
               `rowError` is where `changeStatus` puts it, and that element is on the page
               behind the scrim while this panel is open. */
            error={rowError}
            testId="rfq-decline-panel"
            footer={
              <Button
                variant="primary"
                data-testid="rfq-decline-confirm"
                disabled={busyRow === decliningId && decliningId !== null}
                onClick={() => {
                  const id = decliningId;
                  if (!id) return;
                  setDecliningId(null);
                  void changeStatus(id, 'DECLINED', {
                    declineReasonCode: declineReasonCode || undefined,
                    declineNote: declineNote.trim() || undefined,
                  });
                }}
              >
                {t('rfqDeclineConfirm')}
              </Button>
            }
          >
            <Note>{t('rfqDeclineIntro')}</Note>
            {declineReasons !== null && declineReasons.length > 0 ? (
              <div style={rfqDeclineFieldStyle}>
                <span id="rfq-decline-reason">
                  {t('rfqDeclineReasonLabel')}
                </span>
                <PickList
                  label={t('rfqDeclineReasonLabel')}
                  searchLabel={t('commonSearch')}
                  noMatchesLabel={t('commonNoMatches')}
                  options={declineReasons.map((r) => ({
                    value: r.code,
                    label: language === 'AR' ? r.nameAr : r.nameEn,
                    // ⚠️ THE SENTENCE IS SHOWN. A reason recorded against a NAMED COMPANY is the
                    // value a reader could most easily take for a judgement about that company,
                    // and each row's description is where it says it is not one.
                    detail: r.descriptionAr ?? undefined,
                  }))}
                  selected={declineReasonCode ? [declineReasonCode] : []}
                  onChange={(next) => setDeclineReasonCode(next[0] ?? '')}
                  testId="rfq-decline-reason"
                />
              </div>
            ) : null}
            {/* ⚠️ `Field` passes the id and the aria wiring to a RENDER FUNCTION, which is how
                the association is made by the primitive rather than by hand. */}
            <Field label={t('rfqDeclineNoteLabel')}>
              {(fieldProps) => (
                <TextArea
                  {...fieldProps}
                  name="declineNote"
                  rows={3}
                  maxLength={2000}
                  value={declineNote}
                  onChange={(e) => setDeclineNote(e.target.value)}
                />
              )}
            </Field>
          </SidePanel>
        </>
      ) : null}
    </main>
  );
}
