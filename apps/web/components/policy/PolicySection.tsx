'use client';

import { MandateReasonField } from '../mandate/MandateReasonField';
import { Ltr } from '../ui/Ltr';
import { useCallback, useEffect, useState } from 'react';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { PolicyCheckingBlock } from './PolicyCheckingBlock';
import { PolicyCheckResult } from './PolicyCheckResult';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useScreeningWarningGate } from '../module15/ScreeningWarningGate';
import {
  acknowledgePolicyReceipt,
  attachPolicyDocuments,
  downloadPolicyCertificateDocument,
  downloadPolicyScheduleDocument,
  listPoliciesForOpportunity,
  placePolicy,
  recordPolicyDelivery,
  recordPolicyIssuance,
  DATA_CLASSIFICATION_OPTIONS,
  DELIVERY_METHOD_OPTIONS,
  DOCUMENT_CATEGORY_OPTIONS,
  type DataClassification,
  type DeliveryMethod,
  type DocumentCategory,
  type Policy,
  type PolicyDocumentInput,
} from '../../lib/policy/policy-api';
import {
  emptyIssuanceForm,
  issuanceBlockedReason,
  issuanceSchedulePayload,
  type IssuanceFigureGroup,
  type IssuanceListGroup,
  type PolicyIssuanceForm,
} from '../../lib/policy/policy-issuance-form';
import type { OpportunityWithContext } from '../../lib/opportunity/opportunity-api';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { rfqBadgeStyle } from '../rfq/rfq.styles';
import { quoteChainCardStyle, quoteFieldStyle } from '../quotation/quotation.styles';
import {
  DiscardControl,
  DiscardedNotice,
} from '../ui/DiscardControl';
import { insurerDisplayName, lineDisplayName } from '../../lib/i18n/names';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import { actionErrorText } from '../../lib/i18n/action-error';
import {
  ActForm,
  Button,
  DateInput,
  Field,
  Form,
  TextInput,
} from '../../components/ui';
import {
  checkBlockedReasonStyle,
  checkGroupHeadingStyle,
  checkGroupStyle,
  checkRowStyle,
  checkRowValueStyle,
  issuanceRowNameStyle,
} from './policy-check.styles';
import { Select } from '../ui/Select';
import { PaperOpen } from '../paper/PaperOpen';
import { PaperUpload } from '../paper/PaperUpload';
import { isFileStored, type UploadedPaper } from '../../lib/paper/paper-api';
import { downloadStoredDocument } from '../../lib/supporting-operations/document-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';

/** `DELIVERY_METHOD_OPTIONS` carries an English `label` alongside each value;
 *  the select rendered it directly. The value is the contract with the API, the
 *  label is copy — so the copy moves here and the option list keeps its shape. */
const DELIVERY_METHOD_LABEL_KEY: Record<DeliveryMethod, TranslationKey> = {
  email: 'policyDeliveryMethodEmail',
  portal: 'policyDeliveryMethodPortal',
  courier: 'policyDeliveryMethodCourier',
  in_person: 'policyDeliveryMethodInPerson',
};

/**
 * 🔴 WALK 2 ROW 34 — THE FOUR DIMENSIONS, UNDER THE WORDS THE CHECKING SCREEN USES.
 *
 * The issuance form had its own four keys and two of them ended «(JSON)». These are
 * `PolicyCheckingBlock`'s `GROUP_LABEL_KEY` targets one level down — the group headings rather
 * than the «المطلوبة» variants, because nothing is being requested here: the insurer has issued
 * and this is the transcription. ⛔ One vocabulary across the two screens that compare.
 */
const ISSUANCE_GROUP_LABEL_KEY: Record<
  IssuanceFigureGroup | IssuanceListGroup,
  TranslationKey
> = {
  limits: 'policyQcGroupLimits',
  sumsInsured: 'policyQcGroupSums',
  namedPerils: 'policyQcGroupPerils',
  extensions: 'policyQcGroupExtensions',
};

interface Props {
  opportunity: OpportunityWithContext;
  isPlacement: boolean;
  canCheck: boolean;
  canDeliver: boolean;
  /** `policy.discard` — its own code, not implied by the ability to place one. */
  canDiscard: boolean;
  onOpportunityChanged: () => void;
}

/** The section only makes sense once the client has accepted (the Opportunity
 * reaches PLACEMENT) — or a Policy already exists (a status that lagged the
 * routing shouldn't hide a real placed policy). */
const POLICY_ELIGIBLE_STATES = new Set(['PLACEMENT']);

/** One row of the editor: what the paper is, and the file once it is uploaded. */
interface DocumentRow {
  category: DocumentCategory;
  classification: DataClassification;
  paper: UploadedPaper | null;
}

function emptyDocRow(): DocumentRow {
  return { category: 'POLICY', classification: 'CONFIDENTIAL', paper: null };
}

