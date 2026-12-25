'use client';

import { useState } from 'react';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { ActForm } from '../ui/ActForm';
import { Button } from '../ui/Button';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import {
  attachClaimDocuments,
  closeClaim,
  decideClaimAssessment,
  recordAdjusterProgress,
  recordClaimSettlement,
  registerClaim,
  resolveClaimFollowUpAlert,
  secondApproveClaimSettlement,
  submitClaimForAssessment,
  CLAIM_ASSESSMENT_OUTCOMES,
  CLAIM_DOC_CLASSIFICATION_OPTIONS,
  CLAIM_DOC_TYPE_OPTIONS,
  type Claim,
  type ClaimAssessmentOutcome,
  type ClaimDocClassification,
  type ClaimDocType,
} from '../../lib/claim/claim-api';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { rfqBadgeStyle } from '../rfq/rfq.styles';
import {
  quoteChainCardStyle,
  quoteFieldStyle,
} from '../quotation/quotation.styles';
import {
  DiscardControl,
  DiscardedNotice,
} from '../ui/DiscardControl';
import { useAuth } from '../../lib/auth/auth-context';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import type { Language, TranslationKey } from '../../lib/i18n/translations';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { FieldError } from '../ui/Field';
import { DateInput } from '../../components/ui';

/*
 * One claim, rendered as the card the Claims desk actually works in — the
 * summary line plus every Process 24-29 sub-block (registration,
 * documentation, assessment, follow-up, settlement, closure).
 *
 * Extracted from `ClaimSection` so the SAME card can render in two places. It
 * used to exist only inside `ClaimSection`, which renders only on
 * `/opportunities/[id]` — a route behind `opportunity.read`, which a
 * CLAIMS_OFFICER does not hold. The role whose entire job is this work had no
 * screen offering it, while the API accepted them perfectly well. Same shape
 * as the Policy Checking Officer gap, and fixed the same way: move the block
 * to a screen the role can reach rather than widen the role.
 *
 * Every sub-block below is keyed by the CLAIM, never by the opportunity, which
 * is what made the extraction possible without changing any of them.
 */

/** What a claim card may offer, per the caller's own permissions. The page
 *  decides; this component only renders what it is told is allowed. */
export interface ClaimCardAbilities {
  /** `claim.discard` — its own code, not implied by the ability to notify one. */
  canDiscard: boolean;
  canRegister: boolean;
  canDocument: boolean;
  canAssess: boolean;
  canFollowUp: boolean;
  canSettle: boolean;
  canSecondApproveSettlement: boolean;
  canClose: boolean;
}

function coverageLabel(
  c: Claim,
  language: Language,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
  if (!c.coverageResolvedAtLossDate || !c.coverage) {
    return t('claimCoverageUnresolved');
  }
  const from = formatDate(c.coverage.effectiveFrom, language);
  const to = c.coverage.effectiveTo
    ? formatDate(c.coverage.effectiveTo, language)
    : t('claimCoverageOpenEnd');
  return t('claimCoverageInForce', { from, to });
}

/** Process 24 — a Claims Officer registers a NOTIFIED claim with the insurer
 * and assigns the loss adjuster in one step. */
