'use client';

import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createSalesTarget,
  getSalesPerformance,
  updateSalesTarget,
  type SalesPerformance,
} from '../../../lib/management-reporting/sales-performance-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Button,
  Card,
  DateEcho,
  EmptyState,
  ErrorState,
  Field,
  FilterBar,
  Form,
  FormGrid,
  Hint,
  KpiTile,
  SkeletonList,
  TextInput,
} from '../../../components/ui';
import { DashboardPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';

/*
 * 🔴 `Stat` IS GONE — THE SIXTH AND LAST PRIVATE COPY REACHED IN THIS PASS.
 *
 * Six screens had each declared one, proven by hashing the helper out of each file: two pairs
 * byte-identical, and `/sla-dashboard`'s differing in a single property. ⟶ `KpiTile`, which is
 * the piece the approved board draws.
 */


export default function SalesPerformancePage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const isManager = hasPermission(user, 'sales-target.manage');

  const [ownerUserId, setOwnerUserId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');

  const [performance, setPerformance] = useState<SalesPerformance | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasLookedUp, setHasLookedUp] = useState(false);

  const [targetPeriodStart, setTargetPeriodStart] = useState('');
  const [targetPeriodEnd, setTargetPeriodEnd] = useState('');
  const [targetNewProspects, setTargetNewProspects] = useState('');

  /*
   * ⚠️ THE FIELD NAMES IN THE READER'S OWN WORDS, so decision 172 #3's «{الخانة} مطلوبة.»
   * names the field rather than its camelCase form `name`. Both period bounds are `required`
   * here, which is exactly the case the browser used to answer in English.
   */
  const labels = useMemo(
    () => ({
      ownerUserId: t('spOwnerUserIdLabel'),
      branchId: t('dashBranchLeadFileOwnerLabel'),
      periodLabel: t('spPeriodOptionalLabel'),
      periodStart: t('dashPeriodStart'),
      periodEnd: t('dashPeriodEnd'),
      targetNewProspects: t('spTargetNewProspects'),
    }),
    [t],
  );
  const [targetError, setTargetError] = useState<string | null>(null);
  const [targetMessage, setTargetMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(
    async (filters: {
      ownerUserId?: string;
      branchId?: string;
      periodLabel?: string;
    }) => {
      try {
        setPerformance(await getSalesPerformance(filters));
        setLoadError(null);
      } catch (err) {
        setPerformance(null);
        setLoadError(
          err instanceof ApiError && err.status === 403
            ? permissionRefusal(t, 'spRefusalAct', 'dashboard.sales.view')
            : actionErrorText(err, t, 'spLoadError'),
        );
      } finally {
        setHasLookedUp(true);
      }
    },
    [t],
  );

  useEffect(() => {
    if (!user) return;
    if (isManager) return; // a Manager/Executive picks a scope explicitly below
    void (async () => {
      await load({});
    })();
  }, [user, isManager, load, t]);

  function onLookup(e: FormEvent) {
    e.preventDefault();
    void load({
      ownerUserId: ownerUserId || undefined,
      branchId: branchId || undefined,
      periodLabel: periodLabel || undefined,
    });
  }

  async function onSetTarget(e: FormEvent) {
    e.preventDefault();
    setTargetError(null);
    setTargetMessage(null);
    try {
      if (performance?.target) {
        await updateSalesTarget(
          performance.target.id,
          Number(targetNewProspects),
        );
        setTargetMessage(t('spTargetRevised'));
      } else {
        await createSalesTarget({
          ownerUserId: ownerUserId || undefined,
          branchId: branchId || undefined,
          periodLabel: periodLabel || `target-${Date.now()}`,
          periodStart: targetPeriodStart,
          periodEnd: targetPeriodEnd,
          targetNewProspects: Number(targetNewProspects),
        });
        setTargetMessage(t('spTargetSet'));
      }
      await load({
        ownerUserId: ownerUserId || undefined,
        branchId: branchId || undefined,
        periodLabel: periodLabel || undefined,
      });
    } catch (err) {
      setTargetError(actionErrorText(err, t, 'spSaveTargetError'));
    }
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('spHeading')}
        description={t('spIntro')}
        periodControl={null}
        filters={
          /*
           * ⛔ `null` FOR A READER WHO IS NOT A MANAGER, and that is the directive's rule rather
           * than a layout choice: a control a role cannot use does not exist on their screen. An
           * officer sees their OWN figures and has nothing to look up.
           */
          isManager ? (
            <Form labels={labels} onValidSubmit={onLookup} data-sp-lookup="">
              <FilterBar columns="minmax(13rem, 1fr) minmax(13rem, 1fr) minmax(9rem, auto) auto">
                <EntitySearch
                  kind="user"
                  name="ownerUserId"
                  value={ownerUserId}
                  onChange={setOwnerUserId}
                  label={t('spOwnerUserIdLabel')}
                />
                <EntitySearch
                  kind="branch"
                  name="branchId"
                  value={branchId}
                  onChange={setBranchId}
                  label={t('dashBranchLeadFileOwnerLabel')}
                />
                <Field label={t('spPeriodOptionalLabel')} name="periodLabel">
                  {(fieldProps) => (
                    <TextInput
                      {...fieldProps}
                      name="periodLabel"
                      value={periodLabel}
                      onChange={(e) => setPeriodLabel(e.target.value)}
                    />
                  )}
                </Field>
                <Button type="submit">{t('spViewButton')}</Button>
              </FilterBar>
            </Form>
          ) : null
        }
        /*
         * ⚠️ `peers`. A target, two actuals and the achievement between them are one measurement
         * read four ways — and the achievement, which looks like the candidate hero, is DERIVED
         * from the first two, so making it 40% wider would promote a quotient over its own
         * inputs.
         */
        kpiLayout="peers"
        kpis={
          performance ? (
            <>
              <KpiTile
                label={t('spTargetNewProspects')}
                value={String(performance.target?.targetNewProspects ?? '—')}
              />
              <KpiTile
                label={t('spActualNewProspects')}
                value={String(performance.actual?.newProspects ?? '—')}
              />
              <KpiTile
                label={t('spActualNewLeads')}
                value={String(performance.actual?.newLeads ?? '—')}
              />
              <KpiTile
                label={t('spAchievement')}
                value={
                  performance.achievementPercent === null
                    ? '—'
                    : `${performance.achievementPercent}%`
                }
              />
            </>
          ) : null
        }
        provenance={
          performance ? (
            /*
              ⚠️ BOTH BRANCHES WERE FADED `<p>`s, AND THE SECOND IS THE ONE THAT MATTERS: «no
              target is set for this period» is the sentence EXPLAINING why all four figures read
              as an em dash, so it was the least legible thing on a screen of dashes.
            */
            <Hint id="sp-period">
              {performance.target
                ? t('spPeriodRange', {
                    label: performance.target.periodLabel,
                    // CLOSURE B ITEM 14 — these two reached a reader inside «{from} — {to}»,
                    // so the period a target is measured over printed in the ISO shape.
                    from: formatDate(performance.target.periodStart, language),
                    to: formatDate(performance.target.periodEnd, language),
                  })
                : t('spNoTarget')}
            </Hint>
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {performance ? (
          <>
            {isManager ? (
              <Card title={performance.target ? t('spReviseButton') : t('spSetButton')}>
                <Form labels={labels} onValidSubmit={onSetTarget} data-sp-target="">
                  <FormGrid>
              {!performance.target ? (
                <>
                  <Field
                    label={t('dashPeriodStart')}
                    name="periodStart"
                    hint={t('dashPeriodStartHint')}
                    required
                  >
                    {(fieldProps) => (
                      <>
                        <TextInput
                          {...fieldProps}
                          name="periodStart"
                          type="date"
                          value={targetPeriodStart}
                          onChange={(e) => setTargetPeriodStart(e.target.value)}
                          required
                        />
                        <DateEcho value={targetPeriodStart} />
                      </>
                    )}
                  </Field>
                  <Field
                    label={t('dashPeriodEnd')}
                    name="periodEnd"
                    hint={t('dashPeriodEndHint')}
                    required
                  >
                    {(fieldProps) => (
                      <>
                        <TextInput
                          {...fieldProps}
                          name="periodEnd"
                          type="date"
                          value={targetPeriodEnd}
                          onChange={(e) => setTargetPeriodEnd(e.target.value)}
                          required
                        />
                        <DateEcho value={targetPeriodEnd} />
                      </>
                    )}
                  </Field>
                </>
              ) : null}
                    <Field label={t('spTargetNewProspects')} name="targetNewProspects" required>
                      {(fieldProps) => (
                        <TextInput
                          {...fieldProps}
                          name="targetNewProspects"
                          type="number"
                          min={1}
                          value={targetNewProspects}
                          onChange={(e) => setTargetNewProspects(e.target.value)}
                          required
                        />
                      )}
                    </Field>
                  </FormGrid>
                  <Button type="submit" variant="primary">
                {/* CLOSURE B ITEM 31 — English on an Arabic screen. The two words are
                    DERIVED from her own shipped sentences rather than composed freely:
                    `spTargetRevised` is «جرى تعديل الحصة المستهدفة.» and `spTargetSet` is
                    «جرى تحديد الحصة المستهدفة.», so the button takes each one's verbal
                    noun and its object. Registered per decision 180 ruling 4. */}
                    {performance.target ? t('spReviseTarget') : t('spSetTarget')}
                  </Button>
                  {targetError ? <ErrorState title={targetError} /> : null}
                  {targetMessage ? <p>{targetMessage}</p> : null}
                </Form>
              </Card>
            ) : null}
          </>
        ) : loadError ? null : hasLookedUp ? null : isManager ? (
          <EmptyState title={t('spPickFirst')} />
        ) : (
          <SkeletonList rows={4} label={t('dashLoading')} />
        )}
      </DashboardPage>
    </main>
  );
}
