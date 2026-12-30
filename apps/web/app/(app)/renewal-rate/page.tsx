'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { hasAnyPermission, hasPermission } from '../../../lib/auth/permissions';
import {
  getRenewalRate,
  type RenewalRate,
  type RenewalRateBy,
  type RenewalRateCounts,
  type RenewalRateGroup,
} from '../../../lib/renewal/renewal-api';
import {
  RENEWAL_NO_OUTCOME_WORD,
  RENEWAL_OUTCOME_WORD,
} from '../../../lib/renewal/renewal-words';
import {
  rateFigureHref,
  type RenewalOutcomeFilter,
} from '../../../lib/renewal/renewal-work-address';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  FilterBar,
  KpiTile,
  Note,
  SkeletonList,
  Table,
  Tabs,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { Select } from '../../../components/ui/Select';
import { DashboardPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { cfQuietStyle } from '../../../components/claim/claim-follow.styles';
import {
  rwFigureLinkStyle,
  rwNameCellStyle,
  rwRowNoteStyle,
  rwSectionStyle,
  rwYearFieldStyle,
} from '../../../components/renewal/renewal-work.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatNumber } from '../../../lib/i18n/format';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import {
  lineDisplayName,
  nullableLegalDisplayName,
} from '../../../lib/i18n/names';
import { permissionNameAr } from '../../../lib/admin/permission-names';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import type { TranslationKey } from '../../../lib/i18n/translations';

/*
 * MODULE 18 ITEM 10 — `/renewal-rate`: HOW MUCH OF WHAT ENDED WAS RENEWED.
 *
 * The figures come first: the whole office's rate, then the five counts it is made of. Under
 * them the same counts per insurance line, per insurer or per responsible employee, in the order
 * the api sends them.
 *
 * ## EVERY FIGURE OPENS EXACTLY THE CASES IT COUNTS
 *
 * A non-zero figure is the way into `/renewal-cases` narrowed to its year, its outcome and its
 * group — the address is written by `rateFigureHref`, which the list reads with the same file.
 * Two groups cannot be named to the list («nobody is recorded», «no line from the list of
 * lines»): their figures are drawn without a link rather than with one that opens more than they
 * count.
 *
 * ⛔ A rate that cannot be counted is SAID, never drawn as 0%: nothing ended with a recorded
 * outcome is a different fact from «none of them was renewed».
 */

const CODE = 'renewal.rate.read';
const LIST_CODES = ['renewal.read', 'renewal.notice.record'] as const;
const VIEWS: readonly RenewalRateBy[] = ['line', 'insurer', 'employee'];
const VIEW_WORD: Record<RenewalRateBy, TranslationKey> = {
  line: 'm18wRateByLine',
  insurer: 'm18wRateByInsurer',
  employee: 'm18wRateByEmployee',
};
/** This year and the four before it. */
const YEARS_OFFERED = 5;

/** The five counts, in the order they are read, each with the outcome the list filters by. */
const FIGURES: readonly {
  count: keyof RenewalRateCounts;
  outcome: RenewalOutcomeFilter;
  word: TranslationKey;
}[] = [
  {
    count: 'renewedSameInsurer',
    outcome: 'RENEWED_SAME_INSURER',
    word: RENEWAL_OUTCOME_WORD.RENEWED_SAME_INSURER,
  },
  {
    count: 'renewedOtherInsurer',
    outcome: 'RENEWED_OTHER_INSURER',
    word: RENEWAL_OUTCOME_WORD.RENEWED_OTHER_INSURER,
  },
  { count: 'lost', outcome: 'LOST', word: RENEWAL_OUTCOME_WORD.LOST },
  {
    count: 'notWanted',
    outcome: 'NOT_WANTED',
    word: RENEWAL_OUTCOME_WORD.NOT_WANTED,
  },
  {
    count: 'endedWithNoOutcome',
    outcome: 'NONE',
    word: RENEWAL_NO_OUTCOME_WORD,
  },
];

const isView = (value: string | null): value is RenewalRateBy =>
  VIEWS.some((view) => view === value);

function rateAddress(by: RenewalRateBy, year: number | null): string {
  const qs = new URLSearchParams();
  if (by !== 'line') qs.set('by', by);
  if (year !== null) qs.set('year', String(year));
  const query = qs.toString();
  return query ? `/renewal-rate?${query}` : '/renewal-rate';
}

