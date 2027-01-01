'use client';

import { useCallback, useEffect, useState } from 'react';

import { dateBoxValue } from '../../lib/i18n/format';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  checkPolicyIssuance,
  getIssuanceLists,
  recordPolicyIssuance,
  type IssuanceCheck,
  type IssuanceLists,
  type Policy,
  type RecordPolicyIssuanceInput,
} from '../../lib/policy/policy-api';
import {
  contractPayload,
  EMPTY_CONTRACT,
  EMPTY_PERSON,
  emptyIssuanceForm,
  issuanceBlockedReason,
  issuanceSchedulePayload,
  personsPayload,
  type ContractForm,
  type PeopleForm,
  type PolicyIssuanceForm,
} from '../../lib/policy/policy-issuance-form';
import { MandateReasonField } from '../mandate/MandateReasonField';
import { useScreeningWarningGate } from '../module15/ScreeningWarningGate';
import {
  Button,
  ErrorState,
  Field,
  Form,
  FormCell,
  FormSection,
  SidePanel,
  Skeleton,
  TextInput,
} from '../ui';
import { DateField } from '../ui/DateField';
import {
  ContractContentFields,
  contractLabels,
  PeopleFields,
  peopleLabels,
} from './ContractFields';
import { contractStackStyle } from './contract.styles';
import { CoverageRows } from './CoverageRows';
import {
  DocumentRowsEditor,
  emptyDocRow,
  filedPapers,
  type DocumentRow,
} from './DocumentRowsEditor';
import {
  IssuanceCheckStep,
  needsAnAnswer,
  type IssuanceReasons,
} from './IssuanceCheckStep';
import { checkBlockedReasonStyle } from './policy-check.styles';

/**
 * WHAT THE COMPANY ISSUED, TRANSCRIBED ONCE (module 7 items 9–14).
 *
 * ⛔ Nothing is prefilled but the period the placement already has: a default here is an assertion about
 * an insurer's document that a reader who scrolls past it signs (walk 2 row 34).
 *
 * The panel has two steps. The form; then, only where there is something to answer, what the policy
 * lacks and which policies it resembles. The form keeps what was typed when the panel is closed.
 */
