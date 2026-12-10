'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { ReportProvenance } from '../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getPortfolioAnalysis,
  type PortfolioAnalysisSummary,
  type PortfolioBreakdownRow,
} from '../../../lib/management-reporting/portfolio-analysis-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { lookupOptional } from '../../../lib/i18n/translations';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const sectionStyle: CSSProperties = { margin: '1.75rem 0' };

/*
 * 🔴 «و بتطلع في عمود المفتاح انجليزي» — HER WALK, ON THIS SCREEN, AND IT IS FOUR DIFFERENT FACTS
 * IN ONE COLUMN.
 *
 * All four tables rendered `row.key` raw. Measured against what the api actually puts there:
 *
 *   byLine          the STORED ENGLISH line name («Motor»)   — needs `keyAr` from the server
 *   byClientSegment a raw ENUM token («CORPORATE»)           — the screen maps it  ← FIXED HERE
 *   byInsurer       the insurer's own NAME                   — correct as entered (192/6)
 *   byGeography     a branch NAME, or the api's `'Unassigned'` — a name, plus one English label
 *
 * ⟶ `keyKind` makes the caller SAY which, exactly as `/profitability-analysis` does — that screen
 *   solved the same column for two of these kinds in message 67-B, and its header records why one
 *   mechanism for all of them would be wrong in whichever direction it picked: a server `keyAr`
 *   for an enum is a second home for vocabulary the dictionary owns, and an `ENUM_LABEL` lookup
 *   for a catalogue row would be the web inventing names for rows it may not even read.
 *
 * ⚠️ TWO OF THE FOUR ARE REPORTED AND NOT FIXED HERE, because both need the api:
 *   · `byLine` needs the service to send `keyAr`, which means the policy query carrying the line
 *     relation and `unanimousGroupName` over the group — `profitability-analysis.config.ts` has
 *     the whole pattern and `group-name.util.ts` the rule. ⛔ The web must NOT look a line name
 *     up: `lib/i18n/names.ts` records that `GET /insurance-lines` is gated on five codes that
 *     `policy.read` is not among.
 *   · `byGeography` can be the literal `UNASSIGNED_GEOGRAPHY_LABEL = 'Unassigned'`, which is the
 *     api sending an English WORD as data. The fix is the api sending absence and the web wording
 *     it, not the web matching an English sentinel.
 */
function BreakdownTable({
  rows,
  keyKind,
}: {
  rows: PortfolioBreakdownRow[];
  /** `'segment'` is a closed enum the screen words; `'name'` is a proper name, shown as entered. */
  keyKind: 'segment' | 'name';
}) {
  const { language, t } = useLanguage();
  const keyText = (row: PortfolioBreakdownRow): string =>
    keyKind === 'name'
      ? row.key
      : // A MISSING label renders NOTHING (`translate()` returns undefined), which is worse than a
        // raw token — so the stored value is the fallback, never an empty cell.
        (lookupOptional(language, ENUM_LABEL.CustomerType[
          row.key as keyof typeof ENUM_LABEL.CustomerType
        ]) ?? row.key);
  if (rows.length === 0) {
    return <EmptyState title={t('paNone')} />;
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
            <Td>
              <bdi>{keyText(row)}</bdi>
            </Td>
            <Td>{row.policyCount}</Td>
            <Td>{row.totalIssuedPremiumJod}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
          </Card>
  );
}

export default function PortfolioAnalysisPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<PortfolioAnalysisSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(await getPortfolioAnalysis());
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'paRefusalAct', 'portfolio-analysis.view')
          : actionErrorText(err, t, 'paLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('paHeading')}
        description={t('paIntro')}
      />

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {summary ? (
        <>
          <ReportProvenance kind="generatedAt" at={summary.generatedAt} />

          <section style={sectionStyle}>
            <h2>{t('paByLine')}</h2>
            <BreakdownTable rows={summary.byLine} keyKind="name" />
          </section>

          <section style={sectionStyle}>
            <h2>{t('paByInsurer')}</h2>
            <BreakdownTable rows={summary.byInsurer} keyKind="name" />
          </section>

          <section style={sectionStyle}>
            <h2>{t('paByClientSegment')}</h2>
            <BreakdownTable rows={summary.byClientSegment} keyKind="segment" />
          </section>

          <section style={sectionStyle}>
            <h2>{t('paByGeography')}</h2>
            <BreakdownTable rows={summary.byGeography} keyKind="name" />
          </section>
        </>
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('dashLoading')} />
      )}
    </main>
  );
}
