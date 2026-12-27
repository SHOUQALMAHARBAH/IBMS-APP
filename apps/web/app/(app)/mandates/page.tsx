'use client';

import { useCallback, useEffect, useState } from 'react';

import { ListPage } from '../../../components/templates';
import { Badge, ErrorState } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { lineNames } from '../../../components/mandate/MandateForms';
import { ApiError } from '../../../lib/auth/api-client';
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

export default function MandatesPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRead = hasPermission(user, 'mandate.read');

  const [view, setView] = useState<MandateView>('WAITING');
  const [page, setPage] = useState(0);
  const [list, setList] = useState<{
    view: MandateView;
    data: MandateList;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!canRead) return;
    setBusy(true);
    try {
      setList({ view, data: await listMandates(view, page) });
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm4RefusalAct', 'mandate.read')
          : actionErrorText(err, t, 'm4LoadError'),
      );
    } finally {
      setBusy(false);
    }
  }, [canRead, view, page, t]);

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

  const shown = list?.view === view ? list.data : null;
  const chosen = VIEWS.find((option) => option.key === view) ?? VIEWS[0];

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('navMandates')}
        description={t('m4ListIntro')}
        createAction={null}
        list={{
          testId: 'mandates',
          stages: VIEWS.map((option) => ({
            key: option.key,
            label: t(option.label),
            count: option.key === view ? shown?.total : undefined,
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
                href: `/customers/${mandate.customer.id}?pane=mandates`,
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
    </main>
  );
}
