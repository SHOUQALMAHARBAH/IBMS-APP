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

  const loadCustomers = useCallback(async (term: string, nextPage = 0) => {
    try {
      const result = await listCustomers({
        ...(term ? { search: term } : {}),
        ...(nextPage ? { page: nextPage } : {}),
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
  }, [t]);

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
      await loadCustomers(searchTerm);
    })();
  }, [user, searchTerm, loadCustomers, t]);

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
            {searchTerm ? t('customersNoneMatch') : t('customersNoneYet')}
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
                <div key={customer.id} style={{ ...cardStyle, textAlign: 'start', width: '100%' }}>
                  {card}
                  {/*
                    AND IT SAYS WHY, rather than being a card that quietly does nothing.

                    The comment above explains that withholding the control is correct; what it
                    did not do was tell the reader. The owner's second walk reported a row that
                    looks exactly like the clickable one and refuses to open — which reads as a
                    broken screen, not as a permission.

                    ⛔ NO NEW SENTENCE IS WRITTEN. `permissionRefusal` is the one place a refusal
                    is worded, and `customerCrmRefusalAct` + `customer.360-view.read` is the pair
                    `/customers/[id]` already ships for this very code.
                  */}
                  <p style={cardMetaStyle} data-permission-refusal>
                    {permissionRefusal(t, 'customerCrmRefusalAct', 'customer.360-view.read')}
                  </p>
                </div>
              );
            })}
          </div>
        )
      ) : null}
      {/* Below the list, and it hides itself when everything fits on one
          page — see the component. The search term travels with the page so
          paging a filtered list stays filtered. */}
      <Pagination
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={(next) => void loadCustomers(searchTerm, next)}
      />
    </main>
  );
}