function ClaimRegistrationForm({
  claimId,
  onDone,
}: {
  claimId: string;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [insurerRef, setInsurerRef] = useState('');
  const [claimNumber, setClaimNumber] = useState('');
  const [adjusterName, setAdjusterName] = useState('');
  const [adjusterFirm, setAdjusterFirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await registerClaim(claimId, {
        insurerClaimReference: insurerRef.trim(),
        claimNumber: claimNumber.trim() || undefined,
        adjuster: {
          name: adjusterName.trim(),
          firm: adjusterFirm.trim() || undefined,
        },
      });
      await onDone();
    } catch (err) {
      setError(
        actionErrorText(err, t, 'claimRegistrationError'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    /*
     * 🔴 WALK 2 ROW 14 — ONE OF THE FOUR SHE NAMED.
     *
     *   > «زرّ معطَّل بشكل زرّ شغّال، وبلا سبب … تُضغَط ولا يحدث شيء ولا جملة. والنمط عام»
     *
     * A raw `<button disabled={…empty field…}>` paints no inert shape, so it looked exactly
     * like a button that works. ⟶ `ActForm`: the button works, each empty box earns
     * «{الخانة} مطلوبة.», and focus goes to the first — the owner's own named pattern.
     */
    <ActForm
      labels={{
        insurerRef: t('claimInsurerRefLabel'),
        adjusterName: t('claimAdjusterLabel'),
      }}
      onValidSubmit={() => void submit()}
      submitLabel={t('claimRegisterButton')}
      busyLabel={t('claimRegisteringButton')}
      busy={busy}
      style={{ marginTop: '0.75rem', maxWidth: '30rem' }}
      submitTestId={`claim-register-${claimId}`}
    >
      <strong style={{ fontSize: '0.9rem' }}>{t('claimRegistrationHeading')}</strong>
      {error ? (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      ) : null}
      <div style={quoteFieldStyle}>
        <label htmlFor={`reg-ref-${claimId}`}>{t('claimInsurerRefLabel')}</label>
        <input
          id={`reg-ref-${claimId}`}
          name="insurerRef"
          required
          maxLength={200}
          value={insurerRef}
          onChange={(ev) => setInsurerRef(ev.target.value)}
        />
      </div>
      <div style={quoteFieldStyle}>
        <label htmlFor={`reg-num-${claimId}`}>{t('claimBrokerNumberLabel')}</label>
        <input
          id={`reg-num-${claimId}`}
          maxLength={100}
          value={claimNumber}
          onChange={(ev) => setClaimNumber(ev.target.value)}
        />
      </div>
      <div style={quoteFieldStyle}>
        <label htmlFor={`reg-adj-${claimId}`}>{t('claimAdjusterLabel')}</label>
        <input
          id={`reg-adj-${claimId}`}
          name="adjusterName"
          required
          /* ⚠️ The same two-character floor the button used, stated where the browser reads it. */
          minLength={2}
          maxLength={200}
          dir="auto"
          value={adjusterName}
          onChange={(ev) => setAdjusterName(ev.target.value)}
        />
      </div>
      <div style={quoteFieldStyle}>
        <label htmlFor={`reg-firm-${claimId}`}>{t('claimAdjusterFirmLabel')}</label>
        <input
          id={`reg-firm-${claimId}`}
          maxLength={200}
          dir="auto"
          value={adjusterFirm}
          onChange={(ev) => setAdjusterFirm(ev.target.value)}
        />
      </div>
    </ActForm>
  );
}

/** Process 25 — the mandatory-document checklist + a single-file attach form. */
function ClaimDocumentation({
  claim,
  canDocument,
  onDone,
}: {
  claim: Claim;
  canDocument: boolean;
  onDone: () => Promise<void>;
}) {
  const { t, tPlural, language } = useLanguage();
  const [docType, setDocType] = useState<ClaimDocType>('claim_form');
  const [classification, setClassification] =
    useState<ClaimDocClassification>('CONFIDENTIAL');
  const [fileName, setFileName] = useState('');
  const [storageRef, setStorageRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await attachClaimDocuments(claim.id, [
        {
          docType,
          classification,
          fileName: fileName.trim(),
          storageRef: storageRef.trim(),
        },
      ]);
      setFileName('');
      setStorageRef('');
      await onDone();
    } catch (err) {
      setError(
        actionErrorText(err, t, 'claimDocError'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: '0.75rem' }}>
      <strong style={{ fontSize: '0.9rem' }}>
        {t('claimDocumentationHeading')}{' '}
        {claim.documentationComplete
          ? `· ${t('claimDocumentationComplete')}`
          : /* 🔴 THE FINAL WALK §ب-٦ — THE HEADER PRINTED THE STORED CODES.
               «التوثيق · ناقص claim_form, medical_report, invoice», directly above a list
               whose every row already read the shipping Arabic name. Decision 153 §٢ row ١٣
               fixed the list and this line was missed, so the card said the same thing twice
               and the first time in English.

               `ENUM_LABEL.ClaimDocType` is the SAME map the list below uses, proven total over
               the api's own `CLAIM_DOC_TYPES` by `declared-vocabulary.test.ts` — so a ninth
               document type fails by name rather than rendering a blank here.

               The separator is «، », the Arabic comma this dictionary already uses to join a
               list (`permissionRefusalAnyOf`) — ⛔ not a new word, and not the Latin «, »
               that would reintroduce half the defect. */
            `· ${t('claimDocumentationMissing', {
              docs: claim.missingMandatoryDocuments
                .map((d) => t(ENUM_LABEL.ClaimDocType[d]))
                .join(language === 'AR' ? '، ' : ', '),
            })}`}
      </strong>
      <ul style={{ margin: '0.35rem 0', paddingInlineStart: '1.1rem', fontSize: '0.85rem' }}>
        {/* OWNER DECISION 153 §٢ row ١٣ — «(إلزامي)», and the document's name from the
            shipping vocabulary rather than its stored code (`claim_form`). The ✓ / ☐ / ·
            marks are symbols, not words, and stay. `ENUM_LABEL.ClaimDocType` is proven total
            over `CLAIM_DOC_TYPES` by `declared-vocabulary.test.ts` — without that, a ninth
            type would render a BLANK name here, strictly worse than the code it replaces. */}
        {claim.documentChecklist
          .filter((i) => i.required || i.present)
          .map((i) => (
            <li key={i.docType} style={{ opacity: i.present ? 1 : 0.6 }}>
              {i.present ? '✓' : i.required ? `☐ ${t('claimDocRequiredMark')}` : '·'}{' '}
              {t(ENUM_LABEL.ClaimDocType[i.docType])}
            </li>
          ))}
      </ul>
      {/*
        🔴 WALK 2 ROW 14's SIDE EFFECT — AND THE SCREEN NEVER HAD AN EMPTY STATE.

        This read `length > 0 ? … : null`, so a claim with no file attached said NOTHING about its
        files — and `check:four-states` scored the screen as having an empty-state signal anyway,
        because its `EMPTY` matcher counts `.length === 0` and `ClaimCard` carried EIGHT of them,
        every one inside a button's `disabled`. ⟶ Row 14 removed all eight, the score fell 1 → 0,
        and the gate reported the truth it had been hiding.

        ⚠️ MESSAGE 77 ITEM 8-ب IS THE SAME FINDING ONE SCREEN OVER: removing four controls exposed
        an empty state `/insurers/new` never had, «so the rating pickers were standing in for a
        state the screen does not otherwise express».

        ⛔ AND `docNone` IS NOT THE SENTENCE. «لا توجد مستندات مسجّلة لهذه الوثيقة» names a POLICY,
        which is a false statement on a claim — the exact trap `operations.ts` records beside it.
        ⟶ `claimFilesOnRecord`'s own `zero` form, «لا توجد ملفات مسجّلة.», which has shipped since
          the plural was written and was simply never rendered. ⛔ No Arabic written.
      */}
      <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0' }}>
        {tPlural('claimFilesOnRecord', claim.documents.length)}
      </p>

      {canDocument ? (
        /*
         * 🔴 WALK 2 ROW 14 — «إرسال المستند», the third of the four she named. See the
         * register form above for the mechanism: a raw `<button disabled={…empty field…}>` paints
         * no inert shape, so it read as a button that works and did nothing.
         */
        <ActForm
          labels={{
            fileName: t('claimFileNameLabel'),
            storageRef: t('claimStorageRefLabel'),
          }}
          onValidSubmit={() => void submit()}
          submitLabel={t('claimFileButton')}
          busyLabel={t('claimFilingButton')}
          busy={busy}
          style={{ maxWidth: '30rem' }}
          submitTestId={`claim-file-document-${claim.id}`}
        >
          {error ? (
            <p role="alert" style={errorStyle}>
              {error}
            </p>
          ) : null}
          <div style={quoteFieldStyle}>
            <label htmlFor={`doc-type-${claim.id}`}>{t('claimDocTypeLabel')}</label>
            <select
              id={`doc-type-${claim.id}`}
              value={docType}
              onChange={(ev) => setDocType(ev.target.value as ClaimDocType)}
            >
              {CLAIM_DOC_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {t(ENUM_LABEL.ClaimDocType[opt])}
                </option>
              ))}
            </select>
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor={`doc-class-${claim.id}`}>{t('claimClassificationLabel')}</label>
            <select
              id={`doc-class-${claim.id}`}
              value={classification}
              onChange={(ev) =>
                setClassification(ev.target.value as ClaimDocClassification)
              }
            >
              {CLAIM_DOC_CLASSIFICATION_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {t(ENUM_LABEL.DataClassification[c])}
                </option>
              ))}
            </select>
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor={`doc-name-${claim.id}`}>{t('claimFileNameLabel')}</label>
            <input
              id={`doc-name-${claim.id}`}
              name="fileName"
              required
              maxLength={300}
              value={fileName}
              onChange={(ev) => setFileName(ev.target.value)}
            />
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor={`doc-ref-${claim.id}`}>{t('claimStorageRefLabel')}</label>
            <input
              id={`doc-ref-${claim.id}`}
              name="storageRef"
              required
              maxLength={500}
              value={storageRef}
              onChange={(ev) => setStorageRef(ev.target.value)}
            />
          </div>
        </ActForm>
      ) : null}
    </div>
  );
}

