'use client';

import { type CSSProperties, type FormEvent, useEffect, useState } from 'react';
import { ReportProvenance } from '../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  generatePlanningExport,
  type PlanningExportBreakdownRow,
  type PlanningExportSummary,
} from '../../../lib/management-reporting/planning-export-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Form,
  MonthInput,
  PageHeader,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { quietLineStyle } from '../../../components/ui/design-system.styles';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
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
          ENUM_LABEL.CustomerType[
            row.key as keyof typeof ENUM_LABEL.CustomerType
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
        err instanceof ApiError && err.status === 403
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
      <PageHeader
        title={t('pexHeading')}
        description={t('pexIntro')}
      />

      {/*
        🔴 THE MONTH BOX WAS A BARE `<input>` A READER TYPED `YYYY-MM` INTO, AND
        `check:native-date-inputs` IS WHAT FOUND IT — on its first run after the gate learned to
        resolve a placeholder's KEY against the dictionary rather than matching the literal.
        `dashMonthPlaceholder` is «سنة-شهر», so the screen asked for a shape and offered no picker,
        no ceiling and no echo.

        ⛔ AND IT IS `MonthInput`, NOT `DateInput`: the api behind this field takes a MONTH, so a
        day control would make the screen ask for a precision the figure does not have.

        ⚠️ AND THE NOTE UNDER IT WAS FADED WITH `opacity: 0.7` — the one sentence saying what the
        period means on an export screen, made the least legible thing on it. `--ink-secondary` is
        the declared way to say «quieter», and `check:opacity-muting` is the gate that says so.
      */}
      <Form
        labels={{ periodLabel: t('pexMarketPeriodLabel') }}
        onValidSubmit={onGenerate}
        style={formStyle}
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
        <p style={quietLineStyle}>{t('pexPeriodNote')}</p>
        <Button type="submit" variant="primary" loading={isGenerating}>
          {isGenerating ? t('pexGeneratingButton') : t('pexGenerateButton')}
        </Button>
      </Form>

      {error ? (
        <ErrorState title={error} />
      ) : null}

      {summary ? (
        <>
          <ReportProvenance
            kind="generatedAtWithPeriod"
            at={summary.generatedAt}
            periodLabel={summary.periodLabel}
          />

          <section style={sectionStyle}>
            <h2>{t('pexPortfolioByLine')}</h2>
            <BreakdownTable rows={summary.portfolio.byLine} keyKind="name" />
          </section>

          <section style={sectionStyle}>
            <h2>{t('pexPortfolioByInsurer')}</h2>
            <BreakdownTable rows={summary.portfolio.byInsurer} keyKind="name" />
          </section>

          <section style={sectionStyle}>
            <h2>{t('pexPortfolioBySegment')}</h2>
            <BreakdownTable rows={summary.portfolio.byClientSegment} keyKind="segment" />
          </section>

          <section style={sectionStyle}>
            <h2>{t('pexPortfolioByGeography')}</h2>
            <BreakdownTable rows={summary.portfolio.byGeography} keyKind="name" />
          </section>

          <section style={sectionStyle}>
            <h2>{t('pexMarketHeading', { period: summary.periodLabel })}</h2>
            {summary.market.length === 0 ? (
              <p style={{ color: 'var(--ink-secondary)' }}>
                {t('pexNoInsurerScores')}
              </p>
            ) : (
              <Card padded={false}>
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
                      {/* ITEM 1 — the company's name. This export's portfolio section beside it
                          already resolved one; the market section rendered a uuid. */}
                      <Td>
                        {row.insurerName ? <bdi>{row.insurerName}</bdi> : t('commonNameNotResolved')}
                      </Td>
                      <Td>{row.quoteResponseScore}</Td>
                      <Td>{row.claimsServiceScore}</Td>
                      <Td>{row.priceScore}</Td>
                      <Td>{row.serviceQualityScore}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
          </Card>
            )}
          </section>
        </>
      ) : error ? null : (
        <SkeletonList rows={4} label={t('pexLoading')} />
      )}
    </main>
  );
}
