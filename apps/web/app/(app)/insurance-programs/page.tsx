'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  listAllInsurancePrograms,
  listInsurancePrograms,
  type InsuranceProgramListRow,
} from '../../../lib/insurance-program/insurance-program-api';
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
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

type T = ReturnType<typeof useLanguage>['t'];
type TPlural = ReturnType<typeof useLanguage>['tPlural'];
type Lang = ReturnType<typeof useLanguage>['language'];

/**
 * ONE ROW, SHARED BY BOTH BRANCHES, so a customer-scoped list and a book-wide list cannot drift
 * into being two different things. It was a shared CARD component before `ListPage` landed; the
 * sharing is the part that matters and it is unchanged.
 *
 * 🔴 AND THE CARD'S OWN GROUND IS NO LONGER THIS SCREEN'S PROBLEM. `programListCardStyle` is the
 * style §2 found declaring neither `background` nor `color` on a `<button>` — so it rendered with
 * the USER AGENT'S grey while its text inherited the page's near-white ink, which is her «لون
 * الديف رمادي و اللون الخط ابيض» exactly. `Pipeline` draws the row, so the defect cannot come
 * back here; ⛔ the style itself is KEPT because `/opportunities/[id]` and `/rfqs` still use it.
 */
function programRow(
  program: InsuranceProgramListRow,
  t: T,
  tPlural: TPlural,
  language: Lang,
): PipelineRow {
  return {
    id: program.id,
    /*
     * ⚠️ THE CUSTOMER IS THE ROW'S NAME, which is what the card's own comment asked for in a
     * different shape: «a reader who arrived from the sidebar has none in hand». On a card that
     * had to be a meta row under a status heading; in a table it is the first column, which is
     * where a reader looks for whose record this is.
     */
    name: program.riskProfile.customer.legalName,
    href: `/insurance-programs/${program.id}`,
    /*
     * ⚠️ THE LINE COUNT AND THE DATE SHARE THE QUIET LINE, which is what the card drew them as —
     * two meta rows under a status heading.
     *
     * ⛔ AND THE COUNT IS NOT A COLUMN, which is a measurement rather than a layout preference:
     * `tPlural('iprogLineCount', n)` renders «3 lines», so the value SAYS what it is, and there is
     * no shipped heading for it — `insLinesLabel` is the INSURER's lines written, a different
     * subject under the same noun. Writing one to put a self-describing value under it would be a
     * word nobody needed.
     *
     * ⚠️ AND THE DATE'S LABEL USED TO READ `Assembled {date}` — a hardcoded English word on a screen whose
     * other half is Arabic, left behind by Part F. The label is a shipped key («تاريخ الإنشاء» /
     * «Created»), so the row reads in one language.
     */
    meta: `${tPlural('iprogLineCount', program.lines.length)} · ${t('iprogListCreatedLabel')}: ${formatDate(program.createdAt, language)}`,
    cells: [t(ENUM_LABEL.InsuranceProgramStatus[program.status])],
  };
}

/** The one middle column, declared once for both branches. */
function columnsFor(t: T): string[] {
  /* ⛔ `commonStatus` and NOT `commonStatusLabel`: the latter's value ends in a colon because it
     labels an inline meta row, which is how the card used it and how its other readers still do. */
  return [t('commonStatus')];
}

/**
 * The fixed labels both branches share, with only the empty sentence differing.
 *
 * ⛔ NO `stage`, NO `daysInStage` AND NO `action`. A programme's status is a COLUMN here and not a
 * strip, measured: neither list route takes a status filter, so a strip would promise a switch the
 * api cannot answer — and nothing records when a programme entered its status.
 */
function labelsFor(t: T, empty: string): PipelineProps['labels'] {
  return {
    name: t('iprogListCustomerLabel'),
    empty,
    stripLabel: t('iprogHeading'),
    terminalStripLabel: t('iprogHeading'),
    stageStates: {
      done: t('commonStageDone'),
      current: t('commonStageCurrent'),
      todo: t('commonStageTodo'),
    },
    busy: t('iprogLoading'),
  };
}

/**
 * The header and the list frame, declared ONCE for both branches — the `/opportunities` shape,
 * which this screen has deliberately matched since decision 150 ruling 1.
 *
 * ⛔ AND NO CREATE BUTTON, measured: a programme is DESIGNED from a finalised risk profile, so
 * there is no «+ new programme» act on this screen to name.
 */