/** The rows whose file is uploaded, as the api takes them. */
function filedPapers(rows: readonly DocumentRow[]): PolicyDocumentInput[] {
  return rows.flatMap(({ paper, ...kind }) =>
    paper === null ? [] : [{ ...kind, paperId: paper.id }],
  );
}

/*
 * 🔴 WALK 2 ROW 34 — `parseJsonObject` AND `splitList` ARE GONE WITH THE BOXES THEY SERVED.
 *
 * The issuance form took four free-text boxes, two of them raw JSON typed by hand against keys
 * the officer could not see. See `lib/policy/policy-issuance-form.ts` for what the defaults cost
 * on a real policy and why the rows start empty.
 *
 * ⚠️ `splitList` IS NOT REPLACED EITHER, and the checking form already recorded why: it split on
 * an ASCII comma only, so «حريق، سرقة» written with the Arabic comma U+060C arrived as ONE peril
 * named «حريق، سرقة». ⟶ One input per item, so no separator is parsed at all.
 */

/**
 * Field name → the reader's own label, for every row this editor is drawing.
 *
 * The label numbers the row, so the sentence under the box names the box the reader looks at.
 */
export function documentRowLabels(
  rows: readonly DocumentRow[],
  t: ReturnType<typeof useLanguage>['t'],
): Record<string, string> {
  return Object.fromEntries(
    rows.map((_, i) => [`docPaper${i}`, t('m7PaperOfRow', { n: i + 1 })]),
  );
}

function DocumentRowsEditor({
  rows,
  setRows,
  required = false,
}: {
  rows: DocumentRow[];
  setRows: (rows: DocumentRow[]) => void;
  /**
   * Whether every row drawn must be filled in.
   *
   * ⛔ FALSE BY DEFAULT, AND THAT IS NOT TIMIDITY — the issuance form mounts this editor for
   * documents that are genuinely optional at issuance, and a blanket `required` would refuse to
   * issue a policy with no file attached. The ATTACH act is the one whose whole purpose is a
   * document, so it is the one that asks.
   */
  required?: boolean;
}) {
  const { t } = useLanguage();
  function update(i: number, patch: Partial<DocumentRow>) {
    setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  return (
    <div>
      {rows.map((row, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            gap: '0.4rem',
            flexWrap: 'wrap',
            alignItems: 'center',
            margin: '0.3rem 0',
          }}
        >
          <Select
            aria-label={t('policyDocCategoryAria', { n: i + 1 })}
            value={row.category}
            onChange={(e) => update(i, { category: e.target.value as DocumentCategory })}
          >
            {DOCUMENT_CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {t(ENUM_LABEL.DocumentCategory[c])}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('policyDocClassificationAria', { n: i + 1 })}
            value={row.classification}
            onChange={(e) =>
              update(i, { classification: e.target.value as DataClassification })
            }
          >
            {DATA_CLASSIFICATION_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {t(ENUM_LABEL.DataClassification[c])}
              </option>
            ))}
          </Select>
          <PaperUpload
            label={t('m7PaperOfRow', { n: i + 1 })}
            name={`docPaper${i}`}
            required={required}
            value={row.paper}
            onChange={(paper) => update(i, { paper })}
            testId={`policy-doc-paper-${i}`}
          />
          <button
            type="button"
            style={{ ...buttonStyle, width: 'auto' }}
            onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
          >
            {t('policyRemoveDocRowButton')}
          </button>
        </div>
      ))}
      <button
        type="button"
        style={{ ...buttonStyle, width: 'auto' }}
        onClick={() => setRows([...rows, emptyDocRow()])}
      >{t('policyAddDocumentButton')}</button>
    </div>
  );
}

