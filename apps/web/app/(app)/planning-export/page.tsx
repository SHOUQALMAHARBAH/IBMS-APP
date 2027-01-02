'use client';

import { type CSSProperties, type FormEvent, useEffect, useState } from 'react';
import { CUSTOMER_SEGMENT_LABEL } from '../../../lib/customer/customer-kind';
import { ReportProvenance } from '../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  generatePlanningExport,
  type PlanningExportBreakdownRow,
  type PlanningExportSummary,
} from '../../../lib/management-reporting/planning-export-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Form,
  MonthInput,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { DashboardPage } from '../../../components/templates';
import { dashHalfRow } from '../../../components/templates/templates.styles';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { quietLineStyle } from '../../../components/ui/design-system.styles';
import { lookupOptional } from '../../../lib/i18n/translations';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const sectionStyle: CSSProperties = { margin: '1.75rem 0' };
const formStyle: CSSProperties = {
  margin: '1rem 0',
  display: 'grid',
  gap: 'var(--space-2)',
  maxWidth: '26rem',
};

/*
 * 🔴 §7's ARABIC SWEEP FOUND THIS: THE SAME FOUR BREAKDOWNS, ONE SCREEN WORDED AND THIS ONE NOT.
 *
 * All four tables here rendered `row.key` raw — and they are the IDENTICAL four
 * `/portfolio-analysis` carries, which earlier in this same message gained `keyKind` for exactly
 * this defect («و بتطلع في عمود المفتاح انجليزي»). One of the two screens over one set of
 * breakdowns was fixed and the other left, which is the private-`Stat`-helper class again: a
 * repair on one screen says nothing about its sibling.
 *
 * ⟶ `keyKind` is COPIED from that screen rather than re-invented, and so is its reasoning:
 *
 *   byLine          the STORED ENGLISH line name   — needs `keyAr` from the server (reported there)
 *   byClientSegment a raw ENUM token               — the screen words it  ← FIXED HERE
 *   byInsurer       the insurer's own NAME         — correct as entered (192/6)
 *   byGeography     a branch NAME, or the api's `'Unassigned'` — reported there
 *
 * ⚠️ AND THE TWO REPORTED HALVES ARE THE SAME TWO, for the same reasons: the web may NOT look an
 * insurance-line name up (`GET /insurance-lines` is gated on five codes `policy.read` is not among)
 * and `UNASSIGNED_GEOGRAPHY_LABEL` is the api sending an English word as data. ⛔ So this screen
 * does not invent a second mechanism for either — it fixes the one that is the web's to fix.
 */
function BreakdownTable({
  rows,
  keyKind,
}: {
  rows: PlanningExportBreakdownRow[];
  /** `'segment'` is a closed enum the screen words; `'name'` is a proper name, shown as entered. */
  keyKind: 'segment' | 'name';
}) {
  const { language, t } = useLanguage();
  const keyText = (row: PlanningExportBreakdownRow): string =>
    keyKind === 'name'
      ? row.key
      : // A MISSING label renders NOTHING (`translate()` returns undefined), which is worse than a
        // raw token — so the stored value is the fallback, never an empty cell.
        (lookupOptional(
          language,
          CUSTOMER_SEGMENT_LABEL[
            row.key as keyof typeof CUSTOMER_SEGMENT_LABEL
          ],
        ) ?? row.key);
  if (rows.length === 0) {
    return (
      <EmptyState title={t('pexNoPolicies')} />
    );
  }
  return (
    <Card padded={false}>
            <Table>
      <thead>
        <tr>
          <Th>{t('dashColKey')}</Th>
          <Th>{t('dashColPolicies')}</Th>
          <Th>{t('dashTotalIssuedPremium')}</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Tr key={row.key}>
            <Td>{keyText(row)}</Td>
            <Td>{row.policyCount}</Td>
            <Td>{row.totalIssuedPremiumJod}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
          </Card>
  );
}

