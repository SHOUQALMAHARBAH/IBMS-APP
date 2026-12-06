'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { listCustomers, type Customer } from '../../../lib/customer/customer-api';
import { Pagination } from '../../../components/ui/Pagination';
import { ApiError } from '../../../lib/auth/api-client';
import {
  ErrorState,
  PageHeader,
  SkeletonList,
} from '../../../components/ui';
import { cardMetaStyle, cardStyle, pageStackStyle } from '../../../components/lead/lead.styles';
import { listGridStyle } from '../../../components/prospect/prospect.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import type { TranslationKey } from '../../../lib/i18n/translations';
import type { CustomerStatus, CustomerType } from '../../../lib/customer/customer-api';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const TYPE_LABEL_KEY: Record<CustomerType, TranslationKey> = {
  INDIVIDUAL: 'customerTypeIndividual',
  CORPORATE: 'customerTypeCorporate',
};

const STATUS_LABEL_KEY: Record<CustomerStatus, TranslationKey> = {
  PENDING_KYC: 'customerStatusPendingKyc',
  ACTIVE: 'customerStatusActive',
  SUSPENDED: 'customerStatusSuspended',
  CLOSED: 'customerStatusClosed',
};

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
  // legalName. `search` is the input's live value; `searchTerm` is what was
  // actually submitted and drives the fetch — a submit-triggered search,
  // not search-as-you-type (this app has no debounce utility anywhere).
  const [search, setSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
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
  const [ownerFilter, setOwnerFilter] = useState('');
  const canFilterByOwner = hasPermission(user, 'customer.all-owners.read');

  const loadCustomers = useCallback(
    async (term: string, nextPage = 0, owner = '') => {
    try {
      const result = await listCustomers({
        ...(term ? { search: term } : {}),
        ...(nextPage ? { page: nextPage } : {}),
        /* ⛔ Only when the reader may actually use it — see the state's own note. */
        ...(owner ? { ownerUserId: owner } : {}),
      });
      setCustomers(result.items);
      setTotal(result.total);
      // The server's size, not a constant repeated here: it clamps what was
      // asked for, so this is the only honest source for the range label.
      setPageSize(result.pageSize);
      setPage(result.page);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'customersRefusalAct', 'customer.read')
          : actionErrorText(err, t, 'commonTryAgain'),
      );
    }
  },
    [t],
  );

  function onSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setSearchTerm(search);
  }

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await loadCustomers(searchTerm, 0, ownerFilter);
    })();
  }, [user, searchTerm, loadCustomers, t, ownerFilter]);

  if (isLoading || !user) return null;

  const canCreateCustomer = hasPermission(user, 'customer.create');
  // The DETAIL page's code, not this list's — see the row below.
  const canOpenProfile = hasPermission(user, 'customer.360-view.read');

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('customersHeading')}
        description={t('customersProcessIntro')}
      />

      {canCreateCustomer ? (
        <button type="button" onClick={() => router.push('/customers/new')} style={{ cursor: 'pointer' }}>
          {t('customersOnboardButton')}
        </button>
      ) : null}

      {/*
        «التصفية بالموظف المسؤول» — owner decision 183 ruling 2, and ⛔ ONLY for a holder of the
        existing all-owners code. Without it the api already forces the filter to the caller's own
        id, so this control would be one that silently returns the reader's own customers whoever
        they picked — a wrong answer rather than a refusal, which is the quietest form of decision
        170's empty-beneath-its-own-gate defect.

        ⚠️ `EntitySearch kind="user"`, NOT a typed id. `check:typed-identifiers` ratchets that
        class to zero, and `/admin/users/search` is already the house picker for a person.
      */}
      {canFilterByOwner ? (
        <div style={{ margin: '0.75rem 0' }} data-customer-owner-filter>
          <EntitySearch
            kind="user"
            value={ownerFilter}
            onChange={setOwnerFilter}
            label={t('commonResponsibleEmployee')}
          />
        </div>
      ) : null}

      <form onSubmit={onSearchSubmit} style={{ margin: '0.75rem 0' }}>
        <label htmlFor="customer-search" style={{ marginInlineEnd: '0.5rem' }}>
          {t('customersSearchLabel')}
        </label>
        <input
          id="customer-search"
          dir="auto"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('commonSearchPlaceholder')}
        />
        <button type="submit" style={{ marginInlineStart: '0.5rem', cursor: 'pointer' }}>
          {t('customersSearchLabel')}
        </button>
      </form>

      {customers === null && !loadError ? <SkeletonList rows={4} label={t('commonLoading')} /> : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}
      {customers !== null && !loadError ? (
        customers.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>
            {/* 🔴 CLOSURE B ITEM 19 — THREE EMPTY STATES, BECAUSE THERE ARE THREE TRUE
                THINGS TO SAY. A search that matched nothing is its own case; and of the two
                remaining, which is true depends on WHAT THE READER WAS SHOWN. Without
                `customer.all-owners.read` the api forces the owner filter to the caller's own
                id (see the note above), so «no customers yet» is a statement about the office
                made to somebody who only ever saw their own slice of it.
                ⛔ `canFilterByOwner` is REUSED rather than a second read of the same code:
                one answer to «is this reader scoped to themselves» cannot drift from itself. */}
            {searchTerm
              ? t('customersNoneMatch')
              : canFilterByOwner
                ? t('customersNoneYet')
                : t('customersNoneAssignedToYou')}
          </p>
        ) : (
          <div style={listGridStyle}>
            {customers.map((customer) => {
              const card = (
                <>
                  <strong>
                    <bdi>{customer.legalName}</bdi>
                  </strong>
                  <div style={cardMetaStyle}>{t(TYPE_LABEL_KEY[customer.customerType])}</div>
                  <div style={cardMetaStyle}>
                    {t('customerStatusLabel', { status: t(STATUS_LABEL_KEY[customer.status]) })}
                  </div>
                  {/*
                    «الموظف المسؤول» — owner decision 183 ruling 2: it appears as a COLUMN on the
                    customers list. This list is CARDS rather than a table, so the column is a
                    meta row, which is where the type and the status already sit.

                    ⛔ NOTHING RENDERS WHEN THE NAME IS ABSENT, which is a real state: a `User`
                    can be deactivated while the customers they signed up keep their
                    `ownerUserId`. An id would be noise — and `check:rendered-identifiers` is the
                    gate that keeps one off a screen.
                  */}
                  {customer.ownerName ? (
                    <div style={cardMetaStyle} data-customer-owner={customer.ownerName}>
                      {`${t('commonResponsibleEmployee')}: `}
                      <bdi>{customer.ownerName}</bdi>
                    </div>
                  ) : null}
                </>
              );
              // A ROW IS ONLY A CONTROL IF ITS DESTINATION OPENS.
              //
              // `customer.read` gates this list; `/customers/[id]` stays on `customer.360-view.read`. So
              // PLACEMENT/CLAIMS/FINANCE and the two administrator roles can now FIND a customer and cannot
              // read one — which is the whole point of the split — and a clickable row would take them to a
              // refusal. The frontend directive's rule is that a control a role cannot use does not exist on
              // their screen, so the card stays and the button does not.
              return canOpenProfile ? (
                <button
                  key={customer.id}
                  type="button"
                  style={{ ...cardStyle, textAlign: 'start', width: '100%', cursor: 'pointer' }}
                  aria-label={t('customersViewProfileAria', { name: customer.legalName })}
                  onClick={() => router.push(`/customers/${customer.id}`)}
                >
                  {card}
                </button>
              ) : (
                /*
                 * 🔴 CLOSURE B ITEM 39 — THE REFUSAL LEFT THE CARD, AND IT USED TO BE ON EVERY
                 * ONE OF THEM.
                 *
                 * The sentence below this grid is the same sentence; what changed is that it is
                 * said ONCE. Her item reads «كل بطاقة عميل تحمل جملة رفض» — "every customer card
                 * carries a refusal sentence" — and a page of 25 customers printed one identical
                 * refusal 25 times, which is decision 153 ruling 1's defect (a thing said twice)
                 * at twenty-five.
                 *
                 * ⚠️ AND IT ARRIVED AS THE FIX FOR HER SECOND WALK, which reported a card that
                 * looks clickable and refuses to open. That report was right and so is this one:
                 * the reader still has to be told, and the answer was WHERE rather than WHETHER.
                 *
                 * ⛔ THE CONTROL IS STILL WITHHELD. The card is a plain div and not a pressable
                 * control — spelled in words because `check:raw-controls` counts the token and
                 * read this very sentence as a fourth raw control on the screen,
                 * which is the frontend directive's rule and the whole point of the
                 * `customer.read` / `customer.360-view.read` split.
                 */
                <div key={customer.id} style={{ ...cardStyle, textAlign: 'start', width: '100%' }}>
                  {card}
                </div>
              );
            })}
          </div>
        )
      ) : null}
      {/*
        ONCE FOR THE LIST — closure B item 39.

        ⛔ NO NEW SENTENCE IS WRITTEN. `permissionRefusal` is the one place a refusal is worded,
        and `customerCrmRefusalAct` + `customer.360-view.read` is the pair `/customers/[id]`
        already ships for this very code; this is the same call that used to sit inside each card.

        ⚠️ IT IS GATED ON THERE BEING A LIST TO EXPLAIN. With no rows the three empty states above
        are the true thing to say, and a refusal under «لا يوجد عملاء» would tell a reader they
        cannot open records that are not there.
      */}
      {/* NULLISH, not `customers.length`: the list is `Customer[] | null` and null is the
          pre-load state, which is the `=== null` defect this repository has paid for four
          times — a load error would otherwise throw here and unmount the whole screen. */}
      {!canOpenProfile && (customers?.length ?? 0) > 0 ? (
        <p style={cardMetaStyle} data-permission-refusal>
          {permissionRefusal(t, 'customerCrmRefusalAct', 'customer.360-view.read')}
        </p>
      ) : null}
      {/* Below the list, and it hides itself when everything fits on one
          page — see the component. The search term travels with the page so
          paging a filtered list stays filtered. */}
      <Pagination
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={(next) => void loadCustomers(searchTerm, next, ownerFilter)}
      />
    </main>
  );
}
