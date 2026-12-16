'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { ReportProvenance } from '../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getProfitabilityAnalysis,
  type ProfitabilityAnalysisSummary,
  type ProfitabilityBreakdownRow,
} from '../../../lib/management-reporting/profitability-analysis-api';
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
import { formatMoney } from '../../../lib/i18n/format';
import { lineDisplayName } from '../../../lib/i18n/names';
import { lookupOptional } from '../../../lib/i18n/translations';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';


/**
 * 🔴 CLOSURE B ITEMS 9 AND 28 (OWNER DECISION 190 RULING 2) — THE SLICE KEY IS A WORD NOW.
 *
 * Both tables rendered `row.key` raw. By LINE that is the stored English name («Motor») at an
 * Arabic reader, which is item 9's «اسم فرع التأمين بالعربي حيث لا يرسله الخادم … ربحية
 * الفروع»; by SEGMENT it is a raw enum token («CORPORATE»), which is item 28.
 *
 * ⟶ TWO DIFFERENT MECHANISMS, because they are two different kinds of fact, and `keyKind` makes
 *   the caller say which. A line name lives in the 32-row catalogue and comes FROM THE SERVER as
 *   `keyAr` (the house rule — `lib/i18n/names.ts` records that the web never looks a line name
 *   up, because `GET /insurance-lines` is gated on five codes that `policy.read` is not among).
 *   A segment is a closed enum with a shipped label map, and the map belongs on the screen.
 *
 * ⛔ ONE mechanism for both would have been wrong in whichever direction it picked: a server
 *   `keyAr` for the segment is a second home for a vocabulary the dictionary already owns, and
 *   an `ENUM_LABEL` lookup for the line would be the web inventing names for catalogue rows.
 */
function BreakdownTable({
  rows,
  keyKind,
}: {
  rows: ProfitabilityBreakdownRow[];
  keyKind: 'line' | 'segment';
}) {
  const { language, t } = useLanguage();
  const keyText = (row: ProfitabilityBreakdownRow): string =>
    keyKind === 'line'
      ? lineDisplayName(
          { insuranceLine: row.key, insuranceLineAr: row.keyAr },
          language,
        )
      : // A MISSING label renders NOTHING (`translate()` returns undefined), which is worse
        // than a raw token — so the stored value is the fallback, never an empty cell.
        (lookupOptional(language, ENUM_LABEL.CustomerType[
          row.key as keyof typeof ENUM_LABEL.CustomerType
        ]) ?? row.key);
  if (rows.length === 0) {
    return <EmptyState title={t('praNone')} />;
  }
  return (
    <Card padded={false}>
            <Table>
      <thead>
        <tr>
          <Th>{t('dashColKey')}</Th>
          <Th>{t('praColCommissionIncome')}</Th>
          <Th>{t('praColCostToServe')}</Th>
          <Th>{t('praColNetProfitability')}</Th>
          <Th>{t('dashColPolicies')}</Th>
          <Th>{t('praColClaims')}</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Tr key={row.key}>
            <Td>
              <bdi>{keyText(row)}</bdi>
            </Td>
            {/* ROW 69 — fixed 2026-11-06 (module 0-c batch 6), and NOT the half the brief named.
                 THE NAMING COMPLAINT IS DISPROVED BY MEASUREMENT: the brief said the repo declares
                 the cost-to-serve substitution and the screen does not. The screen DOES, in its own
                 intro paragraph, in both languages — `praIntro` reads *"Commission income vs.
                 cost-to-serve (claims settlement payouts, the closest existing signal for servicing
                 cost) by line and by client segment"*, and the Arabic carries the identical
                 parenthetical. So no relabelling is owed and none was done; renaming the column to
                 «المطالبات المدفوعة» would also have re-decided a metric whose framing the
                 permission description names.
                 WHAT WAS REAL AT THIS SITE: all three money columns rendered the api's raw
                 `Decimal` strings — `5000.000` with no grouping — on the screen that says whether a
                 book makes money. Same class as row 16, needs no words. */}
            <Td>{formatMoney(row.commissionIncomeJod, language)}</Td>
            <Td>{formatMoney(row.costToServeJod, language)}</Td>
            <Td>{formatMoney(row.netProfitabilityJod, language)}</Td>
            <Td>{row.policyCount}</Td>
            <Td>{row.claimCount}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
          </Card>
  );
}

export default function ProfitabilityAnalysisPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<ProfitabilityAnalysisSummary | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(await getProfitabilityAnalysis());
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'praRefusalAct', 'profitability-analysis.view')
          : actionErrorText(err, t, 'praLoadError'),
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
        title={t('praHeading')}
        description={t('praIntro')}
        /*
         * ⚠️ NO PERIOD AND NO FILTER, AND NO KPI TILE EITHER -- the call its own sibling
         * `/portfolio-analysis` already records: this report is as-of-now with nothing to choose,
         * and every figure in it belongs to one of the two breakdowns rather than standing alone
         * as the screen's answer. A hero tile here would have to be invented from one of them.
         */
        periodControl={null}
        filters={null}
        kpis={null}
        provenance={
          summary ? (
            <ReportProvenance kind="generatedAt" at={summary.generatedAt} />
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {summary ? (
          /*
           * 🔴 THE TWO BREAKDOWNS SIT SIDE BY SIDE RATHER THAN STACKED. They were two
           * `<section>`s each with its own `<h2>`, one under the other, so reading the second
           * meant scrolling past the first -- and `dashHalfRow` is the approved board's own
           * track pair rather than a grid declared here, which is the same call the sibling made.
           */
          <div style={dashHalfRow}>
            <Card title={t('praByLine')} padded={false}>
              <BreakdownTable rows={summary.byLine} keyKind="line" />
            </Card>
            <Card title={t('praByClientSegment')} padded={false}>
              <BreakdownTable rows={summary.bySegment} keyKind="segment" />
            </Card>
          </div>
        ) : loadError ? null : (
          <SkeletonList rows={4} label={t('dashLoading')} />
        )}
      </DashboardPage>
    </main>
  );
}