export function PolicySection({
  opportunity,
  isPlacement,
  canCheck,
  canDeliver,
  canDiscard,
  onOpportunityChanged,
}: Props) {
  const { language, t } = useLanguage();
  const [policy, setPolicy] = useState<Policy | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { user } = useAuth();
  const canOpenPapers = hasPermission(user, 'document.read');
  const screening = useScreeningWarningGate();
  const [busy, setBusy] = useState(false);

  const [inceptionDate, setInceptionDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  const [policyNumber, setPolicyNumber] = useState('');
  const [issuedPremium, setIssuedPremium] = useState('');
  // Module 4 item 5 — asked only when no mandate covers this policy's line.
  const [mandateReason, setMandateReason] = useState('');
  /*
   * 🔴 WALK 2 ROW 34 — EMPTY, AND IN ROWS.
   *
   * These four were two raw-JSON boxes and two comma-separated ones, shipping
   * `{"buildings": "5000000.000"}`, `{"total": "5000000.000"}` and `fire, flood, theft` as their
   * defaults — labelled «الحدود (JSON)» and «المبالغ المؤمَّن عليها (JSON)» on an Arabic screen.
   * They were SAVED onto the policy the coordinator issued on 24 December, and the checking
   * officer's comparison then reported three differences that were nobody's mistake.
   *
   * `lib/policy/policy-issuance-form.ts` carries the measurement and the argument for why there is
   * nothing here to prefill FROM.
   */
  const [issuance, setIssuance] = useState<PolicyIssuanceForm>(emptyIssuanceForm);
  const [issuanceDocs, setIssuanceDocs] = useState<DocumentRow[]>([
    emptyDocRow(),
  ]);

  const [attachDocs, setAttachDocs] = useState<DocumentRow[]>([emptyDocRow()]);

  // Process 20 — the checker's transcription of the Requested Coverage.

  // Process 21 — delivery.
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('email');
  const [deliveryRecipient, setDeliveryRecipient] = useState('');

  const load = useCallback(async () => {
    try {
      const rows = await listPoliciesForOpportunity(opportunity.id);
      setPolicy(rows[0] ?? null);
      setLoadError(null);
    } catch (err) {
      setPolicy(null);
      setLoadError(
        actionErrorText(err, t, 'policyLoadError'),
      );
    }
  }, [opportunity.id, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  // Part F item #7 — the customer's own languagePreference decides the
  // document's language server-side; no picker here for a first pass.
  // The button is only rendered once schedules.length > 0 (see below),
  // so this call should never actually hit the api's own 422 — the
  // try/catch here is a safety net, not the expected path.
  async function downloadDocument(id: string) {
    setFormError(null);
    try {
      const blob = await downloadPolicyScheduleDocument(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `policy-schedule-summary-${id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFormError(
        actionErrorText(err, t, 'policyScheduleDownloadError'),
      );
    }
  }

  // Part F item #7 — the certificate-of-insurance PDF, the 6th and final
  // named document type. Same gating shape as downloadDocument above
  // (button only rendered once schedules.length > 0), a genuinely
  // different content endpoint.
  async function downloadCertificate(id: string) {
    setFormError(null);
    try {
      const blob = await downloadPolicyCertificateDocument(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `certificate-of-insurance-${id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFormError(
        actionErrorText(err, t, 'policyCertificateDownloadError'),
      );
    }
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setFormError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setFormError(
        actionErrorText(err, t, 'policyActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  /*
   * 🔴 WALK 2 ROW 34 — ONE GROUP OF ROWS, TWICE: `limits` AND `sumsInsured`.
   *
   * ⚠️ THE NAME IS AN INPUT HERE AND A `<label>` ON THE CHECKING FORM, which is the one asymmetry
   * between the two screens and the reason they are not one component. `PolicyCheckingBlock`
   * DERIVES its keys from the issued schedule precisely so a key cannot be mistyped against it —
   * and this form is what CREATES that schedule, so the officer transcribes the insurer's own item
   * names. `lib/policy/policy-issuance-form.ts` carries the argument.
   *
   * ⛔ BOTH WORDS ARE SHIPPED: `policyQcGroupLimits` / `policyQcGroupSums` head the group on the
   * checking screen, and `policyQcColIssued` («الصادر») is that screen's own column heading for
   * the figure the insurer issued — which is exactly the figure being recorded here.
   */
  const setFigure = (
    group: IssuanceFigureGroup,
    index: number,
    patch: { name?: string; value?: string },
  ): void =>
    setIssuance((prev) => ({
      ...prev,
      [group]: prev[group].map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }));

  const addFigureRow = (group: IssuanceFigureGroup): void =>
    setIssuance((prev) => ({ ...prev, [group]: [...prev[group], { name: '', value: '' }] }));

  const removeFigureRow = (group: IssuanceFigureGroup, index: number): void =>
    setIssuance((prev) => ({
      ...prev,
      [group]: prev[group].filter((_, i) => i !== index),
    }));

  const setListItem = (group: IssuanceListGroup, index: number, value: string): void =>
    setIssuance((prev) => ({
      ...prev,
      [group]: prev[group].map((row, i) => (i === index ? { value } : row)),
    }));

  const addListRow = (group: IssuanceListGroup): void =>
    setIssuance((prev) => ({ ...prev, [group]: [...prev[group], { value: '' }] }));

  const removeListRow = (group: IssuanceListGroup, index: number): void =>
    setIssuance((prev) => ({
      ...prev,
      [group]: prev[group].filter((_, i) => i !== index),
    }));

  const issuanceFigureGroup = (group: IssuanceFigureGroup) => (
    <div style={checkGroupStyle} data-issuance-group={group}>
      <p style={checkGroupHeadingStyle}>{t(ISSUANCE_GROUP_LABEL_KEY[group])}</p>
      {issuance[group].map((row, index) => (
        <div key={index} style={checkRowStyle}>
          <TextInput
            id={`iss-${group}-name-${index}`}
            aria-label={t(ISSUANCE_GROUP_LABEL_KEY[group])}
            style={issuanceRowNameStyle}
            value={row.name}
            onChange={(e) => setFigure(group, index, { name: e.target.value })}
          />
          <TextInput
            id={`iss-${group}-value-${index}`}
            aria-label={t('policyQcColIssued')}
            inputMode="decimal"
            style={checkRowValueStyle}
            value={row.value}
            onChange={(e) => setFigure(group, index, { value: e.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => removeFigureRow(group, index)}
          >
            {t('policyQcRemoveItem')}
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-issuance-add={group}
        onClick={() => addFigureRow(group)}
      >
        {t('policyQcAddItem')}
      </Button>
    </div>
  );

  const issuanceListGroup = (group: IssuanceListGroup) => (
    <div style={checkGroupStyle} data-issuance-group={group}>
      <p style={checkGroupHeadingStyle}>{t(ISSUANCE_GROUP_LABEL_KEY[group])}</p>
      {issuance[group].map((row, index) => (
        <div key={index} style={checkRowStyle}>
          {/*
            ONE INPUT PER ITEM, so no separator is parsed at all. The box this replaces split on
            an ASCII comma only — so «حريق، سرقة» written with the Arabic comma U+060C arrived as
            ONE peril, which the check then reported as missing from the policy.
          */}
          <TextInput
            id={`iss-${group}-${index}`}
            aria-label={t(ISSUANCE_GROUP_LABEL_KEY[group])}
            style={checkRowValueStyle}
            value={row.value}
            onChange={(e) => setListItem(group, index, e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => removeListRow(group, index)}
          >
            {t('policyQcRemoveItem')}
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-issuance-add={group}
        onClick={() => addListRow(group)}
      >
        {t('policyQcAddItem')}
      </Button>
    </div>
  );

  if (policy === undefined) {
    return (
      <section>
        {/* ⛔ NO `<h2>`: this block is a PANE of `/opportunities/[id]` and the TAB carries this
          heading, so drawing it again is decision 153 ruling 1's two copies in one
          viewport (owner decision 197 ruling 1, message 71 item 4). */}
        <p>{t('policyCommonLoading')}</p>
      </section>
    );
  }
  if (policy === null && !POLICY_ELIGIBLE_STATES.has(opportunity.status)) {
    return null;
  }

  /*
   * ⚠️ A REASON, NOT A BOOLEAN. It was `limits !== null && sumsInsured !== null` — a JSON parse
   * result — so a missing closing brace produced a dead button and nothing to read, which is the
   * defect message 60 §1 item 3 removed from the CHECKING form and left standing here.
   *
   * ⛔ AND THE POLICY NUMBER AND PREMIUM ARE NO LONGER IN IT: both are `required` controls inside
   * the `Form`, so an empty one earns «{الخانة} مطلوبة.» under its own box with focus on it
   * (walk 2 row 14). A `disabled` button cannot say which of two boxes is empty.
   */
  const issuanceBlocked = issuanceBlockedReason(issuance);

  return (
    <section>
      {/* ⛔ NO `<h2>`: this block is a PANE of `/opportunities/[id]` and the TAB carries this
          heading, so drawing it again is decision 153 ruling 1's two copies in one
          viewport (owner decision 197 ruling 1, message 71 item 4). */}
      <p style={{ opacity: 0.7, margin: '0.25rem 0 0' }}>{t('policyIntro')}</p>

      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}
      {formError ? (
        <p role="alert" style={errorStyle}>
          {formError}
        </p>
      ) : null}

      {policy === null ? (
        isPlacement ? (
          /* 🔴 WALK 2 ROW 14 — a raw silent submit on the act that places a policy. */
          <ActForm
            labels={{ inceptionDate: t('policyInceptionDateLabel') }}
            onValidSubmit={() =>
              void run(async () => {
                await placePolicy({
                  opportunityId: opportunity.id,
                  inceptionDate,
                  expiryDate: expiryDate.trim() || undefined,
                });
                onOpportunityChanged();
              })
            }
            submitLabel={t('policyPlaceButton')}
            busyLabel={t('policyPlacingButton')}
            busy={busy}
            style={{ marginTop: '1rem', maxWidth: '30rem' }}
            submitTestId="policy-place"
          >
            <div style={quoteFieldStyle}>
              <label htmlFor="pol-inception">{t('policyInceptionDateLabel')}</label>
              <DateInput
                id="pol-inception"
                name="inceptionDate"
                required
                value={inceptionDate}
                onChange={(e) => setInceptionDate(e.target.value)}
              />
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="pol-expiry">{t('policyExpiryDateLabel')}</label>
              <DateInput
                id="pol-expiry"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
            </div>
          </ActForm>
        ) : (
          <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>{t('policyNoneYet')}</p>
        )
      ) : (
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
              <bdi>{policy.insurer ? insurerDisplayName(policy.insurer, language) : policy.insurerId}</bdi>
            </strong>
            <span style={rfqBadgeStyle}>
              {policy.discard
                ? t('discardedBadge')
                : t(ENUM_LABEL.PolicyStatus[policy.status])}
            </span>
          </div>
          <DiscardedNotice discard={policy.discard} />
          <DiscardControl
            collection="policies"
            id={policy.id}
            canDiscard={canDiscard}
            // PLACEMENT_CONFIRMED is the only pre-issuance status a policy has. Once the insurer has issued
            // it the document exists in the world, and the correction path is an endorsement or a
            // cancellation.
            discardable={!policy.discard && policy.status === 'PLACEMENT_CONFIRMED'}
            onDiscarded={load}
          />
          <p style={{ margin: '0.4rem 0' }}>
            <bdi>{lineDisplayName(policy, language)}</bdi>
            {policy.policyNumber ? (
              <>
                {' · '}
                <Ltr>{policy.policyNumber}</Ltr>
              </>
            ) : (
              ''
            )}
          </p>
          {/* OWNER DECISION 153 §٢ rows ٤-٥ and DECISION 157 tables ب (٢-١, ٢-٢) and ج (٣).
              The « · » separator between parts of one line stays as it is — 157's own note
              under table ج says so — so it lives in the JSX and never inside a key. */}
          <p style={{ margin: '0.4rem 0' }}>
            {t('policySectionRequestedPremium', {
              amount: formatMoney(policy.requestedPremium, language, policy.currency),
            })}
            {policy.issuedPremium
              ? ` · ${t('policySectionIssuedPremium', {
                  amount: formatMoney(policy.issuedPremium, language, policy.currency),
                })}` +
                (policy.premiumVariance
                  ? ` ${t('policySectionPremiumVariance', {
                      amount: formatMoney(policy.premiumVariance, language, policy.currency),
                    })}`
                  : '')
              : ''}
          </p>
          <p style={{ opacity: 0.7, fontSize: '0.85rem', margin: '0.4rem 0' }}>
            {t('policySectionInception', {
              date: policy.inceptionDate ? formatDate(policy.inceptionDate, language) : '—',
            })}
            {' · '}
            {t('policySectionExpiry', {
              date: policy.expiryDate ? formatDate(policy.expiryDate, language) : '—',
            })}
          </p>

          {policy.status === 'PLACEMENT_CONFIRMED' && isPlacement && !policy.discard ? (
            /*
             * 🔴 WALK 2 ROW 34 — THE ISSUANCE FORM, IN ROWS, STARTING EMPTY.
             *
             * It was four free-text boxes under labels reading «الحدود (JSON)» and
             * «المبالغ المؤمَّن عليها (JSON)», prefilled with `buildings 5000000`,
             * `total 5000000` and `fire, flood, theft`. ALL THREE WERE SAVED onto
             * `POL-A-2026-WALK2`, and the checking officer then read three differences that were
             * nobody's mistake.
             *
             * ⚠️ AND THE LABELS ARE THE ONES THE CHECKING SCREEN ALREADY USES —
             * `policyQcGroupLimits` «الحدود», `policyQcGroupSums`, `policyQcGroupPerils`,
             * `policyQcGroupExtensions`. ⛔ No Arabic is written and the two `(JSON)` keys lose
             * their only caller, so the two screens now name the same four dimensions identically.
             */
            <Form
              labels={{
                policyNumber: t('policyPolicyNumberLabel'),
                issuedPremium: t('policyIssuedPremiumLabel'),
                mandateReason: t('m4ReasonLabel'),
              }}
              onValidSubmit={() =>
                /*
                 * Module 12 leftovers (decision 235/3) — the form is complete; BEFORE it is
                 * sent the customer's screening is asked. Nothing wrong: sent as always.
                 * Something wrong: the panel says what and takes the written reason, and the
                 * issuance goes with it. It never blocks.
                 */
                void screening.ask(policy.customerId, (screeningWarningReason) => {
                  void run(() =>
                    recordPolicyIssuance(policy.id, {
                      policyNumber: policyNumber.trim(),
                      issuedPremium: issuedPremium.trim(),
                      mandateReason: mandateReason.trim() || undefined,
                      schedule: issuanceSchedulePayload(issuance),
                      documents: filedPapers(issuanceDocs),
                      ...(screeningWarningReason ? { screeningWarningReason } : {}),
                    }),
                  );
                })
              }
              data-policy-issuance-form="true"
            >
              <strong>{t('policyRecordIssuanceHeading')}</strong>
              {/*
                🔴 WALK 2 ROW 14 — THE BUTTON WORKS AND EACH MISSING BOX SAYS SO.
                `required` on both, so `Form` renders «{الخانة} مطلوبة.» under the box that
                is empty and moves focus to the first — the staff registration form's pattern, which
                the owner named as the correct one.
              */}
              <Field
                name="policyNumber"
                label={t('policyPolicyNumberLabel')}
                required
              >
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    name="policyNumber"
                    required
                    minLength={2}
                    value={policyNumber}
                    onChange={(e) => setPolicyNumber(e.target.value)}
                  />
                )}
              </Field>
              <Field
                name="issuedPremium"
                label={t('policyIssuedPremiumLabel')}
                required
              >
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    name="issuedPremium"
                    required
                    inputMode="decimal"
                    /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as
                       the VALUE, not as a hint. `check:numeric-placeholders` holds this at zero. */
                    value={issuedPremium}
                    onChange={(e) => setIssuedPremium(e.target.value)}
                  />
                )}
              </Field>

              {issuanceFigureGroup('limits')}
              {issuanceFigureGroup('sumsInsured')}
              {issuanceListGroup('namedPerils')}
              {issuanceListGroup('extensions')}

              <p style={{ fontWeight: 600, marginTop: '0.6rem' }}>{t('policyIssuedDocumentsHeading')}</p>
              <DocumentRowsEditor rows={issuanceDocs} setRows={setIssuanceDocs} />
              {/*
                ⚠️ WHY THE SUBMIT CAN STILL BE BLOCKED, SAID OUT LOUD. The two reasons left are
                properties of the ROWS rather than of a control — a mandatory group with nothing in
                it, and two rows sharing one name, which the payload would silently collapse to one
                — so the browser cannot express either and `Form` has no sentence for them.
                `aria-describedby` ties the reason to the button, so it reaches a screen reader.
              */}
              {issuanceBlocked ? (
                <p
                  id="pol-issuance-blocked"
                  style={checkBlockedReasonStyle}
                  data-issuance-blocked={issuanceBlocked}
                >
                  {t(
                    issuanceBlocked === 'duplicateName'
                      ? 'policyIssuanceDuplicateItem'
                      : 'policyQcBlockedBlankRow',
                  )}
                </p>
              ) : null}
              <MandateReasonField
                operation="ISSUE_POLICY"
                subjectId={policy.id}
                value={mandateReason}
                onChange={setMandateReason}
              />
              <Button
                type="submit"
                disabled={busy || issuanceBlocked !== null}
                disabledReason={
                  issuanceBlocked === null
                    ? undefined
                    : t(
                        issuanceBlocked === 'duplicateName'
                          ? 'policyIssuanceDuplicateItem'
                          : 'policyQcBlockedBlankRow',
                      )
                }
                aria-describedby={issuanceBlocked ? 'pol-issuance-blocked' : undefined}
                data-policy-issue-submit=""
              >
                {busy ? t('policyIssuingButton') : t('policyIssueButton')}
              </Button>
            </Form>
          ) : null}

          {policy.schedules.length > 0 ? (
            <div style={{ marginTop: '0.8rem' }}>
              <p style={{ fontWeight: 600 }}>{t('policyCoverageScheduleHeading')}</p>
              {/* DECISION 157 table ب rows ٢-٣, ٢-٤, ٢-٥ and DECISION 153 §٢ row ٦.
                  The « – » range separator and the « · » part separator both stay. */}
              {policy.schedules.map((s) => (
                <div key={s.id} style={{ fontSize: '0.9rem', margin: '0.3rem 0' }}>
                  {t('policySectionScheduleEffective', {
                    date: formatDate(s.effectiveFrom, language),
                  })}
                  {/* 🔴 DECISION 165 RULING 3 — AN OPEN SCHEDULE IS AN UNSUPERSEDED VERSION,
                      NOT AN OPEN-ENDED COVER, AND THIS LINE WAS READING IT AS THE SECOND.

                      `PolicySchedule.effectiveTo === null` is this model's version-chain
                      terminator: the schema's partial UNIQUE `PolicySchedule_one_open_per_policy`
                      keeps at most ONE open row per policy, `policy-checking.service.ts`'s
                      `currentSchedule` finds the issued cover by it, and an endorsement CLOSES
                      it (writing `effectiveTo`) before opening a successor. So null means
                      «nothing has superseded this» — it does not mean the cover never ends.

                      ⛔ WHICH IS WHY THE SEED IS NOT THE DEFECT, measured on dev: 32 of 32
                      schedules are open and 32 of 32 of their policies carry an `expiryDate`.
                      Writing `effectiveTo` on the open row to fill this line would blind
                      `currentSchedule`, remove the floor `assertEffectiveWithinCover` reads,
                      and record every current schedule as superseded by nothing.

                      ⟶ The cover an unsuperseded schedule describes runs until the policy
                      expires, so that is the date shown. `policySectionScheduleOngoing` keeps
                      its own words and still renders where it is TRUE — a policy with no expiry
                      date at all, which `Policy.expiryDate` being nullable permits and which
                      0 of 32 demo policies are today.

                      ⚠️ The same line is in `policy-schedule-summary.template.ts`, which prints
                      «مستمر» / «ongoing» on a paper a customer receives; both move together.

                      ⛔ AND `ClaimCard` IS A THIRD SITE THAT IS ALREADY RIGHT — do not «finish the
                      sweep» into it. Its label is `claimCoverageInForce` «نسخة التغطية السارية:
                      {from} ← {to}» with `claimCoverageOpenEnd` «مفتوحة», which names the coverage
                      VERSION and says that version is open — a true statement about the chain,
                      not a claim about when the cover ends. ⚠️ And its payload carries no expiry
                      date to borrow (`claim-api.ts`'s `coverage` is `scheduleId` +
                      `effectiveFrom` + `effectiveTo`), so changing it would widen a wire for a
                      screen no ruling names. */}
                  {s.effectiveTo
                    ? ` – ${formatDate(s.effectiveTo, language)}`
                    : policy.expiryDate
                      ? ` – ${formatDate(policy.expiryDate, language)}`
                      : ` – ${t('policySectionScheduleOngoing')}`}
                  {' · '}
                  {t('policySectionNamedPerils')}{' '}
                  {s.namedPerils.join(', ') || '—'}
                  {' · '}
                  {t('policySectionExtensions')}{' '}
                  {s.extensions.join(', ') || '—'}
                </div>
              ))}
              <button
                type="button"
                onClick={() => void downloadDocument(policy.id)}
                style={{ ...buttonStyle, width: 'auto', marginTop: '0.4rem' }}
              >
                {t('policyDownloadScheduleButton')}
              </button>
              <button
                type="button"
                onClick={() => void downloadCertificate(policy.id)}
                style={{
                  ...buttonStyle,
                  width: 'auto',
                  marginTop: '0.4rem',
                  marginInlineStart: '0.5rem',
                }}
              >{t('policyDownloadCertificate')}</button>
            </div>
          ) : null}

          {policy.documents.length > 0 ? (
            <div style={{ marginTop: '0.8rem' }}>
              <p style={{ fontWeight: 600 }}>{t('policyElectronicFileHeading')}</p>
              <ul style={{ margin: '0.3rem 0' }}>
                {policy.documents.map((d) => (
                  <li key={d.id} style={{ fontSize: '0.9rem' }}>
                    {t(ENUM_LABEL.DocumentCategory[d.category])} · {t(ENUM_LABEL.DataClassification[d.classification])} · <bdi>{d.fileName}</bdi> (v{d.versionNumber}){' '}
                    {canOpenPapers || !isFileStored(d) ? (
                      <PaperOpen
                        doc={d}
                        fetchPaper={() => downloadStoredDocument(d.id)}
                        testId={`policy-paper-open-${d.id}`}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {isPlacement && policy.status !== 'PLACEMENT_CONFIRMED' ? (
            /* 🔴 WALK 2 ROW 14 — see `documentRowLabels` above for why the rule moved. */
            <ActForm
              labels={documentRowLabels(attachDocs, t)}
              onValidSubmit={() =>
                void run(async () => {
                  await attachPolicyDocuments(policy.id, filedPapers(attachDocs));
                  setAttachDocs([emptyDocRow()]);
                })
              }
              submitLabel={t('policyAttachDocsButton')}
              busy={busy}
              style={{ marginTop: '0.8rem' }}
              submitTestId="policy-attach-docs"
            >
              <p style={{ fontWeight: 600 }}>{t('policyAttachDocumentHeading')}</p>
              <DocumentRowsEditor
                rows={attachDocs}
                setRows={setAttachDocs}
                required
              />
            </ActForm>
          ) : null}

          {policy.checking ? (
            <div
              style={{
                marginTop: '0.8rem',
                padding: '0.6rem',
                borderInlineStart: `3px solid ${
                  policy.checking.discrepancyFound
                    ? 'var(--danger-ink)'
                    : 'var(--success-ink)'
                }`,
              }}
            >
              <p style={{ fontWeight: 600, margin: 0 }}>
                {t('policyQcResultLabel')}{' '}
                {policy.checking.discrepancyFound
                  ? t('policyQcDiscrepancyBlocked')
                  : t('policyQcVerified')}
              </p>
              {/*
                MESSAGE 60 §1 ITEM 2 — the result, line by line, off the server's own per-item
                payload. `discrepancyDetail` is GONE from this screen: it is a semicolon-joined
                ENGLISH prose blob assembled for the professional-indemnity risk register, and it
                was printed verbatim on an Arabic screen. The record keeps it; the reader gets the
                table it was assembled from.
              */}
              <PolicyCheckResult
                checklist={policy.checking.checklist}
                testId="policy-check-result"
              />
              {policy.checking.discrepancyLoggedAsPiRiskEvent ? (
                <p style={{ margin: '0.3rem 0', fontSize: '0.85rem', opacity: 0.75 }}>{t('policyPiRiskEventLogged')}</p>
              ) : null}
              {/* Part 4 step 5 — the four-eyes check on a policy is exactly the place a reader must
                  be able to see that there were not four eyes. Shared renderer, so this sentence
                  reads the same here as on the endorsement's refund. */}
              <CombinedDutyOnRecord
                act={policy.checking.combinedDutyAct}
                testId="combined-duty-policy-checking"
              />
              <p style={{ margin: '0.3rem 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                {/* OWNER DECISION 153 §٢ row ٧ as amended by DECISION 157 table أ: the
                    EMPLOYEE'S NAME and the date, in one sentence. ⛔ `checkedByUserId` is not
                    rendered — 153 §٦ criterion 4 — and the name comes from the wire, resolved
                    server-side through `displayNameForUserId`. */}
                {t('policySectionCheckedBy', {
                  name: policy.checking.checkedByName ?? '—',
                  date: policy.checking.checkedAt
                    ? formatDateTime(policy.checking.checkedAt, language)
                    : '—',
                })}
              </p>
            </div>
          ) : null}

          <PolicyCheckingBlock
            policy={policy}
            canCheck={canCheck}
            // BOTH reloads, not just the opportunity: the check moves the
            // policy's own status, and this section holds its own copy. The
            // parent's `run()` helper did the `load()` half implicitly, and
            // dropping it left the discrepancy block and the delivery form
            // rendering against a stale policy — which rfq.spec.ts caught.
            onChecked={async () => {
              await load();
              onOpportunityChanged();
            }}
          />

          {policy.delivery ? (
            <div style={{ marginTop: '0.8rem' }}>
              <p style={{ fontWeight: 600 }}>{t('policyDeliveryHeading')}</p>
              <p style={{ fontSize: '0.9rem', margin: '0.3rem 0' }}>
                {/* DECISION 157 table ب row ٢-٦ and DECISION 153 §٢ row ٨. */}
                {t(ENUM_LABEL.DeliveryMethod[policy.delivery.method])}
                {' · '}
                {t('policySectionDeliveryRecipient', {
                  name: policy.delivery.recipient,
                })}
                {' · '}
                {formatDate(policy.delivery.deliveredAt, language)}
                {' · '}
                {policy.delivery.receiptAcknowledgedAt
                  ? t('policySectionReceiptAcknowledged', {
                      date: formatDate(policy.delivery.receiptAcknowledgedAt, language),
                    })
                  : t('policyAwaitingAcknowledgement')}
              </p>
              {canDeliver && !policy.delivery.receiptAcknowledgedAt ? (
                <button
                  type="button"
                  disabled={busy}
                  style={{ ...buttonStyle, width: 'auto' }}
                  onClick={() =>
                    void run(async () => {
                      await acknowledgePolicyReceipt(policy.id);
                      onOpportunityChanged();
                    })
                  }
                >{t('policyAcknowledgeReceiptButton')}</button>
              ) : null}
            </div>
          ) : null}

          {canDeliver && !policy.delivery && policy.status === 'VERIFIED' ? (
            /* 🔴 WALK 2 ROW 14 — and the two-character floor moves to `minLength`. */
            <ActForm
              labels={{ recipient: t('policyDeliveryRecipientLabel') }}
              onValidSubmit={() =>
                void run(async () => {
                  await recordPolicyDelivery(policy.id, {
                    method: deliveryMethod,
                    recipient: deliveryRecipient.trim(),
                  });
                  onOpportunityChanged();
                })
              }
              submitLabel={t('policyRecordDeliveryButton')}
              busyLabel={t('policyIssuingButton')}
              busy={busy}
              style={{ marginTop: '0.8rem', maxWidth: '30rem' }}
              submitTestId="policy-record-delivery"
            >
              <strong>{t('policyRecordDeliveryButtonText')}</strong>
              <div style={quoteFieldStyle}>
                <label htmlFor="del-method">{t('financeMethodLabel')}</label>
                <Select
                  id="del-method"
                  value={deliveryMethod}
                  onChange={(e) =>
                    setDeliveryMethod(e.target.value as DeliveryMethod)
                  }
                >
                  {DELIVERY_METHOD_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {t(DELIVERY_METHOD_LABEL_KEY[o.value])}
                    </option>
                  ))}
                </Select>
              </div>
              <div style={quoteFieldStyle}>
                <label htmlFor="del-recipient">{t('policyDeliveryRecipientLabel')}</label>
                <input
                  id="del-recipient"
                  name="recipient"
                  required
                  minLength={2}
                  value={deliveryRecipient}
                  maxLength={200}
                  placeholder={t('policyDeliveryRecipientPlaceholder')}
                  onChange={(e) => setDeliveryRecipient(e.target.value)}
                />
              </div>
            </ActForm>
          ) : null}
        </div>
      )}
      {screening.panel}
    </section>
  );
}
