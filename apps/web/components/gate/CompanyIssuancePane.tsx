'use client';

import { useCallback, useEffect, useState } from 'react';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import type { CompanyGateDetail } from '../../lib/gate/gate-api';
import {
  companyGetIssuance,
  companyIssuePolicy,
  companySavePolicyDraft,
  companyStartIssuance,
  type IssuanceView,
  type PolicyForm,
} from '../../lib/gate/gate-policy-company-api';
import { contentWord } from '../policy/ContractFields';
import {
  Button,
  EmptyState,
  ErrorState,
  Note,
  SidePanel,
  SkeletonList,
} from '../ui';
import { CompanyChanges } from './CompanyChanges';
import { CompanyIssueChecks, FAULT_KEY } from './CompanyIssueChecks';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { CompanyPolicyForm, readyToSave } from './CompanyPolicyForm';
import { CompanyPolicyVersions } from './CompanyPolicyVersions';
import {
  cgHeadingStyle,
  cgListStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  ciCardStyle,
  ciHeadStyle,
  ciStackStyle,
} from './company-gate.styles';
import { useCompanyAct } from './use-company-act';

const CHANGED_MEANWHILE = 'GATE_POLICY_DRAFT_CHANGED_MEANWHILE';

/**
 * 🔴 MODULE 19 PART 2 — «إصدار الوثيقة»: from the customer's choice to a policy the office holds.
 *
 * One place for the whole of it, in the order it happens: start, fill and save, what still differs from
 * the quotation, issue, then what was issued and whether it arrived, and the changes asked for since.
 *
 * ⚠️ WHAT WAS TYPED OUTLIVES THE PANEL: closing it keeps the form here, says it is not saved, and
 * opening it again goes on from there. A save another person overtook keeps it too, and offers their
 * version instead of silently writing over it.
 *
 * ⛔ The issue button is never simply off: its reason stands beside it, and each thing that stops it is a
 * line the company can act on.
 */
