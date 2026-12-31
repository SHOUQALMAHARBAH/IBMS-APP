'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import {
  NewStatementForm,
  StatementScheduleForm,
} from '../../../components/customer-statement/StatementForms';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ListPage } from '../../../components/templates';
import {
  Badge,
  Button,
  ErrorState,
  Field,
  PageHeader,
  SidePanel,
  TextInput,
} from '../../../components/ui';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import {
  listCustomerStatements,
  SENT_STATE_LABEL,
  SENT_STATE_TONE,
  type Page,
  type StatementRow,
} from '../../../lib/customer-statement/statement-api';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';

/**
 * MODULE 17 items 2 and 4 — the statements the office prepared, and what became of each. A press opens
 * one; the button prepares a new one. `?customer=` is one customer's, and the form starts on him.
 */
export default function CustomerStatementsPage() {
  return (
    <Suspense fallback={null}>
      <CustomerStatements />
    </Suspense>
  );
}

/** The last thing that happened to a statement, in one mark. */
function Standing({ row }: { row: StatementRow }) {
  const { t } = useLanguage();
  const last = row.messages[0];
  if (row.link?.openedAt)
    return <Badge tone="success">{t('m17StOpened')}</Badge>;
  if (last && last.state !== 'FAILED')
    return (
      <Badge tone={SENT_STATE_TONE[last.state]}>
        {t(SENT_STATE_LABEL[last.state])}
      </Badge>
    );
  if (row.handOvers.length > 0)
    return <Badge tone="success">{t('m17StHandedOver')}</Badge>;
  if (last) return <Badge tone="danger">{t('m17StStateFailed')}</Badge>;
  return <Badge tone="neutral">{t('m17StNotGivenYet')}</Badge>;
}

function CustomerStatements() {
  const router = useRouter();
  const customerId = useSearchParams().get('customer') ?? undefined;
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canPrepare = hasPermission(user, 'customer-statement.prepare');
  const canSchedule = hasPermission(user, 'customer-statement.schedule.manage');
  const [panel, setPanel] = useState<'new' | 'schedule' | null>(null);
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<StatementRow> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const later = setTimeout(() => {
      setSearch(term.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(later);
  }, [term]);

  // Only the newest question may answer: a slower, older one would cover the list asked for last.
  const asked = useRef(0);
  const load = useCallback(async () => {
    if (!canPrepare) return;
    const mine = ++asked.current;
    setBusy(true);
    try {
      const list = await listCustomerStatements({
        customerId,
        q: search,
        page,
      });
      if (mine !== asked.current) return;
      setData(list);
      setLoadError(null);
    } catch (err) {
      if (mine !== asked.current) return;
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(
              t,
              'm17StRefusalAct',
              'customer-statement.prepare',
            )
          : actionErrorText(err, t, 'm17StLoadError'),
      );
    } finally {
      if (mine === asked.current) setBusy(false);
    }
  }, [canPrepare, customerId, search, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;
  if (!canPrepare && !canSchedule)
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusal(
            t,
            'm17StRefusalAct',
            'customer-statement.prepare',
          )}
        />
      </main>
    );
  // Whoever only chooses the sending has no list to read: the choice is his screen.
  if (!canPrepare)
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('m17ScHeading')} description={t('m17ScIntro')} />
        <StatementScheduleForm />
      </main>
    );

  const one = customerId ? data?.items[0]?.customer.name : undefined;
  return (
    <main style={pageStackStyle}>
      <ListPage
        title={
          one ? t('m17StTitleOf', { العميل: one }) : t('navCustomerStatements')
        }
        description={t('m17StIntro')}
        createAction={
          <>
            {customerId ? (
              <Button
                variant="secondary"
                onClick={() => router.push('/customer-statements')}
                data-testid="statements-all"
              >
                {t('m17StAll')}
              </Button>
            ) : null}
            {canSchedule ? (
              <Button
                variant="secondary"
                onClick={() => setPanel('schedule')}
                data-testid="statements-schedule-open"
              >
                {t('m17ScOpen')}
              </Button>
            ) : null}
            <Button
              variant="primary"
              onClick={() => setPanel('new')}
              data-testid="statements-new"
            >
              {t('m17StNew')}
            </Button>
          </>
        }
        list={{
          testId: 'statements',
          stages: [],
          columns: [
            t('m17StColPeriod'),
            t('m17StColStanding'),
            t('m17StColPreparedOn'),
            t('m17StColPreparedBy'),
          ],
          columnKinds: [null, null, null, 'person'],
          filters: customerId ? undefined : (
            <Field label={t('m17StSearch')} name="search">
              {(fp) => (
                <TextInput
                  {...fp}
                  type="search"
                  name="search"
                  value={term}
                  maxLength={120}
                  onChange={(e) => setTerm(e.target.value)}
                  data-testid="statements-search"
                />
              )}
            </Field>
          ),
          rows:
            data?.items.map((row) => ({
              id: row.id,
              name: row.customer.name,
              href: `/customer-statements/${row.id}`,
              cells: [
                t('m17StPeriod', {
                  من: formatDate(row.from, language),
                  إلى: formatDate(row.to, language),
                }),
                <Standing key="standing" row={row} />,
                formatDate(row.preparedAt, language),
                <bdi key="by">
                  {row.scheduled ? t('m17StBySchedule') : row.preparedByName}
                </bdi>,
              ],
            })) ?? null,
          loadError,
          page,
          pageSize: data?.pageSize ?? 25,
          total: data?.total ?? 0,
          onPageChange: setPage,
          busy,
          labels: {
            name: t('m17StColCustomer'),
            empty: t(search ? 'm17StEmptySearch' : 'm17StEmpty'),
            stripLabel: t('navCustomerStatements'),
            terminalStripLabel: t('navCustomerStatements'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
      <SidePanel
        open={panel === 'new'}
        heading={t('m17StNewHeading')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="statement-new-panel"
      >
        <NewStatementForm
          customerId={customerId}
          onPrepared={(id) => router.push(`/customer-statements/${id}`)}
        />
      </SidePanel>
      <SidePanel
        open={panel === 'schedule'}
        heading={t('m17ScHeading')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="statement-schedule-panel"
      >
        <StatementScheduleForm />
      </SidePanel>
    </main>
  );
}
