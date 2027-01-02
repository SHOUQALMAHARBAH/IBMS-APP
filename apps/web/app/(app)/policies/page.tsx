'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  listPolicies,
  type Policy,
  type PolicyGap,
  type PolicyStatus,
} from '../../../lib/policy/policy-api';
import {
  Button,
  Field,
  FilterBar,
  Form,
  Select,
  TextInput,
} from '../../../components/ui';
import { formatDate } from '../../../lib/i18n/format';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import type { CSSProperties } from 'react';

/**
 * The api's own take ceiling, said out loud.
 *
 * ⚠️ `--ink-muted` is what this already used; it is declared here rather than stated inline, and
 * ⛔ it is NOT the paging line: the paging line says which page of the matched set is on screen,
 * and this says the api stopped counting at its own limit. The second is the one that stops a
 * reader trusting a total that is really a ceiling.
 */
const policiesCapStyle: CSSProperties = {
  color: 'var(--ink-muted)',
  fontSize: 'var(--text-sm)',
};
import { useLanguage } from '../../../lib/i18n/language-context';
import {
  POLICY_STATUS_LABEL_KEY,
  policyStatusToday,
  POLICY_STATUS_OPTIONS,
} from '../../../lib/policy/policy-status';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { lineDisplayName } from '../../../lib/i18n/names';
import { actionErrorText } from '../../../lib/i18n/action-error';

/**
 * The book-wide policy list.
 *
 * This screen exists because a Policy Checking Officer had nowhere to land:
 * the role holds `policy.read`/`policy.check` and its whole job is Process 20
 * QC, but every route to a policy went through a customer or an opportunity,
 * so it could only reach a policy whose id someone had already given it.
 *
 * Deliberately the same shape as `customers/page.tsx` — a search that follows
 * the typing, the same four states in the same order. A user who has learned one list screen here has
 * learned this one.
 */

/** Mirrors POLICY_LIST_TAKE in apps/api/src/repositories/policy.repository.ts.
 * Only used to tell the reader the list was capped — the server is the one
 * that enforces it. */
const POLICY_LIST_TAKE = 200;

