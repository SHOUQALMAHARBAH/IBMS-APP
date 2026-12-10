'use client';

import { useCallback, useEffect, useState } from 'react';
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
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { DashboardPage } from '../../../components/templates';
import { dashHalfRow } from '../../../components/templates/templates.styles';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { lookupOptional } from '../../../lib/i18n/translations';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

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
      <DashboardPage
        title={t('paHeading')}
        description={t('paIntro')}
        /*
         * ⛔ NEITHER CONTROL. `GET /portfolio-analysis` takes no argument at all — measured, its
         * client is `getPortfolioAnalysis()` with an empty signature — so there is nothing to
         * choose and nothing to filter. `DashboardPage` skips the control row entirely rather
         * than drawing it empty, because an empty grid row still costs its gap and that is one of
         * the uneven spaces her walk complains about.
         */
        periodControl={null}
        filters={null}
        /*
         * ⛔ AND NO FIGURE TILES, WHICH IS A MEASUREMENT RATHER THAN A GAP IN THE WORK.
         *
         * `PortfolioAnalysisSummary` carries four breakdowns and a `generatedAt` and NO totals.
         * The obvious move is to sum one breakdown for a headline — and that would be inventing a
         * figure: nothing on the wire says a partition is complete, and `byGeography` is known to
         * carry an `Unassigned` bucket, so «total premium» derived here could disagree with the
         * same total on `/profitability-analysis`, which reads it from the service that owns it.
         * ⟶ The totals are the api's to send. Reported, not computed.
         */
        kpis={null}
        provenance={summary ? <ReportProvenance kind="generatedAt" at={summary.generatedAt} /> : null}
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {summary ? (
          /*
           * 🔴 «بدي اضل انززززززززل لتحت» — AND ON THIS SCREEN THAT WAS FOUR FULL-WIDTH TABLES
           * STACKED, each in a `<section>` carrying its own `1.75rem` margins.
           *
           * The four breakdowns are PEERS — the same two measures over four different partitions
           * of one book — so they are a 2×2 and not a column. That is half the scrolling, and
           * `dashHalfRow` is the approved board's own track pair rather than a new grid declared
           * here. ⚠️ And each table keeps its own `Card` title, which is what it had as an `<h2>`:
           * the heading is what tells a reader which partition they are looking at, and four
           * tables of identical columns with no headings would be unreadable.
           */
          <>
            <div style={dashHalfRow}>
              <Card title={t('paByLine')} padded={false}>
                <BreakdownTable rows={summary.byLine} keyKind="name" />
              </Card>
              <Card title={t('paByInsurer')} padded={false}>
                <BreakdownTable rows={summary.byInsurer} keyKind="name" />
              </Card>
            </div>
            <div style={dashHalfRow}>
              <Card title={t('paByClientSegment')} padded={false}>
                <BreakdownTable rows={summary.byClientSegment} keyKind="segment" />
              </Card>
              <Card title={t('paByGeography')} padded={false}>
                <BreakdownTable rows={summary.byGeography} keyKind="name" />
              </Card>
            </div>
          </>
        ) : loadError ? null : (
          <SkeletonList rows={4} label={t('dashLoading')} />
        )}
      </DashboardPage>
    </main>
  );
}
