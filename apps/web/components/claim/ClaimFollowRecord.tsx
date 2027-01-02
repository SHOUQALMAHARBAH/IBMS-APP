'use client';

import { MandateReasonField } from '../mandate/MandateReasonField';
import { ClaimCompanyPackage } from './ClaimCompanyPackage';
import { ltrIsolateOrNull } from '../../lib/i18n/bidi';
import { FileChoice } from '../ui/FileChoice';
import { useState, type ReactNode } from 'react';
import {
  closeClaim,
  reopenClaim,
  downloadClaimDecisionPaper,
  downloadClaimPaper,
  listClaimAssignableUsers,
  reassignClaim,
  recordClaimAdjuster,
  recordClaimDecision,
  recordClaimPapersAsked,
  recordClaimPapersComplete,
  sendClaimToCompany,
  tellClaimCustomer,
  uploadClaimPaper,
  CLAIM_DECISION_KINDS,
  CLAIM_NOTICE_CHANNELS_OFFERED,
  type Claim,
  type ClaimAssignableUser,
  type ClaimDecision,
  type ClaimDecisionKind,
  type ClaimFile,
  type ClaimNextStep,
  type ClaimNoticeChannel,
} from '../../lib/claim/claim-api';
import { saveBlob } from '../../lib/download-blob';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { nullableLegalDisplayName } from '../../lib/i18n/names';
import { translatePlural } from '../../lib/i18n/plurals';
import type { TranslationKey } from '../../lib/i18n/translations';
import { permissionNameAr } from '../../lib/admin/permission-names';
import {
  Badge,
  Button,
  Field,
  Form,
  KeyValue,
  Note,
  Select,
  SidePanel,
  TextArea,
  TextInput,
  TimelineLog,
  Ltr,
} from '../ui';
import { DateField } from '../ui/DateField';
import { DiscardControl, DiscardedNotice } from '../ui/DiscardControl';
import {
  cfCardStyle,
  cfCheckLabelStyle,
  cfCheckStyle,
  cfFormStyle,
  cfGridStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfNextStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfStruckStyle,
  cfTightStackStyle,
} from './claim-follow.styles';

/*
 * MODULE 10 — THE CLAIM'S RECORD, IN THE LIGHT FORM («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223).
 *
 * «المطالبات مش شغل الوسيط. الوسيط إله بس يعرف إنه لهذا العميل مطالبة ويتبع إيش صار فيها».
 * So this record has no assessment, no approval and no settlement to perform. It says where the
 * claim stands at the company and what the office does next, and it records four things as they
 * happen: the claim went to the company, the company asked for papers, the company decided, the
 * customer was told.
 *
 * ⛔ A SETTLEMENT RECORDED BEFORE THE CHANGE IS NEVER HIDDEN. It is shown on the history tab,
 * read-only, under a heading that says when it was recorded.
 *
 * ⚠️ EVERY ACT A READER MAY NOT PERFORM IS STILL NAMED, with the reason under it — the missing
 * permission by its Arabic name, or the step that has to come first. A button that is simply
 * absent tells an employee nothing about why the claim is not moving.
 */

export interface ClaimFollowAbilities {
  canSend: boolean;
  canPapers: boolean;
  canDecide: boolean;
  canTell: boolean;
  canReassign: boolean;
  canAdjuster: boolean;
  canClose: boolean;
  canDiscard: boolean;
  /** `claim.followup.manage` — closes a follow-up alert the nightly sweep raised. */
  /** `claim.required-papers.manage` — the «write the list» link is offered only to its holder. */
  canEditRequiredPapers: boolean;
  /** `claim.medical-document.read` — opens a decision paper marked medical. */
  canOpenMedical: boolean;
}

export type ClaimFollowTab = 'follow' | 'papers' | 'history';

type PanelKind =
  | 'send'
  | 'asked'
  | 'complete'
  | 'decision'
  | 'correct'
  | 'tell'
  | 'close'
  /** Decision 229 answer 5 — closing when the customer could not be reached. */
  | 'closeUnreached'
  /** Decision 231 — a closed claim opened again with a written reason. */
  | 'reopen'
  | 'reassign'
  | 'adjuster'
  | 'upload';

const NEXT_STEP_KEY: Record<ClaimNextStep, TranslationKey> = {
  SEND_TO_COMPANY: 'm10NextSend',
  AWAIT_COMPANY: 'm10NextAwait',
  COMPLETE_PAPERS: 'm10NextCompletePapers',
  RECORD_DECISION_AS_ARRIVED: 'm10NextRecordDecision',
  RECORD_NEW_DECISION: 'm10NextRecordNewDecision',
  TELL_CUSTOMER: 'm10NextTell',
  CLOSE: 'm10NextClose',
};

export const CLAIM_DECISION_KEY: Record<ClaimDecisionKind, TranslationKey> = {
  APPROVED: 'm10DecisionApproved',
  PARTIALLY_APPROVED: 'm10DecisionPartlyApproved',
  REFUSED: 'm10DecisionRefused',
};

const CHANNEL_KEY: Record<ClaimNoticeChannel, TranslationKey> = {
  PHONE: 'm10ChPhone',
  IN_PERSON: 'm10ChInPerson',
  EMAIL: 'm10ChEmail',
  TEXT_MESSAGE: 'm10ChText',
  WHATSAPP: 'm10ChWhatsapp',
  LETTER: 'm10ChLetter',
};

const PANEL_HEADING: Record<PanelKind, TranslationKey> = {
  send: 'm10ActSend',
  asked: 'm10ActPapersAsked',
  complete: 'm10ActPapersComplete',
  decision: 'm10ActDecision',
  correct: 'm10ActCorrectDecision',
  tell: 'm10ActTell',
  close: 'm10ActClose',
  closeUnreached: 'm10ActCloseUnreached',
  reopen: 'm10ActReopen',
  reassign: 'm10ActReassign',
  adjuster: 'm10ActAdjuster',
  upload: 'm10ActUpload',
};

/** The permission each act needs, for the sentence under a button the reader cannot use. */
const PANEL_CODE: Record<PanelKind, string> = {
  send: 'claim.register',
  asked: 'claim.document',
  complete: 'claim.document',
  decision: 'claim.decision.record',
  correct: 'claim.decision.record',
  tell: 'claim.customer.inform',
  close: 'claim.close',
  closeUnreached: 'claim.close',
  reopen: 'claim.close',
  reassign: 'claim.reassign',
  adjuster: 'claim.adjuster.record',
  upload: 'claim.document',
};

const EMPTY: Record<string, string> = {};

