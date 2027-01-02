'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { ListPage } from '../../../components/templates';
import {
  ActForm,
  Badge,
  Button,
  ErrorState,
  PageHeader,
  SidePanel,
} from '../../../components/ui';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { MandatePane } from '../../../components/mandate/MandatePane';
import { lineNames } from '../../../components/mandate/MandateForms';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  listMandates,
  MANDATE_KIND_LABEL,
  MANDATE_STATE_LABEL,
  MANDATE_STATE_TONE,
  type Mandate,
  type MandateList,
  type MandateView,
} from '../../../lib/mandate/mandate-api';

/**
 * MODULE 4 — the mandates that need somebody: waiting for the customer, or about to end. A row opens
 * the customer's file on its «التفويض» tab, where every act on a mandate is.
 *
 * 🔴 A CLAIMS EMPLOYEE HOLDS `mandate.request` AND NOT THE CUSTOMER'S FILE, so for him that tab is a
 * refusal and he had no screen to ask from. `?customer=` is the same tab without the file round it,
 * and it is where the list and the button at the top lead whoever may not open files.
 */
const VIEWS: readonly {
  key: MandateView;
  label: TranslationKey;
  empty: TranslationKey;
}[] = [
  { key: 'WAITING', label: 'm4ViewWaiting', empty: 'm4EmptyWaiting' },
  { key: 'ENDING', label: 'm4ViewEnding', empty: 'm4EmptyEnding' },
  { key: 'ALL', label: 'm4ViewAll', empty: 'm4EmptyAll' },
];

/** What happened to the link of a request still waiting; nothing for any other mandate. */
function linkWord(mandate: Mandate): TranslationKey | null {
  if (mandate.state !== 'AWAITING_CUSTOMER' || mandate.link === null)
    return null;
  if (mandate.link.state === 'WRONG_ATTEMPTS') return 'm4LinkShortWrong';
  if (mandate.link.state === 'EXPIRED') return 'm4LinkShortExpired';
  return mandate.link.sent ? 'm4LinkShortSent' : 'm4LinkShortNotSent';
}

/** One customer's mandates, for a reader who may not open the customer's file. */
function OneCustomer({ customerId }: { customerId: string }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [name, setName] = useState<string | null>(null);
  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={name ?? t('navMandates')}
        actions={
          <Button
            variant="secondary"
            onClick={() => router.push('/mandates')}
            data-testid="mandates-back"
          >
            {t('m4BackToList')}
          </Button>
        }
      />
      <MandatePane key={customerId} customerId={customerId} onName={setName} />
    </main>
  );
}

export default function MandatesPage() {
  return (
    <Suspense fallback={null}>
      <Mandates />
    </Suspense>
  );
}

function Mandates() {
  const router = useRouter();
  const customerId = useSearchParams().get('customer');
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRead = hasPermission(user, 'mandate.read');
  const canAsk = hasPermission(user, 'mandate.request');
  const canSearch = hasPermission(user, 'customer.read');
  const canOpenFile = hasPermission(user, 'customer.360-view.read');
  const [choosing, setChoosing] = useState(false);
  const [chosenCustomer, setChosenCustomer] = useState('');

  const [view, setView] = useKeptOnReturn<MandateView>('/mandates', 'view', 'WAITING');
  const [page, setPage] = useKeptOnReturn('/mandates', 'page', 0);
  const [list, setList] = useState<{
    view: MandateView;
    data: MandateList;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!canRead || customerId !== null) return;
    setBusy(true);
    try {
      setList({ view, data: await listMandates(view, page) });
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'm4RefusalAct', 'mandate.read')
          : actionErrorText(err, t, 'm4LoadError'),
      );
    } finally {
      setBusy(false);
    }
  }, [canRead, customerId, view, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;
  if (!canRead)
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusal(t, 'm4RefusalAct', 'mandate.read')}
        />
      </main>
    );

  if (customerId !== null) return <OneCustomer customerId={customerId} />;

  const mandatesOf = (id: string) =>
    canOpenFile
      ? `/customers/${id}?pane=mandates`
      : `/mandates?customer=${encodeURIComponent(id)}`;
  const shown = list?.view === view ? list.data : null;
  const chosen = VIEWS.find((option) => option.key === view) ?? VIEWS[0];

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('navMandates')}
        description={
          view === 'ENDING' && shown
            ? shown.endingBy === null
              ? t('m7EndingNoFigure')
              : t('m7EndingUntil', {
                  التاريخ: formatDate(shown.endingBy, language),
                })
            : t('m4ListIntro')
        }
        createAction={
          canSearch ? (
            <Button
              variant={canAsk ? 'primary' : 'secondary'}
              onClick={() => {
                setChosenCustomer('');
                setChoosing(true);
              }}
              data-testid="mandates-choose-customer"
            >
              {t(canAsk ? 'm4OpenAsk' : 'm4OpenOther')}
            </Button>
          ) : null
        }
        list={{
          testId: 'mandates',
          stages: VIEWS.map((option) => ({
            key: option.key,
            label: t(option.label),
            count: list?.data.counts[option.key],
          })),
          selected: view,
          onSelectStage: (key) => {
            const next = VIEWS.find((option) => option.key === key);
            if (!next) return;
            setView(next.key);
            setPage(0);
          },
          columns: [
            t('m4ColState'),
            t('m4Kind'),
            t('m4ColLines'),
            t('m4ColPeriod'),
            t('m4ColLink'),
          ],
          rows:
            shown?.items.map((mandate) => {
              const word = linkWord(mandate);
              return {
                id: mandate.id,
                name: mandate.customer.name,
                href: mandatesOf(mandate.customer.id),
                cells: [
                  <Badge key="state" tone={MANDATE_STATE_TONE[mandate.state]}>
                    {t(MANDATE_STATE_LABEL[mandate.state])}
                  </Badge>,
                  t(MANDATE_KIND_LABEL[mandate.kind]),
                  lineNames(mandate.lines, language),
                  mandate.endsOn === null
                    ? t('m4PeriodOpen', {
                        من: formatDate(mandate.startsOn, language),
                      })
                    : t('m4Period', {
                        من: formatDate(mandate.startsOn, language),
                        إلى: formatDate(mandate.endsOn, language),
                      }),
                  word ? t(word) : t('commonEmptyField'),
                ],
              };
            }) ?? null,
          loadError,
          page,
          pageSize: shown?.pageSize ?? 25,
          total: shown?.total ?? 0,
          onPageChange: setPage,
          busy,
          labels: {
            name: t('m4ColCustomer'),
            empty: t(chosen.empty),
            stripLabel: t('navMandates'),
            terminalStripLabel: t('navMandates'),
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
        open={choosing}
        heading={t('m4OpenHeading')}
        closeLabel={t('commonClose')}
        onClose={() => setChoosing(false)}
        testId="mandates-choose-panel"
      >
        <ActForm
          labels={{ customerId: t('m4OpenCustomer') }}
          onValidSubmit={() => router.push(mandatesOf(chosenCustomer))}
          submitLabel={t('m4OpenGo')}
          variant="primary"
        >
          <EntitySearch
            kind="customer"
            name="customerId"
            value={chosenCustomer}
            onChange={setChosenCustomer}
            label={t('m4OpenCustomer')}
            required
          />
        </ActForm>
      </SidePanel>
    </main>
  );
}
