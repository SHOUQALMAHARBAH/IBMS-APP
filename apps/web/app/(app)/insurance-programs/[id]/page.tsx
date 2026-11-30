'use client';

import {
  ErrorState,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  finalizeInsuranceProgram,
  getInsuranceProgram,
  reassembleInsuranceProgram,
  reopenInsuranceProgram,
  type InsuranceProgramWithContext,
} from '../../../../lib/insurance-program/insurance-program-api';
import { createOpportunity } from '../../../../lib/opportunity/opportunity-api';
import { ApiError } from '../../../../lib/auth/api-client';
import {
  buttonStyle,
} from '../../../../components/auth/auth-form.styles';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatMoney } from '../../../../lib/i18n/format';
import {
  profileFieldLabelStyle,
  profileFieldValueStyle,
} from '../../../../components/prospect/prospect.styles';
import {
  programActionsStyle,
  programCellNumStyle,
  programCellStyle,
  programPanelStyle,
  programTableStyle,
} from '../../../../components/insurance-program/insurance-program.styles';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { lineDisplayName } from '../../../../lib/i18n/names';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { refusalSentence } from '../../../../lib/i18n/field-error';

export default function InsuranceProgramDetailPage() {
  const { language, t } = useLanguage();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();

  const [program, setProgram] = useState<InsuranceProgramWithContext | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setProgram(await getInsuranceProgram(params.id));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && (err.status === 403 || err.status === 404)
          ? t('iprogdNotFound')
          : actionErrorText(err, t, 'iprogdLoadError'),
      );
    }
  }, [params.id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function runAction(
    action: (id: string) => Promise<InsuranceProgramWithContext>,
    failMessage: string,
  ) {
    if (!program) return;
    setActionError(null);
    setBusy(true);
    try {
      setProgram(await action(program.id));
    } catch (err) {
      /*
       * OWNER DECISION 172. `failMessage` is a RESOLVED STRING, one per action, so this takes
       * `refusalSentence` directly rather than `actionErrorText`, which wants a key.
       */
      setActionError(refusalSentence(err, t) ?? failMessage);
    } finally {
      setBusy(false);
    }
  }

  async function takeToMarket() {
    if (!program) return;
    setActionError(null);
    setBusy(true);
    const customerId = program.context.customerId;
    try {
      const opportunity = await createOpportunity(program.id);
      router.push(`/opportunities/${opportunity.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && customerId) {
        // A live Opportunity already exists for this programme — go to the
        // customer's opportunity list rather than dead-ending.
        router.push(`/opportunities?customerId=${customerId}`);
        return;
      }
      setActionError(
        actionErrorText(err, t, 'iprogdToMarketError'),
      );
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  const isPlacement = hasPermission(user, 'program.assemble');
  const ctx = program?.context;

  return (
    <main style={pageStackStyle}>
      <button
        type="button"
        onClick={() =>
          router.push(
            ctx?.customerId
              ? `/insurance-programs?customerId=${ctx.customerId}`
              : '/insurance-programs',
          )
        }
        style={{ cursor: 'pointer' }}
      >
        {t('iprogdBackToList')}
      </button>

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {program && ctx ? (
        <>
          {/* 🔴 OWNER DECISION 163 RULING 1 — «برنامج التأمين — {اسم البرنامج} — {اسم العميل}».
              Four branches rather than two because either name can be absent on a row with no
              risk profile, and a title reading «برنامج التأمين —  — » would be worse than the
              shorter one. */}
          <h1>
            {ctx.siteLabel && ctx.customerLegalName
              ? t('iprogdHeadingWithSiteAndCustomer', {
                  site: ctx.siteLabel,
                  customer: ctx.customerLegalName,
                })
              : ctx.siteLabel
                ? t('iprogdHeadingWithSite', { site: ctx.siteLabel })
                : ctx.customerLegalName
                  ? t('iprogdHeadingWithCustomer', {
                      customer: ctx.customerLegalName,
                    })
                  : t('iprogdHeading')}
          </h1>
          <p style={{ margin: '0 0 1rem' }}>
            <WorkflowHistoryLink entityType='InsuranceProgram' entityId={program.id} />
          </p>
          <p style={{ opacity: 0.8 }}>
            {t('iprogdStatus', {
              status: t(ENUM_LABEL.InsuranceProgramStatus[program.status]),
            })}
          </p>

          <div
            style={{
              display: 'flex',
              gap: '2rem',
              flexWrap: 'wrap',
              marginTop: '1rem',
            }}
          >
            <div>
              <div style={profileFieldLabelStyle}>
                {t('iprogdSourceNeedsAssessment')}
              </div>
              <div style={profileFieldValueStyle}>
                {ctx.needsAssessmentId ? (
                  <button
                    type="button"
                    style={{
                      textDecoration: 'underline',
                      cursor: 'pointer',
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      font: 'inherit',
                      color: 'inherit',
                    }}
                    onClick={() =>
                      router.push(`/needs-assessments/${ctx.needsAssessmentId}`)
                    }
                  >
                    {/* DECISION 157 table ج row ٨ — «تقييم الاحتياجات ({status})».
                        ⛔ NO part of the internal id, not even eight characters of it:
                        decision 153 §٦ criterion 4. The control still opens the
                        assessment; what it is named no longer leaks the number. */}
                    {t('iprogdNeedsAssessmentLabel', {
                      // The two fields are independently nullable on the wire even though
                      // they come off one row, so the status is guarded rather than assumed.
                      status: ctx.needsAssessmentStatus
                        ? t(
                            ENUM_LABEL.NeedsAssessmentStatus[
                              ctx.needsAssessmentStatus
                            ],
                          )
                        : '—',
                    })}
                  </button>
                ) : (
                  '—'
                )}
              </div>
            </div>
            <div>
              <div style={profileFieldLabelStyle}>{t('iprogdAssetSurvey')}</div>
              <div style={profileFieldValueStyle}>
                {/* DECISION 157 table ج row ٧ — «عدد الأصول: {count}». Her text counts
                    rather than pluralises, so there is no plural rule to write. */}
                {ctx.surveyComplete
                  ? t('iprogdAssetCountLabel', {
                      count: String(ctx.sumInsured.assetCount),
                    })
                  : t('iprogdNotStarted')}
              </div>
            </div>
          </div>

          <div style={programPanelStyle}>
            <strong>{t('iprogdDerivedSi')}</strong>
            <p
              style={{
                opacity: 0.7,
                margin: '0.25rem 0 0',
                fontSize: '0.85rem',
              }}
            >
              {t('iprogdReassemblyNote')}
            </p>
            <div
              style={{
                display: 'flex',
                gap: '1.5rem',
                flexWrap: 'wrap',
                marginTop: '0.5rem',
              }}
            >
              {/* The currency rides on the VALUE through `formatMoney`, never in the label. */}
              <span>
                {t('iprogdProperty')}:{' '}
                {formatMoney(ctx.sumInsured.propertySumInsured, language)}
              </span>
              <span>
                {t('iprogdBusinessInterruption')}:{' '}
                {formatMoney(
                  ctx.sumInsured.businessInterruptionSumInsured,
                  language,
                )}
              </span>
              <span>
                {t('iprogdIndemnityPeriod')}:{' '}
                {ctx.sumInsured.indemnityPeriodMonths == null
                  ? '—'
                  : t('iprogdMonths', {
                      count: ctx.sumInsured.indemnityPeriodMonths,
                    })}
              </span>
            </div>
          </div>

          <h2 style={{ marginTop: '2rem' }}>{t('iprogdLines')}</h2>
          {program.lines.length === 0 ? (
            <p style={{ color: 'var(--ink-secondary)' }}>
              {t('iprogdNoLines')}
            </p>
          ) : (
            <table style={programTableStyle}>
              <thead>
                <tr>
                  <th style={programCellStyle}>{t('iprogdColLine')}</th>
                  <th style={programCellNumStyle}>{t('iprogdColSiBasis')}</th>
                </tr>
              </thead>
              <tbody>
                {program.lines.map((line) => (
                  <tr key={line.id}>
                    <td style={programCellStyle}>
                      <bdi>{lineDisplayName(line, language)}</bdi>
                    </td>
                    <td style={programCellNumStyle}>
                      {/* OWNER DECISION 153 §٢ row ١٢. */}
                      {line.sumInsuredBasis ?? t('iprogdSumInsuredAtQuotation')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {isPlacement ? (
            <div style={programActionsStyle}>
              {program.status === 'DRAFT' ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    style={buttonStyle}
                    onClick={() =>
                      void runAction(
                        finalizeInsuranceProgram,
                        t('iprogdFinalizeError'),
                      )
                    }
                  >
                    {busy ? t('iprogdWorking') : t('iprogdFinalizeButton')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    style={{ ...buttonStyle, width: 'auto' }}
                    onClick={() =>
                      void runAction(
                        reassembleInsuranceProgram,
                        t('iprogdReassembleError'),
                      )
                    }
                  >
                    {t('iprogdReassembleButton')}
                  </button>
                </>
              ) : null}
              {program.status === 'FINALIZED' ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    style={buttonStyle}
                    onClick={() => void takeToMarket()}
                  >
                    {busy ? t('commonWorking') : t('iprogdToMarketButton')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    style={{ ...buttonStyle, width: 'auto' }}
                    onClick={() =>
                      void runAction(
                        reopenInsuranceProgram,
                        t('iprogdReopenError'),
                      )
                    }
                  >
                    {t('iprogdReopenButton')}
                  </button>
                </>
              ) : null}
            </div>
          ) : null}

          {actionError ? (
            <ErrorState title={actionError} />
          ) : null}
        </>
      ) : null}
    </main>
  );
}
