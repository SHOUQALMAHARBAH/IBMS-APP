'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  listCustomers,
  type Customer,
  type ListCustomersFilter,
} from '../../../lib/customer/customer-api';
import {
  CountryField,
  useCustomerFormLists,
} from '../../../components/customer/CustomerFileInputs';
import { KYC_STATUS_LABEL_KEY } from '../../../lib/kyc/kyc-status-labels';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Badge,
  Button,
  Field,
  FilterBar,
  Form,
  Ltr,
  Select,
  TextInput,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import {
  cardMetaStyle,
  pageStackStyle,
} from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import type { TranslationKey } from '../../../lib/i18n/translations';
import type {
  CustomerStatus,
} from '../../../lib/customer/customer-api';
import {
  CUSTOMER_ENTITY_KINDS,
  customerSegmentOf,
  type CustomerSegment,
} from '@ibms/db/customer-entity-kind';
import {
  CUSTOMER_SEGMENT_LABEL,
  customerKindLabel,
} from '../../../lib/customer/customer-kind';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { withWesternDigits } from '../../../components/ui/normalize-for-search';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { canReachHref } from '../../../components/app/destinations';

/** «نوع العميل» as one list: a person, or which kind of entity. */
const KIND_FILTERS: readonly {
  value: CustomerSegment;
  filter: Pick<ListCustomersFilter, 'customerType' | 'entityKind'>;
}[] = [
  { value: 'INDIVIDUAL', filter: { customerType: 'INDIVIDUAL' } },
  ...CUSTOMER_ENTITY_KINDS.map((entityKind) => ({
    value: customerSegmentOf({ customerType: 'CORPORATE', entityKind }),
    filter: { customerType: 'CORPORATE', entityKind } as const,
  })),
];

const STATUS_LABEL_KEY: Record<CustomerStatus, TranslationKey> = {
  PENDING_KYC: 'customerStatusPendingKyc',
  ACTIVE: 'customerStatusActive',
  SUSPENDED: 'customerStatusSuspended',
  CLOSED: 'customerStatusClosed',
};

/** Owner decision 232 — the five filters added to the search and the responsible employee. */
type ExtraFilters = Pick<
  ListCustomersFilter,
  'customerType' | 'entityKind' | 'kycStatus' | 'incomplete' | 'nationality' | 'country'
>;
const NO_EXTRA_FILTERS: ExtraFilters = {};

// Roles the seeded permission grid grants `customer.create` to
// (packages/db/prisma/seed-data/permissions.ts) — a client-side hint only,
// same convention as leads/page.tsx's CAN_CREATE_LEAD_ROLES.

