'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

import {
  ENDORSEMENT_CHANGE_TYPE_OPTIONS,
  requestEndorsement,
  type EndorsementChangeType,
} from '../../lib/endorsement/endorsement-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  getIssuanceLists,
  type IssuanceLists,
  type Policy,
} from '../../lib/policy/policy-api';
import {
  beneficiariesPayload,
  coverageFormFrom,
  EMPTY_PERSON,
  emptyIssuanceForm,
  issuanceBlockedReason,
  issuanceSchedulePayload,
  type PersonRow,
} from '../../lib/policy/policy-issuance-form';
import { MandateReasonField } from '../mandate/MandateReasonField';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { PaperUpload } from '../paper/PaperUpload';
import {
  ActForm,
  Button,
  Field,
  FormCell,
  FormSection,
  SidePanel,
  TextInput,
} from '../ui';
import { DateField } from '../ui/DateField';
import { Select } from '../ui/Select';
import { PersonList, peopleLabels } from './ContractFields';
import { contractQuietStyle, contractStackStyle } from './contract.styles';
import { CoverageRows } from './CoverageRows';

/** The two kinds whose whole point is the cover; every other kind may change it and need not. */
const CHANGES_THE_COVER = new Set<EndorsementChangeType>([
  'sum_insured_increase',
  'coverage_amendment',
]);

/**
 * AN ENDORSEMENT, WITH WHAT IT CHANGES (module 7 items 10 and 11). The new terms or the new beneficiary
 * are written here, because from its date it is the endorsement that counts (Insurance Contracts Law,
 * art. 8) — a request that said only «coverage amendment» left the policy showing the old terms.
 */
