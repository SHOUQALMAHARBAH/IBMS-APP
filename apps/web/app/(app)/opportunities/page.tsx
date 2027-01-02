'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { reachesElsewhere } from '../../../lib/auth/permissions';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import {
  listAllOpportunities,
  listOpportunities,
  type OpportunityListRow,
  type OpportunityStatus,
} from '../../../lib/opportunity/opportunity-api';
import { ApiError, isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  Field,
  FilterBar,
  Form,
  TextInput,
  type PipelineProps,
  type PipelineRow,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const OPPORTUNITY_STATUS_LABEL_KEY: Record<OpportunityStatus, TranslationKey> = {
  NEEDS_CONFIRMED: 'oppStatusNeedsConfirmed',
  RFQ_ISSUED: 'oppStatusRfqIssued',
  QUOTES_RECEIVED: 'oppStatusQuotesReceived',
  COMPARISON_BUILT: 'oppStatusComparisonBuilt',
  RECOMMENDATION_DRAFTED: 'oppStatusRecommendationDrafted',
  SENT_TO_CLIENT: 'oppStatusSentToClient',
  CLIENT_DECISION: 'oppStatusClientDecision',
  PLACEMENT: 'oppStatusPlacement',
  RENEGOTIATE: 'oppStatusRenegotiate',
  CLOSED_LOST: 'oppStatusClosedLost',
};

type T = ReturnType<typeof useLanguage>['t'];
type Lang = ReturnType<typeof useLanguage>['language'];

/**
 * ONE ROW, SHARED BY BOTH BRANCHES, so a customer-scoped list and a book-wide list cannot drift
 * into being two different things. It was a shared CARD component before `ListPage` landed; the
 * sharing is the part that matters and it is unchanged.
 */
function opportunityRow(
  opportunity: OpportunityListRow,
  t: T,
  language: Lang,
): PipelineRow {
  return {
    id: opportunity.id,
    /*
     * 🔴 OWNER DECISION 163 RULING 1 — the row names the CUSTOMER, where the card named eight
     * characters of a uuid.
     *
     * ⚠️ AND IT IS THE NAME ALONE, NOT `oppCardHeading`'s SENTENCE, which is the `/prospects` call
     * exactly: a CARD has no column heading, so it needed a sentence saying what the name was; a
     * ROW sits under «العميل» and the sentence would be that heading said twice.
     *
     * ⟶ So `oppCardHeading` is no longer read — KEPT, because the Arabic in it is hers — and
     * `oppListCustomerLabel` IS read again, as this column's own heading. That key had been
     * rendered NOWHERE since decision 163, which this screen's own comment recorded at the time.
     */
    name: opportunity.customer.legalName,
    href: `/opportunities/${opportunity.id}`,
    /*
     * ⚠️ HER `oppCreatedMeta` SENTENCE, VERBATIM, AS THE ROW'S `meta` LINE — which is what that
     * slot is for and what this card already drew it as.
     *
     * ⛔ THE ALTERNATIVE WAS TWO NEW COLUMN HEADINGS, and there are no shipped words for them:
     * `oppRenewal`/`oppNewBusiness` are the VALUES, not a heading for the pair, and nothing names a
     * «created» column. Writing two headings to split a sentence she already composed would be
     * decision 125's own prohibition — and the sentence reads better whole: «أعمال جديدة ·
     * أُنشئت 19/11/2026».
     */
    meta: t('oppCreatedMeta', {
      type: t(opportunity.isRenewal ? 'oppRenewal' : 'oppNewBusiness'),
      date: formatDate(opportunity.createdAt, language),
    }),
    cells: [
      t(OPPORTUNITY_STATUS_LABEL_KEY[opportunity.status]),
      /*
       * «الموظف المسؤول» — owner decision 183 ruling 2. ⛔ Absent when the owner's user row is
       * gone; never an id.
       */
      opportunity.ownerName ? (
        <bdi key="owner" data-opportunity-owner={opportunity.ownerName}>
          {opportunity.ownerName}
        </bdi>
      ) : (
        t('commonEmptyField')
      ),
    ],
  };
}

/** The two middle column headings, declared once for both branches. */
function columnsFor(t: T): string[] {
  /* ⛔ `commonStatus` and NOT `commonStatusLabel`: the latter's value is «الحالة:» — with a
     colon — because it labels an inline meta row, which is how its other six readers use it. */
  return [t('commonStatus'), t('commonResponsibleEmployee')];
}

/**
 * The fixed labels both branches share, with only the empty sentence differing.
 *
 * ⛔ NO `stage`, NO `daysInStage` AND NO `action`. An opportunity's status is a COLUMN here and not
 * a strip, measured: neither `GET /opportunities` nor `GET /opportunities/all` takes a status
 * filter, so a strip would promise a switch the api cannot answer. And nothing records when an
 * opportunity entered its status, so a days-in-stage figure could only be invented.
 */
function labelsFor(t: T, empty: string): PipelineProps['labels'] {
  return {
    name: t('oppListCustomerLabel'),
    empty,
    stripLabel: t('oppListHeading'),
    terminalStripLabel: t('oppListHeading'),
    stageStates: {
      done: t('commonStageDone'),
      current: t('commonStageCurrent'),
      todo: t('commonStageTodo'),
    },
    busy: t('commonLoading'),
  };
}

/**
 * The header and the list frame, declared ONCE for both branches.
 *
 * ⚠️ TWO BRANCHES RENDER A LIST ON THIS SCREEN and only one is ever on screen. ⛔ So this is a
 * wrapper rather than two `ListPage`s with the same title typed twice: the words have one home and
 * each branch supplies only what differs.
 *
 * ⛔ AND NO CREATE BUTTON, measured: an opportunity is created from a FINALIZED insurance
 * programme, so there is no «+ new opportunity» act on this screen to name. A disabled button
 * would say «you may not» to a reader who simply starts elsewhere.
 */
function OpportunitiesList({
  list,
}: {
  list: Omit<PipelineProps, 'newAction'>;
}) {
  const { t } = useLanguage();
  return (
    <ListPage
      title={t('oppListHeading')}
      description={t('oppListIntro')}
      createAction={null}
      list={list}
    />
  );
}

/** The customer-scoped branch, unchanged in meaning: every link that already carried a
 *  `customerId` lands here and sees exactly what it always did. */
function OpportunitiesForCustomer({ customerId }: { customerId: string }) {
  const { t, language } = useLanguage();
  const [opportunities, setOpportunities] = useState<OpportunityListRow[] | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOpportunities(await listOpportunities(customerId));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'oppListRefusalAct', 'opportunity.read')
          : err instanceof ApiError && err.status === 404
            ? t('oppCustomerNotFound')
            : actionErrorText(err, t, 'oppListLoadError'),
      );
    }
  }, [customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, t]);

  return (
    <OpportunitiesList
      list={{
        testId: 'opportunities',
        stages: [],
        selected: '',
        onSelectStage: () => undefined,
        columns: columnsFor(t),
        rows:
          opportunities === null
            ? null
            : opportunities.map((o) => opportunityRow(o, t, language)),
        loadError,
        /* ⚠️ ONE PAGE, STATED: `GET /opportunities?customerId=` returns this customer's array. */
        page: 0,
        pageSize: opportunities?.length ?? 0,
        total: opportunities?.length ?? 0,
        onPageChange: () => undefined,
        labels: labelsFor(t, t('oppListNoneYet')),
      }}
    />
  );
}