export default function PoliciesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [policies, setPolicies] = useState<Policy[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useKeptOnReturn('/policies', 'search', '');
  const [searchTerm, setSearchTerm] = useKeptOnReturn('/policies', 'searchTerm', '');
  useSearchAsTyped(search, searchTerm, setSearchTerm);
  const ask = useNewestAnswer();
  const [status, setStatus] = useKeptOnReturn<PolicyStatus | ''>('/policies', 'status', '');
  /* Module 7 item 15 — the old rows, by what they lack. In the address, so a link can ask for them. */
  const params = useSearchParams();
  const [gap, setGap] = useKeptOnReturn<PolicyGap | ''>('/policies', 'gap', () => {
    const asked = params.get('gap');
    return asked === 'NO_EXPIRY' || asked === 'NO_PLACER' ? asked : '';
  });
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(0);

  /*
   * 🔴 WALK FINDING M19 — `?customerId=` NARROWS THIS LIST.
   *
   * The customer file's counted tab links here with that parameter, and before this row the
   * screen ignored it: the reader pressed a tab counting four records and arrived at every
   * record in the office. A link whose destination answers a different question from the count
   * beside it is the dead-link class decision 197 and walk finding S3 each cost a row to fix.
   *
   * ⚠️ THE API HAS ALWAYS TAKEN IT — this screen simply never asked.
   */
  const customerId = params.get('customerId') ?? '';

  const loadPolicies = useCallback(
    async (term: string, statusFilter: PolicyStatus | '', nextPage = 0) => {
      const mine = ask();
      try {
        const result = await listPolicies({
          ...(customerId ? { customerId } : {}),
          ...(term ? { search: term } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(gap ? { gap } : {}),
          ...(nextPage ? { page: nextPage } : {}),
        });
        if (!mine()) return;
        setPolicies(result.items);
        setTotal(result.total);
        // The server's size, not a constant repeated here: it clamps what was
        // asked for, so this is the only honest source for the range label.
        setPageSize(result.pageSize);
        setPage(result.page);
        setLoadError(null);
      } catch (err) {
        if (!mine()) return;
        setPolicies(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'policiesRefusalAct', 'policy.read')
            : actionErrorText(err, t, 'policiesLoadError'),
        );
      }
    },
    /* `customerId` and `gap` are in the deps because the list they ask for changes with them. */
    [t, ask, customerId, gap],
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
      await loadPolicies(searchTerm, status);
    })();
  }, [user, searchTerm, status, loadPolicies, t]);

  if (isLoading || !user) return null;

  const isFiltered = Boolean(searchTerm || status || gap);

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, with the policy STATUS as the stage strip.
        *
        * ## 🔴 THE INTRO WAS AN `EmptyState`
        *
        * `<EmptyState title={t('policiesListIntro')} />` under a bare `PageHeader title` — so the
        * sentence saying what the screen is for was drawn by the component that says a list is
        * empty, and it rendered on a screen full of policies. `PageHeader` has carried a
        * `description` since it was built, and `ListPage` passes it straight through.
        *
        * ## ⟶ AND THE STATUS FILTER IS THE STRIP, WHICH IS THE `/sla-policies` CALL
        *
        * The api takes the status as its filter and every row carries exactly one, so these ARE
        * this list's stages. ⛔ Not a `FilterBar` select, which would hide the chosen state inside
        * a closed control on a screen whose first question is «which policies are live».
        *
        * ⚠️ AND NO COUNTS ON THE STRIP: the response holds only the rows for the status asked for,
        * so there is no figure for the others — and `Pipeline`'s own header forbids deriving one.
        *
        * ## ⚠️ THE CARDS BECOME ROWS, AND THE NAME BECOMES A LINK
        *
        * Each card was a `<button>` carrying «View {name}» in an `aria-label`, with three muted
        * lines inside it. Decision 182 ruling 6: a name with a destination IS the control, so the
        * accessible name is the policy's own number rather than a sentence about viewing it.
        *
        * ⛔ AND NO CREATE BUTTON, measured: a policy is ISSUED from an accepted quotation, so
        * there is no «+ new policy» act on this screen to name.
        */}
      <ListPage
        title={t('policiesListHeading')}
        description={t('policiesListIntro')}
        createAction={null}
        above={
          /* ⚠️ THE CAP NOTICE STAYS, and it is not the paging line: the paging line says which
             page of the matched set is on screen, and this says the api stopped counting at its
             own take limit — two different facts, and the second is the one that stops a reader
             trusting a total that is really a ceiling. */
          policies !== null && policies.length >= POLICY_LIST_TAKE ? (
            <p style={policiesCapStyle} data-policies-cap="">
              {t('policiesCapNotice', { count: POLICY_LIST_TAKE })}
            </p>
          ) : null
        }
        list={{
          testId: 'policies',
          stages: [
            { key: '', label: t('policiesStatusAll') },
            ...POLICY_STATUS_OPTIONS.map((st) => ({
              key: st,
              label: t(POLICY_STATUS_LABEL_KEY[st]),
            })),
          ],
          selected: status,
          onSelectStage: (key) => {
            const next = key as PolicyStatus | '';
            setStatus(next);
            /* Back to the first page: a stage change that kept the page index would show page 4
               of a one-page result and read as an empty screen. */
            void loadPolicies(searchTerm, next, 0);
          },
          columns: [
            t('policiesCustomerLabel'),
            t('policiesLineLabel'),
            t('policyStatusLabel'),
            /*
             * 🔴 WALK FINDING P6 — A POLICY'S END DATE IS ON ITS LIST, NOT ONLY IN ITS FILE.
             *
             * The list named the customer, the line and the status, and the one fact a broker
             * scans a policy list FOR — when it runs out — was a click away on every row.
             * `policySectionExpiry` has shown it on the FILE since message 60; a list of twenty-five
             * policies answered «which of these is about to expire» with twenty-five clicks.
             *
             * ⛔ AND THE WORD IS NOT WRITTEN HERE. `providerOfficesColExpiry` is the owner's own
             * «تاريخ الانتهاء», already shipped AS A COLUMN HEADING for exactly this fact. ⚠️ Its key
             * names another screen, and that is deliberately preferred to minting a second key
             * carrying the same Arabic: a hand copy is a second home for one fact, and the first
             * reworded one would let the two disagree.
             */
            t('providerOfficesColExpiry'),
          ],
          rows:
            policies === null
              ? null
              : policies.map((policy) => ({
                  id: policy.id,
                  name: policy.policyNumber ?? t('policiesNoNumberYet'),
                  ltr: Boolean(policy.policyNumber),
                  href: `/policies/${policy.id}`,
                  cells: [
                    <bdi key="customer">
                      {policy.customer?.legalName ?? t('commonNameNotResolved')}
                    </bdi>,
                    <bdi key="line">{lineDisplayName(policy, language)}</bdi>,
                    t(POLICY_STATUS_LABEL_KEY[policyStatusToday(policy)]),
                    /* ⚠️ `commonEmptyField` for a policy with no end date yet — ⛔ never a dash,
                       which reads as «there is none» rather than «not entered». */
                    policy.expiryDate
                      ? formatDate(policy.expiryDate, language)
                      : t('commonEmptyField'),
                  ],
                })),
          loadError,
          /* Both filters travel with the page, so paging never silently widens the result set the
             reader is looking at. */
          page,
          pageSize,
          total,
          onPageChange: (next) => void loadPolicies(searchTerm, status, next),
          filters: (
            <Form
              labels={{
                search: t('policiesSearchLabel'),
                status: t('policiesStatusFilterLabel'),
              }}
              onValidSubmit={onSearchSubmit}
            >
              <FilterBar
                actions={
                  <Button type="submit" variant="primary">
                    {t('policiesSearchLabel')}
                  </Button>
                }
              >
                <Field label={t('policiesSearchLabel')} name="search">
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="search"
                      dir="auto"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t('policiesSearchPlaceholder')}
                    />
                  )}
                </Field>
                <Field label={t('m7PolicyGapLabel')} name="gap">
                  {(fp) => (
                    <Select
                      {...fp}
                      name="gap"
                      value={gap}
                      onChange={(e) => setGap(e.target.value as PolicyGap | '')}
                      data-testid="policies-gap"
                    >
                      <option value="">{t('m7PolicyGapAny')}</option>
                      <option value="NO_EXPIRY">{t('m7PolicyGapExpiry')}</option>
                      <option value="NO_PLACER">{t('m7PolicyGapPlacer')}</option>
                    </Select>
                  )}
                </Field>
              </FilterBar>
            </Form>
          ),
          labels: {
            /* ⛔ `invColPolicy` — «رقم الوثيقة» — which `/invoices` already uses for the same
               column. Decision 180 ruling 1: a shipped sentence is used rather than a second one
               written, and this is the same fact under the same word. */
            name: t('invColPolicy'),
            /* ⛔ NO `stage` COLUMN: the STRIP above is the status, and a column repeating it would
               be decision 153 ruling 1's two copies in one viewport. ⛔ And no `daysInStage`: the
               api sends no stage-entry timestamp, so the figure could only be invented. */
            action: undefined,
            /*
             * 🔴 DECISION 209, Q8 — AN EMPTY LIST SAYS WHICH EMPTY IT IS.
             *
             * Three different facts used to share two sentences: «no policy matches this search»,
             * «the office has issued none yet», and «you own no customers, so none of the
             * office's policies are yours». The third rendered as the second, which tells a
             * claims officer the office has issued nothing — false, and the reason her walk read
             * this screen as broken.
             *
             * ⛔ THE LIST IS NOT WIDENED AND NOTHING IS GRANTED. `policy.all-owners.read` already
             * exists and decision 209 leaves who holds it to each office (rule 131); this is the
             * screen saying what it is showing.
             */
            empty: isFiltered
              ? t('policiesNoneMatch')
              : hasPermission(user, 'policy.all-owners.read')
                ? t('policiesNoneYet')
                : t('policiesNoneForYourCustomers'),
            stripLabel: t('policiesStatusFilterLabel'),
            terminalStripLabel: t('policiesStatusFilterLabel'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('policyCommonLoading'),
          },
        }}
      />
    </main>
  );
}
