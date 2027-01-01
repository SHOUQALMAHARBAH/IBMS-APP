'use client';

import { useState } from 'react';
import { CANCELLATION_BASIS_OPTIONS } from '../../lib/endorsement/endorsement-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  CompanyIssuedPolicy,
  CompanyNoticeInput,
} from '../../lib/gate/gate-policy-company-api';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { CheckRow, NoteField } from '../employee/staff-form';
import { PaperUpload } from '../paper/PaperUpload';
import { Button, Field, Form, Note, Select, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import {
  CompanyAmountField,
  CompanyCoverFields,
  coverLabels,
  type CoverForm,
} from './CompanyCoverFields';
import {
  cgPairStyle,
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
} from './company-gate.styles';
import { coverFigures, fils } from './company-words';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';

/** ⛔ Not a new beneficiary: that is the insured's own act, by his written notice. */
const KINDS = Object.entries(ENUM_LABEL.EndorsementChangeType).filter(
  ([kind]) => kind !== 'change_beneficiary' && kind !== 'cancellation',
);
const EFFECTS = [
  { value: 'POSITIVE', key: 'm17CnMoneyAdds' },
  { value: 'NEGATIVE', key: 'm17CnMoneyBack' },
  { value: 'ZERO', key: 'm17CnMoneyNone' },
] as const;

const coverOf = (policy: CompanyIssuedPolicy): CoverForm => ({
  sumsInsured: coverFigures(policy.sumsInsured),
  limits: coverFigures(policy.limits),
  namedPerils: [...(policy.namedPerils ?? [])],
  extensions: [...(policy.extensions ?? [])],
  deductible: '',
  exclusions: '',
  conditions: '',
});

/** MODULE 17 — the company begins a cancellation or a change of a policy it issued. */
export function CompanyNoticeForm({
  policy,
  busy,
  onSend,
}: {
  policy: CompanyIssuedPolicy;
  busy: boolean;
  onSend: (body: CompanyNoticeInput) => void;
}) {
  const { t, language } = useLanguage();
  const [kind, setKind] = useState('');
  const [effect, setEffect] = useState('');
  const [basis, setBasis] = useState('');
  const [from, setFrom] = useState('');
  const [reason, setReason] = useState('');
  const [number, setNumber] = useState('');
  const [premium, setPremium] = useState('');
  const [taxes, setTaxes] = useState('');
  const [fees, setFees] = useState('');
  const [newCover, setNewCover] = useState(false);
  const [cover, setCover] = useState<CoverForm>(() => coverOf(policy));
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [uploading, setUploading] = useState(false);

  const cancels = kind === 'cancellation';
  const movesMoney = cancels || effect === 'POSITIVE' || effect === 'NEGATIVE';
  const back = cancels || effect === 'NEGATIVE';
  const premiumLabel = t(back ? 'm19CiBackPremium' : 'm19CiAddedPremium');
  const text = (value: string) => value.trim() || undefined;

  function send() {
    if (paper === null) return;
    onSend({
      changeType: kind,
      direction: cancels ? undefined : effect,
      basis: cancels ? basis : undefined,
      effectiveFrom: from,
      reason: reason.trim(),
      endorsementNumber: text(number),
      ...(movesMoney
        ? {
            premium: premium.trim(),
            taxes: text(taxes),
            fees: text(fees),
          }
        : {}),
      newCoverage:
        !cancels && newCover
          ? {
              sumsInsured: cover.sumsInsured,
              limits: cover.limits.map((l) => ({
                code: l.code.trim(),
                amount: l.amount.trim(),
              })),
              namedPerils: cover.namedPerils,
              extensions: cover.extensions,
            }
          : undefined,
      paperId: paper.id,
    });
  }

  return (
    <Form
      labels={{
        kind: t('m17CnKind'),
        effect: t('m17CnMoney'),
        basis: t('endorsementCancellationBasisLabel'),
        effectiveFrom: t('m19CiChangeFrom'),
        noticeReason: t('m17CnReason'),
        endorsementNumber: t('m17CnNumber'),
        premium: premiumLabel,
        taxes: t('m19CoPrTaxes'),
        fees: t('m19CoPrFees'),
        noticeFile: t('m17CnPaper'),
        ...coverLabels(cover, policy.coverage, language, t),
      }}
      onValidSubmit={send}
      style={cgPanelFormStyle}
      data-testid="company-notice-form"
    >
      <p style={cgQuietStyle}>{t('m17CnBeginHint')}</p>
      <Field label={t('m17CnKind')} name="kind" required>
        {(fp) => (
          <Select
            {...fp}
            name="kind"
            required
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            data-testid="company-notice-kind"
          >
            <option value="">{t('m17CnChoose')}</option>
            <option value="cancellation">{t('m19CiChangeCancel')}</option>
            {KINDS.map(([value, key]) => (
              <option key={value} value={value}>
                {t(key)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {cancels ? (
        <Field
          label={t('endorsementCancellationBasisLabel')}
          name="basis"
          required
        >
          {(fp) => (
            <Select
              {...fp}
              name="basis"
              required
              value={basis}
              onChange={(e) => setBasis(e.target.value)}
              data-testid="company-notice-basis"
            >
              <option value="">{t('m17CnChoose')}</option>
              {CANCELLATION_BASIS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : kind === '' ? null : (
        <Field label={t('m17CnMoney')} name="effect" required>
          {(fp) => (
            <Select
              {...fp}
              name="effect"
              required
              value={effect}
              onChange={(e) => setEffect(e.target.value)}
              data-testid="company-notice-effect"
            >
              <option value="">{t('m17CnChoose')}</option>
              {EFFECTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.key)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <DateField
        label={t('m19CiChangeFrom')}
        name="effectiveFrom"
        required
        value={from}
        onChange={setFrom}
        testId="company-notice-from"
      />
      <NoteField
        label={t('m17CnReason')}
        hint={t('m17CnReasonHint')}
        name="noticeReason"
        required
        minLength={GATE_REASON_MIN_LENGTH}
        value={reason}
        onChange={setReason}
        testId="company-notice-reason"
      />
      {movesMoney ? (
        <>
          <div style={cgPairStyle}>
            <CompanyAmountField
              label={premiumLabel}
              name="premium"
              required
              value={premium}
              onChange={setPremium}
            />
            <CompanyAmountField
              label={t('m19CoPrTaxes')}
              name="taxes"
              value={taxes}
              onChange={setTaxes}
            />
            <CompanyAmountField
              label={t('m19CoPrFees')}
              name="fees"
              value={fees}
              onChange={setFees}
            />
          </div>
          <p style={cgPlainTextStyle} data-testid="company-notice-total">
            {t('m19CoPrTotal')}:{' '}
            <strong>
              <bdi>
                {formatMoney(
                  ((fils(premium) + fils(taxes) + fils(fees)) / 1000).toFixed(
                    3,
                  ),
                  language,
                )}
              </bdi>
            </strong>
          </p>
        </>
      ) : null}
      <Field label={t('m17CnNumber')} name="endorsementNumber">
        {(fp) => (
          <TextInput
            {...fp}
            name="endorsementNumber"
            dir="ltr"
            maxLength={120}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        )}
      </Field>
      {!cancels && kind !== '' ? (
        <CheckRow
          checked={newCover}
          onChange={setNewCover}
          testId="company-notice-cover"
        >
          {t('m17CnCoverChanges')}
        </CheckRow>
      ) : null}
      {!cancels && newCover ? (
        <>
          <p style={cgQuietStyle}>{t('m17CnCoverHint')}</p>
          <CompanyCoverFields
            value={cover}
            onChange={(patch) => setCover((prev) => ({ ...prev, ...patch }))}
            lists={policy.coverage}
            required
            coverOnly
          />
        </>
      ) : null}
      <PaperUpload
        label={t('m17CnPaper')}
        name="noticeFile"
        required
        value={paper}
        onChange={setPaper}
        onBusyChange={setUploading}
        formAddress={`/company-gate?pane=policies&policy=${policy.id}`}
        testId="company-notice-file"
      />
      {uploading ? <Note tone="info">{t('m19CiFileOnItsWay')}</Note> : null}
      <div data-act-submit="">
        <Button
          type="submit"
          variant="primary"
          disabled={busy || uploading}
          data-testid="company-notice-send"
        >
          {t('m17CnSend')}
        </Button>
      </div>
    </Form>
  );
}