/*
 * 🔴 §5 — THIS SCREEN IS A لوحة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
export default function PlanningExportPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [periodLabel, setPeriodLabel] = useState('');
  const [summary, setSummary] = useState<PlanningExportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  async function onGenerate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsGenerating(true);
    try {
      setSummary(await generatePlanningExport(periodLabel || undefined));
    } catch (err) {
      setSummary(null);
      setError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'pexRefusalAct', 'planning-export.generate')
          : actionErrorText(err, t, 'pexExportError'),
      );
    } finally {
      setIsGenerating(false);
    }
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('pexHeading')}
        description={t('pexIntro')}
        /*
         * ⚠️ THE PERIOD AND THE GENERATE BUTTON ARE THE BOARD'S CONTROL ROW. They were a `Form`
         * standing above the whole report, so the reader met a form first and the five
         * breakdowns it produces only after submitting — the shape 195/2 rules out even for a
         * screen whose «create» is really a «generate».
         *
         * 🔴 THE MONTH BOX WAS A BARE `<input>` A READER TYPED `YYYY-MM` INTO, AND
         * `check:native-date-inputs` IS WHAT FOUND IT — on its first run after the gate learned
         * to resolve a placeholder's KEY against the dictionary rather than matching the literal.
         * `dashMonthPlaceholder` is «سنة-شهر», so the screen asked for a shape and offered no
         * picker, no ceiling and no echo.
         *
         * ⛔ AND IT IS `MonthInput`, NOT `DateInput`: the api behind this field takes a MONTH, so
         * a day control would make the screen ask for a precision the figure does not have.
         */
        periodControl={
          <Form
            labels={{ periodLabel: t('pexMarketPeriodLabel') }}
            onValidSubmit={onGenerate}
            style={pexControlFormStyle}
          >
            <Field label={t('pexMarketPeriodLabel')} name="periodLabel">
              {(fieldProps) => (
                <MonthInput
                  {...fieldProps}
                  name="periodLabel"
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                />
              )}
            </Field>
            <Button type="submit" variant="primary" loading={isGenerating}>
              {isGenerating ? t('pexGeneratingButton') : t('pexGenerateButton')}
            </Button>
          </Form>
        }
        filters={
          /*
           * ⚠️ THE NOTE SAYING WHAT THE PERIOD MEANS STAYS BESIDE THE CONTROL IT IS ABOUT, on the
           * same grid line — it was faded with `opacity: 0.7` before message 73, the one sentence
           * explaining an export screen's period made the least legible thing on it.
           */
          <p style={quietLineStyle}>{t('pexPeriodNote')}</p>
        }
        /*
         * ⛔ NO KPI TILE. Every figure on this screen belongs to one of the five breakdowns; a
         * hero would have to be invented by picking one and calling it the answer.
         */
        kpis={null}
        provenance={
          summary ? (
            <ReportProvenance
              kind="generatedAtWithPeriod"
              at={summary.generatedAt}
              periodLabel={summary.periodLabel}
            />
          ) : null
        }
      >
        {error ? <ErrorState title={error} /> : null}

        {summary ? (
          <>
            {/*
              ⚠️ FIVE `<section>`s WITH `<h2>`s BECAME FOUR CARDS IN TWO ROWS PLUS THE MARKET
              TABLE. Each breakdown was stacked under the last, so reading the geography split
              meant scrolling past three others — and `dashHalfRow` is the approved board's own
              track pair rather than a grid declared here.
            */}
            <div style={dashHalfRow} data-dash-row>
              <Card title={t('pexPortfolioByLine')} padded={false}>
                <BreakdownTable rows={summary.portfolio.byLine} keyKind="name" />
              </Card>
              <Card title={t('pexPortfolioByInsurer')} padded={false}>
                <BreakdownTable rows={summary.portfolio.byInsurer} keyKind="name" />
              </Card>
            </div>
            <div style={dashHalfRow} data-dash-row>
              <Card title={t('pexPortfolioBySegment')} padded={false}>
                <BreakdownTable
                  rows={summary.portfolio.byClientSegment}
                  keyKind="segment"
                />
              </Card>
              <Card title={t('pexPortfolioByGeography')} padded={false}>
                <BreakdownTable rows={summary.portfolio.byGeography} keyKind="name" />
              </Card>
            </div>

            <Card
              title={t('pexMarketHeading', { period: summary.periodLabel })}
              padded={summary.market.length === 0}
            >
              {summary.market.length === 0 ? (
                <p style={quietLineStyle}>{t('pexNoInsurerScores')}</p>
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>{t('diepColInsurer')}</Th>
                      <Th>{t('diepQuoteResponse')}</Th>
                      <Th>{t('diepClaimsService')}</Th>
                      <Th>{t('diepPrice')}</Th>
                      <Th>{t('diepServiceQuality')}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.market.map((row) => (
                      <Tr key={row.id}>
                        {/*
                          ITEM 1 — the company's name. This export's portfolio section beside it
                          already resolved one; the market section rendered a uuid.
                        */}
                        <Td>
                          {row.insurerName ? (
                            <bdi>{row.insurerName}</bdi>
                          ) : (
                            t('commonNameNotResolved')
                          )}
                        </Td>
                        <Td>{row.quoteResponseScore}</Td>
                        <Td>{row.claimsServiceScore}</Td>
                        <Td>{row.priceScore}</Td>
                        <Td>{row.serviceQualityScore}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </>
        ) : error ? null : isGenerating ? (
          <SkeletonList rows={4} label={t('pexLoading')} />
        ) : (
          <EmptyState
            title={t('m7PexNothingYet')}
            description={t('m7PexPressToMake')}
            data-pex-empty=""
          />
        )}
      </DashboardPage>
    </main>
  );
}

/** The control row's own form — the generate button sits beside the month it reads. */
const pexControlFormStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-3)',
  alignItems: 'flex-end',
};
