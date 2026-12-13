'use client';

import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  computeInsurerPerformance,
  listInsurerPerformance,
  type InsurerPerformanceScore,
} from '../../../lib/management-reporting/insurer-performance-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Button,
  Card,
  DateInput,
  EmptyState,
  ErrorState,
  Field,
  FilterBar,
  Form,
  FormCell,
  FormGrid,
  Hint,
  KpiTile,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../../../components/ui';
import { DashboardPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDateTime } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../lib/i18n/action-error';

/*
 * 🔴 `Stat` IS GONE, AND IT WAS THE FOURTH OF SIX HAND-ROLLED COPIES OF ONE COMPONENT.
 *
 * Measured across `apps/web/app/`: `/kpi-dashboard`, `/dashboards/executive`,
 * `/employee-performance`, `/insurer-performance`, `/sales-performance` and `/sla-dashboard` each
 * declared a private figure box — and they had already DRIFTED, `minWidth` reading `9rem` on
 * five and `7.5rem` on the sixth. **That drift is «كل وحدة تصميم» with a measurement under it.**
 *
 * ⚠️ All six muted the label with `opacity: 0.7`, this repository's own recorded
 * contrast-regression class, and `check:opacity-as-muting` is the only thing that could report it:
 * the axe runs on these pages are computed-only, and `opacity` on an ancestor is invisible to a
 * computed-colour check.
 */