function ProgramsList({ list }: { list: Omit<PipelineProps, 'newAction'> }) {
  const { t } = useLanguage();
  return (
    <ListPage
      title={t('iprogHeading')}
      description={t('iprogIntro')}
      createAction={null}
      list={list}
    />
  );
}

/** The customer-scoped branch, unchanged in meaning: every link that already carried a
 *  `customerId` lands here and sees exactly what it always did. */
function ProgramsForCustomer({ customerId }: { customerId: string }) {
  const { t, tPlural, language } = useLanguage();

  const [programs, setPrograms] = useState<InsuranceProgramListRow[] | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPrograms(await listInsurancePrograms(customerId));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'iprogRefusalAct', 'program.read')
          : err instanceof ApiError && err.status === 404
            ? t('iprogCustomerNotFound')
            : actionErrorText(err, t, 'iprogLoadError'),
      );
    }
  }, [customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, t]);

  return (
    <ProgramsList
      list={{
        testId: 'insurance-programs',
        stages: [],
        selected: '',
        onSelectStage: () => undefined,
        columns: columnsFor(t),
        rows:
          programs === null
            ? null
            : programs.map((p) => programRow(p, t, tPlural, language)),
        loadError,
        /* ⚠️ ONE PAGE, STATED: `GET /insurance-programs?customerId=` returns the array. */
        page: 0,
        pageSize: programs?.length ?? 0,
        total: programs?.length ?? 0,
        onPageChange: () => undefined,
        labels: labelsFor(t, t('iprogNoneForCustomer')),
      }}
    />
  );
}

/**
 * 🔴 OWNER DECISION 150 RULING 1 — THE BOOK-WIDE LIST, in `policies/page.tsx`'s shape: the same
 * submit-triggered search, the same four states in the same order, the same page control. Since
 * message 70 §5 that is literally true — all three are `ListPage`.
 */
function AllPrograms() {
  const { t, tPlural, language } = useLanguage();
  const [programs, setPrograms] = useState<InsuranceProgramListRow[] | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useKeptOnReturn('/insurance-programs', 'search', '');
  const [searchTerm, setSearchTerm] = useKeptOnReturn('/insurance-programs', 'searchTerm', '');
  useSearchAsTyped(search, searchTerm, setSearchTerm);
  const ask = useNewestAnswer();
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(0);

  const load = useCallback(
    async (term: string, nextPage = 0) => {
      const mine = ask();
      try {
        const result = await listAllInsurancePrograms({
          ...(term ? { search: term } : {}),
          ...(nextPage ? { page: nextPage } : {}),
        });
        if (!mine()) return;
        setPrograms(result.items);
        setTotal(result.total);
        setPageSize(result.pageSize);
        setPage(result.page);
        setLoadError(null);
      } catch (err) {
        if (!mine()) return;
        setPrograms(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'iprogRefusalAct', 'program.read')
            : actionErrorText(err, t, 'iprogLoadError'),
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
    <ProgramsList
      list={{
        testId: 'insurance-programs',
        stages: [],
        selected: '',
        onSelectStage: () => undefined,
        columns: columnsFor(t),
        rows:
          programs === null
            ? null
            : programs.map((p) => programRow(p, t, tPlural, language)),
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
              {/* ⛔ NO `id` OF ITS OWN: `Field` generates it and puts it on its `<label htmlFor>`,
                  and a prop written after the spread wins — which orphans the label. */}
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
        /* ⚠️ NOT `iprogNoneForCustomer`, which says «لهذا العميل» — false on a book-wide list. The
           generic sentence is true of both the unfiltered and the searched empty case; one naming
           programmes would be a new sentence, and that is the owner's. */
        labels: labelsFor(t, t('iprogListNoRecords')),
      }}
    />
  );
}

function InsuranceProgramsFlow() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId') ?? '';
  return customerId ? (
    <ProgramsForCustomer customerId={customerId} />
  ) : (
    <AllPrograms />
  );
}

export default function InsuranceProgramsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  /*
   * ⚠️ THE PAGE HEADER MOVED INSIDE THE BRANCHES, which is what `ListPage` requires — it IS the
   * header plus the list. ⛔ So the `<Suspense>` wraps the whole screen and its fallback stays
   * `null`: `useSearchParams` is what suspends, and a header drawn before the branch is known
   * would be a header over nothing.
   */
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <InsuranceProgramsFlow />
      </Suspense>
    </main>
  );
}