export default function RenewalRatePage() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const allowed = hasPermission(user, CODE);
  const mayOpenList = hasAnyPermission(user, LIST_CODES);

  const byParam = params.get('by');
  const by: RenewalRateBy = isView(byParam) ? byParam : 'line';
  const yearParam = Number(params.get('year'));
  const askedYear =
    params.get('year') !== null && Number.isInteger(yearParam)
      ? yearParam
      : null;
  const askKey = `${by}:${askedYear ?? ''}`;

  /* «This year» is the OFFICE's year, and the api is what knows it: the first answer with no
     year named says which year that is. ⛔ Never this machine's clock — for three hours of every
     New Year's night it is a year behind Jordan's. */
  const [thisYear, setThisYear] = useState<number | null>(null);
  const [answer, setAnswer] = useState<{
    key: string;
    data: RenewalRate;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  // Only the newest question may answer.
  const asked = useRef(0);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !allowed) return;
    const mine = ++asked.current;
    void (async () => {
      try {
        let current = thisYear;
        let result: RenewalRate | null = null;
        if (current === null || askedYear === null) {
          result = await getRenewalRate(by);
          current = result.year;
        }
        // A year outside the five offered is not asked for: the picker could not show it.
        const offered =
          askedYear !== null &&
          askedYear <= current &&
          askedYear > current - YEARS_OFFERED;
        if (offered && (result === null || result.year !== askedYear)) {
          result = await getRenewalRate(by, askedYear);
        }
        if (result === null) result = await getRenewalRate(by);
        if (mine !== asked.current) return;
        // An answer that is not a rate is a read that failed: said as one, never drawn.
        if (!result.whole || !Array.isArray(result.groups)) {
          throw new Error('GET /renewal-cases/rate did not answer a rate');
        }
        setThisYear(current);
        setAnswer({ key: askKey, data: result });
        setLoadError(null);
      } catch (err) {
        if (mine !== asked.current) return;
        setAnswer(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'm18wRateRefusalAct', 'renewal.rate.read')
            : actionErrorText(err, t, 'm18wRateLoadError'),
        );
      }
    })();
    // `thisYear` is learnt BY this effect: naming it would ask the same question twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, allowed, askKey, reloads, t]);

  if (isLoading || !user) return null;

  if (!allowed) {
    return (
      <main style={pageStackStyle}>
        <DashboardPage
          title={t('navRenewalRate')}
          description={null}
          periodControl={null}
          filters={null}
          kpis={null}
        >
          <ErrorState
            title={permissionRefusal(
              t,
              'm18wRateRefusalAct',
              'renewal.rate.read',
            )}
            data-testid="renewal-rate-refused"
          />
        </DashboardPage>
      </main>
    );
  }

  // The figures on the screen while another view or year is on its way stay the last ones read.
  const data = answer?.data ?? null;
  const waiting = answer !== null && answer.key !== askKey;
  const count = (n: number) => formatNumber(n, language);
  const percent = (n: number) => ltrIsolate(`${count(n)}%`);
  const year = data?.year ?? null;
  const years =
    thisYear === null
      ? []
      : Array.from({ length: YEARS_OFFERED }, (_, back) => thisYear - back);

  /* The answer names its own view: while another view is on its way, the rows still on the
     screen are worded as the view they were counted in. */
  function groupName(view: RenewalRateBy, group: RenewalRateGroup): string {
    if (view === 'employee') {
      if (group.key === 'NONE') return t('m18wRateNoEmployee');
      return group.name.trim() || t('commonNameNotResolved');
    }
    if (view === 'insurer') {
      return (
        nullableLegalDisplayName(
          { legalName: group.name, legalNameAr: group.nameAr },
          language,
        ) || t('commonNameNotResolved')
      );
    }
    // The api's word for «no line» is a stored one; the screen says it in its own.
    if (group.key === 'NONE') return t('m18wRateNoLine');
    return lineDisplayName(
      { insuranceLine: group.name, insuranceLineAr: group.nameAr },
      language,
    );
  }

  const nothingEnded =
    data !== null &&
    FIGURES.every((figure) => data.whole.counts[figure.count] === 0);

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('navRenewalRate')}
        description={t('m18wRateIntro')}
        periodControl={
          years.length > 0 && year !== null ? (
            <FilterBar
              columns="minmax(9rem, auto) 1fr"
              data-renewal-rate-filters=""
            >
              <Field
                label={t('m18wRateYearLabel')}
                name="year"
                style={rwYearFieldStyle}
              >
                {(fieldProps) => (
                  <Select
                    {...fieldProps}
                    name="year"
                    value={String(year)}
                    onChange={(ev) =>
                      router.replace(
                        rateAddress(
                          by,
                          Number(ev.target.value) === thisYear
                            ? null
                            : Number(ev.target.value),
                        ),
                      )
                    }
                    data-testid="renewal-rate-year"
                  >
                    {years.map((offered) => (
                      <option key={offered} value={String(offered)}>
                        {String(offered)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </FilterBar>
          ) : null
        }
        filters={null}
        kpiLayout="peers"
        kpis={
          data === null || year === null ? null : (
            <>
              <KpiTile
                label={t('m18wRateHeadline')}
                value={
                  data.whole.ratePercent === null
                    ? t('m18wRateNone')
                    : percent(data.whole.ratePercent)
                }
                provenance={
                  data.whole.ratePercent === null
                    ? t('m18wRateNoneWhy')
                    : undefined
                }
                data-testid="renewal-rate-whole"
                data-rate-known={data.whole.ratePercent === null ? 'no' : 'yes'}
              />
              {FIGURES.map((figure) => {
                const n = data.whole.counts[figure.count];
                const href =
                  n > 0 && mayOpenList
                    ? rateFigureHref(year, figure.outcome)
                    : null;
                return (
                  <KpiTile
                    key={figure.count}
                    label={t(figure.word)}
                    value={count(n)}
                    onOpen={href === null ? undefined : () => router.push(href)}
                    openLabel={
                      href === null
                        ? undefined
                        : t('m18wRateOpenAria', {
                            النتيجة: t(figure.word),
                            العدد: count(n),
                          })
                    }
                    data-testid={`renewal-rate-whole-${figure.outcome}`}
                    data-rate-href={href ?? ''}
                  />
                );
              })}
            </>
          )
        }
      >
        {loadError ? (
          <ErrorState
            title={loadError}
            action={
              <Button
                variant="secondary"
                onClick={() => setReloads((n) => n + 1)}
                data-testid="renewal-rate-retry"
              >
                {t('m18wRetry')}
              </Button>
            }
            data-testid="renewal-rate-error"
          />
        ) : data === null || year === null ? (
          <SkeletonList rows={4} label={t('commonLoading')} />
        ) : (
          <section style={rwSectionStyle} data-testid="renewal-rate-body">
            {/* Counted, and not listed: said beside the figures, so a figure larger than the
                list it opens is explained before it is opened. Nothing at zero. */}
            {data.whole.notListed > 0 ? (
              <Note tone="neutral" data-testid="renewal-rate-not-listed">
                {t('m18wRateNotListedWhole', {
                  العدد: count(data.whole.notListed),
                })}
              </Note>
            ) : null}
            <p style={cfQuietStyle} data-testid="renewal-rate-how">
              {t('m18wRateHow')}
            </p>
            {mayOpenList ? null : (
              <Note tone="neutral" data-testid="renewal-rate-read-only">
                {t('m18wRateReadOnly', {
                  الصلاحية: permissionNameAr('renewal.read'),
                })}
              </Note>
            )}
            <Tabs
              tabs={VIEWS.map((view) => ({
                key: view,
                label: t(VIEW_WORD[view]),
                count: null,
              }))}
              active={by}
              onSelect={(key) => {
                if (isView(key)) router.replace(rateAddress(key, askedYear));
              }}
              label={t('m18wRateTabsLabel')}
            />
            {nothingEnded ? (
              <EmptyState
                title={t('m18wRateEmpty', { السنة: ltrIsolate(String(year)) })}
                description={t(
                  mayOpenList ? 'm18wRateEmptyNext' : 'm18wRateEmptyNextReader',
                )}
                action={
                  mayOpenList ? (
                    <Link href="/renewal-cases" prefetch={false}>
                      {t('m18wRateOpenList')}
                    </Link>
                  ) : undefined
                }
                data-testid="renewal-rate-empty"
              />
            ) : (
              <Table
                data-pipeline-table="renewal-rate"
                data-rate-by={data.by}
                aria-busy={waiting || undefined}
              >
                <thead>
                  <Tr>
                    <Th>{t(VIEW_WORD[data.by])}</Th>
                    <Th numeric>{t('m18wRateHeadline')}</Th>
                    {FIGURES.map((figure) => (
                      <Th key={figure.count} numeric>
                        {t(figure.word)}
                      </Th>
                    ))}
                  </Tr>
                </thead>
                <tbody>
                  {data.groups.map((group) => {
                    const name = groupName(data.by, group);
                    return (
                      <Tr key={group.key} data-rate-group={group.key}>
                        <Td
                          style={rwNameCellStyle}
                          data-cell-label={t(VIEW_WORD[data.by])}
                        >
                          <bdi>{name}</bdi>
                          {group.notListed > 0 ? (
                            <span
                              style={rwRowNoteStyle}
                              data-rate-not-listed=""
                            >
                              {t('m18wRateNotListed', {
                                العدد: count(group.notListed),
                              })}
                            </span>
                          ) : null}
                        </Td>
                        <Td numeric data-cell-label={t('m18wRateHeadline')}>
                          {group.ratePercent === null
                            ? t('m18wRateGroupNone')
                            : percent(group.ratePercent)}
                        </Td>
                        {FIGURES.map((figure) => {
                          const n = group.counts[figure.count];
                          const href =
                            n > 0 && mayOpenList
                              ? rateFigureHref(year, figure.outcome, {
                                  by: data.by,
                                  key: group.key,
                                })
                              : null;
                          return (
                            <Td
                              key={figure.count}
                              numeric
                              data-cell-label={t(figure.word)}
                              data-rate-figure={figure.outcome}
                            >
                              {href === null ? (
                                count(n)
                              ) : (
                                <Link
                                  href={href}
                                  prefetch={false}
                                  style={rwFigureLinkStyle}
                                  aria-label={t('m18wRateOpenGroupAria', {
                                    المجموعة: name,
                                    النتيجة: t(figure.word),
                                    العدد: count(n),
                                  })}
                                >
                                  {count(n)}
                                </Link>
                              )}
                            </Td>
                          );
                        })}
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </section>
        )}
      </DashboardPage>
    </main>
  );
}
