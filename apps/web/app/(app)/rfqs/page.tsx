'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { listAllRfqs, listRfqs, type RfqListRow } from '../../../lib/rfq/rfq-api';
import { ApiError, isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  Field,
  FilterBar,
  Form,
  PageHeader,
  TextInput,
  type PipelineProps,
  type PipelineRow,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { insurerDisplayName, lineDisplayName } from '../../../lib/i18n/names';
import { actionErrorText } from '../../../lib/i18n/action-error';

type T = ReturnType<typeof useLanguage>['t'];
type TPlural = ReturnType<typeof useLanguage>['tPlural'];
type Lang = ReturnType<typeof useLanguage>['language'];

/**
 * ONE ROW, SHARED BY BOTH BRANCHES, so a parent-scoped list and a book-wide list cannot drift into
 * being two different things. It was a shared CARD before `ListPage` landed.
 *
 * 🔴 AND THE LINE IS NO LONGER PRINTED TWICE. The card drew it as its HEADING and again as a
 * labelled meta row, with a comment explaining why: *«the heading above shows it, and a row scanned
 * in a book-wide list is read by its labels rather than by position»*. In a TABLE the column
 * heading does that job, so the second copy is decision 153 ruling 1's two copies in one viewport
 * — and `rfqListLineLabel` becomes the name column's own heading, which is the same word doing the
 * same work once.
 */
function rfqRow(
  rfq: RfqListRow,
  t: T,
  tPlural: TPlural,
  language: Lang,
): PipelineRow {
  return {
    id: rfq.id,
    name: lineDisplayName(rfq, language),
    href: `/rfqs/${rfq.id}`,
    /*
     * ⚠️ THE COUNT AND THE ISSUE DATE SHARE THE QUIET LINE, which keeps both facts the card
     * carried. Decision 163 ruling 3 — the two flat keys carried the SAME text, so the ternary
     * selected between «{count} مؤمِّن» and «{count} مؤمِّن»; `tPlural` is the fix and it stays.
     */
    meta: `${tPlural('rfqInsurerCount', rfq.insurerSubmissions.length)} · ${t('rfqListIssuedMeta', { date: formatDate(rfq.issuedAt, language) })}`,
    cells: [
      /* The customer, because a reader who arrived from the sidebar has none in hand. */
      <bdi key="customer">{rfq.customer.legalName}</bdi>,
      /*
       * ⛔ THE INSURERS GO THROUGH `insurerDisplayName`, NEVER `.name` DIRECTLY. Message 45 §2
       * measured what happens otherwise: three submission rows printed an EMPTY cell, because
       * `undefined` renders as nothing in React.
       *
       * ⚠️ AND AN EMPTY SHORTLIST GETS THE ABSENCE WORD rather than nothing — the count on the
       * quiet line says «0 insurers», and a blank cell beside it would read as a cell that failed
       * to draw.
       */
      rfq.insurerSubmissions.length > 0 ? (
        <bdi key="insurers">
          {rfq.insurerSubmissions
            .map((sub) => insurerDisplayName(sub.insurer, language))
            .join(' · ')}
        </bdi>
      ) : (
        t('commonEmptyField')
      ),
    ],
  };
}

/** The two middle column headings, declared once for both branches. */
function columnsFor(t: T): string[] {
  return [t('rfqListCustomerLabel'), t('rfqListInsurerLabel')];
}

/**
 * The fixed labels both branches share.
 *
 * ⛔ NO `stage`, NO `daysInStage` AND NO `action`: an RFQ's progress lives on its own file as the
 * per-insurer response tracking, neither list route takes a status filter, and nothing on a list
 * row records when it entered a state.
 *
 * ⚠️ `rfqListNone` names no customer, so it is already true of the book-wide and the searched empty
 * case alike — the only one of the three sibling screens whose shipping empty-state sentence
 * needed nothing.
 */
function labelsFor(t: T): PipelineProps['labels'] {
  return {
    name: t('rfqListLineLabel'),
    empty: t('rfqListNone'),
    stripLabel: t('rfqListHeading'),
    terminalStripLabel: t('rfqListHeading'),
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
 * ⛔ AND NO CREATE BUTTON HERE, measured: an RFQ is raised from an OPPORTUNITY — `/rfqs/new` takes
 * an `opportunityId` — so there is no «+ new RFQ» act reachable from a book-wide list. A disabled
 * button would say «you may not» to a reader who simply starts elsewhere.
 */
function RfqsList({ list }: { list: Omit<PipelineProps, 'newAction'> }) {
  const { t } = useLanguage();
  return (
    /*
     * ⚠️ NO `description`, AND THAT IS WHAT THE SCREEN ALREADY HAD: it rendered a bare
     * `PageHeader title` with no intro, and there is no `rfqListIntro` in the dictionary to pass.
     * ⛔ So nothing is composed here — the `/invoices` call (decision 169 ruling 2: «لا فقرة.
     * الخانة تُشال، لا تُملأ»), which is exactly why `ListPage.description` is optional.
     *
     * ⚠️ AND A JSX COMMENT CANNOT SIT AMONG ATTRIBUTES — `tsc` says «'...' expected». This one
     * was written there first; a block comment above the element is the form that works.
     */
    <ListPage
      title={t('rfqListHeading')}
      /* 🔴 HER WALK, SENTENCES 3, 87 AND 88 — «بدي حدا يفهمني هاي الشاشة شو بتعمل», three times
         on three screens, which is what makes it a rule rather than three fixes.
         `check:screen-says-what-it-is-for` holds it now. */
      description={t('rfqListIntro')}
      createAction={null}
      list={list}
    />
  );
}

function RfqsForParent({
  scope,
}: {
  scope: { opportunityId: string } | { customerId: string };
}) {
  const { t, tPlural, language } = useLanguage();
  const [rfqs, setRfqs] = useState<RfqListRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const key = 'opportunityId' in scope ? scope.opportunityId : scope.customerId;

  const load = useCallback(async () => {
    try {
      setRfqs(await listRfqs(scope));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'rfqListRefusalAct', 'rfq.read')
          : err instanceof ApiError && err.status === 404
            ? t('rfqListParentNotFound')
            : actionErrorText(err, t, 'rfqListLoadError'),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, t]);

  return (
    <RfqsList
      list={{
        testId: 'rfqs',
        stages: [],
        selected: '',
        onSelectStage: () => undefined,
        columns: columnsFor(t),
        rows:
          rfqs === null
            ? null
            : rfqs.map((rfq) => rfqRow(rfq, t, tPlural, language)),
        loadError,
        /* ⚠️ ONE PAGE, STATED: `GET /rfqs?opportunityId=` returns the parent's array. */
        page: 0,
        pageSize: rfqs?.length ?? 0,
        total: rfqs?.length ?? 0,
        onPageChange: () => undefined,
        labels: labelsFor(t),
      }}
    />
  );
}

/**
 * 🔴 OWNER DECISION 150 RULING 1 — THE BOOK-WIDE LIST, in `policies/page.tsx`'s shape.
 *
 * ⚠️ AND IT DOES NOT WIDEN DOOR FOUR. The server scopes this by OWNERSHIP, never by the
 * customer-file anchor — a reader admitted only by an anchor owns no customer and holds no
 * `customer-file.all-owners.read`, so this list is empty for them and their anchor stays
 * consultable on the `customerId` branch alone.
 */
function AllRfqs() {
  const { t, tPlural, language } = useLanguage();
  const [rfqs, setRfqs] = useState<RfqListRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useKeptOnReturn('/rfqs', 'search', '');
  const [searchTerm, setSearchTerm] = useKeptOnReturn('/rfqs', 'searchTerm', '');
  useSearchAsTyped(search, searchTerm, setSearchTerm);
  const ask = useNewestAnswer();
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(0);

  const load = useCallback(
    async (term: string, nextPage = 0) => {
      const mine = ask();
      try {
        const result = await listAllRfqs({
          ...(term ? { search: term } : {}),
          ...(nextPage ? { page: nextPage } : {}),
        });
        if (!mine()) return;
        setRfqs(result.items);
        setTotal(result.total);
        setPageSize(result.pageSize);
        setPage(result.page);
        setLoadError(null);
      } catch (err) {
        if (!mine()) return;
        setRfqs(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'rfqListRefusalAct', 'rfq.read')
            : actionErrorText(err, t, 'rfqListLoadError'),
        );
      }
    },
    [t, ask],
  );

  useEffect(() => {
    void (async () => {
      await load(searchTerm);
    })();
  }, [searchTerm, load, t]);

  return (
    <RfqsList
      list={{
        testId: 'rfqs',
        stages: [],
        selected: '',
        onSelectStage: () => undefined,
        columns: columnsFor(t),
        rows:
          rfqs === null
            ? null
            : rfqs.map((rfq) => rfqRow(rfq, t, tPlural, language)),
        loadError,
        page,
        pageSize,
        total,
        onPageChange: (next) => void load(searchTerm, next),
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
              {/* ⛔ NO `id` OF ITS OWN: `Field` generates it and owns the `<label htmlFor>`
                  association — a prop written after the spread wins and orphans the label. */}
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
            </FilterBar>
          </Form>
        ),
        labels: labelsFor(t),
      }}
    />
  );
}

function RfqsFlow() {
  const searchParams = useSearchParams();
  const opportunityId = searchParams.get('opportunityId') ?? '';
  const customerId = searchParams.get('customerId') ?? '';

  if (opportunityId) return <RfqsForParent scope={{ opportunityId }} />;
  if (customerId) return <RfqsForParent scope={{ customerId }} />;
  return <AllRfqs />;
}

export default function RfqsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  /*
   * ITEM 6 — THE GATE THAT WAS MISSING. Owner decision, 2026-10-17: "install the gate. Every role in
   * the system can open those two pages today, including the DPO and the collections officer. This is
   * a hole in the screen layer, not a decision."
   *
   * AND THE CORRECTION THAT BOUNDS IT, because it was first described to her as a security hole and
   * it is not one: `rfq.controller.ts` requires `rfq.read` on `GET /rfqs` and `rfq.create` on
   * `POST /rfqs`, so the API refuses a caller without them. Only the PAGE was reachable, and whoever
   * opened it saw an empty screen and no data. Same harmless direction as the other findings — a
   * screen that renders nothing rather than a screen that discloses something.
   *
   * What the gate buys is therefore not confidentiality; it is that a role which has no business here
   * is TOLD so instead of being shown a blank page it cannot act on, which is this product's standing
   * rule for a reader who is refused.
   */
  if (!hasPermission(user, 'rfq.read')) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('rfqListHeading')} />
        <p role="status" data-permission-refusal>
          {permissionRefusal(t, 'rfqListRefusalAct', 'rfq.read')}
        </p>
      </main>
    );
  }

  /*
   * ⚠️ THE PAGE HEADER MOVED INSIDE THE BRANCHES, which is what `ListPage` requires — it IS the
   * header plus the list. ⛔ The REFUSAL branch above keeps its own `PageHeader`, deliberately:
   * that reader gets no list at all, and `ListPage` with an empty one would draw a table frame
   * over a sentence saying they may not read it.
   */
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <RfqsFlow />
      </Suspense>
    </main>
  );
}