/**
 * 🔴 OWNER DECISION 150 RULING 1 — THE BOOK-WIDE LIST.
 *
 * Deliberately the same shape as `policies/page.tsx`: submit-triggered search (this app has no
 * debounce utility), the same four states in the same order, the same page control. A user who has
 * learned one list screen here has learned this one — and since message 70 §5 that is literally
 * true, both being `ListPage`.
 */
function AllOpportunities() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  /* Decision 183: offered only to whoever sees other people's customers; for anyone else the list is theirs. */
  const canFilterByOwner = reachesElsewhere.everyonesCustomerFiles(user);
  const [owner, setOwner] = useKeptOnReturn('/opportunities', 'owner', '');
  const [opportunities, setOpportunities] = useState<OpportunityListRow[] | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useKeptOnReturn('/opportunities', 'search', '');
  const [searchTerm, setSearchTerm] = useKeptOnReturn('/opportunities', 'searchTerm', '');
  useSearchAsTyped(search, searchTerm, setSearchTerm);
  const ask = useNewestAnswer();
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(0);

  const load = useCallback(
    async (term: string, nextPage = 0, ownerUserId = '') => {
      const mine = ask();
      try {
        const result = await listAllOpportunities({
          ...(term ? { search: term } : {}),
          ...(ownerUserId ? { ownerUserId } : {}),
          ...(nextPage ? { page: nextPage } : {}),
        });
        if (!mine()) return;
        setOpportunities(result.items);
        setTotal(result.total);
        // The server's size, not a constant repeated here: it clamps what was asked for, so this
        // is the only honest source for the range label.
        setPageSize(result.pageSize);
        setPage(result.page);
        setLoadError(null);
      } catch (err) {
        if (!mine()) return;
        setOpportunities(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'oppListRefusalAct', 'opportunity.read')
            : actionErrorText(err, t, 'oppListLoadError'),
        );
      }
    },
    [t, ask],
  );

  useEffect(() => {
    void (async () => {
      await load(searchTerm, 0, owner);
    })();
  }, [searchTerm, owner, load, t]);

  return (
    <OpportunitiesList
      list={{
        testId: 'opportunities',
        stages: [],
        selected: '',
        onSelectStage: () => undefined,
        columns: columnsFor(t),
        rows:
          opportunities === null
            ? null
            : opportunities.map((o) => opportunityRow(o, t, language)),
        loadError,
        /* The search travels with the page, so paging never silently widens the result set. */
        page,
        pageSize,
        total,
        onPageChange: (next) => void load(searchTerm, next, owner),
        filters: (
          <Form
            labels={{ search: t('commonSearch') }}
            onValidSubmit={() => setSearchTerm(search)}
          >
            <FilterBar
              actions={
                <Button type="submit" variant="primary">
                  {t('commonSearch')}
                </Button>
              }
            >
              <Field label={t('commonSearch')} name="search">
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="search"
                    dir="auto"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('commonSearchPlaceholder')}
                  />
                )}
              </Field>
              {canFilterByOwner ? (
                <span data-testid="opportunities-owner-filter">
                  <EntitySearch
                    kind="user"
                    name="ownerUserId"
                    value={owner}
                    onChange={setOwner}
                    label={t('commonResponsibleEmployee')}
                  />
                </span>
              ) : null}
            </FilterBar>
          </Form>
        ),
        /* ⚠️ NOT `oppListNoneYet`, which says «لهذا العميل» — false on a book-wide list. The
           generic sentence is true of both the unfiltered and the searched empty case; one naming
           opportunities would be a new sentence, and that is the owner's. */
        labels: labelsFor(t, t('oppListNoRecords')),
      }}
    />
  );
}

function OpportunitiesFlow() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId') ?? '';
  return customerId ? (
    <OpportunitiesForCustomer customerId={customerId} />
  ) : (
    <AllOpportunities />
  );
}

export default function OpportunitiesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  /*
   * ⚠️ THE PAGE HEADER MOVED INSIDE THE BRANCHES, which is what `ListPage` requires — it IS the
   * header plus the list. ⛔ So the `<Suspense>` wraps the whole screen rather than only the list,
   * and the fallback stays `null`: `useSearchParams` is what suspends, and a header drawn before
   * the branch is known would be a header over nothing.
   */
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <OpportunitiesFlow />
      </Suspense>
    </main>
  );
}