const ASSESSMENT_ACTIVE: Claim['status'][] = [
  'REGISTERED',
  'DOCUMENTATION_IN_PROGRESS',
  'UNDER_ASSESSMENT',
];

/** Process 26 — adjuster survey/investigation tracking, submit-for-assessment
 * (gated on the checklist), and the insurer's verdict. */
function ClaimAssessment({
  claim,
  canAssess,
  onDone,
}: {
  claim: Claim;
  canAssess: boolean;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const { language } = useLanguage();
  const [when, setWhen] = useState('');
  const [outcome, setOutcome] =
    useState<ClaimAssessmentOutcome>('PARTIALLY_APPROVED');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const a = claim.assessment;
  const decided = a.outcome !== null;
  // `assessment.outcome` reverts to null once the claim reaches SETTLED/CLOSED
  // (it is derived from `status`), so this block hides itself for a settled
  // claim. TODO(#28): the recorded verdict should stay visible once the
  // Settlement section exists — it survives in `statusHistory` meanwhile.
  const show =
    ASSESSMENT_ACTIVE.includes(claim.status) || decided;
  if (!show) return null;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await onDone();
    } catch (err) {
      setError(
        actionErrorText(err, t, 'claimAssessmentError'),
      );
    } finally {
      setBusy(false);
    }
  }

  const stamp = (iso: string | null) =>
    iso ? formatDate(iso, language) : '—';
  // an <DateInput> yields YYYY-MM-DD; the API accepts a bare date.
  const instant = () => when.trim();

  return (
    <div style={{ marginTop: '0.75rem' }}>
      <strong style={{ fontSize: '0.9rem' }}>{t('claimAssessmentHeading')}</strong>
      {error ? (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      ) : null}
      <p style={{ fontSize: '0.85rem', margin: '0.35rem 0' }}>
        {t('polClaimSurveyLabel')} {stamp(a.surveyCompletedAt)} ·{' '}
        {t('polClaimInvestigationLabel')} {stamp(a.investigationCompletedAt)}
        {decided && a.outcome
          ? ` · ${t('polClaimVerdictLabel')} ${t(
              ENUM_LABEL.ClaimStatus[a.outcome],
            )}`
          : ''}
      </p>

      {canAssess && !decided ? (
        <div style={{ maxWidth: '30rem' }}>
          {/*
            🔴 THE FULL WALK §A ITEM 1 — THE TWO STAMPS USED TO DISAPPEAR AT
            `UNDER_ASSESSMENT`, AND THE VERDICT BELOW THEM NEEDS BOTH OF THEM.

            The fork here read `claim.status !== 'UNDER_ASSESSMENT' ? <stamps + submit> :
            <verdict>`. So a claim submitted for assessment with only ONE stamp recorded had
            no control left on any screen: the verdict button is disabled on
            `adjusterWorkComplete`, which is both stamps, and the two stamp buttons were on
            the other side of the fork. Reproduced on the owner's own database — one claim
            at `UNDER_ASSESSMENT`, survey stamped 2026-11-25, investigation null.

            ⛔ AND THE SERVER IS NOT WHAT CHANGED, BECAUSE THE SERVER WAS ALREADY RIGHT.
            `recordAdjusterProgress` refuses only once the assessment is CONCLUDED
            (`isAssessmentConcluded` — the three outcomes plus SETTLED and CLOSED), so
            `REGISTERED`, `DOCUMENTATION_IN_PROGRESS` and `UNDER_ASSESSMENT` every one accept
            a stamp. The screen disagreed with the route it calls, and the screen was wrong.

            ⛔ THE OTHER AVAILABLE FIX — making `submitForAssessment` require both stamps
            — WAS NOT TAKEN, for three measured reasons. It would be a NEW refusal on a
            route that accepts the call today. It would leave every already-submitted claim
            permanently dead: `WORKFLOW_TRANSITIONS.Claim` is a forward-only DAG and the only
            way out of `UNDER_ASSESSMENT` is a verdict, which needs the stamps. And it
            inverts the order of the real act — the loss adjuster surveys AFTER being
            appointed and the file passed for assessment. The both-stamps rule is itself
            recorded as drafted and unsourced at the verdict gate in `claim.service.ts`, and
            a second gate built on an unsourced one widens it rather than sourcing it.

            ⟶ So the stamps render for every status the server accepts them at, and only
            the two TERMINAL controls fork: submit before `UNDER_ASSESSMENT`, verdict at it.
          */}
          {/*
            🔴 WALK 2 ROW 14 — TWO ACTS OVER ONE DATE BOX, AND BOTH HALVES OF HER RULE.
            «إرسال للتقييم» is the fourth of the four she named and sits below these two.

            ⟶ The DATE's emptiness becomes `required` on the control, where the browser reads it
              and `Form` words it («{الخانة} مطلوبة.», focus on it). ⛔ And the FINISHED STATE
              stays `disabled` and SAYS so, which is the case her row carves out by name: «where a
              button is disabled for another reason, such as a missing permission or a finished
              state, it says that reason instead».

            ⚠️ ONE FORM AND TWO SUBMITS, told apart by the browser's own `submitter`. ⛔ Two forms
            would mean two copies of the date box, and two `onClick` handlers outside a form would
            validate neither — which is the defect being removed.
          */}
          <ActForm
            labels={{ completedAt: t('claimCompletionDateLabel') }}
            submits={[
              {
                value: 'survey',
                label: t('claimSurveyButton'),
                blockedReason: a.surveyCompletedAt
                  ? t('claimAlreadyRecorded')
                  : null,
                testId: `claim-survey-${claim.id}`,
              },
              {
                value: 'investigation',
                label: t('claimInvestigationButton'),
                blockedReason: a.investigationCompletedAt
                  ? t('claimAlreadyRecorded')
                  : null,
                testId: `claim-investigation-${claim.id}`,
              },
            ]}
            onValidSubmitValue={(act) =>
              void run(() =>
                recordAdjusterProgress(
                  claim.id,
                  act === 'survey'
                    ? { surveyCompletedAt: instant() }
                    : { investigationCompletedAt: instant() },
                ),
              )
            }
            busy={busy}
          >
            <div style={quoteFieldStyle}>
              <label htmlFor={`asmt-when-${claim.id}`}>
                {t('claimCompletionDateLabel')}
              </label>
              <DateInput
                id={`asmt-when-${claim.id}`}
                name="completedAt"
                required
                value={when}
                onChange={(ev) => setWhen(ev.target.value)}
              />
            </div>
          </ActForm>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {/* The one control that really does belong to a single status: a file already
                under assessment cannot be submitted for assessment again, and the route
                refuses it (`it must be DOCUMENTATION_IN_PROGRESS`). */}
            {claim.status !== 'UNDER_ASSESSMENT' ? (
              <Button
                type="button"
                disabled={busy || !a.readyForAssessment}
                disabledReason={
                  a.readyForAssessment ? undefined : t('claimCompleteDocsFirst')
                }
                data-testid={`claim-submit-assessment-${claim.id}`}
                onClick={() =>
                  void run(() => submitClaimForAssessment(claim.id))
                }
              >
                {t('claimSubmitButton')}
              </Button>
            ) : null}
          </div>
          {claim.status === 'UNDER_ASSESSMENT' ? (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <select
                aria-label={t('claimVerdictLabel')}
                value={outcome}
                onChange={(ev) =>
                  setOutcome(ev.target.value as ClaimAssessmentOutcome)
                }
              >
                {CLAIM_ASSESSMENT_OUTCOMES.map((o) => (
                  <option key={o} value={o}>
                    {t(ENUM_LABEL.ClaimStatus[o])}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                disabled={busy || !a.adjusterWorkComplete}
                disabledReason={
                  a.adjusterWorkComplete
                    ? undefined
                    : t('claimAdjusterWorkFirstTitle')
                }
                data-testid={`claim-record-verdict-${claim.id}`}
                onClick={() =>
                  void run(() => decideClaimAssessment(claim.id, outcome))
                }
              >
                {t('claimRecordVerdictButton')}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Process 27 — the insurer non-response follow-up alerts on one claim, with a
 * manual "Resolve" for a Claims Officer who has chased the insurer. */
function ClaimFollowUp({
  claim,
  canFollowUp,
  onDone,
}: {
  claim: Claim;
  canFollowUp: boolean;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const { language, tPlural } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // At most one open alert per claim (partial UNIQUE, migration 20260902190000).
  const alert = claim.followUp.followUpAlerts.find((a) => a.resolvedAt === null);
  if (!alert) return null;

  async function resolve(alertId: string) {
    setBusy(true);
    setError(null);
    try {
      await resolveClaimFollowUpAlert(claim.id, alertId);
      await onDone();
    } catch (err) {
      setError(
        actionErrorText(err, t, 'claimAlertResolveError'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: '0.75rem' }}>
      <strong style={{ fontSize: '0.9rem', color: 'var(--warning-ink)' }}>
        {t('claimFollowUpAlertHeading')}
      </strong>
      {error ? (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      ) : null}
      <p style={{ fontSize: '0.85rem', margin: '0.25rem 0', opacity: 0.8 }}>
        {tPlural(
          'claimFollowUpBusinessDays',
          claim.followUp.followUpAlertThresholdDays,
        )}
        {' — '}
        {t('claimFollowUpRaised', {
          date: formatDate(alert.triggeredAt, language),
        })}
      </p>
      {canFollowUp ? (
        <button
          type="button"
          disabled={busy}
          style={{ ...buttonStyle, width: 'auto', marginTop: 0 }}
          onClick={() => void resolve(alert.id)}
        >
          {t('claimResolveAlertButton')}
        </button>
      ) : null}
    </div>
  );
}

const SETTLE_STATUSES: Claim['status'][] = [
  'APPROVED',
  'PARTIALLY_APPROVED',
  'SETTLED',
  'CLOSED',
];

/** Process 28 — the four distinct settlement figures + maker/checker. */
function ClaimSettlement({
  claim,
  canSettle,
  canSecondApproveSettlement,
  onDone,
}: {
  claim: Claim;
  canSettle: boolean;
  canSecondApproveSettlement: boolean;
  onDone: () => Promise<void>;
}) {
  // Part 4 — one box, because this sub-component renders ONE settlement. The queue components key theirs by
  // record id; here there is nothing to key by.
  const [dutyReason, setDutyReason] = useState('');
  const { user } = useAuth();
  const { t } = useLanguage();
  const { language } = useLanguage();
  const [approvedAmount, setApprovedAmount] = useState('');
  const [deductible, setDeductible] = useState('');
  const [brokerProcessedPayment, setBrokerProcessedPayment] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /*
   * OWNER DECISION 172 — her sentences, UNDER the field. And 176 ruling 2 — the line above.
   *
   * THE SETTLEMENT IS THE LARGEST SUM IN THE PRODUCT A BROKER TYPES, and before this a figure with
   * four decimal places printed `approvedAmount must be a decimal string with at most 3 decimal
   * places (fils precision)` beside it — our own column, in English, with a parenthetical written
   * for a developer. Her #10 is the owner's own worked example of what this decision removes.
   *
   * ⛔ «{الخانة}» is each input's own printed label.
   *
   * ⚠️ AND THE HOOK IS CALLED BEFORE THE `SETTLE_STATUSES` EARLY RETURN, which it has to be: a hook
   * after a conditional return is called on some renders and not others, and React's rules forbid
   * it. The early return moved BELOW rather than the hook being made conditional.
   */
  const errors = useFieldErrors({
    approvedAmount: t('claimApprovedAmountLabel'),
    deductible: t('poldDeductible'),
  });

  if (!SETTLE_STATUSES.includes(claim.status)) return null;

  const s = claim.settlement;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    errors.clear();
    try {
      await fn();
      await onDone();
    } catch (err) {
      // OWNER DECISION 172 — the two money boxes answer for themselves; everything else is her ج.
      errors.capture(err, 'claimSettlementError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: '0.75rem' }}>
      <strong style={{ fontSize: '0.9rem' }}>{t('claimSettlementHeading')}</strong>
      {/*
        OWNER DECISION 176 RULING 2 — the line when two or more money boxes are wrong, a business
        refusal where the server named no field, and nothing where exactly one is wrong.
      */}
      {error ?? errors.banner ? (
        <p role="alert" style={errorStyle}>
          {error ?? errors.banner}
        </p>
      ) : null}

      {s ? (
        <p style={{ fontSize: '0.85rem', margin: '0.35rem 0' }}>
          {t('claimEstimatedShort')} {formatMoney(s.estimatedLoss, language)} ·{' '}
          {t('claimSettlementApprovedSeparator')}{' '}
          {formatMoney(s.approvedAmount, language)} · {t('claimDeductibleShort')}{' '}
          {formatMoney(s.deductible, language)} · {t('claimNetSettlementShort')}{' '}
          {formatMoney(s.netSettlement, language)}
          {/* DECISION 157 table ج rows ٥-أ, ٥-ب, ٥-ج and table ب row ٢-٧. Separators stay. */}
          {s.brokerProcessedPayment ? ` · ${t('claimCardBrokerProcessed')}` : ''}
          {s.secondApproverRequired
            ? s.secondApproverUserId
              ? ` · ${t('claimCardSecondApproved')}`
              : ` · ${t('claimCardAwaitingSecondApprover')}`
            : ''}
          {s.settled ? ` · ${t('claimCardSettledMark')}` : ''}
        </p>
      ) : null}

      {/* Part 4 step 5 — the line above prints ` · second-approved`, which is only true of a
          TWO-person approval. Without this a settlement approved twice by the same person read as
          two people. Shared renderer, so the sentence matches the refund, the policy check, the DSR
          and the commission override. */}
      <CombinedDutyOnRecord
        act={s?.combinedDutyAct}
        testId={`combined-duty-settlement-${claim.id}`}
      />

      {!s &&
      canSettle &&
      (claim.status === 'APPROVED' ||
        claim.status === 'PARTIALLY_APPROVED') ? (
        /*
         * 🔴 WALK 2 ROW 14 — the settlement, and this screen's own `useFieldErrors` goes
         * straight into the form: `serverError` is what orders the server's refusal above the
         * browser's, which is `useFieldError`'s stated precedence.
         */
        <ActForm
          labels={{
            approvedAmount: t('claimApprovedAmountLabel'),
            deductible: t('poldDeductible'),
          }}
          serverError={errors.fieldError}
          onValidSubmit={() =>
            void run(() =>
              recordClaimSettlement(claim.id, {
                approvedAmount: approvedAmount.trim(),
                deductible: deductible.trim(),
                brokerProcessedPayment: brokerProcessedPayment || undefined,
              }),
            )
          }
          submitLabel={t('claimRecordSettlementButton')}
          busy={busy}
          style={{ maxWidth: '30rem' }}
          submitTestId={`claim-settle-${claim.id}`}
        >
          <div style={quoteFieldStyle}>
            <label htmlFor={`stl-appr-${claim.id}`}>{t('claimApprovedAmountLabel')}</label>
            <input
              {...errors.fieldProps('approvedAmount', `stl-appr-${claim.id}-error`)}
              id={`stl-appr-${claim.id}`}
              name="approvedAmount"
              required
              inputMode="decimal"
              /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
              value={approvedAmount}
              onChange={(ev) => setApprovedAmount(ev.target.value)}
            />
            {errors.fieldError('approvedAmount') ? (
              <FieldError id={`stl-appr-${claim.id}-error`}>
                {errors.fieldError('approvedAmount')}
              </FieldError>
            ) : null}
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor={`stl-ded-${claim.id}`}>{t('poldDeductible')}</label>
            <input
              {...errors.fieldProps('deductible', `stl-ded-${claim.id}-error`)}
              id={`stl-ded-${claim.id}`}
              name="deductible"
              required
              inputMode="decimal"
              /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
              value={deductible}
              onChange={(ev) => setDeductible(ev.target.value)}
            />
            {errors.fieldError('deductible') ? (
              <FieldError id={`stl-ded-${claim.id}-error`}>
                {errors.fieldError('deductible')}
              </FieldError>
            ) : null}
          </div>
          <label style={{ display: 'flex', gap: '0.5rem', margin: '0.5rem 0' }}>
            <input
              type="checkbox"
              checked={brokerProcessedPayment}
              onChange={(ev) => setBrokerProcessedPayment(ev.target.checked)}
            />{t('claimBrokerProcessesPayment')}</label>
        </ActForm>
      ) : null}

      {s &&
      s.secondApproverRequired &&
      !s.secondApproverUserId &&
      canSecondApproveSettlement
        ? (() => {
            // Part 4 — the person who recorded the settlement may give the mandatory second approval
            // themselves in an office that has declared COMBINED, only by saying why. This is the largest sum
            // in the product that one signature can release, which is why the second one exists.
            //
            // Computed once, like the other eleven approve controls: the field and the button must agree, and
            // two copies of the same condition are two places for them to stop agreeing.
            const needs = needsCombinedDutyDeclaration({
              mode: user?.dutySegregationMode,
              makerUserId: s.approvedByUserId,
              currentUserId: user?.id ?? '',
              alreadyDecided: s.secondApproverUserId != null,
            });
            return (
              <>
                {needs ? (
                  <CombinedDutyReasonField
                    id={claim.id}
                    value={dutyReason}
                    onChange={setDutyReason}
                  />
                ) : null}
                <button
                  type="button"
                  disabled={busy || (needs && combinedDutyTooShort(dutyReason))}
                  style={{ ...buttonStyle, width: 'auto', marginTop: 0 }}
                  onClick={() =>
                    void run(() =>
                      secondApproveClaimSettlement(
                        claim.id,
                        needs ? dutyReason.trim() : undefined,
                      ),
                    )
                  }
                >{t('claimSecondApproveButton')}</button>
              </>
            );
          })()
        : null}
    </div>
  );
}

const CLOSURE_STATUSES: Claim['status'][] = ['SETTLED', 'DECLINED', 'CLOSED'];

/** Process 29 — formal closure. A SETTLED claim closes once the client's
 * payment receipt is confirmed; a DECLINED claim closes directly. */
function ClaimClosure({
  claim,
  canClose,
  onDone,
}: {
  claim: Claim;
  canClose: boolean;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const { language } = useLanguage();
  const [confirmedOn, setConfirmedOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!CLOSURE_STATUSES.includes(claim.status)) return null;

  const paymentConfirmed = claim.settlement?.clientPaymentConfirmedAt ?? null;

  async function close(input: { clientPaymentConfirmedAt?: string }) {
    setBusy(true);
    setError(null);
    try {
      await closeClaim(claim.id, input);
      await onDone();
    } catch (err) {
      setError(
        actionErrorText(err, t, 'claimCloseError'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: '0.75rem' }}>
      <strong style={{ fontSize: '0.9rem' }}>{t('claimClosureHeading')}</strong>
      {error ? (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      ) : null}

      {claim.status === 'CLOSED' ? (
        <p style={{ fontSize: '0.85rem', margin: '0.35rem 0' }}>
          {t('claimStatusClosed')}{' '}
          {claim.closedAt ? formatDate(claim.closedAt, language) : ''}
          {paymentConfirmed
            ? ` · client payment confirmed ${formatDate(
                paymentConfirmed,
                language,
              )}`
            : ''}
        </p>
      ) : claim.status === 'DECLINED' ? (
        <>
          <p style={{ fontSize: '0.85rem', margin: '0.35rem 0', opacity: 0.8 }}>{t('claimDeclinedNote')}</p>
          {canClose ? (
            <button
              type="button"
              disabled={busy}
              style={{ ...buttonStyle, width: 'auto', marginTop: 0 }}
              onClick={() => void close({})}
            >
              {t('claimCloseButton')}
            </button>
          ) : null}
        </>
      ) : paymentConfirmed ? (
        <>
          <p style={{ fontSize: '0.85rem', margin: '0.35rem 0' }}>
            {t('claimClientPaymentConfirmedLabel')}{' '}
            {formatDate(paymentConfirmed, language)}.
          </p>
          {canClose ? (
            <button
              type="button"
              disabled={busy}
              style={{ ...buttonStyle, width: 'auto', marginTop: 0 }}
              onClick={() => void close({})}
            >
              {t('claimCloseButton')}
            </button>
          ) : null}
        </>
      ) : canClose ? (
        /* 🔴 WALK 2 ROW 14 — the sixth and last of this file's silent submits. */
        <ActForm
          labels={{ clientPaymentConfirmedAt: t('claimClientReceivedOn') }}
          onValidSubmit={() =>
            void close({ clientPaymentConfirmedAt: confirmedOn.trim() })
          }
          submitLabel={t('polClaimConfirmPaymentClose')}
          busy={busy}
          style={{ maxWidth: '30rem' }}
          submitTestId={`claim-close-${claim.id}`}
        >
          <div style={quoteFieldStyle}>
            <label htmlFor={`close-paid-${claim.id}`}>{t('claimClientReceivedOn')}</label>
            <DateInput
              id={`close-paid-${claim.id}`}
              name="clientPaymentConfirmedAt"
              required
              value={confirmedOn}
              onChange={(ev) => setConfirmedOn(ev.target.value)}
            />
          </div>
        </ActForm>
      ) : null}
    </div>
  );
}

export function ClaimCard({
  claim,
  abilities,
  onChanged,
}: {
  claim: Claim;
  abilities: ClaimCardAbilities;
  /** Reload the caller's own view — every sub-block moves the claim on. */
  onChanged: () => Promise<void>;
}) {
  const { language, t } = useLanguage();
  const {
    canDiscard,
    canRegister,
    canDocument,
    canAssess,
    canFollowUp,
    canSettle,
    canSecondApproveSettlement,
    canClose,
  } = abilities;

  return (
    <div style={{ ...quoteChainCardStyle, marginTop: '1rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <strong>
          {t('claimLossOnLabel')} {formatDate(claim.lossDate, language)}
          {claim.isLargeClaim ? ` · ${t('claimLargeClaimSuffix')}` : ''}
        </strong>
        <span style={rfqBadgeStyle}>
          {claim.discard
            ? t('discardedBadge')
            : t(ENUM_LABEL.ClaimStatus[claim.status])}
        </span>
      </div>
      <DiscardedNotice discard={claim.discard} />
      <DiscardControl
        collection="claims"
        id={claim.id}
        canDiscard={canDiscard}
        // NOTIFIED means the client told us; REGISTERED means we told the insurer, and after that there is a
        // claim number in somebody else's system.
        discardable={!claim.discard && claim.status === 'NOTIFIED'}
        onDiscarded={onChanged}
      />
      <p style={{ margin: '0.4rem 0' }}>
        {t('claimEstimatedLossLabel')} {formatMoney(claim.estimatedLoss, language)}
        {claim.claimNumber ? (
          <>
            {' · '}
            <bdi>{claim.claimNumber}</bdi>
          </>
        ) : (
          ''
        )}
      </p>
      {claim.causeOfLoss ? (
        <p style={{ margin: '0.4rem 0', fontSize: '0.9rem' }}>
          <bdi>{claim.causeOfLoss}</bdi>
          {claim.lossLocation ? (
            <>
              {' — '}
              <bdi>{claim.lossLocation}</bdi>
            </>
          ) : (
            ''
          )}
        </p>
      ) : null}
      {claim.isThirdPartyInvolved ? (
        <p style={{ margin: '0.4rem 0', fontSize: '0.9rem' }}>
          {t('claimThirdPartyInvolvedRow')}
          {claim.thirdParty?.fullName ? (
            <>
              {': '}
              <bdi>{claim.thirdParty.fullName}</bdi>
            </>
          ) : (
            ''
          )}
          {claim.thirdParty?.subrogationRecoveryFlag
            ? ` · ${t('claimSubrogationFlagged')}`
            : ''}
        </p>
      ) : null}
      {claim.insurerClaimReference || claim.adjuster ? (
        <p style={{ margin: '0.4rem 0', fontSize: '0.9rem' }}>
          {claim.insurerClaimReference ? (
            /* The space was missing, so the screen read «مرجع شركة التأمينINS-REF-…» — the
               label and the reference run together. `{' '}` rather than a literal space,
               because JSX drops whitespace that sits alone between two expressions on
               separate lines; the adjuster branch below has always had one on its own line
               and that is why only this half showed the defect. */
            <>
              {t('claimInsurerRefShort')}{' '}
              <bdi>{claim.insurerClaimReference}</bdi>
            </>
          ) : (
            ''
          )}
          {claim.adjuster ? (
            <>
              {claim.insurerClaimReference ? ' · ' : ''}
              {t('claimAdjusterInlineLabel')} <bdi>{claim.adjuster.name}</bdi>
              {claim.adjuster.firm ? (
                <>
                  {' ('}
                  <bdi>{claim.adjuster.firm}</bdi>
                  {')'}
                </>
              ) : (
                ''
              )}
            </>
          ) : (
            ''
          )}
        </p>
      ) : null}
      <p style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem', margin: '0.4rem 0' }}>
        {coverageLabel(claim, language, t)}
      </p>
      {/* Registration is the only forward move from NOTIFIED, and a withdrawn claim is not making it. The
          other sub-blocks below all require a status past NOTIFIED, which a discarded claim can never
          reach — the engine refuses the transition — so this is the one place the flag is needed. */}
      {canRegister && claim.status === 'NOTIFIED' && !claim.discard ? (
        <ClaimRegistrationForm claimId={claim.id} onDone={onChanged} />
      ) : null}
      {claim.status !== 'NOTIFIED' ? (
        <ClaimDocumentation
          claim={claim}
          canDocument={canDocument}
          onDone={onChanged}
        />
      ) : null}
      {claim.status !== 'NOTIFIED' ? (
        <ClaimAssessment
          claim={claim}
          canAssess={canAssess}
          onDone={onChanged}
        />
      ) : null}
      <ClaimFollowUp
        claim={claim}
        canFollowUp={canFollowUp}
        onDone={onChanged}
      />
      <ClaimSettlement
        claim={claim}
        canSettle={canSettle}
        canSecondApproveSettlement={canSecondApproveSettlement}
        onDone={onChanged}
      />
      <ClaimClosure claim={claim} canClose={canClose} onDone={onChanged} />
    </div>
  );
}
