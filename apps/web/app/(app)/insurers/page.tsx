'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { listInsurers, type Insurer } from '../../../lib/insurer/insurer-api';
import { listSuspendedAgreementInsurerIds } from '../../../lib/insurer/insurer-agreement-api';
import { Badge } from '../../../components/ui';
import { isMfaEnrolmentError, isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  ErrorState,
  Field,
  FilterBar,
  Form,
  PageHeader,
  Select,
  SkeletonList,
  TextInput,
} from '../../../components/ui';
import {
  cardMetaStyle,
  cardStyle,
  pageStackStyle,
} from '../../../components/lead/lead.styles';
import {
  lineChipOfficeStyle,
  lineChipStyle,
  listGridStyle,
} from '../../../components/insurer/insurer.styles';
import { DeactivatedInsurerBadge } from '../../../components/insurer/DeactivatedInsurerBadge';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { insurerDisplayName } from '../../../lib/i18n/names';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { filterActionStyle } from '../../../components/ui/design-system.styles';

/**
 * The office's own insurer list.
 *
 * ## Why the status filter defaults to "all"
 *
 * A deactivated insurer is not gone — it keeps its policies, claims and invoices, and the office
 * can put it back in play. Hiding those rows by default would make an administrator think a company
 * had been deleted, and the one thing they most need to find is the row they stopped dealing with.
 * So the default shows both and says which is which.
 */
