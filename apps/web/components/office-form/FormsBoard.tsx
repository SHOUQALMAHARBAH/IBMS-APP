'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { ORIGIN_WORD, placeName } from '../../lib/office-form/form-words';
import {
  listForms,
  type FormPurpose,
  type FormRow,
} from '../../lib/office-form/office-form-api';
import {
  cfQuietStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  MoneyLoadFailed,
  StateButtons,
  useMoneyData,
} from '../finance/money-list';
import { Badge, EmptyState, SkeletonList, Table, Td, Th, Tr } from '../ui';
import { ofLineNameStyle } from './office-form.styles';
import { formPath, versionPath } from './paths';

const PLACES_SHOWN = 2;
type Filter = 'ALL' | FormPurpose;

/** Every form of the office: what waits for somebody first, then the rest by name. */
export function FormsBoard({
  onPurpose,
}: {
  onPurpose: (purpose: FormPurpose) => void;
}) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => listForms(), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'c1fLoadError');
  const [filter, setFilter] = useState<Filter>('ALL');

  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={6} label={t('commonLoading')} />;

  const of = (purpose: Filter) =>
    purpose === 'ALL' ? data : data.filter((f) => f.purpose === purpose);
  const shown = of(filter).toSorted(
    (a, b) => Number(b.review !== null) - Number(a.review !== null),
  );
  const number = (value: number) => formatNumber(value, language);

  const waiting = (form: FormRow) =>
    form.review === null ? null : (
      <Link
        href={versionPath({ formId: form.id, versionId: form.review.id })}
        data-waits={String(form.review.unanswered)}
      >
        <Badge tone="warning">
          {form.review.unanswered === 0
            ? t('c1fWaitsReady')
            : t('c1fWaits', { العدد: number(form.review.unanswered) })}
        </Badge>
      </Link>
    );
  const places = (form: FormRow) => {
    if (form.uses.length === 0) return t('c1fServesNowhere');
    const names = [...new Set(form.uses.map((use) => placeName(t, use)))];
    const more = names.length - PLACES_SHOWN;
    return [
      ...names.slice(0, PLACES_SHOWN),
      ...(more > 0 ? [t('c1fServesMore', { العدد: number(more) })] : []),
    ].join('، ');
  };

  return (
    <div style={cfStackStyle} data-testid="office-forms-list">
      <StateButtons
        label={t('c1fFilterLabel')}
        value={filter}
        onChange={(next) => {
          setFilter(next);
          if (next !== 'ALL') onPurpose(next);
        }}
        options={[
          { value: 'ALL', label: t('c1fFilterAll'), count: data.length },
          {
            value: 'APPLICATION',
            label: t('c1fPurposeApplication'),
            count: of('APPLICATION').length,
          },
          {
            value: 'OPERATION',
            label: t('c1fPurposeOperation'),
            count: of('OPERATION').length,
          },
        ]}
        testId="office-forms-filter"
      />
      {shown.length === 0 ? (
        <EmptyState
          title={t('c1fEmpty')}
          description={t('c1fEmptyNext')}
          data-testid="office-forms-empty"
        />
      ) : (
        <Table data-pipeline-table="">
          <thead>
            <tr>
              <Th>{t('c1fWhose')}</Th>
              <Th>{t('c1fServes')}</Th>
              <Th>{t('c1fVersionInUse')}</Th>
              <Th numeric>{t('c1fFields')}</Th>
              <Th numeric>{t('c1fFilled')}</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((form) => (
              <Tr key={form.id} data-form={form.id}>
                <Td>
                  <span style={ofLineNameStyle}>
                    <Link href={formPath(form.id)}>
                      <bdi>{form.name}</bdi>
                    </Link>
                    <span style={cfQuietStyle}>
                      {t(ORIGIN_WORD[form.origin])}
                    </span>
                    {waiting(form)}
                  </span>
                </Td>
                <Td data-cell-label={t('c1fServes')}>{places(form)}</Td>
                <Td data-cell-label={t('c1fVersionInUse')}>
                  {form.active === null ? (
                    t('c1fNoVersionInUse')
                  ) : (
                    <span style={cfTightStackStyle}>
                      {t('c1fVersionNo', {
                        الرقم: number(form.active.version),
                      })}
                      {form.active.paperOnly ? (
                        <span style={cfQuietStyle}>{t('c1fPaperOnly')}</span>
                      ) : null}
                    </span>
                  )}
                </Td>
                <Td numeric data-cell-label={t('c1fFields')}>
                  {form.active === null ? null : number(form.active.fields)}
                </Td>
                <Td numeric data-cell-label={t('c1fFilled')}>
                  {number(form.filled)}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
