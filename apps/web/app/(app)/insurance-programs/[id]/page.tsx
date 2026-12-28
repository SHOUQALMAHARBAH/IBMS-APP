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
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  buttonStyle,
} from '../../../../components/auth/auth-form.styles';
import { hasPermission } from '../../../../lib/auth/permissions';
import { Button } from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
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

/**
 * The two letters the board draws in the record's own circle.
 *
 * ⚠️ FROM THE SITE OR THE CUSTOMER, NEVER FROM THE PROGRAM'S STATUS — either name can be absent on
 * a row with no risk profile, which is the same four-branch problem decision 163 ruling 1's heading
 * already solves; this falls back to the heading word rather than to two blank characters.
 */
function programMonogram(
  ctx: { siteLabel?: string | null; customerLegalName?: string | null },
  t: (key: 'iprogdHeading') => string,
): string {
  const source = ctx.siteLabel ?? ctx.customerLegalName ?? t('iprogdHeading');
  return source.trim().slice(0, 2);
}

/*
 * 🔴 §5 — THIS SCREEN IS A ملف سجل, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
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
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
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
      {loadError ? <ErrorState title={loadError} /> : null}
      {program && ctx ? (
      <RecordPage
        monogram={programMonogram(ctx, t)}
        name={
          ctx.siteLabel && ctx.customerLegalName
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
            : t('iprogdHeading')
        }
        /*
         * ⚠️ THE STATUS IS THE RECORD'S BADGE. It was a `<p style={{ opacity: 0.8 }}>`
         * under the heading — the one fact saying where this program has got to, made the
         * least legible thing on the screen, which is `check:opacity-muting`'s own subject.
         */
        status={{
          label: t(ENUM_LABEL.InsuranceProgramStatus[program.status]),
          tone: 'neutral',
        }}
        /*
         * 🔴 TWO `<div>`-OF-`<div>`s BECAME TWO FACTS. They were a flex row of hand-built
         * label/value couples, one of them holding a `<button>` styled to look like a link
         * with seven inline declarations on it.
         */
        facts={[
          {
            label: t('iprogdSourceNeedsAssessment'),
            value: ctx.needsAssessmentId ? (
              /*
               * DECISION 157 table ج row ٨ — «تقييم الاحتياجات ({status})».
               * ⛔ NO part of the internal id, not even eight characters of it: decision 153 §٦
               * criterion 4. The control still opens the assessment; what it is named no longer
               * leaks the number.
               *
               * ⚠️ AND IT IS A `Button` NOW, NOT A `<button>` PAINTED TO LOOK LIKE A LINK. It
               * carried seven inline declarations — `textDecoration`, `cursor`, `background`,
               * `border`, `padding`, `font`, `color` — whose whole purpose was to undo the
               * browser's button and imitate the primitive this product already has.
               */
              <Button
                variant="ghost"
                onClick={() =>
                  router.push(`/needs-assessments/${ctx.needsAssessmentId}`)
                }
              >
                {t('iprogdNeedsAssessmentLabel', {
                  // The two fields are independently nullable on the wire even though they come
                  // off one row, so the status is guarded rather than assumed.
                  status: ctx.needsAssessmentStatus
                    ? t(ENUM_LABEL.NeedsAssessmentStatus[ctx.needsAssessmentStatus])
                    : '—',
                })}
              </Button>
            ) : (
              '—'
            ),
          },
          {
            label: t('iprogdAssetSurvey'),
            /*
             * DECISION 157 table ج row ٧ — «عدد الأصول: {count}». Her text counts rather than
             * pluralises, so there is no plural rule to write.
             */
            value: ctx.surveyComplete
              ? t('iprogdAssetCountLabel', {
                  count: String(ctx.sumInsured.assetCount),
                })
              : t('iprogdNotStarted'),
          },
        ]}
        primaryAction={
          isPlacement ? (
            <>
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
            </>
          ) : null
        }
        moreActions={null}
        alerts={actionError ? <ErrorState title={actionError} /> : null}
        journey={[]}
        journeyLabels={null}
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={ctx.siteLabel ?? t('iprogdHeading')}
      >
        <p>
          <WorkflowHistoryLink
            entityType="InsuranceProgram"
            entityId={program.id}
          />
        </p>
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
        <h2>{t('iprogdLines')}</h2>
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
        <Button
          variant="secondary"
          onClick={() =>
            router.push(
              ctx.customerId
                ? `/insurance-programs?customerId=${ctx.customerId}`
                : '/insurance-programs',
            )
          }
        >
          {t('iprogdBackToList')}
        </Button>
      </RecordPage>
      ) : null}
    </main>
  );
}