export function CompanyIssuancePane({
  detail,
  canIssue,
  canOpenMedical,
  onMoved,
}: {
  detail: CompanyGateDetail;
  canIssue: boolean;
  canOpenMedical: boolean;
  /** The request itself moved, or something on it did: the page reads it again. */
  onMoved: () => void;
}) {
  const { t, language } = useLanguage();
  const requestId = detail.id;
  const [view, setView] = useState<IssuanceView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [typed, setTyped] = useState<PolicyForm | null>(null);
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [filling, setFilling] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const take = useCallback(
    (next: IssuanceView) => {
      setView(next);
      onMoved();
    },
    [onMoved],
  );
  const act = useCompanyAct(take);

  const load = useCallback(async () => {
    try {
      setView(await companyGetIssuance(requestId));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'm19CiRefusalAct', [
              'gate.policy.issue',
              'gate.request.read',
            ])
          : actionErrorText(err, t, 'm19CiLoadError'),
      );
    }
  }, [requestId, t]);
  // Read again when the request moves under it: a new price changes what the form is compared with.
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, detail.state, detail.quotations?.length]);

  if (loadError && view === null) return <ErrorState title={loadError} />;
  if (view === null) return <SkeletonList label={t('commonLoading')} />;

  const versions = view.policies ?? [];
  const changes = view.changes ?? [];
  const form = view.form ?? null;
  const checks = view.checks ?? [];
  const faults = view.faults ?? [];
  const missing = view.missingContent ?? [];
  const stops = checks.some((c) => !c.passed) || faults.length > 0;

  const off = view.issuerIsThePricer
    ? t('m19CiOffPricer')
    : typed !== null || paper !== null
      ? t('m19CiOffUnsaved')
      : view.savedAt === null
        ? t('m19CiOffNotSaved')
        : stops
          ? t('m19CiOffStops')
          : undefined;

  async function save() {
    if (typed === null) return;
    const ok = await act.run('m19CiSaveError', () =>
      companySavePolicyDraft(requestId, {
        form: readyToSave(typed),
        paperId: paper?.id,
        savedAt: view?.savedAt ?? null,
      }),
    );
    if (ok) {
      setTyped(null);
      setPaper(null);
      setFilling(false);
    }
  }
  function openForm() {
    act.clearError();
    setTyped((prev) => prev ?? form);
    setFilling(true);
  }
  /** Closed as it was opened: nothing was typed, so nothing is waiting to be saved. */
  function closeForm() {
    if (JSON.stringify(typed) === JSON.stringify(form)) setTyped(null);
    setFilling(false);
  }
  async function takeTheSavedOne() {
    setTyped(null);
    setPaper(null);
    act.clearError();
    setFilling(false);
    await load();
  }

  return (
    <section style={ciStackStyle} data-testid="company-issuance">
      {/* The bell opens this form for a file left behind in it; the two below open their own. */}
      <OpenForUnsavedPaper
        onArrive={(address) => {
          if (address.has('again') || address.has('change')) return;
          if (canIssue && form !== null) openForm();
        }}
      />
      {!filling && act.error ? (
        <Note tone="warning" role="alert">
          {act.error}
        </Note>
      ) : null}

      {form === null && view.canStart && canIssue ? (
        <article style={ciCardStyle}>
          <p style={cgPlainTextStyle}>{t('m19CiStartIntro')}</p>
          <div>
            <Button
              variant="primary"
              disabled={act.busy}
              onClick={() =>
                void act.run('m19CiStartError', () =>
                  companyStartIssuance(requestId),
                )
              }
              data-testid="company-issuance-start"
            >
              {t('m19CiStart')}
            </Button>
          </div>
        </article>
      ) : null}
      {form === null &&
      versions.length === 0 &&
      !(view.canStart && canIssue) ? (
        <EmptyState title={t('m19CiNothingYet')} />
      ) : null}

      {form === null ? null : (
        <article style={ciCardStyle} data-testid="company-issuance-draft">
          <div style={ciHeadStyle}>
            <h2 style={cgHeadingStyle}>
              {t(view.isCorrection ? 'm19CiDraftCorrection' : 'm19CiDraft')}
            </h2>
            {canIssue ? (
              <Button
                variant={off === undefined ? 'secondary' : 'primary'}
                onClick={openForm}
                data-testid="company-policy-fill"
              >
                {t(view.savedAt === null ? 'm19CiFill' : 'm19CiGoOn')}
              </Button>
            ) : null}
          </div>
          {view.returned ? (
            <Note tone="warning" data-policy-returned="">
              <bdi>
                {t('m19CiReturnedBecause', {
                  الاسم: view.returned.byName ?? t('commonEmptyField'),
                  السبب: view.returned.reason ?? t('commonEmptyField'),
                })}
              </bdi>
            </Note>
          ) : null}
          <p
            style={cgQuietStyle}
            data-issuance-saved={view.savedAt ? 'true' : 'false'}
          >
            {view.savedAt === null
              ? t('m19CiNotSaved')
              : t('m19CiSavedAt', {
                  الوقت: formatDateTime(view.savedAt, language),
                })}
          </p>
          {!filling && (typed !== null || paper !== null) ? (
            <Note tone="warning" data-issuance-unsaved="">
              {t('m19CiUnsaved')}
            </Note>
          ) : null}
          {view.agreedPeriod ? (
            <p style={cgQuietStyle}>
              {t('m19CiAgreedPeriod', {
                من: formatDate(view.agreedPeriod.from, language),
                إلى: formatDate(view.agreedPeriod.to, language),
              })}
            </p>
          ) : null}

          <h3 style={cgHeadingStyle}>{t('m19CiChecks')}</h3>
          <CompanyIssueChecks checks={checks} lists={detail.coverage} />
          {faults.length > 0 ? (
            <div data-testid="company-issue-faults">
              <h3 style={cgHeadingStyle}>{t('m19CiFaults')}</h3>
              <ul style={cgListStyle}>
                {faults.map((fault) => (
                  <li key={fault} data-issue-fault={fault}>
                    {t(FAULT_KEY[fault])}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {missing.length > 0 ? (
            <div data-testid="company-issue-missing">
              <h3 style={cgHeadingStyle}>{t('m19CiMissing')}</h3>
              <p style={cgQuietStyle}>{t('m19CiMissingHint')}</p>
              <ul style={cgListStyle}>
                {missing.map((key) => (
                  <li key={key} data-missing-content={key}>
                    {contentWord(key, t)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {canIssue ? (
            <div style={cgRowStyle}>
              <Button
                variant="primary"
                disabled={act.busy || off !== undefined}
                disabledReason={off}
                onClick={() =>
                  void act.run('m19CiIssueError', () =>
                    companyIssuePolicy(requestId, view.savedAt ?? ''),
                  )
                }
                data-testid="company-policy-issue"
              >
                {t(view.isCorrection ? 'm19CiIssueCorrected' : 'm19CiIssue')}
              </Button>
              <span style={cgQuietStyle} data-issue-note="">
                {off ?? t('m19CiIssueHint')}
              </span>
            </div>
          ) : null}
        </article>
      )}

      {versions.length > 0 ? (
        <>
          <h2 style={cgHeadingStyle}>{t('m19CiVersions')}</h2>
          <CompanyPolicyVersions
            requestId={requestId}
            versions={versions}
            canIssue={canIssue}
            canOpenMedical={canOpenMedical}
            onChanged={take}
          />
        </>
      ) : null}
      {changes.length > 0 ? (
        <>
          <h2 style={cgHeadingStyle}>{t('m19CiChanges')}</h2>
          {said ? <p role="status">{said}</p> : null}
          <CompanyChanges
            formAddress={(id) =>
              `/company-gate/${requestId}?tab=issuance&change=${id}`
            }
            changes={changes}
            canAnswer={canIssue}
            canOpen
            canOpenMedical={canOpenMedical}
            onAnswered={async (done) => {
              setSaid(done);
              await load();
              onMoved();
            }}
          />
        </>
      ) : null}

      <SidePanel
        open={filling}
        heading={t(view.isCorrection ? 'm19CiDraftCorrection' : 'm19CiDraft')}
        closeLabel={t('commonClose')}
        onClose={closeForm}
        error={act.error}
        testId="company-policy-panel"
      >
        {filling && typed !== null ? (
          <>
            {act.code === CHANGED_MEANWHILE ? (
              <div>
                <Button
                  variant="secondary"
                  onClick={() => void takeTheSavedOne()}
                  data-testid="company-policy-take-saved"
                >
                  {t('m19CiTakeSaved')}
                </Button>
              </div>
            ) : null}
            <CompanyPolicyForm
              formAddress={`/company-gate/${requestId}?tab=issuance`}
              form={typed}
              onForm={setTyped}
              paper={paper}
              onPaper={setPaper}
              savedFileName={view.fileName}
              isCorrection={view.isCorrection}
              lists={detail.coverage}
              mayHaveAnInsuredLife={view.mayHaveAnInsuredLife}
              busy={act.busy}
              onSave={() => void save()}
            />
          </>
        ) : null}
      </SidePanel>
    </section>
  );
}