export default function CustomersPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Part F item #6 — bilingual full-text search (Arabic + English) over
  // legalName. `search` is the input's live value; `searchTerm` is what the list
  // is asked for: it follows the typing, and the button asks at once.
  const [search, setSearch] = useKeptOnReturn('/customers', 'search', '');
  const [searchTerm, setSearchTerm] = useKeptOnReturn('/customers', 'searchTerm', '');
  useSearchAsTyped(withWesternDigits(search), searchTerm, setSearchTerm);
  const ask = useNewestAnswer();
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(0);
  /*
   * THE OWNER FILTER — owner decision 183 ruling 2: *«التصفية بالموظف المسؤول تظهر فقط لمن يرى
   * عملاء غيره أصلاً»*.
   *
   * ⚠️ GATED ON THE EXISTING ALL-OWNERS CODE, AND THE REASON IS NOT TIDINESS. Without
   * `customer.all-owners.read` the api ALREADY forces `ownerUserId` to the caller's own id
   * (`customer.service.ts`: `ownerUserId: canViewAllOwners ? query.ownerUserId : actor.id`), so
   * the control would be a filter that silently does nothing — a reader would pick a colleague
   * and get their own customers back. ⛔ That is the empty-beneath-its-own-gate shape decision
   * 170 is about, in its quietest form: not a refusal, a wrong answer.
   */
  const [ownerFilter, setOwnerFilter] = useKeptOnReturn('/customers', 'ownerFilter', '');
  const [extra, setExtra] = useKeptOnReturn<ExtraFilters>('/customers', 'extra', NO_EXTRA_FILTERS);
  const canRead = hasPermission(user, 'customer.read');
  const lists = useCustomerFormLists(canRead);
  const isFiltered =
    searchTerm !== '' ||
    ownerFilter !== '' ||
    Object.values(extra).some((value) => value !== undefined && value !== '');
  const canFilterByOwner = hasPermission(user, 'customer.all-owners.read');
  /*
   * Decision 199 ruling 2 item 13 — the way forward out of an empty own-book.
   *
   * 🔴 ASKED AS «can this reader REACH the import screen», not as a code. Writing
   * `hasPermission(user, 'customer.bulk-import')` here put that code into this screen's generated
   * permission set, and `grantScreen` hands out a screen's codes — so granting «the customers
   * screen» would have begun handing out the ability to import an office's entire back-book. ⛔ An
   * access-scope change, which decision 195 ruling 6 says to stop for.
   */
  // The import's screen is also open to whoever only corrects its rows (module 3); that reader registers
  // customers by hand and is not told that an import is where they come from.
  const canImportCustomers =
    canReachHref(user, '/settings/customer-import') &&
    !hasPermission(user, 'customer.create');

  const loadCustomers = useCallback(
    async (
      term: string,
      nextPage = 0,
      owner = '',
      more: ExtraFilters = NO_EXTRA_FILTERS,
    ) => {
      const mine = ask();
      try {
        const result = await listCustomers({
          ...(term ? { search: term } : {}),
          ...(nextPage ? { page: nextPage } : {}),
          /* ⛔ Only when the reader may actually use it — see the state's own note. */
          ...(owner ? { ownerUserId: owner } : {}),
          ...more,
        });
        if (!mine()) return;
        setCustomers(result.items);
        setTotal(result.total);
        // The server's size, not a constant repeated here: it clamps what was
        // asked for, so this is the only honest source for the range label.
        setPageSize(result.pageSize);
        setPage(result.page);
        setLoadError(null);
      } catch (err) {
        if (!mine()) return;
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'customersRefusalAct', 'customer.read')
            : actionErrorText(err, t, 'commonTryAgain'),
        );
      }
    },
    [t, ask],
  );

  /** One filter changed. An emptied one is REMOVED, so «is anything filtered» stays one question. */
  function filterBy(change: ExtraFilters) {
    setExtra((prev) => {
      const next = { ...prev, ...change };
      for (const key of Object.keys(next) as (keyof ExtraFilters)[]) {
        if (next[key] === undefined) delete next[key];
      }
      return next;
    });
  }

  function onSearchSubmit(e: FormEvent) {
    e.preventDefault();
    // «٥٠» from an Arabic keyboard is the customer number 50.
    setSearchTerm(withWesternDigits(search));
  }

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await loadCustomers(searchTerm, 0, ownerFilter, extra);
    })();
  }, [user, searchTerm, loadCustomers, t, ownerFilter, extra]);

  if (isLoading || !user) return null;

  const canCreateCustomer = hasPermission(user, 'customer.create');
  // The DETAIL page's code, not this list's — see the row below.
  const canOpenProfile = hasPermission(user, 'customer.360-view.read');

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1, and the three things that moved are all hers.
       *
       * ⟶ THE CREATE CONTROL IS IN THE HEADER'S ACTIONS, on the far edge — «يكون زي زر بأول
       * الصفحة ع الطرف» — where it was a bare `<button>` under the intro.
       *
       * ⟶ THE OWNER FILTER AND THE SEARCH ARE ON ONE GRID LINE, where they were a `<div>` with
       * its own margins followed by a `<form>` with its own: two controls at two levels, which is
       * «في حقول طالعة و حقول نازلة» exactly.
       *
       * ⟶ AND THE PAGING LINE IS ABOVE THE TABLE. Its own comment said «Below the list, and it
       * hides itself when everything fits on one page»; her walk asks for it above, twice.
       */}
      <ListPage
        title={t('customersHeading')}
        description={t('customersProcessIntro')}
        createAction={
          canCreateCustomer ? (
            <Button
              onClick={() => router.push('/customers/new')}
              variant="primary"
              data-testid="customers-new"
            >
              {t('customersOnboardButton')}
            </Button>
          ) : null
        }
        above={
          <>
            {/*
              ONCE FOR THE LIST — closure B item 39.

              ⛔ NO NEW SENTENCE IS WRITTEN. `permissionRefusal` is the one place a refusal is
              worded, and `customerCrmRefusalAct` + `customer.360-view.read` is the pair
              `/customers/[id]` already ships for this very code; this is the same call that used
              to sit inside each card — printed 25 times on a page of 25 customers, which is
              decision 153 ruling 1's defect at twenty-five.

              ⚠️ IT IS GATED ON THERE BEING A LIST TO EXPLAIN. With no rows the three empty states
              are the true thing to say, and a refusal under «لا يوجد عملاء» would tell a reader
              they cannot open records that are not there.

              ⚠️ NULLISH, not `customers.length`: the list is `Customer[] | null` and null is the
              pre-load state, which is the `=== null` defect this repository has paid for four
              times — a load error would otherwise throw here and unmount the whole screen.
            */}
            {!canOpenProfile && (customers?.length ?? 0) > 0 ? (
              <p style={cardMetaStyle} data-permission-refusal>
                {permissionRefusal(
                  t,
                  'customerCrmRefusalAct',
                  'customer.360-view.read',
                )}
              </p>
            ) : null}
          </>
        }
        list={{
          testId: 'customers',
          /*
           * ⛔ NO STAGES. A customer's status is a state the onboarding wizard moves them through,
           * and `GET /customers` takes no status filter — so a strip would promise a switch
           * nothing answers. The status is a column.
           */
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          /* ⛔ THIS SCREEN'S OWN TWO HEADINGS, VALUES COPIED. Four screens already key
             «العميل» and «النوع» per screen (`tmColCustomer`, `complaintsColCustomer`,
             `opColType`, `rcScopeColType`) — that IS the house convention for a column heading,
             and borrowing another screen's key would put one word in two homes. The VALUES are
             copied rather than composed (180/1); both are registered in §١٧. */
          columns: [
            t('m11sCustomerNumber'),
            t('customersColType'),
            t('commonStatus'),
            t('m3FilterIncomplete'),
          ],
          rows:
            customers === null
              ? null
              : customers.map((customer) => ({
                  id: customer.id,
                  name: customer.legalName,
                  /*
                   * A ROW IS ONLY A CONTROL IF ITS DESTINATION OPENS.
                   *
                   * `customer.read` gates this list; `/customers/[id]` stays on
                   * `customer.360-view.read`. So PLACEMENT/CLAIMS/FINANCE and the two
                   * administrator roles can FIND a customer and cannot read one — which is the
                   * whole point of the split — and a clickable row would take them to a refusal.
                   * The frontend directive's rule is that a control a role cannot use does not
                   * exist on their screen, so the ROW stays and the LINK does not.
                   *
                   * ⚠️ AND THAT IS WHY `href` IS CONDITIONAL RATHER THAN THE WHOLE ROW: decision
                   * 182 ruling 6 says a name without a destination stays plain text, which is
                   * exactly this reader's case — `Pipeline` renders it as a `<span>`.
                   */
                  ...(canOpenProfile
                    ? { href: `/customers/${customer.id}` }
                    : {}),
                  /*
                   * «الموظف المسؤول» — owner decision 183 ruling 2.
                   *
                   * ⛔ NOTHING RENDERS WHEN THE NAME IS ABSENT, which is a real state: a `User`
                   * can be deactivated while the customers they signed up keep their
                   * `ownerUserId`. An id would be noise — and `check:rendered-identifiers` is the
                   * gate that keeps one off a screen.
                   */
                  ...(customer.ownerName
                    ? {
                        meta: `${t('commonResponsibleEmployee')}: ${customer.ownerName}`,
                      }
                    : {}),
                  cells: [
                    // Owner decision 240/8 — what people say to each other, and what tells two
                    // customers of one name apart on this list.
                    customer.customerNumber === undefined ? (
                      '—'
                    ) : (
                      <span key="number" data-customer-number={customer.id}>
                        <Ltr>{String(customer.customerNumber)}</Ltr>
                      </span>
                    ),
                    t(customerKindLabel(customer)),
                    t(STATUS_LABEL_KEY[customer.status]),
                    customer.isFileIncomplete === undefined ? (
                      '—'
                    ) : (
                      <Badge
                        key="file"
                        tone={customer.isFileIncomplete ? 'warning' : 'success'}
                        data-file-incomplete={String(customer.isFileIncomplete)}
                      >
                        {t(
                          customer.isFileIncomplete
                            ? 'm3FilterIncompleteYes'
                            : 'm3FilterIncompleteNo',
                        )}
                      </Badge>
                    ),
                  ],
                })),
          loadError,
          /* The search term travels with the page so paging a filtered list stays filtered. */
          page,
          pageSize,
          total,
          onPageChange: (next) =>
            void loadCustomers(searchTerm, next, ownerFilter, extra),
          filters: (
            <Form
              labels={{
                search: t('customersSearchLabel'),
                ownerUserId: t('commonResponsibleEmployee'),
              }}
              onValidSubmit={onSearchSubmit}
            >
              <FilterBar
                columns="repeat(4, minmax(0, 1fr))"
                actions={
                  <>
                    <Button type="submit" variant="primary">
                      {t('customersSearchLabel')}
                    </Button>
                    {isFiltered ? (
                      <Button
                        variant="ghost"
                        data-testid="customers-filter-clear"
                        onClick={() => {
                          setSearch('');
                          setSearchTerm('');
                          setOwnerFilter('');
                          setExtra(NO_EXTRA_FILTERS);
                        }}
                      >
                        {t('m3FilterClear')}
                      </Button>
                    ) : null}
                  </>
                }
              >
                <Field label={t('customersSearchLabel')} name="search">
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="search"
                      dir="auto"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t('m11sCustomersSearchHint')}
                    />
                  )}
                </Field>
                {/*
                  «التصفية بالموظف المسؤول» — owner decision 183 ruling 2, and ⛔ ONLY for a holder
                  of the existing all-owners code. Without it the api already forces the filter to
                  the caller's own id, so this control would be one that silently returns the
                  reader's own customers whoever they picked — a wrong answer rather than a
                  refusal, which is the quietest form of decision 170's own defect.

                  ⚠️ `EntitySearch kind="user"`, NOT a typed id. `check:typed-identifiers` ratchets
                  that class to zero, and `/admin/users/search` is already the house picker for a
                  person.
                */}
                {canFilterByOwner ? (
                  <span data-customer-owner-filter>
                    <EntitySearch
                      kind="user"
                      name="ownerUserId"
                      value={ownerFilter}
                      onChange={setOwnerFilter}
                      label={t('commonResponsibleEmployee')}
                    />
                  </span>
                ) : null}
                <Field label={t('customersColType')}>
                  {(fp) => (
                    <Select
                      {...fp}
                      data-testid="customers-filter-type"
                      value={
                        extra.customerType
                          ? customerSegmentOf({
                              customerType: extra.customerType,
                              entityKind: extra.entityKind,
                            })
                          : ''
                      }
                      onChange={(e) =>
                        filterBy({
                          customerType: undefined,
                          entityKind: undefined,
                          ...KIND_FILTERS.find(
                            (k) => k.value === e.target.value,
                          )?.filter,
                        })
                      }
                    >
                      <option value="">{t('m3FilterAll')}</option>
                      {KIND_FILTERS.map(({ value }) => (
                        <option key={value} value={value}>
                          {t(CUSTOMER_SEGMENT_LABEL[value])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={t('m3FilterKyc')}>
                  {(fp) => (
                    <Select
                      {...fp}
                      data-testid="customers-filter-kyc"
                      value={extra.kycStatus ?? ''}
                      onChange={(e) =>
                        filterBy({ kycStatus: e.target.value || undefined })
                      }
                    >
                      <option value="">{t('m3FilterAll')}</option>
                      <option value="NONE">{t('m3FilterKycNone')}</option>
                      {Object.entries(KYC_STATUS_LABEL_KEY).map(
                        ([status, key]) => (
                          <option key={status} value={status}>
                            {t(key)}
                          </option>
                        ),
                      )}
                    </Select>
                  )}
                </Field>
                <Field label={t('m3FilterIncomplete')}>
                  {(fp) => (
                    <Select
                      {...fp}
                      data-testid="customers-filter-incomplete"
                      value={
                        extra.incomplete === undefined
                          ? ''
                          : String(extra.incomplete)
                      }
                      onChange={(e) =>
                        filterBy({
                          incomplete:
                            e.target.value === ''
                              ? undefined
                              : e.target.value === 'true',
                        })
                      }
                    >
                      <option value="">{t('m3FilterAll')}</option>
                      <option value="true">{t('m3FilterIncompleteYes')}</option>
                      <option value="false">{t('m3FilterIncompleteNo')}</option>
                    </Select>
                  )}
                </Field>
                {canRead ? (
                  <>
                    <CountryField
                      label={t('impFieldNationality')}
                      lists={lists}
                      value={extra.nationality ?? ''}
                      onChange={(code) =>
                        filterBy({ nationality: code || undefined })
                      }
                      emptyLabel={t('m3FilterAll')}
                      testId="customers-filter-nationality"
                    />
                    <CountryField
                      label={t('m3Country')}
                      lists={lists}
                      value={extra.country ?? ''}
                      onChange={(code) =>
                        filterBy({ country: code || undefined })
                      }
                      emptyLabel={t('m3FilterAll')}
                      testId="customers-filter-country"
                    />
                  </>
                ) : null}
              </FilterBar>
            </Form>
          ),
          labels: {
            name: t('customersColName'),
            /* ⛔ NO `stage`, NO `daysInStage` AND NO `action`: the row's own NAME is the link where
               this reader may open a record, and there is no per-row act on this screen. */
            /* 🔴 CLOSURE B ITEM 19 — THREE EMPTY STATES, BECAUSE THERE ARE THREE TRUE THINGS TO
               SAY. A search that matched nothing is its own case; and of the two remaining, which
               is true depends on WHAT THE READER WAS SHOWN. Without `customer.all-owners.read` the
               api forces the owner filter to the caller's own id, so «no customers yet» is a
               statement about the office made to somebody who only ever saw their own slice of it.
               ⛔ `canFilterByOwner` is REUSED rather than a second read of the same code: one
               answer to «is this reader scoped to themselves» cannot drift from itself. */
            /*
             * 🔴 AND «لا يوجد عملاء مسندون إليك» IS NO LONGER A DEAD END — OWNER DECISION 199
             * RULING 2, ITEM 13: «`/customers` for the office administrator says «لا يوجد عملاء
             * مسندون إليك» in an office of 512 customers … A menu link that leads to an empty
             * screen is a defect either way.»
             *
             * The sentence is TRUE — without `customer.all-owners.read` the api forces the owner
             * filter to the caller's own id — and it says nothing about what to do next, which is
             * exactly what `check:load-error-way-forward` exists to refuse one screen over.
             *
             * ⟶ A reader who holds `customer.bulk-import` is told where their own customers come
             * from: `legacy-import.service.ts` stamps `ownerUserId: actorUserId`, so importing a
             * back-book is literally how this reader comes to own rows. ⛔ No new destination and
             * no new code — the sentence points at a screen they already hold.
             */
            empty: isFiltered
              ? t(
                  searchTerm && Object.keys(extra).length === 0 && !ownerFilter
                    ? 'customersNoneMatch'
                    : 'm3NoneMatchFilters',
                )
              : canFilterByOwner
                ? t('customersNoneYet')
                : canImportCustomers
                  ? t('customersNoneAssignedToYouImport')
                  : t('customersNoneAssignedToYou'),
            stripLabel: t('customersHeading'),
            terminalStripLabel: t('customersHeading'),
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
