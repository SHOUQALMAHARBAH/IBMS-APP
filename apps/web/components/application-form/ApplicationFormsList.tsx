'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  APPLICATION_KINDS,
  FILLED_FORM_STATES,
  getApplicationChoices,
  listFilledForms,
  type ApplicationKind,
  type FilledFormRow,
  type FilledFormState,
  type LineChoice,
} from '../../lib/application-forms/application-forms-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { ChoiceField, TextField } from '../employee/staff-form';
import {
  MONEY_PAGE_SIZE,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { Badge, Button, FilterBar, Form } from '../ui';
import type { PipelineProps } from '../ui/Pipeline';
import {
  applicationAddress,
  FILL_CODE,
  KIND_LABEL,
  STATE_LABEL,
  STATE_TONE,
} from './words';

const NO_FILTERS = {
  search: '',
  lineId: '',
  kind: '' as ApplicationKind | '',
  formId: '',
  shared: '' as 'yes' | 'no' | '',
};

/** The list of the applications, as `ListPage` draws it. */
export function useApplicationFormsList(wanted: boolean): {
  list: Omit<PipelineProps, 'newAction'>;
  total: number | null;
} {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [state, setState] = useState<FilledFormState | ''>('');
  const [term, setTerm] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const set = (next: Partial<typeof NO_FILTERS>) =>
    setFilters((now) => ({ ...now, ...next }));
  const [page, setPage] = usePageOf(JSON.stringify([state, filters]));

  const fetcher = useCallback(
    async () =>
      wanted
        ? listFilledForms({
            lineId: filters.lineId || undefined,
            applicationKind: filters.kind || undefined,
            formId: filters.formId || undefined,
            shared: filters.shared || undefined,
            q: filters.search || undefined,
            state: state || undefined,
            page,
            pageSize: MONEY_PAGE_SIZE,
          })
        : null,
    [wanted, filters, state, page],
  );
  const { data, failed, busy } = useMoneyData(fetcher, 'c1aLoadError');
  const [lines, setLines] = useState<LineChoice[]>([]);
  useEffect(() => {
    if (!wanted) return;
    // Without them the list stands, and two of its filters have nothing to offer.
    getApplicationChoices().then(setLines, () => undefined);
  }, [wanted]);

  const forms = new Map(
    lines.flatMap((l) =>
      l.kinds.flatMap((k) => k.forms.map((f) => [f.id, f.name] as const)),
    ),
  );
  const filtered = state !== '' || filters !== NO_FILTERS;
  const countOf = (of: FilledFormState) => data?.states[of] ?? 0;
  const all = FILLED_FORM_STATES.reduce((n, of) => n + countOf(of), 0);

  return {
    total: data === null ? null : all,
    list: {
      testId: 'application-forms',
      stages: [
        { key: '', label: t('c1aStateAll'), count: all },
        ...FILLED_FORM_STATES.map((of) => ({
          key: of,
          label: t(STATE_LABEL[of]),
          count: countOf(of),
        })),
      ],
      selected: state,
      onSelectStage: (next) => setState(next as FilledFormState | ''),
      columns: [
        t('c1aCustomer'),
        t('policiesLineLabel'),
        t('c1aColKind'),
        t('c1aColForm'),
        t('c1aColState'),
        t('c1aColMade'),
      ],
      columnKinds: ['name', 'name', null, 'name', null, 'person'],
      rows:
        data?.items.map((row) => ({
          id: row.id,
          name: row.number,
          ltr: true,
          href: applicationAddress(row.id),
          cells: [
            <bdi key="customer">{row.customer.legalName}</bdi>,
            row.lineNameAr,
            t(KIND_LABEL[row.applicationKind]),
            t('c1aFormVersion', {
              النموذج: row.form.name,
              الرقم: String(row.form.version),
            }),
            <StateCell key="state" row={row} />,
            <MadeCell key="made" row={row} language={language} />,
          ],
        })) ?? null,
      loadError: failed,
      page,
      pageSize: data?.pageSize ?? MONEY_PAGE_SIZE,
      total: data?.total ?? 0,
      onPageChange: setPage,
      busy,
      filters: (
        <Form
          labels={{}}
          onValidSubmit={() => set({ search: term.trim() })}
          data-testid="application-filters"
        >
          <FilterBar
            actions={
              <>
                <Button type="submit" variant="secondary">
                  {t('c1aSearch')}
                </Button>
                {filtered ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setTerm('');
                      setState('');
                      setFilters(NO_FILTERS);
                    }}
                    data-testid="application-filters-clear"
                  >
                    {t('c1aClearFilters')}
                  </Button>
                ) : null}
              </>
            }
          >
            <TextField
              label={t('c1aSearchHint')}
              name="search"
              maxLength={120}
              value={term}
              onChange={setTerm}
              testId="application-search"
            />
            <ChoiceField
              label={t('policiesLineLabel')}
              name="lineId"
              value={filters.lineId}
              onChange={(lineId) => set({ lineId })}
              options={lines.map((l) => ({
                value: l.insuranceLineId ?? l.officeInsuranceLineId ?? '',
                label: l.nameAr,
              }))}
              emptyLabel={t('c1aFilterAny')}
              testId="application-filter-line"
            />
            <ChoiceField
              label={t('c1aColKind')}
              name="kind"
              value={filters.kind}
              onChange={(kind) => set({ kind })}
              options={APPLICATION_KINDS.map((kind) => ({
                value: kind,
                label: t(KIND_LABEL[kind]),
              }))}
              emptyLabel={t('c1aFilterAny')}
              testId="application-filter-kind"
            />
            <ChoiceField
              label={t('c1aColForm')}
              name="formId"
              value={filters.formId}
              onChange={(formId) => set({ formId })}
              options={[...forms].map(([value, label]) => ({ value, label }))}
              emptyLabel={t('c1aFilterAny')}
              testId="application-filter-form"
            />
            <ChoiceField
              label={t('c1aFilterShared')}
              name="shared"
              value={filters.shared}
              onChange={(shared) => set({ shared })}
              options={[
                { value: 'yes', label: t('c1aFilterSharedYes') },
                { value: 'no', label: t('c1aFilterSharedNo') },
              ]}
              emptyLabel={t('c1aFilterAny')}
              testId="application-filter-shared"
            />
          </FilterBar>
        </Form>
      ),
      labels: {
        name: t('c1aColNumber'),
        empty: t(
          filtered
            ? 'c1aListNone'
            : hasPermission(user, FILL_CODE)
              ? 'c1aListEmpty'
              : 'c1aListEmptyReader',
        ),
        stripLabel: t('c1aColState'),
        terminalStripLabel: t('c1aColState'),
        stageStates: {
          done: t('commonStageDone'),
          current: t('commonStageCurrent'),
          todo: t('commonStageTodo'),
        },
        busy: t('commonLoading'),
      },
    },
  };
}

export function StateCell({
  row,
}: {
  row: Pick<FilledFormRow, 'state' | 'shared'>;
}) {
  const { t } = useLanguage();
  return (
    <>
      <Badge tone={STATE_TONE[row.state]}>{t(STATE_LABEL[row.state])}</Badge>{' '}
      {row.shared ? (
        <Badge tone="info" data-shared="">
          {t('c1aSharedMark')}
        </Badge>
      ) : null}
    </>
  );
}

function MadeCell({
  row,
  language,
}: {
  row: FilledFormRow;
  language: 'AR' | 'EN';
}) {
  const { t } = useLanguage();
  return (
    <>
      <bdi>{row.createdByName ?? t('c1aNobody')}</bdi>
      <p style={cfQuietStyle}>{formatDate(row.createdAt, language)}</p>
    </>
  );
}