export function ClaimFollowRecord({
  file,
  abilities,
  tab,
  onChanged,
}: {
  file: ClaimFile;
  abilities: ClaimFollowAbilities;
  tab: ClaimFollowTab;
  /** Reload the record: every act here answers with the claim, and the page shows the FILE. */
  onChanged: () => Promise<void>;
}) {
  const { language, t } = useLanguage();
  const claim = file.claim;
  const follow = claim.follow;

  const [panel, setPanel] = useState<PanelKind | null>(null);
  const [values, setValues] = useState<Record<string, string>>(EMPTY);
  const [upload, setUpload] = useState<File | null>(null);
  const [medical, setMedical] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [users, setUsers] = useState<ClaimAssignableUser[] | null>(null);

  const closed = claim.status === 'CLOSED';
  const decision = follow?.decisionInForce ?? null;
  const decisions = follow?.decisions ?? [];
  const notices = follow?.notices ?? [];
  const reopenings = follow?.reopenings ?? [];
  const required = file.papers?.required ?? [];
  const uploaded = file.papers?.uploaded ?? [];
  const today = new Date().toISOString().split('T')[0];

  const set = (key: string) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));
  const value = (key: string): string => values[key] ?? '';

  function open(kind: PanelKind, initial: Record<string, string> = EMPTY) {
    setValues(initial);
    setUpload(null);
    setMedical(false);
    setPanelError(null);
    setPanel(kind);
    if (kind === 'reassign' && users === null) {
      void listClaimAssignableUsers()
        .then(setUsers)
        .catch((err) =>
          setPanelError(actionErrorText(err, t, 'm10HoLoadError')),
        );
    }
  }

  async function submit() {
    if (panel === null) return;
    setBusy(true);
    setPanelError(null);
    try {
      const id = claim.id;
      if (panel === 'send') {
        await sendClaimToCompany(id, {
          sentOn: value('sentOn'),
          insurerClaimReference: value('reference').trim() || undefined,
          mandateReason: value('mandateReason').trim() || undefined,
        });
      } else if (panel === 'asked') {
        await recordClaimPapersAsked(id, {
          askedOn: value('askedOn'),
          note: value('note').trim(),
        });
      } else if (panel === 'complete') {
        await recordClaimPapersComplete(id, {
          completeOn: value('completeOn'),
          note: value('note').trim() || undefined,
        });
      } else if (panel === 'decision' || panel === 'correct') {
        const kind = value('decision') as ClaimDecisionKind;
        await recordClaimDecision(
          id,
          {
            decision: kind,
            decidedOn: value('decidedOn'),
            approvedAmount:
              kind === 'REFUSED'
                ? undefined
                : value('approvedAmount').trim() || undefined,
            moneyThroughOffice:
              kind === 'REFUSED' ? undefined : value('moneyRoute') === 'office',
            companyReason: value('companyReason').trim() || undefined,
            mandateReason: value('mandateReason').trim() || undefined,
            ...(panel === 'correct' && decision
              ? {
                  correctsDecisionId: decision.id,
                  correctionReason: value('correctionReason').trim(),
                }
              : {}),
            paperIsMedical: medical,
          },
          upload,
        );
      } else if (panel === 'tell') {
        await tellClaimCustomer(id, {
          toldAt: new Date(value('toldAt')).toISOString(),
          channel: value('channel') as ClaimNoticeChannel,
          whatWasTold: value('whatWasTold').trim(),
        });
      } else if (panel === 'close') {
        await closeClaim(id, { reason: value('reason').trim() || undefined });
      } else if (panel === 'closeUnreached') {
        await closeClaim(id, {
          reason: value('reason').trim(),
          customerNotReached: true,
        });
      } else if (panel === 'reopen') {
        await reopenClaim(id, { reason: value('reason').trim() });
      } else if (panel === 'reassign') {
        await reassignClaim(id, {
          toUserId: value('toUserId'),
          reason: value('reason').trim(),
        });
      } else if (panel === 'adjuster') {
        await recordClaimAdjuster(id, {
          name: value('name').trim(),
          firm: value('firm').trim() || undefined,
          licenceNumber: value('licenceNumber').trim() || undefined,
          licenceExpiresOn: value('licenceExpiresOn') || undefined,
        });
      } else if (panel === 'upload' && upload) {
        const requiredId = value('requiredPaperId');
        const requiredRow = required.find((r) => r.id === requiredId);
        await uploadClaimPaper(
          id,
          {
            title: requiredRow ? requiredRow.title : value('title').trim(),
            requiredPaperId: requiredRow ? requiredRow.id : undefined,
            isMedical: requiredRow ? requiredRow.isMedical : medical,
          },
          upload,
        );
      }
      /* ⚠️ The routes answer with the CLAIM and this page shows the FILE — so the file is read
         again rather than a mutation's answer being put where the file goes (module 19's own
         finding, on the insurer's link panel). */
      await onChanged();
      setPanel(null);
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm10ActionError'));
    } finally {
      setBusy(false);
    }
  }

  async function download(fetchBlob: () => Promise<Blob>, name: string) {
    setPageError(null);
    try {
      saveBlob(await fetchBlob(), name);
    } catch (err) {
      setPageError(actionErrorText(err, t, 'm10ActionError'));
    }
  }

  /** A button, or the same button disabled with the reason under it. Never an absent control. */
  function act(
    kind: PanelKind,
    allowed: boolean,
    options: {
      primary?: boolean;
      blockedBy?: TranslationKey | null;
      initial?: Record<string, string>;
      label?: TranslationKey;
    } = {},
  ): ReactNode {
    // A claim withdrawn as raised in error takes no act: the notice above says so, and a button
    // beside it — even a disabled one — would offer a way forward that does not exist.
    if (claim.discard) return null;
    // A closed claim takes no act — except the one that opens it again (decision 231).
    const reason =
      closed && kind !== 'reopen'
        ? t('m10WhyClosed')
        : options.blockedBy
          ? t(options.blockedBy)
          : allowed
            ? null
            : t('m10WhyNoCode', {
                الصلاحية: permissionNameAr(PANEL_CODE[kind]),
              });
    return (
      <div style={cfTightStackStyle} data-claim-act={kind}>
        <div>
          <Button
            variant={options.primary ? 'primary' : 'secondary'}
            disabled={reason !== null}
            onClick={() => open(kind, options.initial)}
            data-testid={`claim-act-${kind}`}
          >
            {t(options.label ?? PANEL_HEADING[kind])}
          </Button>
        </div>
        {reason !== null ? (
          <p style={cfQuietStyle} data-claim-act-reason={kind}>
            {reason}
          </p>
        ) : null}
      </div>
    );
  }

  /**
   * DECISION 229 ANSWER 11 — how to reach the customer, for the employee who must tell him.
   * The api sends the two values only to a holder of `claim.customer.inform`; for anybody else
   * `customerContact` is null and NOTHING is drawn — not a label with a dash under it, which
   * would say the customer has no phone.
   */
  const contactLines = (testId: string): ReactNode =>
    file.customerContact ? (
      <div style={cfTightStackStyle} data-testid={testId}>
        <p style={cfLineStyle}>
          {t('m10ContactPhone')}
          {': '}
          {file.customerContact.phone ? (
            <Ltr data-claim-contact="phone">{file.customerContact.phone}</Ltr>
          ) : (
            t('m10ContactNone')
          )}
        </p>
        <p style={cfLineStyle}>
          {t('m10ContactEmail')}
          {': '}
          {file.customerContact.email ? (
            <Ltr data-claim-contact="email">{file.customerContact.email}</Ltr>
          ) : (
            t('m10ContactNone')
          )}
        </p>
        <p style={cfQuietStyle}>{t('m10ContactSource')}</p>
      </div>
    ) : null;

  const decisionLine = (d: ClaimDecision): ReactNode => (
    <>
      <p style={cfLineStyle}>
        <strong>{t(CLAIM_DECISION_KEY[d.decision])}</strong>
        {' · '}
        {formatDate(d.decidedOn, language)}
      </p>
      {d.approvedAmount !== null ? (
        <p style={cfLineStyle}>
          {t('m10DecisionAmount', {
            المبلغ: formatMoney(d.approvedAmount, language),
          })}
        </p>
      ) : null}
      {d.moneyThroughOffice == null ? null : (
        <p style={cfLineStyle} data-claim-money-route={d.moneyThroughOffice ? 'office' : 'customer'}>
          {t(d.moneyThroughOffice ? 'm7MoneyThroughOffice' : 'm7MoneyToCustomer')}
        </p>
      )}
      {d.companyReason ? (
        <p style={cfLineStyle}>
          {t('m10DecisionReasonLine', { السبب: d.companyReason })}
        </p>
      ) : null}
      {d.correctionReason ? (
        <p style={cfLineStyle}>
          {t('m10DecisionCorrectionLine', { السبب: d.correctionReason })}
        </p>
      ) : null}
      <p style={cfQuietStyle}>
        {t('m10RecordedBy', {
          الاسم: d.recordedByName ?? t('commonNameNotResolved'),
          الوقت: formatDateTime(d.recordedAt, language),
        })}
      </p>
    </>
  );

  // ─── The next step ─────────────────────────────────────────────────────────────────────────
  const nextStep = claim.discard ? null : (follow?.nextStep ?? null);
  const correctionInitial: Record<string, string> =
    decision === null
      ? {}
      : {
          decision: decision.decision,
          decidedOn: decision.decidedOn.split('T')[0],
          approvedAmount: decision.approvedAmount ?? '',
          moneyRoute:
            decision.moneyThroughOffice == null
              ? ''
              : decision.moneyThroughOffice
                ? 'office'
                : 'customer',
          /*
           * ⛔ THE COMPANY'S REASON IS NOT CARRIED OVER. A correction is a NEW decision,
           * and its reason is the reason for THAT one: a refusal corrected to an approval
           * read «موافقة · 1,800» with «الخسارة خارج نطاق التغطية» under it — the
           * refusal's reason, on an approval. The box opens empty; the first decision
           * keeps its own reason in its own row.
           */
          companyReason: '',
        };
  const nextAct: ReactNode =
    nextStep === 'SEND_TO_COMPANY'
      ? act('send', abilities.canSend, {
          primary: true,
          initial: { sentOn: today },
        })
      : nextStep === 'AWAIT_COMPANY' ||
          nextStep === 'RECORD_DECISION_AS_ARRIVED'
        ? act('decision', abilities.canDecide, {
            primary: true,
            initial: { decision: 'APPROVED', decidedOn: today },
          })
        : nextStep === 'COMPLETE_PAPERS'
          ? act('complete', abilities.canPapers, {
              primary: true,
              initial: { completeOn: today },
            })
          : nextStep === 'RECORD_NEW_DECISION'
            ? act('correct', abilities.canDecide, {
                primary: true,
                initial: correctionInitial,
              })
            : nextStep === 'TELL_CUSTOMER'
              ? act('tell', abilities.canTell, {
                  primary: true,
                  initial: { channel: 'PHONE' },
                })
              : nextStep === 'CLOSE'
                ? act('close', abilities.canClose, { primary: true })
                : null;

  const insurerName = follow
    ? nullableLegalDisplayName(
        {
          legalName: follow.insurerLegalName,
          legalNameAr: follow.insurerLegalNameAr,
        },
        language,
      )
    : t('commonNameNotResolved');

  const period = file.decisionPeriod;
  const periodSource =
    follow?.responsePeriodSource === 'AGREEMENT'
      ? t('m10SourceAgreement')
      : follow?.responsePeriodSource === 'OFFICE'
        ? t('m10SourceOffice')
        : t('m10SourceOld');

  // ─── Tab: following ────────────────────────────────────────────────────────────────────────
  const followTab = (
    <div style={cfStackStyle} data-testid="claim-tab-follow">
      <DiscardedNotice discard={claim.discard} />
      <section
        style={cfNextStyle}
        data-testid="claim-next-step"
        data-claim-next={nextStep ?? 'NONE'}
        data-claim-status={claim.status}
      >
        <h3 style={cfHeadingStyle}>{t('m10NextHeading')}</h3>
        {claim.discard ? null : (
          <p style={cfLineStyle}>
            {nextStep ? t(NEXT_STEP_KEY[nextStep]) : t('m10NextNone')}
          </p>
        )}
        {nextAct}
        {follow?.closedReason ? (
          <p style={cfQuietStyle}>
            {t('m10ClosedReason', { السبب: follow.closedReason })}
          </p>
        ) : null}
        {/*
          DECISION 231 — a closed claim is not the end of it: the customer objects, the company
          answers again a month later. Whoever may close may open it again, with a written
          reason; the closure and its reason stay in the history.
        */}
        {closed && !claim.discard ? (
          <div style={cfTightStackStyle} data-testid="claim-reopen">
            <p style={cfQuietStyle}>{t('m10ReopenWhen')}</p>
            {act('reopen', abilities.canClose)}
          </div>
        ) : null}
      </section>

      <div style={cfGridStyle}>
        <section style={cfCardStyle} data-testid="claim-company">
          <h3 style={cfHeadingStyle}>
            {t('m10SecCompany')}
            {' · '}
            <bdi>{insurerName}</bdi>
          </h3>
          <p style={cfLineStyle}>
            {follow?.sentToCompanyOn
              ? t('m10SentLine', {
                  التاريخ: formatDate(follow.sentToCompanyOn, language),
                })
              : t('m10NotSentLine')}
          </p>
          {claim.insurerClaimReference ? (
            <p style={cfLineStyle} data-testid="claim-company-reference">
              {t('m10CompanyRef')}
              {': '}
              <Ltr>{claim.insurerClaimReference}</Ltr>
            </p>
          ) : null}
          {follow ? (
            <p style={cfQuietStyle} data-testid="claim-response-period">
              {t('m10PeriodLine', {
                الأيام: follow.responsePeriodDays,
                المصدر: periodSource,
              })}
            </p>
          ) : null}
          {follow?.daysWaiting != null ? (
            <p style={cfLineStyle}>
              {t('m10WaitingLine', {
                الأيام: translatePlural(
                  language,
                  'secCfgUnitDays',
                  follow.daysWaiting,
                ),
              })}
            </p>
          ) : null}
          {follow?.late ? (
            <Note tone="warning" role="status" data-testid="claim-late">
              {t('m10LateLine', {
                التاريخ: follow.lateSince
                  ? formatDate(follow.lateSince, language)
                  : '',
              })}
            </Note>
          ) : null}
          {file.stale?.isStale ? (
            <Note tone="warning" role="status" data-testid="claim-stale">
              {t('m10StaleLine', { الأيام: file.stale.limitDays ?? 0 })}
            </Note>
          ) : null}
          {(follow?.papersEvents ?? []).map((event, index) => (
            <p
              key={index}
              style={cfQuietStyle}
              data-claim-papers-event={event.kind}
            >
              {event.kind === 'COMPLETE'
                ? t('m10PapersCompleteLine', {
                    التاريخ: formatDate(event.onDate, language),
                  })
                : t('m10PapersAskedLine', {
                    التاريخ: formatDate(event.onDate, language),
                    الملاحظة: event.note ?? '',
                  })}
            </p>
          ))}

          <div style={cfTightStackStyle} data-testid="claim-fourteen">
            {period?.applies === false ? (
              <p style={cfQuietStyle}>{t('m10FourteenNotThisLine')}</p>
            ) : period?.days == null ? (
              <p style={cfQuietStyle}>{t('m10FourteenNoFigure')}</p>
            ) : (
              <>
                <strong>
                  {t('m10FourteenHeading', { الأيام: period.days })}
                </strong>
                <p
                  style={cfLineStyle}
                  data-claim-fourteen-state={
                    decision
                      ? 'decided'
                      : period.lastDay === null
                        ? 'not-started'
                        : period.passed
                          ? 'passed'
                          : 'running'
                  }
                >
                  {decision
                    ? t('m10FourteenDecided')
                    : period.lastDay === null
                      ? t('m10FourteenNotStarted')
                      : period.passed
                        ? t('m10FourteenPassed', {
                            التاريخ: formatDate(period.lastDay, language),
                          })
                        : t('m10FourteenRunning', {
                            التاريخ: formatDate(period.lastDay, language),
                            المنقضي: period.daysElapsed ?? 0,
                            الأيام: period.days,
                          })}
                </p>
                {period.sourceReference ? (
                  <p style={cfQuietStyle}>
                    {t('m10SourceLine', { المصدر: period.sourceReference })}
                  </p>
                ) : null}
              </>
            )}
          </div>

          {claim.status === 'SENT_TO_COMPANY' ||
          claim.status === 'COMPANY_ASKED_FOR_PAPERS' ? (
            <div style={cfRowStyle}>
              {act('asked', abilities.canPapers, {
                initial: { askedOn: today },
              })}
              {nextStep === 'COMPLETE_PAPERS'
                ? null
                : act('complete', abilities.canPapers, {
                    initial: { completeOn: today },
                  })}
            </div>
          ) : null}
        </section>

        <section style={cfCardStyle} data-testid="claim-decision">
          <h3 style={cfHeadingStyle}>{t('m10SecDecision')}</h3>
          {decision === null ? (
            <p style={cfQuietStyle}>{t('m10DecisionNone')}</p>
          ) : null}
          {decisions.map((d) => (
            <div
              key={d.id}
              style={d.inForce ? cfTightStackStyle : cfStruckStyle}
              data-claim-decision={d.inForce ? 'in-force' : 'corrected'}
            >
              <div>
                <Badge tone={d.inForce ? 'success' : 'neutral'}>
                  {t(d.inForce ? 'm10DecisionInForce' : 'm10DecisionEarlier')}
                </Badge>
              </div>
              {decisionLine(d)}
              {d.hasPaper && d.paperIsMedical && !abilities.canOpenMedical ? (
                <p style={cfQuietStyle} data-claim-decision-paper-locked={d.id}>
                  {t('m10PaperMedicalLocked', {
                    الصلاحية: permissionNameAr('claim.medical-document.read'),
                  })}
                </p>
              ) : d.hasPaper ? (
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void download(
                        () => downloadClaimDecisionPaper(claim.id, d.id),
                        d.paperFileName ?? t('m10SecDecision'),
                      )
                    }
                    data-testid={`claim-decision-paper-${d.id}`}
                  >
                    {t('m10DecisionOpenPaper')}
                  </Button>
                </div>
              ) : (
                <p style={cfQuietStyle}>{t('m10DecisionNoPaper')}</p>
              )}
            </div>
          ))}
          {decision !== null
            ? nextStep === 'RECORD_NEW_DECISION'
              ? null
              : act('correct', abilities.canDecide, {
                  initial: correctionInitial,
                })
            : nextStep === 'AWAIT_COMPANY' ||
                nextStep === 'RECORD_DECISION_AS_ARRIVED'
              ? null
              : act('decision', abilities.canDecide, {
                  blockedBy:
                    claim.status === 'REPORTED'
                      ? 'm10WhyDecisionNeedsSend'
                      : null,
                  initial: { decision: 'APPROVED', decidedOn: today },
                })}
        </section>

        <section style={cfCardStyle} data-testid="claim-customer">
          <h3 style={cfHeadingStyle}>{t('m10SecCustomer')}</h3>
          {contactLines('claim-customer-contact')}
          {decision !== null &&
          !(follow?.customerToldOfDecisionInForce ?? false) ? (
            <Note tone="warning" role="status" data-testid="claim-not-told">
              {t('m10ToldNone')}
            </Note>
          ) : null}
          {notices.map((n) => (
            <div key={n.id} style={cfTightStackStyle} data-claim-notice={n.id}>
              <p style={cfLineStyle}>
                {t('m10ToldLine', {
                  الاسم: n.toldByName ?? t('commonNameNotResolved'),
                  الوقت: formatDateTime(n.toldAt, language),
                  الوسيلة: t(CHANNEL_KEY[n.channel]),
                })}
              </p>
              <p style={cfLineStyle}>
                {t('m10ToldWhat', { النص: n.whatWasTold })}
              </p>
              {decision !== null && n.decisionId !== decision.id ? (
                <p style={cfQuietStyle}>{t('m10ToldOfEarlier')}</p>
              ) : null}
            </div>
          ))}
          {nextStep === 'TELL_CUSTOMER'
            ? null
            : act('tell', abilities.canTell, {
                blockedBy: decision === null ? 'm10WhyTellNeedsDecision' : null,
                initial: { channel: 'PHONE' },
              })}
          {/*
            DECISION 229 ANSWER 5 — telling the customer is the normal way to close, so this act
            is the SECOND one here and says when it is for. It exists only while the company has
            decided and the customer has not been told; it asks for a written reason, and the
            claim then reads «أُغلقت بلا تبليغ العميل» wherever it is named.
          */}
          {claim.status === 'COMPANY_DECIDED' && !claim.discard ? (
            <div style={cfTightStackStyle} data-testid="claim-close-unreached">
              <p style={cfQuietStyle}>{t('m10CloseUnreachedWhen')}</p>
              {act('closeUnreached', abilities.canClose)}
            </div>
          ) : null}
          {follow?.closedWithoutTellingCustomer ? (
            <Note
              tone="warning"
              role="status"
              data-testid="claim-closed-untold"
            >
              {t('m10ClosedUntoldLine')}
            </Note>
          ) : null}
        </section>

        <section style={cfCardStyle} data-testid="claim-responsible">
          <h3 style={cfHeadingStyle}>{t('m10SecResponsible')}</h3>
          {follow?.responsible ? (
            <p style={cfLineStyle}>
              <bdi>{follow.responsible.name ?? t('commonNameNotResolved')}</bdi>
            </p>
          ) : (
            <p style={cfQuietStyle} data-testid="claim-no-responsible">
              {t('m10ResponsibleNone')}
            </p>
          )}
          {act('reassign', abilities.canReassign)}
        </section>
      </div>

      {nextStep === 'CLOSE' || closed
        ? null
        : act('close', abilities.canClose, {
            blockedBy:
              claim.status === 'COMPANY_DECIDED'
                ? 'm10WhyCloseNeedsTold'
                : null,
          })}
      {!closed ? (
        <DiscardControl
          collection="claims"
          id={claim.id}
          canDiscard={abilities.canDiscard}
          discardable={!claim.discard && claim.status === 'REPORTED'}
          onDiscarded={onChanged}
        />
      ) : null}
    </div>
  );

  // ─── Tab: papers ───────────────────────────────────────────────────────────────────────────
  const papersTab = (
    <div style={cfStackStyle} data-testid="claim-tab-papers">
      <div style={cfGridStyle}>
        <section style={cfCardStyle} data-testid="claim-required-papers">
          <h3 style={cfHeadingStyle}>{t('m10PapersRequiredHeading')}</h3>
          {required.length === 0 ? (
            <>
              <p style={cfQuietStyle}>{t('m10PapersNoList')}</p>
              {abilities.canEditRequiredPapers ? (
                <p style={cfLineStyle}>
                  <a href="/settings/claims">{t('m10PapersWriteList')}</a>
                </p>
              ) : null}
            </>
          ) : (
            <>
              <p style={cfLineStyle} data-testid="claim-papers-missing">
                {(file.papers?.missing ?? 0) === 0
                  ? t('m10PapersAllIn')
                  : t('m10PapersMissingCount', {
                      العدد: file.papers?.missing ?? 0,
                    })}
              </p>
              <ul style={cfListStyle}>
                {required.map((r) => (
                  <li
                    key={r.id}
                    style={cfListRowStyle}
                    data-claim-required={r.id}
                    data-claim-required-state={
                      r.received ? 'received' : 'missing'
                    }
                  >
                    <span>
                      <bdi>{r.title}</bdi>
                      {r.isMedical ? ` · ${t('m10PaperMedical')}` : ''}
                    </span>
                    <Badge tone={r.received ? 'success' : 'warning'}>
                      {t(r.received ? 'm10PaperReceived' : 'm10PaperMissing')}
                    </Badge>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section style={cfCardStyle} data-testid="claim-uploaded-papers">
          <h3 style={cfHeadingStyle}>{t('m10PapersUploadedHeading')}</h3>
          {uploaded.length === 0 ? (
            <p style={cfQuietStyle}>{t('m10PapersNone')}</p>
          ) : (
            <ul style={cfListStyle}>
              {uploaded.map((p) => (
                <li key={p.id} style={cfListRowStyle} data-claim-paper={p.id}>
                  <span style={cfTightStackStyle}>
                    <span>
                      <bdi>{p.title}</bdi>
                      {p.isMedical ? ` · ${t('m10PaperMedical')}` : ''}
                    </span>
                    <span style={cfQuietStyle}>
                      {formatDate(p.uploadedAt, language)}
                    </span>
                    {!p.hasFile ? (
                      <span style={cfQuietStyle}>{t('m10PaperNoFile')}</span>
                    ) : !p.canOpen ? (
                      <span style={cfQuietStyle} data-claim-paper-locked={p.id}>
                        {t('m10PaperMedicalLocked', {
                          الصلاحية: permissionNameAr(
                            'claim.medical-document.read',
                          ),
                        })}
                      </span>
                    ) : null}
                  </span>
                  {p.hasFile && p.canOpen ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void download(
                          () => downloadClaimPaper(claim.id, p.id),
                          p.fileName,
                        )
                      }
                      data-testid={`claim-paper-open-${p.id}`}
                    >
                      {t('m10PaperOpen')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {act('upload', abilities.canPapers)}
          {abilities.canSend && !claim.discard ? (
            <ClaimCompanyPackage
              claimId={claim.id}
              papers={uploaded.filter((p) => p.hasFile && p.canOpen)}
            />
          ) : null}
        </section>

        <section style={cfCardStyle} data-testid="claim-adjuster">
          <h3 style={cfHeadingStyle}>{t('m10SecAdjuster')}</h3>
          <p style={cfQuietStyle}>{t('m10AdjNote')}</p>
          {file.adjuster ? (
            <>
              <p style={cfLineStyle}>
                <bdi>{file.adjuster.name}</bdi>
                {file.adjuster.firm ? (
                  <>
                    {' · '}
                    <bdi>{file.adjuster.firm}</bdi>
                  </>
                ) : null}
              </p>
              {file.adjuster.licenceNumber || file.adjuster.licenceExpiresOn ? (
                <p style={cfQuietStyle}>
                  {t('m10AdjLicenceLine', {
                    الرقم:
                      ltrIsolateOrNull(file.adjuster.licenceNumber) ??
                      t('m10ValueNotRecorded'),
                    التاريخ: file.adjuster.licenceExpiresOn
                      ? formatDate(file.adjuster.licenceExpiresOn, language)
                      : t('m10ValueNotRecorded'),
                  })}
                </p>
              ) : null}
              {file.adjuster.licenceExpired &&
              file.adjuster.licenceExpiresOn ? (
                <Note
                  tone="warning"
                  role="status"
                  data-testid="claim-adjuster-expired"
                >
                  {t('m10AdjExpired', {
                    التاريخ: formatDate(
                      file.adjuster.licenceExpiresOn,
                      language,
                    ),
                  })}
                </Note>
              ) : null}
            </>
          ) : (
            <p style={cfQuietStyle}>{t('m10AdjNone')}</p>
          )}
          {act('adjuster', abilities.canAdjuster, {
            label: file.adjuster ? 'm10ActAdjusterEdit' : 'm10ActAdjuster',
            initial: file.adjuster
              ? {
                  name: file.adjuster.name,
                  firm: file.adjuster.firm ?? '',
                  licenceNumber: file.adjuster.licenceNumber ?? '',
                  licenceExpiresOn:
                    file.adjuster.licenceExpiresOn?.split('T')[0] ?? '',
                }
              : EMPTY,
          })}
        </section>

        {file.motorReference ? (
          <section style={cfCardStyle} data-testid="claim-motor-reference">
            <h3 style={cfHeadingStyle}>{t('m10SecMotor')}</h3>
            <p style={cfQuietStyle}>{t('m10MotorNote')}</p>
            <ul style={cfListStyle}>
              {file.motorReference.map((row) => (
                <li
                  key={row.code}
                  style={cfTightStackStyle}
                  data-claim-motor={row.code}
                >
                  <span style={cfListRowStyle}>
                    <span>{row.name ?? t('m10ValueNotRecorded')}</span>
                    <strong>
                      {row.value === null
                        ? t('m10ValueNotRecorded')
                        : row.kind === 'MONEY_JOD'
                          ? formatMoney(row.value, language)
                          : t(
                              row.kind === 'WORKING_DAYS'
                                ? 'm10UnitWorkingDays'
                                : 'm10UnitCalendarDays',
                              { العدد: Number(row.value) },
                            )}
                    </strong>
                  </span>
                  {row.sourceReference ? (
                    <span style={cfQuietStyle}>
                      {t('m10SourceLine', { المصدر: row.sourceReference })}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );

  // ─── Tab: history ──────────────────────────────────────────────────────────────────────────
  const changes = follow?.responsibleChanges ?? [];
  const historyTab = (
    <div style={cfStackStyle} data-testid="claim-tab-history">
      <div style={cfGridStyle}>
        <section style={cfCardStyle} data-testid="claim-status-history">
          <h3 style={cfHeadingStyle}>{t('m10SecHistory')}</h3>
          {follow?.statusBeforeModule10 ? (
            <p style={cfQuietStyle}>
              {t('m10StateBefore', {
                الحالة: t(ENUM_LABEL.ClaimStatus[follow.statusBeforeModule10]),
              })}
            </p>
          ) : null}
          <TimelineLog
            entries={(claim.statusHistory ?? []).map((h) => ({
              when: formatDateTime(h.changedAt, language),
              what: t(ENUM_LABEL.ClaimStatus[h.toStatus]),
              who: h.changedByName ?? t('commonNameNotResolved'),
            }))}
          />
        </section>

        {reopenings.length > 0 ? (
          <section style={cfCardStyle} data-testid="claim-reopenings">
            <h3 style={cfHeadingStyle}>{t('m10SecReopenings')}</h3>
            <ul style={cfListStyle}>
              {reopenings.map((r, index) => (
                <li key={index} style={cfTightStackStyle} data-claim-reopening>
                  <span style={cfLineStyle}>
                    {t('m10ReopenedLine', {
                      بواسطة: r.reopenedByName ?? t('commonNameNotResolved'),
                      الوقت: formatDateTime(r.reopenedAt, language),
                      السبب: r.reason,
                    })}
                  </span>
                  <span style={cfQuietStyle}>
                    {r.closedWithoutTellingCustomer
                      ? t('m10ReopenedWasClosedUntold', {
                          السبب: r.closedReason ?? '',
                        })
                      : r.closedReason
                        ? t('m10ReopenedWasClosedWith', {
                            السبب: r.closedReason,
                          })
                        : t('m10ReopenedWasClosedPlain')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {changes.length > 0 ? (
          <section style={cfCardStyle} data-testid="claim-responsible-changes">
            <h3 style={cfHeadingStyle}>{t('m10SecResponsible')}</h3>
            <ul style={cfListStyle}>
              {changes.map((c, index) => (
                <li key={index} style={cfLineStyle}>
                  {t('m10ResponsibleChange', {
                    من: c.fromName ?? t('m10ResponsibleNobody'),
                    إلى: c.toName ?? t('commonNameNotResolved'),
                    السبب: c.reason,
                    بواسطة: c.changedByName ?? t('commonNameNotResolved'),
                    الوقت: formatDateTime(c.changedAt, language),
                  })}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {claim.settlement && claim.settlement.approvedAmount !== null ? (
          <section style={cfCardStyle} data-testid="claim-old-settlement">
            <h3 style={cfHeadingStyle}>{t('m10SecOldSettlement')}</h3>
            <p style={cfQuietStyle}>{t('m10OldSettlementNote')}</p>
            <KeyValue
              rows={[
                {
                  term: t('claimApprovedAmountLabel'),
                  value: formatMoney(claim.settlement.approvedAmount, language),
                },
                {
                  term: t('claimDeductibleShort'),
                  value:
                    claim.settlement.deductible !== null
                      ? formatMoney(claim.settlement.deductible, language)
                      : t('m10ValueNotRecorded'),
                },
                {
                  term: t('claimNetSettlementShort'),
                  value:
                    claim.settlement.netSettlement !== null
                      ? formatMoney(claim.settlement.netSettlement, language)
                      : t('m10ValueNotRecorded'),
                },
              ]}
            />
          </section>
        ) : null}
      </div>
    </div>
  );

  // ─── The one panel ─────────────────────────────────────────────────────────────────────────
  const kind = value('decision') as ClaimDecisionKind;
  const needsCloseReason = claim.status !== 'CUSTOMER_TOLD';
  const requiredChoice = value('requiredPaperId');

  const text = (
    key: string,
    labelKey: TranslationKey,
    options: { required?: boolean; hint?: string; maxLength?: number } = {},
  ) => (
    <Field
      label={t(labelKey)}
      name={key}
      hint={options.hint}
      required={options.required}
    >
      {(props) => (
        <TextInput
          {...props}
          name={key}
          dir="auto"
          required={options.required}
          maxLength={options.maxLength ?? 200}
          value={value(key)}
          onChange={(e) => set(key)(e.target.value)}
          data-testid={`claim-field-${key}`}
        />
      )}
    </Field>
  );
  const area = (
    key: string,
    labelKey: TranslationKey,
    options: { required?: boolean; hint?: string; minLength?: number } = {},
  ) => (
    <Field
      label={t(labelKey)}
      name={key}
      hint={options.hint}
      required={options.required}
    >
      {(props) => (
        <TextArea
          {...props}
          name={key}
          dir="auto"
          rows={3}
          required={options.required}
          minLength={options.minLength}
          maxLength={2000}
          value={value(key)}
          onChange={(e) => set(key)(e.target.value)}
          data-testid={`claim-field-${key}`}
        />
      )}
    </Field>
  );
  const day = (key: string, labelKey: TranslationKey, required = true) => (
    <DateField
      label={t(labelKey)}
      name={key}
      value={value(key)}
      onChange={set(key)}
      notFuture={key !== 'licenceExpiresOn'}
      required={required}
      testId={`claim-field-${key}`}
    />
  );
  const fileBox = (labelKey: TranslationKey, required: boolean) => (
    <Field label={t(labelKey)} name="file" required={required}>
      {(props) => (
        <FileChoice
          control={props}
          name="file"
          required={required}
          accept="application/pdf,image/png,image/jpeg"
          file={upload}
          onChoose={setUpload}
          testId="claim-field-file"
        />
      )}
    </Field>
  );

  const labels: Record<string, string> = {
    sentOn: t('m10SentOn'),
    reference: t('m10CompanyRef'),
    askedOn: t('m10AskedOn'),
    note: panel === 'asked' ? t('m10AskedWhat') : t('m10Note'),
    completeOn: t('m10CompleteOn'),
    decision: t('m10DecisionKind'),
    decidedOn: t('m10DecidedOn'),
    approvedAmount: t('m10ApprovedAmount'),
    moneyRoute: t('m7MoneyRoute'),
    companyReason: t('m10CompanyReason'),
    correctionReason: t('m10CorrectionReason'),
    toldAt: t('m10ToldAt'),
    channel: t('m10ToldChannel'),
    whatWasTold: t('m10WhatWasTold'),
    reason:
      panel === 'reassign'
        ? t('m10ReassignReason')
        : panel === 'closeUnreached'
          ? t('m10CloseUnreachedReason')
          : t('m10CloseReason'),
    toUserId: t('m10ReassignTo'),
    name: t('m10AdjName'),
    firm: t('m10AdjFirm'),
    licenceNumber: t('m10AdjLicence'),
    licenceExpiresOn: t('m10AdjExpiry'),
    title: t('m10PaperTitle'),
    requiredPaperId: t('m10PaperFor'),
    file: panel === 'upload' ? t('m10PaperFile') : t('m10DecisionPaper'),
    mandateReason: t('m4ReasonLabel'),
  };

  // Module 4 items 3 and 4 — sending asks when the mandate was withdrawn; an approval asks when no
  // signed collection mandate lets the money pass through the office (decision 225/3). A refusal
  // brings no money, and money the company pays to the customer needs no mandate.
  const mandateOperation =
    panel === 'send'
      ? 'SEND_CLAIM'
      : (panel === 'decision' || panel === 'correct') &&
          value('decision') !== 'REFUSED' &&
          value('moneyRoute') === 'office'
        ? 'CLAIM_APPROVED'
        : null;

  const panelBody: ReactNode =
    panel === 'send' ? (
      <>
        {day('sentOn', 'm10SentOn')}
        {text('reference', 'm10CompanyRef', { maxLength: 120 })}
      </>
    ) : panel === 'asked' ? (
      <>
        {day('askedOn', 'm10AskedOn')}
        {area('note', 'm10AskedWhat', { required: true })}
      </>
    ) : panel === 'complete' ? (
      <>
        {day('completeOn', 'm10CompleteOn')}
        {area('note', 'm10Note')}
      </>
    ) : panel === 'decision' || panel === 'correct' ? (
      <>
        {panel === 'correct' ? (
          <p style={cfQuietStyle}>{t('m10CorrectionNote')}</p>
        ) : null}
        <Field label={t('m10DecisionKind')} name="decision" required>
          {(props) => (
            <Select
              {...props}
              name="decision"
              required
              value={value('decision')}
              onChange={(e) => set('decision')(e.target.value)}
              data-testid="claim-field-decision"
            >
              {CLAIM_DECISION_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(CLAIM_DECISION_KEY[k])}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {day('decidedOn', 'm10DecidedOn')}
        {kind === 'REFUSED' ? null : (
          <Field label={t('m10ApprovedAmount')} name="approvedAmount" required>
            {(props) => (
              <TextInput
                {...props}
                name="approvedAmount"
                dir="ltr"
                inputMode="decimal"
                pattern="[0-9]+([.][0-9]{1,3})?"
                required
                value={value('approvedAmount')}
                onChange={(e) => set('approvedAmount')(e.target.value)}
                data-testid="claim-field-approvedAmount"
              />
            )}
          </Field>
        )}
        {kind === 'REFUSED' ? null : (
          <Field label={t('m7MoneyRoute')} name="moneyRoute" required>
            {(props) => (
              <Select
                {...props}
                name="moneyRoute"
                required
                value={value('moneyRoute')}
                onChange={(e) => set('moneyRoute')(e.target.value)}
                data-testid="claim-field-moneyRoute"
              >
                <option value="customer">{t('m7MoneyToCustomer')}</option>
                <option value="office">{t('m7MoneyThroughOffice')}</option>
              </Select>
            )}
          </Field>
        )}
        {area('companyReason', 'm10CompanyReason', {
          required: kind !== 'APPROVED',
          hint: t('m10CompanyReasonHint'),
        })}
        {fileBox('m10DecisionPaper', false)}
        {/* A decision paper may carry medical detail: marked here, it is opened only with the
            medical code — exactly as a paper of the claim is (module 13 part 0 item 4). */}
        {upload ? (
          <>
            <label style={cfCheckLabelStyle}>
              <input
                type="checkbox"
                style={cfCheckStyle}
                checked={medical}
                onChange={(e) => setMedical(e.target.checked)}
                data-testid="claim-field-decisionPaperIsMedical"
              />
              {t('m10PaperMedical')}
            </label>
            <p style={cfQuietStyle}>{t('m10PaperMedicalHint')}</p>
          </>
        ) : null}
        {panel === 'correct'
          ? area('correctionReason', 'm10CorrectionReason', { required: true })
          : null}
      </>
    ) : panel === 'tell' ? (
      <>
        {contactLines('claim-tell-contact')}
        <Field label={t('m10ToldAt')} name="toldAt" required>
          {(props) => (
            <TextInput
              {...props}
              name="toldAt"
              type="datetime-local"
              required
              value={value('toldAt')}
              onChange={(e) => set('toldAt')(e.target.value)}
              data-testid="claim-field-toldAt"
            />
          )}
        </Field>
        <Field label={t('m10ToldChannel')} name="channel" required>
          {(props) => (
            <Select
              {...props}
              name="channel"
              required
              value={value('channel')}
              onChange={(e) => set('channel')(e.target.value)}
              data-testid="claim-field-channel"
            >
              {CLAIM_NOTICE_CHANNELS_OFFERED.map((c) => (
                <option key={c} value={c}>
                  {t(CHANNEL_KEY[c])}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {area('whatWasTold', 'm10WhatWasTold', { required: true })}
      </>
    ) : panel === 'close' ? (
      needsCloseReason ? (
        area('reason', 'm10CloseReason', {
          required: true,
          minLength: 10,
          hint: t('m10CloseReasonHint'),
        })
      ) : (
        <p style={cfLineStyle}>{t('m10NextClose')}</p>
      )
    ) : panel === 'closeUnreached' ? (
      <>
        <Note tone="warning">{t('m10CloseUnreachedNote')}</Note>
        {area('reason', 'm10CloseUnreachedReason', {
          required: true,
          minLength: 10,
          hint: t('m10CloseUnreachedHint'),
        })}
      </>
    ) : panel === 'reopen' ? (
      <>
        <Note tone="info">{t('m10ReopenNote')}</Note>
        {area('reason', 'm10ReopenReason', {
          required: true,
          minLength: 10,
          hint: t('m10ReopenReasonHint'),
        })}
      </>
    ) : panel === 'reassign' ? (
      <>
        <Field label={t('m10ReassignTo')} name="toUserId" required>
          {(props) => (
            <Select
              {...props}
              name="toUserId"
              required
              value={value('toUserId')}
              onChange={(e) => set('toUserId')(e.target.value)}
              data-testid="claim-field-toUserId"
            >
              <option value="">
                {users === null ? t('commonLoading') : t('m10ChooseOne')}
              </option>
              {(users ?? [])
                .filter((u) => u.id !== follow?.responsible?.userId)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {t('m10ReassignOpenCount', {
                      الاسم: u.fullName,
                      العدد: u.openClaims,
                    })}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        {area('reason', 'm10ReassignReason', { required: true })}
      </>
    ) : panel === 'adjuster' ? (
      <>
        {text('name', 'm10AdjName', { required: true })}
        {text('firm', 'm10AdjFirm')}
        {text('licenceNumber', 'm10AdjLicence', { maxLength: 80 })}
        {day('licenceExpiresOn', 'm10AdjExpiry', false)}
      </>
    ) : panel === 'upload' ? (
      <>
        {required.length > 0 ? (
          <Field label={t('m10PaperFor')} name="requiredPaperId">
            {(props) => (
              <Select
                {...props}
                name="requiredPaperId"
                value={requiredChoice}
                onChange={(e) => set('requiredPaperId')(e.target.value)}
                data-testid="claim-field-requiredPaperId"
              >
                <option value="">{t('m10PaperOther')}</option>
                {required.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
        {requiredChoice === '' ? (
          <>
            {text('title', 'm10PaperTitle', { required: true })}
            <label style={cfCheckLabelStyle}>
              <input
                type="checkbox"
                style={cfCheckStyle}
                checked={medical}
                onChange={(e) => setMedical(e.target.checked)}
                data-testid="claim-field-isMedical"
              />
              {t('m10PaperMedical')}
            </label>
            <p style={cfQuietStyle}>{t('m10PaperMedicalHint')}</p>
          </>
        ) : null}
        {fileBox('m10PaperFile', true)}
      </>
    ) : null;

  return (
    <>
      {pageError ? <p role="alert">{pageError}</p> : null}
      {tab === 'follow' ? followTab : tab === 'papers' ? papersTab : historyTab}

      <SidePanel
        open={panel !== null}
        heading={
          panel === null
            ? ''
            : t(
                panel === 'adjuster' && file.adjuster
                  ? 'm10ActAdjusterEdit'
                  : PANEL_HEADING[panel],
              )
        }
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="claim-act-panel"
      >
        {panel !== null ? (
          <Form
            labels={labels}
            style={cfFormStyle}
            onValidSubmit={() => void submit()}
            data-claim-form={panel}
          >
            {/* ⚠️ INSIDE the panel: an error drawn at page level sits behind the panel's scrim. */}
            {panelError ? (
              <p role="alert" data-testid="claim-act-error">
                {panelError}
              </p>
            ) : null}
            {panelBody}
            {mandateOperation ? (
              <MandateReasonField
                operation={mandateOperation}
                subjectId={claim.id}
                value={value('mandateReason')}
                onChange={set('mandateReason')}
              />
            ) : null}
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="claim-act-save"
              >
                {t(PANEL_HEADING[panel])}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
    </>
  );
}

/** Re-exported for the list and the customer's pane, which word the same two things. */
export function claimInsurerName(
  claim: Claim,
  language: Parameters<typeof nullableLegalDisplayName>[1],
): string | null {
  const follow = claim.follow;
  if (!follow) return null;
  return nullableLegalDisplayName(
    {
      legalName: follow.insurerLegalName,
      legalNameAr: follow.insurerLegalNameAr,
    },
    language,
  );
}
