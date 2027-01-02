'use client';

import { useCallback, useEffect, useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  correctIssuedCover,
  getIssuanceLists,
  type IssuanceLists,
  type Policy,
} from '../../lib/policy/policy-api';
import {
  coverageFormFrom,
  emptyIssuanceForm,
  issuanceBlockedReason,
  issuanceSchedulePayload,
  type PolicyIssuanceForm,
} from '../../lib/policy/policy-issuance-form';
import {
  ActForm,
  Button,
  ErrorState,
  FormCell,
  FormSection,
  Note,
  SidePanel,
  SkeletonList,
} from '../ui';
import { contractStackStyle } from './contract.styles';
import { CoverageRows } from './CoverageRows';
import {
  DocumentRowsEditor,
  emptyDocRow,
  filedPapers,
  type DocumentRow,
} from './DocumentRowsEditor';
import { noteAboveControl } from '../ui/design-system.styles';

/**
 * WHAT FOLLOWS A CHECK THAT FOUND A DIFFERENCE, AND WHO DOES IT. The check compares with the cover as it
 * was issued, so until the company's correction is recorded every new check finds the same difference.
 */
export function CoverageCorrection({
  policy,
  canIssue,
  onCorrected,
}: {
  policy: Policy;
  canIssue: boolean;
  onCorrected: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const errors = useFieldErrors({});
  const fromPortal = Boolean(policy.gatePolicyId);
  const firstTime = isBroughtIn(policy);

  return (
    <div data-testid="coverage-correction">
      <div style={noteAboveControl}>
        <Note tone="warning">
          {t(
            firstTime
              ? 'c2BiCoverNote'
              : fromPortal
                ? 'c1FixWhoPortal'
                : 'c1FixWho',
          )}
        </Note>
      </div>
      {canIssue && !fromPortal ? (
        <>
          <Button
            variant="primary"
            onClick={() => {
              errors.clear();
              setOpen(true);
            }}
            data-testid="correct-cover-open"
          >
            {t(firstTime ? 'c2BiCoverOpen' : 'c1FixOpen')}
          </Button>
          <SidePanel
            open={open}
            heading={t(firstTime ? 'c2BiCoverTitle' : 'c1FixTitle')}
            closeLabel={t('commonClose')}
            onClose={() => setOpen(false)}
            error={errors.banner}
          >
            {open ? (
              <CorrectionForm
                policy={policy}
                errors={errors}
                onDone={async () => {
                  setOpen(false);
                  await onCorrected();
                }}
              />
            ) : null}
          </SidePanel>
        </>
      ) : null}
    </div>
  );
}

const isBroughtIn = (policy: Policy) => Boolean(policy.broughtIn);

function CorrectionForm({
  policy,
  errors,
  onDone,
}: {
  policy: Policy;
  errors: ReturnType<typeof useFieldErrors>;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const firstTime = isBroughtIn(policy);
  const [busy, setBusy] = useState(false);
  const inForce = policy.schedules.find((s) => s.effectiveTo === null);
  const [lists, setLists] = useState<IssuanceLists | null | 'failed'>(null);
  const [cover, setCover] = useState<PolicyIssuanceForm>(() =>
    inForce && !firstTime ? coverageFormFrom(inForce) : emptyIssuanceForm(),
  );
  const [papers, setPapers] = useState<DocumentRow[]>([emptyDocRow()]);

  const load = useCallback(async () => {
    setLists(await getIssuanceLists(policy.id).catch(() => 'failed' as const));
  }, [policy.id]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  async function submit() {
    setBusy(true);
    errors.clear();
    try {
      await correctIssuedCover(policy.id, {
        schedule: issuanceSchedulePayload(cover),
        documents: filedPapers(papers),
      });
      await onDone();
    } catch (err) {
      errors.capture(err, 'policyActionError');
    } finally {
      setBusy(false);
    }
  }

  if (lists === null)
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  if (lists === 'failed')
    return (
      <ErrorState
        title={t('m7IssueListsError')}
        action={
          <Button size="sm" onClick={() => void load()}>
            {t('m12cRetry')}
          </Button>
        }
      />
    );

  const blocked = issuanceBlockedReason(cover);
  const blockedReason =
    blocked === null
      ? null
      : t(
          blocked === 'duplicateName'
            ? 'policyIssuanceDuplicateItem'
            : 'policyQcBlockedBlankRow',
        );
  return (
    <ActForm
      labels={{}}
      serverError={errors.fieldError}
      style={contractStackStyle}
      onValidSubmit={submit}
      submitLabel={t(firstTime ? 'c2BiCoverOpen' : 'c1FixOpen')}
      busy={busy}
      blockedReason={blockedReason}
      submitTestId="correct-cover-submit"
    >
      <FormSection
        title={t('m7IssueCoverage')}
        description={t(firstTime ? 'c2BiCoverHint' : 'c1FixHint')}
      >
        <CoverageRows
          value={cover}
          onChange={setCover}
          terms={lists.coverageTerms}
        />
      </FormSection>
      <FormSection title={t(firstTime ? 'c2BiCoverPapers' : 'c1FixPapers')}>
        <FormCell>
          <DocumentRowsEditor
            rows={papers}
            setRows={setPapers}
            formAddress={`/policies/${policy.id}`}
          />
        </FormCell>
      </FormSection>
    </ActForm>
  );
}