export function IssuanceForm({
  policy,
  open,
  onClose,
  onIssued,
}: {
  policy: Policy;
  open: boolean;
  onClose: () => void;
  onIssued: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const screening = useScreeningWarningGate();
  const [lists, setLists] = useState<IssuanceLists | null>(null);
  const [listsFailed, setListsFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<IssuanceCheck | null>(null);

  const [policyNumber, setPolicyNumber] = useState('');
  const [issuedPremium, setIssuedPremium] = useState('');
  const [inceptionDate, setInceptionDate] = useState(() =>
    dateBoxValue(policy.inceptionDate),
  );
  const [expiryDate, setExpiryDate] = useState(() =>
    dateBoxValue(policy.expiryDate),
  );
  const [coverage, setCoverage] =
    useState<PolicyIssuanceForm>(emptyIssuanceForm);
  const [contract, setContract] = useState<ContractForm>(EMPTY_CONTRACT);
  const [people, setPeople] = useState<PeopleForm>({
    insured: { ...EMPTY_PERSON },
    lifeInsured: [],
    beneficiaries: [],
  });
  const [papers, setPapers] = useState<DocumentRow[]>([emptyDocRow()]);
  const [mandateReason, setMandateReason] = useState('');

  const labels = {
    policyNumber: t('policyPolicyNumberLabel'),
    issuedPremium: t('policyIssuedPremiumLabel'),
    inceptionDate: t('m7IssueFrom'),
    expiryDate: t('m7IssueTo'),
    mandateReason: t('m4ReasonLabel'),
    ...contractLabels(t),
    ...peopleLabels(people, t),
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
    if (!open || lists !== null) return;
    void (async () => {
      await loadLists();
    })();
  }, [open, lists, loadLists]);

  const input = (): RecordPolicyIssuanceInput => ({
    policyNumber: policyNumber.trim(),
    issuedPremium: issuedPremium.trim(),
    inceptionDate,
    expiryDate,
    mandateReason: mandateReason.trim() || undefined,
    schedule: issuanceSchedulePayload(coverage),
    content: contractPayload(contract),
    parties: personsPayload(people),
    documents: filedPapers(papers),
  });

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    errors.clear();
    try {
      await fn();
    } catch (err) {
      // The refusal is about what the form says, so the form is what the reader is shown.
      setCheck(null);
      errors.capture(err, 'policyActionError');
    } finally {
      setBusy(false);
    }
  }

  /** The customer's screening is asked last: it warns and never stops the issuing (decision 235/3). */
  function issue(reasons: IssuanceReasons) {
    void screening.ask(policy.customerId, (screeningWarningReason) => {
      void act(async () => {
        await recordPolicyIssuance(policy.id, {
          ...input(),
          ...reasons,
          ...(screeningWarningReason ? { screeningWarningReason } : {}),
        });
        await onIssued();
      });
    });
  }

  const submit = () =>
    void act(async () => {
      const found = await checkPolicyIssuance(policy.id, input());
      if (needsAnAnswer(found)) setCheck(found);
      else issue({});
    });

  const blocked = issuanceBlockedReason(coverage);
  const blockedText =
    blocked === null
      ? undefined
      : t(
          blocked === 'duplicateName'
            ? 'policyIssuanceDuplicateItem'
            : 'policyQcBlockedBlankRow',
        );

  const form = (given: IssuanceLists) => (
    <Form
      labels={labels}
      serverError={errors.fieldError}
      style={contractStackStyle}
      onValidSubmit={submit}
      data-policy-issuance-form="true"
    >
      <FormSection title={t('m7IssueTerms')}>
        <FormCell span={6}>
          <Field
            name="policyNumber"
            label={t('policyPolicyNumberLabel')}
            required
          >
            {(props) => (
              <TextInput
                {...props}
                name="policyNumber"
                required
                minLength={2}
                value={policyNumber}
                onChange={(e) => setPolicyNumber(e.target.value)}
              />
            )}
          </Field>
        </FormCell>
        <FormCell span={6}>
          <Field
            name="issuedPremium"
            label={t('policyIssuedPremiumLabel')}
            required
          >
            {(props) => (
              <TextInput
                {...props}
                name="issuedPremium"
                required
                inputMode="decimal"
                value={issuedPremium}
                onChange={(e) => setIssuedPremium(e.target.value)}
              />
            )}
          </Field>
        </FormCell>
        <FormCell span={6}>
          <DateField
            name="inceptionDate"
            label={t('m7IssueFrom')}
            required
            value={inceptionDate}
            onChange={setInceptionDate}
            testId="issue-inception"
          />
        </FormCell>
        <FormCell span={6}>
          <DateField
            name="expiryDate"
            label={t('m7IssueTo')}
            hint={t('m7IssueToHint')}
            required
            min={inceptionDate || undefined}
            value={expiryDate}
            onChange={setExpiryDate}
            testId="issue-expiry"
          />
        </FormCell>
      </FormSection>

      <FormSection
        title={t('m7IssueCoverage')}
        description={t('m7IssueCoverageHint')}
        data-issuance-section="coverage"
      >
        <CoverageRows
          value={coverage}
          onChange={setCoverage}
          terms={given.coverageTerms}
        />
      </FormSection>

      <ContractContentFields value={contract} onChange={setContract} />
      <PeopleFields
        value={people}
        onChange={setPeople}
        customerName={policy.customer?.legalName ?? null}
        mayHaveAnInsuredLife={given.mayHaveAnInsuredLife}
      />

      <FormSection title={t('policyIssuedDocumentsHeading')}>
        <FormCell>
          <DocumentRowsEditor
            rows={papers}
            setRows={setPapers}
            formAddress={`/policies/${policy.id}`}
          />
        </FormCell>
      </FormSection>

      <MandateReasonField
        operation="ISSUE_POLICY"
        subjectId={policy.id}
        value={mandateReason}
        onChange={setMandateReason}
      />
      {/*
        A property of the ROWS, not of one box — a mandatory group with nothing in it, or two rows of
        one name — so no `required` can say it and the button does.
      */}
      {blockedText ? (
        <p
          id="pol-issuance-blocked"
          style={checkBlockedReasonStyle}
          data-issuance-blocked={blocked}
        >
          {blockedText}
        </p>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        disabled={busy || screening.asking || blocked !== null}
        disabledReason={blockedText}
        aria-describedby={blocked ? 'pol-issuance-blocked' : undefined}
        data-policy-issue-submit=""
      >
        {busy ? t('policyIssuingButton') : t('policyIssueButton')}
      </Button>
    </Form>
  );

  return (
    <>
      <SidePanel
        open={open}
        heading={
          check === null
            ? t('policyRecordIssuanceHeading')
            : t('m7IssueCheckHeading')
        }
        closeLabel={t('commonClose')}
        onClose={onClose}
        error={errors.banner}
        testId="policy-issuance-panel"
      >
        {check !== null ? (
          <IssuanceCheckStep
            check={check}
            busy={busy || screening.asking}
            onBack={() => setCheck(null)}
            onContinue={issue}
          />
        ) : listsFailed ? (
          <ErrorState
            title={t('m7IssueListsError')}
            action={
              <Button size="sm" onClick={() => void loadLists()}>
                {t('m12cRetry')}
              </Button>
            }
          />
        ) : lists === null ? (
          <Skeleton height="16rem" />
        ) : (
          form(lists)
        )}
      </SidePanel>
      {screening.panel}
    </>
  );
}