export default function InsurerPerformancePage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [insurerId, setInsurerId] = useState('');
  const [history, setHistory] = useState<InsurerPerformanceScore[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasLookedUp, setHasLookedUp] = useState(false);

  const [computePeriodStart, setComputePeriodStart] = useState('');
  const [computePeriodEnd, setComputePeriodEnd] = useState('');

  /*
   * ⚠️ `Form` NEEDS THE FIELD NAMES IN THE READER'S OWN WORDS. Decision 172 #3's sentence is
   * «{الخانة} مطلوبة.», so a field with no entry here would be named by its form `name`
   * — which is `periodStart`, a camelCase identifier, at an Arabic reader.
   */
  const labels = useMemo(
    () => ({
      insurerId: t('dashInsurerIdLabel'),
      periodLabel: t('ipPeriodOptionalLabel'),
      periodStart: t('ipPeriodStartOptionalLabel'),
      periodEnd: t('ipPeriodEndOptionalLabel'),
    }),
    [t],
  );
  const [computePeriodLabel, setComputePeriodLabel] = useState('');
  const [computeError, setComputeError] = useState<string | null>(null);
  const [computeMessage, setComputeMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  async function onLookup(e: FormEvent) {
    e.preventDefault();
    try {
      setHistory(await listInsurerPerformance({ insurerId }));
      setLoadError(null);
    } catch (err) {
      setHistory(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'ipRefusalAct', 'insurer-performance.view')
          : actionErrorText(err, t, 'ipLoadError'),
      );
    } finally {
      setHasLookedUp(true);
    }
  }

  async function onCompute(e: FormEvent) {
    e.preventDefault();
    setComputeError(null);
    setComputeMessage(null);
    try {
      const useDefaultPeriod = !computePeriodLabel && !computePeriodStart && !computePeriodEnd;
      await computeInsurerPerformance(
        useDefaultPeriod
          ? { insurerId }
          : {
              insurerId,
              periodLabel: computePeriodLabel,
              periodStart: computePeriodStart,
              periodEnd: computePeriodEnd,
            },
      );
      setComputeMessage(t('ipComputed'));
      setHistory(await listInsurerPerformance({ insurerId }));
    } catch (err) {
      setComputeError(
        actionErrorText(err, t, 'ipComputeError'),
      );
    }
  }

  if (isLoading || !user) return null;

  const latest = history && history.length > 0 ? history[0] : null;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('ipHeading')}
        description={t('ipIntro')}
        periodControl={null}
        filters={
          /*
           * THE LOOKUP IS THE CONTROL ROW. It was a `<form>` with its own `1rem` margins and a
           * `maxWidth: 26rem`, standing above the figures as a block of its own — which is the
           * «المعلومات ع طرف واحد من الشاشة» shape. `FilterBar` is the grid, and the picker and
           * its button land on one line at one level.
           */
          <Form labels={labels} onValidSubmit={onLookup} data-ip-lookup="">
            <FilterBar columns="minmax(16rem, auto) auto 1fr">
              {/* The whole screen hung on a uuid nobody has. Now a name. */}
              <EntitySearch
                kind="insurer"
                name="insurerId"
                value={insurerId}
                onChange={setInsurerId}
                label={t('dashInsurerIdLabel')}
                required
              />
              <Button type="submit">{t('ipViewButton')}</Button>
            </FilterBar>
          </Form>
        }
        /*
         * ⚠️ `peers`, NOT A HERO. These are an insurer's four SERVICE SCORES and none of them
         * is the subject — a quote-response score is not more important than a claims-service
         * score, and the hero track would have rendered whichever came first 40% wider and
         * asserted an importance nobody decided.
         */
        kpiLayout="peers"
        kpis={
          latest ? (
            <>
              <KpiTile label={t('diepQuoteResponse')} value={latest.quoteResponseScore} />
              <KpiTile label={t('diepClaimsService')} value={latest.claimsServiceScore} />
              <KpiTile label={t('diepPrice')} value={latest.priceScore} />
              <KpiTile label={t('diepServiceQuality')} value={latest.serviceQualityScore} />
            </>
          ) : null
        }
        provenance={
          latest ? (
            <Hint id="ip-as-of">
              {t('ipMostRecentPeriod', {
                label: latest.periodLabel,
                computed: formatDateTime(latest.computedAt, language),
              })}
            </Hint>
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {latest ? (
          <>
            {/*
              ⚠️ THE AS-OF LINE IS A `Hint` NOW, NOT A `<p style={{ opacity: 0.7 }}>`. It is the
              sentence saying WHICH period these four scores are for — so it is the one line on
              the screen that must stay legible, and it was the one being faded.
            */}
            <Card title={t('dashHistory')} padded={false}>
            <Table>
            <thead>
              <tr>
                <Th>{t('dashColPeriod')}</Th>
                <Th>{t('diepQuoteResponse')}</Th>
                <Th>{t('diepClaimsService')}</Th>
                <Th>{t('diepPrice')}</Th>
                <Th>{t('diepServiceQuality')}</Th>
              </tr>
            </thead>
            <tbody>
              {history!.map((row) => (
                <Tr key={row.id}>
                  <Td>{row.periodLabel}</Td>
                  <Td>{row.quoteResponseScore}</Td>
                  <Td>{row.claimsServiceScore}</Td>
                  <Td>{row.priceScore}</Td>
                  <Td>{row.serviceQualityScore}</Td>
                </Tr>
              ))}
            </tbody>
            </Table>
            </Card>
          </>
        ) : hasLookedUp && !loadError ? (
          <EmptyState title={t('ipNoScore')} />
        ) : null}

        {/*
          THE COMPUTE FORM, IN A CARD AND ON A GRID. It was a bare `<form>` with three
          `labelStyle` column stacks and two raw `<input>`s — so the browser answered a missing
          field with «Please fill out this field» in English, which decision 172 #3 exists to
          replace. `Form` is the mechanism for that and `FormGrid` is the level.
        */}
        <Card title={t('ipComputeNow')} description={t('ipComputeNote')}>
          <Form labels={labels} onValidSubmit={onCompute} data-ip-compute="">
            <FormGrid>
              <FormCell span={4}>
                <Field label={t('ipPeriodOptionalLabel')} name="periodLabel">
                  {(fieldProps) => (
                    <TextInput
                      {...fieldProps}
                      name="periodLabel"
                      value={computePeriodLabel}
                      onChange={(e) => setComputePeriodLabel(e.target.value)}
                    />
                  )}
                </Field>
              </FormCell>
              <FormCell span={4}>
                <Field
                  label={t('ipPeriodStartOptionalLabel')}
                  name="periodStart"
                  hint={t('ipPeriodStartHint')}
                >
                  {(fieldProps) => (
                    <>
                      <DateInput
                        {...fieldProps}
                        name="periodStart"
                        value={computePeriodStart}
                        onChange={(e) => setComputePeriodStart(e.target.value)}
                      />
                    </>
                  )}
                </Field>
              </FormCell>
              <FormCell span={4}>
                <Field
                  label={t('ipPeriodEndOptionalLabel')}
                  name="periodEnd"
                  hint={t('ipPeriodEndHint')}
                >
                  {(fieldProps) => (
                    <>
                      <DateInput
                        {...fieldProps}
                        name="periodEnd"
                        value={computePeriodEnd}
                        onChange={(e) => setComputePeriodEnd(e.target.value)}
                      />
                    </>
                  )}
                </Field>
              </FormCell>
            </FormGrid>
            <Button type="submit" variant="primary" disabled={!insurerId}>
              {t('ipComputeButton')}
            </Button>
            {computeError ? <ErrorState title={computeError} /> : null}
            {computeMessage ? <p>{computeMessage}</p> : null}
          </Form>
        </Card>
      </DashboardPage>
    </main>
  );
}