export default function InsurersPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  // The only control this screen gates is the register link, so it asks for the CREATE code and not a
  // blanket "can manage insurers". A reader who may edit an insurer but not register one should not be
  // offered a register button they would be refused.
  const canRegister = !!user && hasPermission(user, 'insurer.create');

  /*
   * OWNER DECISION 217 — «موقوفة» in the insurers list.
   *
   * ⛔ ASKED ONLY FOR A READER WHO HOLDS AN AGREEMENT CODE, and on a route of its own. The list's
   * payload carries nothing about agreements, so a reader who may open the list and not the
   * agreement is sent nothing about it and no request is made on their behalf — the module's own
   * rule (a reader who may not see a fact is not sent it), applied to a mark.
   */
  const canReadAgreements =
    !!user &&
    (hasPermission(user, 'insurer-agreement.read') ||
      hasPermission(user, 'insurer-agreement.manage'));
  const [suspended, setSuspended] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!canReadAgreements) return;
    let live = true;
    void listSuspendedAgreementInsurerIds()
      .then((ids) => {
        if (live) setSuspended(new Set(ids));
      })
      .catch(() => {
        /* A failed mark must not replace the list with an error about another route. The tab
           itself says «موقوفة» from its own request. */
      });
    return () => {
      live = false;
    };
  }, [canReadAgreements]);

  const [insurers, setInsurers] = useState<Insurer[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useKeptOnReturn('/insurers', 'search', '');
  const [searchTerm, setSearchTerm] = useKeptOnReturn('/insurers', 'searchTerm', '');
  useSearchAsTyped(search, searchTerm, setSearchTerm);
  const ask = useNewestAnswer();
  // `undefined` is "both", which is why this is not a boolean: `false` means "inactive only" and
  // the API distinguishes the two. A three-state control needs a three-state variable.
  const [activeOnly, setActiveOnly] = useKeptOnReturn<boolean | undefined>('/insurers', 'activeOnly', undefined);

  const load = useCallback(
    async (term: string, isActive: boolean | undefined) => {
      const mine = ask();
      try {
        const page = await listInsurers({
          ...(term ? { search: term } : {}),
          ...(isActive === undefined ? {} : { isActive }),
        });
        if (!mine()) return;
        setInsurers(page.items);
        setLoadError(null);
      } catch (err) {
        if (!mine()) return;
        setInsurers(null);
        setLoadError(
          isMfaEnrolmentError(err)
            ? t('insMfaRequired')
            : isPermissionRefused(err)
              ? permissionRefusal(t, 'insListRefusalAct', 'insurer.read')
            : actionErrorText(err, t, 'insListLoadError'),
        );
      }
    },
    [t, ask],
  );

  function onSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setSearchTerm(search);
  }

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load(searchTerm, activeOnly);
    })();
  }, [user, searchTerm, activeOnly, load]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('insListHeading')}
        description={t('insListIntro')}
        actions={
          /*
           * 🔴 MESSAGE 74 ROW 4 — «+ إضافة شركة تأمين», AT THE TOP EDGE.
           *
           * ⚠️ `Button` + `router.push`, WHICH IS THIS REPOSITORY'S OWN SHAPE FOR A NAVIGATING
           * CREATE — `/customers/[id]` does it for the needs assessment, and `ListPage`'s
           * `createAction` is handed a `Button` everywhere it is handed anything. A bare `<a>` is
           * the better SEMANTIC for something that navigates, and shipping one here would mean a
           * link-styled-as-a-button declaration this design system does not have — a second answer
           * to a question it has already answered, on one screen.
           */
          canRegister ? (
            <Button
              data-testid="insurer-add"
              onClick={() => router.push('/insurers/new')}
            >
              {t('insAddCompanyButton')}
            </Button>
          ) : null
        }
      />

      {/*
        🔴 ONE GRID LINE, ONE BASELINE — OWNER DECISION 199 RULING 2, ITEM 14: «search box, button
        and filter on three different baselines».

        This was a WRAPPING FLEX ROW in which the search and the filter each declared their own
        `flexDirection: 'column'` label stack — so each child sized itself, a two-line label made
        its neighbour ride high, and the three controls sat at three different heights. That is
        the defect `FilterBar`'s own header says a flex row cannot fix, and this is the fourth
        screen in this product to carry it.

        ⟶ `FilterBar` is a GRID with `align-items: end`. ⚠️ And the bare `<form>` goes with it:
        every control in it was raw, so an empty submit handed the reader «Please fill out this
        field» in English — decision 172 #3's own subject.
      */}
      {/* ⚠️ `labels` is what `Form` words its native refusals with — the search box is
          optional, so the map carries the one field a reader can be refused on. */}
      <Form labels={{ search: t('insSearchLabel') }} onValidSubmit={onSearchSubmit}>
        <FilterBar data-filter-bar="">
          <Field label={t('insSearchLabel')} name="search">
            {(p) => (
              <TextInput
                {...p}
                name="search"
                dir="auto"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
          </Field>
          <Field label={t('insFilterDealing')} name="activeOnly">
            {(p) => (
              <Select
                {...p}
                name="activeOnly"
                data-status-filter=""
                value={
                  activeOnly === undefined ? 'all' : activeOnly ? 'active' : 'inactive'
                }
                onChange={(e) =>
                  setActiveOnly(
                    e.target.value === 'all'
                      ? undefined
                      : e.target.value === 'active',
                  )
                }
              >
                <option value="all">{t('insFilterAll')}</option>
                <option value="active">{t('insFilterActive')}</option>
                <option value="inactive">{t('insFilterInactive')}</option>
              </Select>
            )}
          </Field>
          {/* ⛔ `justify-self: start`, so the submit does not stretch to its track — the same
              defect item 14 names on `/vendors`, one screen over. */}
          <div style={filterActionStyle}>
            <Button type="submit">{t('insSearchButton')}</Button>
          </div>
          {/*
            ⛔ THE CREATE CONTROL LEFT THIS FILTER BAR IN MESSAGE 74 ROW 4.
            It was a bare `<Link>` sitting between the search box and the search button, which is
            her walk's «بس في بحث ما في طريقة أضيف اي شركة»: the capability was granted, the control
            was on the page, and nobody looking for «add» looks inside a filter row. ⟶ It is a named
            action at the TOP EDGE now (decision 195 ruling 2), in the page header above.
          */}
        </FilterBar>
      </Form>

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {insurers ? (
        insurers.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            {searchTerm || activeOnly !== undefined
              ? t('insListEmptyFiltered')
              : t('insListEmpty')}
          </p>
        ) : (
          <div style={listGridStyle}>
            {insurers.map((ins) => (
              <article key={ins.id} style={cardStyle} data-insurer-card="">
                <h2 style={{ fontSize: '1.05rem', margin: 0 }}>
                  <Link href={`/insurers/${ins.id}`}>
                    {/* `bdi` because an Arabic company name beside Latin text reorders the
                        whole line otherwise — the same treatment every name gets in this app. */}
                    <bdi>{insurerDisplayName(ins, language)}</bdi>
                  </Link>
                  <DeactivatedInsurerBadge isActive={ins.isActive} />
                  {suspended.has(ins.id) ? (
                    <>
                      {' '}
                      <Badge tone="warning" data-agreement-suspended-mark="">
                        {t('insListAgreementSuspended')}
                      </Badge>
                    </>
                  ) : null}
                </h2>
                {ins.isOfficeLocal ? (
                  <p style={cardMetaStyle} title={t('insOfficeLocalExplain')}>
                    {t('insOfficeLocalBadge')}
                  </p>
                ) : null}
                <p style={cardMetaStyle}>{t('insLinesLabel')}</p>
                {ins.linesOffered.length === 0 ? (
                  <p style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
                    {t('insLinesNone')}
                  </p>
                ) : (
                  <div>
                    {ins.linesOffered.map((line) => (
                      <span
                        key={line.id}
                        style={line.isStandard ? lineChipStyle : lineChipOfficeStyle}
                        title={line.isStandard ? undefined : t('insOfficeLineBadge')}
                      >
                        <bdi>{language === 'AR' ? line.nameAr : line.nameEn}</bdi>
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('insListLoading')} />
      )}
    </main>
  );
}
