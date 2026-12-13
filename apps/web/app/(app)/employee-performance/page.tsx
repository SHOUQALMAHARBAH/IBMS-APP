'use client';

import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  computeEmployeePerformance,
  listEmployeePerformance,
  type EmployeePerformanceRecord,
} from '../../../lib/management-reporting/employee-performance-api';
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
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../lib/i18n/action-error';

/*
 * 🔴 `Stat` IS GONE — THE FIFTH OF SIX HAND-ROLLED COPIES, AND BYTE-IDENTICAL TO
 * `/insurer-performance`'S.
 *
 * Measured by hashing the helper out of each file: `/employee-performance` and
 * `/insurer-performance` carried the SAME bytes, `/kpi-dashboard` and `/sales-performance` the
 * same again, and `/sla-dashboard`'s differed in one property — `minWidth: 7.5rem` against
 * `9rem`. **Six private copies of one component, already drifting**, which is
 * «كل وحدة تصميم ومش ع قريد واحد» with a measurement under it.
 */

function displayOrDash(value: string | number | null): string {
  return value === null ? '—' : String(value);
}

export default function EmployeePerformancePage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [employeeId, setEmployeeId] = useState('');
  const [history, setHistory] = useState<EmployeePerformanceRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasLookedUp, setHasLookedUp] = useState(false);

  const [computePeriodStart, setComputePeriodStart] = useState('');
  const [computePeriodEnd, setComputePeriodEnd] = useState('');

  /*
   * ⚠️ THE FIELD NAMES IN THE READER'S OWN WORDS. Decision 172 #3's sentence is
   * «{الخانة} مطلوبة.», so without this map a refused field would be named by its
   * form `name` — `periodStart`, a camelCase identifier, at an Arabic reader.
   */
  const labels = useMemo(
    () => ({
      employeeId: t('epEmployeeIdLabel'),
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
      setHistory(await listEmployeePerformance({ employeeId }));
      setLoadError(null);
    } catch (err) {
      setHistory(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'epRefusalAct', 'employee-performance.view')
          : actionErrorText(err, t, 'epLoadError'),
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
      await computeEmployeePerformance(
        useDefaultPeriod
          ? { employeeId }
          : {
              employeeId,
              periodLabel: computePeriodLabel,
              periodStart: computePeriodStart,
              periodEnd: computePeriodEnd,
            },
      );
      setComputeMessage(t('epComputed'));
      setHistory(await listEmployeePerformance({ employeeId }));
    } catch (err) {
      setComputeError(
        actionErrorText(err, t, 'epComputeError'),
      );
    }
  }

  if (isLoading || !user) return null;

  const latest = history && history.length > 0 ? history[0] : null;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('epHeading')}
        description={t('epIntro')}
        periodControl={null}
        filters={
          /* The lookup IS the control row, on one grid line at one level. */
          <Form labels={labels} onValidSubmit={onLookup} data-ep-lookup="">
            <FilterBar columns="minmax(16rem, auto) auto 1fr">
              <EntitySearch
                kind="employee"
                name="employeeId"
                value={employeeId}
                onChange={setEmployeeId}
                label={t('epEmployeeIdLabel')}
                required
              />
              <Button type="submit">{t('epViewButton')}</Button>
            </FilterBar>
          </Form>
        }
        /*
         * ⚠️ `peers`. These are FIVE measures of one employee's quarter and none is the subject:
         * a renewal rate is not more important than new clients. The hero track would have made
         * whichever came first 40% wider and asserted a ranking nobody decided — and five tiles
         * in a four-column grid would have wrapped ragged besides.
         */
        kpiLayout="peers"
        kpis={
          latest ? (
            <>
              <KpiTile
                label={t('diepNewClients')}
                value={displayOrDash(latest.newClients)}
              />
              <KpiTile
                label={t('epPremiumWrittenJod')}
                value={displayOrDash(latest.premiumWrittenJod)}
              />
              <KpiTile
                label={t('epCommissionEarnedJod')}
                value={displayOrDash(latest.commissionEarnedJod)}
              />
              <KpiTile
                label={t('diepRenewalRate')}
                value={
                  latest.renewalRatePercent === null
                    ? '—'
                    : `${latest.renewalRatePercent}%`
                }
              />
              <KpiTile
                label={t('diepCrossSellRate')}
                value={
                  latest.crossSellRatePercent === null
                    ? '—'
                    : `${latest.crossSellRatePercent}%`
                }
              />
            </>
          ) : null
        }
        provenance={
          latest ? (
            <Hint id="ep-as-of">
              {t('epMostRecentPeriod', { period: latest.periodLabel })}{' '}
              {t('epDashMeaning')}
            </Hint>
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {latest ? (
          <>
            {/*
              ⚠️ THE AS-OF LINE WAS A FADED `<p>` AND IT CARRIES TWO FACTS A READER CANNOT DO
              WITHOUT: which period these five figures are for, AND what an em dash in them means.
              A legend explaining the absent values was itself the most illegible thing on the
              screen. It is a `Hint` on `--ink-muted` now.
            */}
            <Card title={t('dashHistory')} padded={false}>
            <Table>
            <thead>
              <tr>
                <Th>{t('dashColPeriod')}</Th>
                <Th>{t('diepNewClients')}</Th>
                <Th>{t('diepPremiumWritten')}</Th>
                <Th>{t('diepCommissionEarned')}</Th>
                <Th>{t('diepRenewalRate')}</Th>
                <Th>{t('diepCrossSellRate')}</Th>
              </tr>
            </thead>
            <tbody>
              {history!.map((row) => (
                <Tr key={row.id}>
                  <Td>{row.periodLabel}</Td>
                  <Td>{displayOrDash(row.newClients)}</Td>
                  <Td>{displayOrDash(row.premiumWrittenJod)}</Td>
                  <Td>{displayOrDash(row.commissionEarnedJod)}</Td>
                  <Td>
                    {row.renewalRatePercent === null
                      ? '—'
                      : `${row.renewalRatePercent}%`}
                  </Td>
                  <Td>
                    {row.crossSellRatePercent === null
                      ? '—'
                      : `${row.crossSellRatePercent}%`}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
            </Card>
          </>
        ) : hasLookedUp && !loadError ? (
          <EmptyState title={t('epNoRecord')} />
        ) : null}

        {/*
          THE COMPUTE FORM, IN A CARD AND ON A GRID — and `Form` is why it matters: the two bare
          `<input>`s meant the browser answered a bad entry with its own English «Please fill out
          this field», which decision 172 #3 exists to replace.
        */}
        <Card title={t('epComputeNow')} description={t('epComputeNote')}>
          <Form labels={labels} onValidSubmit={onCompute} data-ep-compute="">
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
            <Button type="submit" variant="primary" disabled={!employeeId}>
              {t('epComputeButton')}
            </Button>
            {computeError ? <ErrorState title={computeError} /> : null}
            {computeMessage ? <p>{computeMessage}</p> : null}
          </Form>
        </Card>
      </DashboardPage>
    </main>
  );
}