export function EndorsementRequestPanel({
  policy,
  onClose,
  onDone,
}: {
  policy: Policy;
  onClose: () => void;
  onDone: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const pathname = usePathname();
  const [lists, setLists] = useState<IssuanceLists | null>(null);
  const [listsFailed, setListsFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState<'POSITIVE' | 'NEGATIVE'>('POSITIVE');
  const [changeType, setChangeType] = useState<EndorsementChangeType>(
    'sum_insured_increase',
  );
  const [premiumAmount, setPremiumAmount] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [coverToo, setCoverToo] = useState(false);
  const [coverage, setCoverage] = useState(() => {
    const today = policy.schedules.find((s) => s.inForceToday);
    return today ? coverageFormFrom(today) : emptyIssuanceForm();
  });
  const [beneficiaries, setBeneficiaries] = useState<PersonRow[]>([
    { ...EMPTY_PERSON },
  ]);
  const [notice, setNotice] = useState<UploadedPaper | null>(null);
  const [mandateReason, setMandateReason] = useState('');

  const newBeneficiary = changeType === 'change_beneficiary';
  const newCover =
    !newBeneficiary && (CHANGES_THE_COVER.has(changeType) || coverToo);

  const labels = {
    premiumAmount: t('endorsementPremiumUnsigned'),
    effectiveFrom: t('endorsementEffectiveFromInputLabel'),
    changeType: t('endorsementChangeTypeLabel'),
    noticePaperId: t('m7EndNotice'),
    mandateReason: t('m4ReasonLabel'),
    ...peopleLabels({ lifeInsured: [], beneficiaries }, t),
  };
  const errors = useFieldErrors(labels);

  const loadLists = useCallback(async () => {
    setListsFailed(false);
    try {
      setLists(await getIssuanceLists(policy.id));
    } catch {
      setListsFailed(true);
    }
  }, [policy.id]);

  useEffect(() => {
    void (async () => {
      await loadLists();
    })();
  }, [loadLists]);

  const blocked = newCover ? issuanceBlockedReason(coverage) : null;

  async function submit() {
    setBusy(true);
    errors.clear();
    try {
      await requestEndorsement(policy.id, {
        type,
        changeType,
        premiumAmount: premiumAmount.trim(),
        effectiveFrom,
        mandateReason: mandateReason.trim() || undefined,
        ...(newCover
          ? { targetCoverage: issuanceSchedulePayload(coverage) }
          : {}),
        ...(newBeneficiary
          ? {
              newBeneficiaries: beneficiariesPayload(beneficiaries),
              noticePaperId: notice?.id,
            }
          : {}),
      });
      await onDone();
    } catch (err) {
      errors.capture(err, 'endorsementActionError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('endorsementRequestHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="endorsement-panel"
    >
      {/* The one paper of this panel is the notice of a new beneficiary: opened for one left behind,
          the panel shows that change, where its box stands. */}
      <OpenForUnsavedPaper
        onArrive={() => setChangeType('change_beneficiary')}
      />
      <ActForm
        labels={labels}
        serverError={errors.fieldError}
        onValidSubmit={submit}
        submitLabel={t('endorsementCreateButton')}
        busyLabel={t('endorsementRequesting')}
        busy={busy}
        blockedReason={
          blocked === null
            ? null
            : t(
                blocked === 'duplicateName'
                  ? 'policyIssuanceDuplicateItem'
                  : 'policyQcBlockedBlankRow',
              )
        }
        variant="primary"
        style={contractStackStyle}
        submitTestId="endorsement-request"
      >
        <Field
          label={t('endorsementChangeTypeLabel')}
          name="changeType"
          error={errors.fieldError('changeType')}
        >
          {(props) => (
            <Select
              {...props}
              name="changeType"
              value={changeType}
              onChange={(e) =>
                setChangeType(e.target.value as EndorsementChangeType)
              }
              data-testid="endorsement-change-type"
            >
              {ENDORSEMENT_CHANGE_TYPE_OPTIONS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(ENUM_LABEL.EndorsementChangeType[kind])}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('policyTypeLabel')}>
          {(props) => (
            <Select
              {...props}
              value={type}
              onChange={(e) =>
                setType(e.target.value as 'POSITIVE' | 'NEGATIVE')
              }
              data-testid="endorsement-type"
            >
              <option value="POSITIVE">{t('endorsementTypePositive')}</option>
              <option value="NEGATIVE">{t('endorsementTypeNegative')}</option>
            </Select>
          )}
        </Field>
        <Field
          label={t('endorsementPremiumUnsigned')}
          name="premiumAmount"
          required
          error={errors.fieldError('premiumAmount')}
        >
          {(props) => (
            <TextInput
              {...props}
              name="premiumAmount"
              required
              inputMode="decimal"
              value={premiumAmount}
              onChange={(e) => setPremiumAmount(e.target.value)}
              data-testid="endorsement-premium"
            />
          )}
        </Field>
        <DateField
          label={t('endorsementEffectiveFromInputLabel')}
          name="effectiveFrom"
          hint={t('endorsementEffectiveFromHint')}
          required
          value={effectiveFrom}
          onChange={setEffectiveFrom}
          error={errors.fieldError('effectiveFrom')}
          testId="endorsement-effective-from"
        />

        {newBeneficiary ? (
          <FormSection
            title={t('m7EndBeneficiaries')}
            description={t('m7EndBeneficiariesHint')}
          >
            <FormCell>
              <PersonList
                role="BENEFICIARY"
                rows={beneficiaries}
                onChange={setBeneficiaries}
              />
            </FormCell>
            <FormCell>
              <PaperUpload
                label={t('m7EndNotice')}
                name="noticePaperId"
                required={lists?.beneficiaryNeedsNotice ?? false}
                value={notice}
                onChange={setNotice}
                formAddress={`${pathname}?pane=endorsements`}
                testId="endorsement-notice"
              />
              {lists?.beneficiaryNeedsNotice ? (
                <p style={contractQuietStyle}>{t('m7EndNoticeHint')}</p>
              ) : null}
            </FormCell>
          </FormSection>
        ) : null}

        {newCover && lists ? (
          <FormSection
            title={t('m7EndCoverage')}
            description={t('m7EndCoverageHint')}
            data-testid="endorsement-coverage"
          >
            <CoverageRows
              value={coverage}
              onChange={setCoverage}
              terms={lists.coverageTerms}
            />
          </FormSection>
        ) : null}
        {listsFailed ? (
          <p role="alert" style={contractQuietStyle}>
            {t('m7IssueListsError')}{' '}
            <Button size="sm" variant="ghost" onClick={() => void loadLists()}>
              {t('m12cRetry')}
            </Button>
          </p>
        ) : null}
        {!newBeneficiary && !CHANGES_THE_COVER.has(changeType) ? (
          <div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCoverToo((was) => !was)}
              data-testid="endorsement-coverage-toggle"
            >
              {t(coverToo ? 'm7EndCoverageDrop' : 'm7EndCoverageAdd')}
            </Button>
          </div>
        ) : null}

        <MandateReasonField
          operation="REQUEST_ENDORSEMENT"
          subjectId={policy.id}
          value={mandateReason}
          onChange={setMandateReason}
        />
      </ActForm>
    </SidePanel>
  );
}
