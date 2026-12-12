'use client';

import { useCallback, useEffect, useState } from 'react';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { PolicyCheckingBlock } from './PolicyCheckingBlock';
import { PolicyCheckResult } from './PolicyCheckResult';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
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

/** `DELIVERY_METHOD_OPTIONS` carries an English `label` alongside each value;
 *  the select rendered it directly. The value is the contract with the API, the
 *  label is copy — so the copy moves here and the option list keeps its shape. */
const DELIVERY_METHOD_LABEL_KEY: Record<DeliveryMethod, TranslationKey> = {
  email: 'policyDeliveryMethodEmail',
  portal: 'policyDeliveryMethodPortal',
  courier: 'policyDeliveryMethodCourier',
  in_person: 'policyDeliveryMethodInPerson',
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

function emptyDocRow(): PolicyDocumentInput {
  return { category: 'POLICY', classification: 'CONFIDENTIAL', fileName: '', storageRef: '' };
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  if (text.trim().length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function splitList(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function DocumentRowsEditor({
  rows,
  setRows,
}: {
  rows: PolicyDocumentInput[];
  setRows: (rows: PolicyDocumentInput[]) => void;
}) {
  const { t } = useLanguage();
  function update(i: number, patch: Partial<PolicyDocumentInput>) {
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
          <select
            aria-label={t('policyDocCategoryAria', { n: i + 1 })}
            value={row.category}
            onChange={(e) => update(i, { category: e.target.value as DocumentCategory })}
          >
            {DOCUMENT_CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {t(ENUM_LABEL.DocumentCategory[c])}
              </option>
            ))}
          </select>
          <select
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
          </select>
          <input
            aria-label={t('policyDocFileNameAria', { n: i + 1 })}
            placeholder={t('policyDocFileNamePlaceholder')}
            value={row.fileName}
            onChange={(e) => update(i, { fileName: e.target.value })}
          />
          <input
            aria-label={t('policyDocStorageRefAria', { n: i + 1 })}
            placeholder={t('policyDocStorageRefPlaceholder')}
            value={row.storageRef}
            onChange={(e) => update(i, { storageRef: e.target.value })}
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
  const [busy, setBusy] = useState(false);

  const [inceptionDate, setInceptionDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  const [policyNumber, setPolicyNumber] = useState('');
  const [issuedPremium, setIssuedPremium] = useState('');
  const [limitsText, setLimitsText] = useState('{\n  "buildings": "5000000.000"\n}');
  const [sumsInsuredText, setSumsInsuredText] = useState('{\n  "total": "5000000.000"\n}');
  const [namedPerilsText, setNamedPerilsText] = useState('fire, flood, theft');
  const [extensionsText, setExtensionsText] = useState('');
  const [issuanceDocs, setIssuanceDocs] = useState<PolicyDocumentInput[]>([
    emptyDocRow(),
  ]);

  const [attachDocs, setAttachDocs] = useState<PolicyDocumentInput[]>([emptyDocRow()]);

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

  const limits = parseJsonObject(limitsText);
  const sumsInsured = parseJsonObject(sumsInsuredText);
  const issuanceReady =
    policyNumber.trim().length >= 2 &&
    issuedPremium.trim().length > 0 &&
    limits !== null &&
    sumsInsured !== null;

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
          <div style={{ marginTop: '1rem', maxWidth: '30rem' }}>
            <div style={quoteFieldStyle}>
              <label htmlFor="pol-inception">{t('policyInceptionDateLabel')}</label>
              <input
                id="pol-inception"
                type="date"
                value={inceptionDate}
                onChange={(e) => setInceptionDate(e.target.value)}
              />
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="pol-expiry">{t('policyExpiryDateLabel')}</label>
              <input
                id="pol-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
            </div>
            <button
              type="button"
              disabled={busy || inceptionDate.trim().length === 0}
              style={{ ...buttonStyle, width: 'auto' }}
              onClick={() =>
                void run(async () => {
                  await placePolicy({
                    opportunityId: opportunity.id,
                    inceptionDate,
                    expiryDate: expiryDate.trim() || undefined,
                  });
                  onOpportunityChanged();
                })
              }
            >
              {busy ? t('policyPlacingButton') : t('policyPlaceButton')}
            </button>
          </div>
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
                <bdi>{policy.policyNumber}</bdi>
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
            <div style={{ marginTop: '0.8rem', maxWidth: '36rem' }}>
              <strong>{t('policyRecordIssuanceHeading')}</strong>
              <div style={quoteFieldStyle}>
                <label htmlFor="pol-number">{t('policyPolicyNumberLabel')}</label>
                <input
                  id="pol-number"
                  value={policyNumber}
                  onChange={(e) => setPolicyNumber(e.target.value)}
                />
              </div>
              <div style={quoteFieldStyle}>
                <label htmlFor="pol-issued-premium">{t('policyIssuedPremiumLabel')}</label>
                <input
                  id="pol-issued-premium"
                  inputMode="decimal"
                  placeholder="118500.000"
                  value={issuedPremium}
                  onChange={(e) => setIssuedPremium(e.target.value)}
                />
              </div>
              <div style={quoteFieldStyle}>
                <label htmlFor="pol-limits">{t('policyLimitsLabel')}</label>
                <textarea
                  id="pol-limits"
                  rows={3}
                  value={limitsText}
                  onChange={(e) => setLimitsText(e.target.value)}
                />
                {limits === null ? (
                  <span style={{ ...errorStyle, fontSize: '0.8rem' }}>{t('policyMustBeJsonObject')}</span>
                ) : null}
              </div>
              <div style={quoteFieldStyle}>
                <label htmlFor="pol-sums-insured">{t('policySumsInsuredLabel')}</label>
                <textarea
                  id="pol-sums-insured"
                  rows={3}
                  value={sumsInsuredText}
                  onChange={(e) => setSumsInsuredText(e.target.value)}
                />
                {sumsInsured === null ? (
                  <span style={{ ...errorStyle, fontSize: '0.8rem' }}>{t('policyMustBeJsonObject')}</span>
                ) : null}
              </div>
              <div style={quoteFieldStyle}>
                <label htmlFor="pol-perils">{t('policyNamedPerilsLabel')}</label>
                <input
                  id="pol-perils"
                  value={namedPerilsText}
                  onChange={(e) => setNamedPerilsText(e.target.value)}
                />
              </div>
              <div style={quoteFieldStyle}>
                <label htmlFor="pol-extensions">{t('policyExtensionsLabel')}</label>
                <input
                  id="pol-extensions"
                  value={extensionsText}
                  onChange={(e) => setExtensionsText(e.target.value)}
                />
              </div>
              <p style={{ fontWeight: 600, marginTop: '0.6rem' }}>{t('policyIssuedDocumentsHeading')}</p>
              <DocumentRowsEditor rows={issuanceDocs} setRows={setIssuanceDocs} />
              <button
                type="button"
                disabled={busy || !issuanceReady}
                style={{ ...buttonStyle, width: 'auto', marginTop: '0.6rem' }}
                onClick={() =>
                  void run(() =>
                    recordPolicyIssuance(policy.id, {
                      policyNumber: policyNumber.trim(),
                      issuedPremium: issuedPremium.trim(),
                      schedule: {
                        limits: limits ?? {},
                        sumsInsured: sumsInsured ?? {},
                        namedPerils: splitList(namedPerilsText),
                        extensions: splitList(extensionsText),
                      },
                      documents: issuanceDocs.filter(
                        (d) => d.fileName.trim().length > 0 && d.storageRef.trim().length > 0,
                      ),
                    }),
                  )
                }
              >
                {busy ? t('policyIssuingButton') : t('policyIssueButton')}
              </button>
            </div>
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
                    {t(ENUM_LABEL.DocumentCategory[d.category])} · {t(ENUM_LABEL.DataClassification[d.classification])} · {d.fileName} (v{d.versionNumber})
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {isPlacement && policy.status !== 'PLACEMENT_CONFIRMED' ? (
            <div style={{ marginTop: '0.8rem' }}>
              <p style={{ fontWeight: 600 }}>{t('policyAttachDocumentHeading')}</p>
              <DocumentRowsEditor rows={attachDocs} setRows={setAttachDocs} />
              <button
                type="button"
                disabled={
                  busy ||
                  attachDocs.every(
                    (d) => d.fileName.trim().length === 0 || d.storageRef.trim().length === 0,
                  )
                }
                style={{ ...buttonStyle, width: 'auto', marginTop: '0.4rem' }}
                onClick={() =>
                  void run(async () => {
                    await attachPolicyDocuments(
                      policy.id,
                      attachDocs.filter(
                        (d) =>
                          d.fileName.trim().length > 0 && d.storageRef.trim().length > 0,
                      ),
                    );
                    setAttachDocs([emptyDocRow()]);
                  })
                }
              >
                {t('policyAttachDocsButton')}
              </button>
            </div>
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
            <div style={{ marginTop: '0.8rem', maxWidth: '30rem' }}>
              <strong>{t('policyRecordDeliveryButtonText')}</strong>
              <div style={quoteFieldStyle}>
                <label htmlFor="del-method">{t('financeMethodLabel')}</label>
                <select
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
                </select>
              </div>
              <div style={quoteFieldStyle}>
                <label htmlFor="del-recipient">{t('policyDeliveryRecipientLabel')}</label>
                <input
                  id="del-recipient"
                  value={deliveryRecipient}
                  maxLength={200}
                  placeholder={t('policyDeliveryRecipientPlaceholder')}
                  onChange={(e) => setDeliveryRecipient(e.target.value)}
                />
              </div>
              <button
                type="button"
                disabled={busy || deliveryRecipient.trim().length < 2}
                style={{ ...buttonStyle, width: 'auto' }}
                onClick={() =>
                  void run(async () => {
                    await recordPolicyDelivery(policy.id, {
                      method: deliveryMethod,
                      recipient: deliveryRecipient.trim(),
                    });
                    onOpportunityChanged();
                  })
                }
              >
                {busy ? t('policyIssuingButton') : t('policyRecordDeliveryButton')}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
