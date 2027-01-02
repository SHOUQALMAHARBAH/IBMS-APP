'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  listReferenceRows,
  narrowedRows,
  REFERENCE_LIST_LABEL_KEY,
  REFERENCE_LIST_NAMES,
  referenceRowUse,
  restartReferenceRow,
  stopReferenceRow,
  type ReferenceListName,
  type ReferenceListRow,
} from '../../../lib/provider/reference-row-api';
import {
  Badge,
  Button,
  ConfirmDialog,
  Field,
  FilterBar,
  Hint,
  Select,
  Spinner,
  TextInput,
  useToast,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ListPage } from '../../../components/templates';

const PAGE = 25;

/** A list's rows, kept with the list they came from: a slower answer never fills another list. */
interface Loaded {
  list: ReferenceListName;
  rows: ReferenceListRow[] | null;
  error: string | null;
}
interface Asked {
  row: ReferenceListRow;
  /** How many records carry it; null while it is counted. */
  records: number | null;
  failed: string | null;
}

/** Ledger ط١٧٥ — the provider stops a row of a list every office chooses from, and starts it again. */
export default function ProviderReferenceListsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const [list, setList] = useState<ReferenceListName>('insurance-lines');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [search, setSearch] = useState('');
  const [state, setState] = useState<'' | 'USED' | 'STOPPED'>('');
  const [page, setPage] = useState(0);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [busy, setBusy] = useState(false);
  const done = useToast('reference-row-done');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    let left = false;
    void (async () => {
      try {
        const rows = await listReferenceRows(list);
        if (!left) setLoaded({ list, rows, error: null });
      } catch (err) {
        if (left) return;
        setLoaded({
          list,
          rows: null,
          error: isPermissionRefused(err)
            ? permissionRefusal(
                t,
                'c2RefRefusalAct',
                'provider.legal-value.declare',
              )
            : actionErrorText(err, t, 'c2RefLoadError'),
        });
      }
    })();
    return () => {
      left = true;
    };
  }, [user, list, t]);

  if (isLoading || !user) return null;
  const mayStop = hasPermission(user, 'provider.legal-value.declare');
  const current = loaded?.list === list ? loaded : null;
  const nameOf = (row: ReferenceListRow) =>
    language === 'AR' ? row.nameAr : row.nameEn;
  const shown =
    current?.rows == null ? null : narrowedRows(current.rows, search, state);
  const hasUnder = list === 'insurance-lines' || list === 'financial-ratings';
  const underOf = (row: ReferenceListRow) =>
    row.under === 'LIFE' || row.under === 'GENERAL'
      ? t(ENUM_LABEL.InsuranceLineCategory[row.under])
      : row.under;

  function ask(row: ReferenceListRow) {
    setAsked({ row, records: null, failed: null });
    if (row.stopped) return;
    void (async () => {
      try {
        const { records } = await referenceRowUse(list, row.id);
        setAsked((now) => (now?.row.id === row.id ? { ...now, records } : now));
      } catch (err) {
        const failed = actionErrorText(err, t, 'c2RefLoadError');
        setAsked((now) => (now?.row.id === row.id ? { ...now, failed } : now));
      }
    })();
  }

  async function act({ row, records }: Asked) {
    // The number is read before the stop: where it could not be counted, it is asked for again.
    if (!row.stopped && records === null) return ask(row);
    setBusy(true);
    try {
      const next = row.stopped
        ? await restartReferenceRow(list, row.id)
        : await stopReferenceRow(list, row.id);
      setLoaded((now) =>
        now?.list !== list || now.rows === null
          ? now
          : {
              ...now,
              rows: now.rows.map((r) => (r.id === next.id ? next : r)),
            },
      );
      setAsked(null);
      done.say(
        t(next.stopped ? 'c2RefStoppedDone' : 'c2RefRestartedDone', {
          الاسم: nameOf(next),
        }),
      );
    } catch (err) {
      const failed = actionErrorText(err, t, 'c2RefStopError');
      setAsked((now) => (now === null ? now : { ...now, failed }));
    } finally {
      setBusy(false);
    }
  }

  function consequence({ row, records, failed }: Asked) {
    if (failed !== null) return <p role="alert">{failed}</p>;
    if (row.stopped) return t('c2RefRestartBody');
    if (records === null) return <Spinner label={t('c2RefCounting')} />;
    return records === 0
      ? t('c2RefStopBodyNone')
      : t('c2RefStopBody', { العدد: formatNumber(records, language) });
  }

  return (
    <main style={pageStackStyle} data-reference-list={list}>
      <ListPage
        title={t('c2RefHeading')}
        description={t('c2RefIntro')}
        createAction={null}
        list={{
          testId: 'reference-rows',
          stages: [],
          filters: (
            <FilterBar>
              <Field label={t('c2RefList')} name="list">
                {(props) => (
                  <Select
                    {...props}
                    name="list"
                    value={list}
                    onChange={(e) => {
                      setList(e.target.value as ReferenceListName);
                      setSearch('');
                      setState('');
                      setPage(0);
                    }}
                  >
                    {REFERENCE_LIST_NAMES.map((name) => (
                      <option key={name} value={name}>
                        {t(REFERENCE_LIST_LABEL_KEY[name])}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t('c2RefSearch')} name="search">
                {(props) => (
                  <TextInput
                    {...props}
                    name="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                  />
                )}
              </Field>
              <Field label={t('c2RefState')} name="state">
                {(props) => (
                  <Select
                    {...props}
                    name="state"
                    value={state}
                    onChange={(e) => {
                      setState(e.target.value as typeof state);
                      setPage(0);
                    }}
                  >
                    <option value="">{t('c2RefStateAll')}</option>
                    <option value="USED">{t('c2RefInUse')}</option>
                    <option value="STOPPED">{t('c2RefStopped')}</option>
                  </Select>
                )}
              </Field>
            </FilterBar>
          ),
          columns: [
            ...(hasUnder ? [t('c2RefUnder')] : []),
            t('c2RefState'),
          ],
          rows:
            shown === null
              ? null
              : shown.slice(page * PAGE, (page + 1) * PAGE).map((row) => ({
                  id: row.id,
                  name: nameOf(row),
                  ltr: list === 'financial-ratings',
                  ...(row.stopped && row.stoppedAt && row.stoppedByName
                    ? {
                        meta: (
                          <Hint id={`stopped-${row.id}`}>
                            {t('c2RefStoppedBy', {
                              الاسم: row.stoppedByName,
                              التاريخ: formatDate(row.stoppedAt, language),
                            })}
                          </Hint>
                        ),
                      }
                    : row.neverStopped
                      ? {
                          meta: (
                            <Hint id={`never-${row.id}`}>
                              {t('c2RefNever')}
                            </Hint>
                          ),
                        }
                      : {}),
                  cells: [
                    ...(hasUnder ? [underOf(row)] : []),
                    row.stopped ? (
                      <Badge tone="warning">{t('c2RefStopped')}</Badge>
                    ) : (
                      <Badge tone="success">{t('c2RefInUse')}</Badge>
                    ),
                  ],
                  action:
                    mayStop && !row.neverStopped ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={t(
                          row.stopped ? 'c2RefRestartNamed' : 'c2RefStopNamed',
                          { الاسم: nameOf(row) },
                        )}
                        onClick={() => ask(row)}
                      >
                        {t(row.stopped ? 'c2RefRestart' : 'c2RefStop')}
                      </Button>
                    ) : null,
                })),
          loadError: current?.error ?? null,
          page,
          pageSize: PAGE,
          total: shown?.length ?? 0,
          onPageChange: setPage,
          labels: {
            name: t('c2RefName'),
            action: t('c2RefAction'),
            empty:
              search.trim() !== '' || state !== ''
                ? t('c2RefEmptyFiltered')
                : t('c2RefEmpty'),
            stripLabel: t('c2RefHeading'),
            terminalStripLabel: t('c2RefHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
      {asked === null ? null : (
        <ConfirmDialog
          open
          tone={asked.row.stopped ? 'primary' : 'danger'}
          heading={t(
            asked.row.stopped ? 'c2RefRestartHeading' : 'c2RefStopHeading',
            { الاسم: nameOf(asked.row) },
          )}
          body={consequence(asked)}
          irreversibleNote={
            asked.row.stopped ? undefined : t('c2RefStopNote')
          }
          confirmLabel={t(asked.row.stopped ? 'c2RefRestart' : 'c2RefStop')}
          cancelLabel={t('c2RefCancel')}
          busy={
            busy ||
            (!asked.row.stopped &&
              asked.records === null &&
              asked.failed === null)
          }
          onConfirm={() => void act(asked)}
          onCancel={() => setAsked(null)}
          testId="reference-row-confirm"
        />
      )}
    </main>
  );
}
