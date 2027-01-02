'use client';

import { Ltr } from '../../../components/ui/Ltr';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import {
  DECLARED_ACT_SITE_KEY,
  readDeclaredActRegister,
  type DeclaredActRegister,
  type DeclaredActRow,
} from '../../../lib/compliance-risk/declared-act-api';
import {
  Button,
  DateInput,
  Field,
  FilterBar,
  Note,
  Select,
  TextInput,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { declaredActReportLine } from '../../../lib/compliance-risk/declared-act-report-line';
import { formatDate, formatDateTime } from '../../../lib/i18n/format';
import {
  declaredActsReasonStyle,
  legalValuesIntroStyle,
} from '../../../components/compliance/legal-values.styles';

/**
 * 🔴 «دفتر الإقرارات» — OWNER DECISION 126 element 8, words from decision 173 rows 13–16.
 *
 * «كل إجراء نفّذه موظف بعد تنبيه بمادة من التعليمات، ومعه سببه المكتوب وإقراره. يُعرَض كما
 * سُجِّل، ولا يُعدَّل.»
 *
 * ## ⛔ IT IS A READ, AND THE SCREEN HAS NO WRITE OF ANY KIND
 *
 * A declared act is written by the WINDOW that warned the employee, from the same constants that
 * window renders — which is what makes «as displayed» true by construction. And element 7 makes
 * the row append-only by two BEFORE triggers, under every permission including the owner's. ⟶ So
 * there is no edit control, no delete, and no «correct this» on this screen, and a reader checking
 * whether the register can be altered should be able to answer from its imports.
 *
 * ## ⚠️ `internal-controls.view` — MEASURED, NOT PREFERRED
 *
 * Its audience is the INSPECTION: COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT and EXTERNAL_AUDITOR,
 * measured against the fixture generated from the seeded database. ⛔ `audit-log.read` was the
 * other candidate and is the wrong one — it would also admit OFFICE_ADMINISTRATOR and
 * SYSTEM_SECURITY_ADMINISTRATOR, and every row here carries `reason`, free text an employee wrote
 * to excuse an act. ⛔ And no new code is minted.
 *
 * ## 🔴 THE «الإجراء» COLUMN SHOWS A WORD, NEVER THE SITE'S CODE
 *
 * `DECLARED_ACT_SITE_KEY` is a total `Record` over the seven, so a new site without a word is a
 * compile error. ⚠️ And that mechanism has ONE blind spot, which cost this file a real defect: the
 * union is hand-copied from `schema.prisma`, so a MISSPELLED member is internally consistent and
 * renders its raw code. `declared-act-site-parity.test.ts` closes it by reading the schema as text.
 *
 * ## AND THE TOTAL IS SHOWN BESIDE THE PAGE, DELIBERATELY
 *
 * The page is capped and the total is not. An inspector shown fifty rows with no total would read
 * them as the whole register — which on an inspection record is the quietest way to be wrong, and
 * is `check:absence`'s own lesson about a silent cap one layer out.
 */
export default function DeclaredActsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [view, setView] = useState<DeclaredActRegister | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** The three filters the module-1 paper's screen 2 asks for, plus the page. */
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [articleRef, setArticleRef] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(
    async (filter: {
      from: string;
      to: string;
      articleRef: string;
      page: number;
    }) => {
      setBusy(true);
      try {
        const next = await readDeclaredActRegister({
          ...(filter.from === '' ? {} : { from: filter.from }),
          ...(filter.to === '' ? {} : { to: filter.to }),
          ...(filter.articleRef === '' ? {} : { articleRef: filter.articleRef }),
          page: filter.page,
        });
        setView(next);
        setLoadError(null);
      } catch (err) {
        setView(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(
                t,
                'declaredActsRefusalAct',
                'internal-controls.view',
              )
            : actionErrorText(err, t, 'declaredActsLoadError'),
        );
      } finally {
        setBusy(false);
      }
    },
    [t],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      /*
       * ⛔ THE FIRST READ CARRIES NO FILTER AT ALL, which is what makes the screen's default state
       * the WHOLE register. A default date range would make the default a SUBSET and the subset
       * look like the total — the thing an inspection screen must never do.
       */
      await load({ from: '', to: '', articleRef: '', page: 1 });
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  function apply() {
    setPage(1);
    void load({ from, to, articleRef, page: 1 });
  }

  function clear() {
    setFrom('');
    setTo('');
    setArticleRef('');
    setPage(1);
    void load({ from: '', to: '', articleRef: '', page: 1 });
  }

  function goTo(next: number) {
    setPage(next);
    void load({ from, to, articleRef, page: next });
  }

  /** What was done, as a word. Never the site's own code. */
  function actionOf(row: DeclaredActRow): string {
    return t(DECLARED_ACT_SITE_KEY[row.site]);
  }

  const pageSize = 50;
  /*
   * ⚠️ `lastPage` AND `formatNumber` WENT WITH THE TWO NUMBERED PAGING BUTTONS, which
   * `Pipeline` replaced with its own paging line above the table. eslint named both as unused,
   * which is the right way to find out: a page-count left computed here reads as «this screen
   * still decides its own paging» to the next person changing it.
   */

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS register an inspector reads.
        *
        * ## ⚠️ WHAT ACTUALLY CHANGED HERE IS THE PAGING, AND IT WAS THE WORST OF THE THREE
        *
        * This register pages at FIFTY rows, and its paging was a `<nav>` of two numbered buttons
        * BELOW the table — so «عرض ١–٥٠ من …» was fifty rows down the page, which is precisely the
        * complaint her walk makes twice by name. `Pipeline` draws it above, with the figures, and
        * ⛔ not also below, which would be decision 153 ruling 1's two-copies defect.
        *
        * ⚠️ AND THE TWO NUMBERED BUTTONS GO ENTIRELY. They showed the previous and next page
        * NUMBER as their own label — so the «back» control read «1» and the «forward» control read
        * «3» while the reader was on page 2, which is a control labelled with its destination
        * rather than its act.
        *
        * ## ⚠️ AND THE FILTER IS `FilterBar`, NOT A `FormGrid` IN A `<section>`
        *
        * It was already on a grid, which is why it looked right — but it was a FORM grid, whose
        * job is a create form's fields, and it sat inside a `<section aria-label=…>` of its own.
        * `FilterBar` is the one home for a control row (195/2), and its `actions` slot is where
        * «تطبيق» and «مسح» belong.
        *
        * ⛔ THE INTRO MOVES INTO THE HEADER rather than staying a `<p>` beneath a bare title:
        * `PageHeader` has carried a `description` since it was built, and a screen whose intro is
        * drawn by the page itself agrees with no other screen's.
        *
        * ⛔ AND NO CREATE BUTTON, which is the whole nature of this register: a declared act is
        * written by the act it declares, never here. `createAction={null}` says that.
        */}
      <ListPage
        title={t('declaredActsHeading')}
        description={t('declaredActsIntro')}
        createAction={null}
        above={
          /*
            * 🔴 OWNER DECISION 173 ROW 21 — «تقرير المكتب», AND IT REPLACED AN ENGINEER SENTENCE
            * AT THIS EXACT SITE.
            *
            * §2.3 of this message rendered `declaredActsTotal: '{count} إقراراً'`. Her row 21 says
            * more: it names the period and carries the second figure, so a reader learns that four
            * declarations were made across three acts rather than only that there were four.
            *
            * ⚠️ NOT A `t(...)` CALL. Her sentence holds «{العدد}» TWICE and `translate` is
            * `replaceAll` over a params object — one name, one value, both slots the same number.
            * `declaredActReportLine` fills them positionally; see its header for why the token was
            * not renamed.
            *
            * ⛔ AND BOTH FIGURES COME FROM THE SAME READ AS THE ROWS, with the same four filters
            * applied on the server. A reader who has filtered to one employee sees that employee's
            * rows, and this line counts the same set.
            *
            * ⚠️ IT STAYS ABOVE THE LIST, which is where it was, and is therefore above the paging
            * line too — correct, because it is a statement about the WHOLE filtered set while the
            * paging line is about this page of it.
            */
          view !== null ? (
            <>
              {view.rows.length > 0 ? (
                <p style={legalValuesIntroStyle} data-declared-acts-total="true">
                  {declaredActReportLine(
                    language,
                    view.total,
                    view.distinctActs,
                  )}
                </p>
              ) : null}
              {/* Decision 139/2 — marked here until the customer's message is attached. */}
              {(view.exemptionsWithoutEvidence ?? []).length > 0 ? (
                <Note tone="warning" data-testid="exemptions-without-evidence">
                  {t('c1NoEvidenceList')}{' '}
                  {view.exemptionsWithoutEvidence?.map((row, i) => (
                    <span key={row.rfqId}>
                      {i > 0 ? ' · ' : null}
                      <Ltr>{row.requestNumber}</Ltr>{' '}
                      ({formatDate(row.recordedAt, language)})
                    </span>
                  ))}
                </Note>
              ) : null}
            </>
          ) : null
        }
        list={{
          testId: 'declared-acts',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('declaredActsColEmployee'),
            t('declaredActsColAction'),
            t('declaredActsColArticle'),
            t('declaredActsColReason'),
            t('declaredActsColAcknowledgement'),
          ],
          rows:
            view === null
              ? null
              : view.rows.map((row) => ({
                  id: row.id,
                  /*
                   * THE DATE AND THE TIME. Element 5 records both, and an inspector tying an act to
                   * a business event needs the time — which is why this is `formatDateTime` and
                   * not `formatDate`.
                   */
                  name: formatDateTime(row.actedAt, language),
                  cells: [
                    /*
                     * THE NAME AS IT STOOD, from the row's own column — ⛔ never resolved live. A
                     * register that re-resolved the name would change its answer whenever an HR
                     * record was corrected, which is `display-name.util.ts`'s own stated boundary:
                     * a register answers «who did this, for a human to read», and an audit row
                     * keeps what was stored. Here the STORED name IS the register's answer,
                     * because element 5 made it one.
                     */
                    row.actorNameShown,
                    actionOf(row),
                    row.articleRef,
                    /*
                     * ⛔ THE REASON IS SHOWN WHOLE, NOT TRUNCATED. The adviser asked for «النصُّ
                     * الحرفيُّ للإقرارِ والسببِ لا كلمةُ «نعم»», and a register that cut a reason at
                     * forty characters would be showing a sentence nobody wrote. It wraps instead.
                     */
                    <span key="reason" style={declaredActsReasonStyle}>
                      {row.reason}
                    </span>,
                    /*
                     * THE ACKNOWLEDGEMENT AS IT WAS DISPLAYED — element 4, and the whole reason
                     * that text is a column. ⛔ Not a tick and not «نعم»: the adviser's own
                     * hardening is that the record carries the verbatim text the employee was
                     * shown, and a tick would be the «نعم» he refused.
                     */
                    <span key="ack" style={declaredActsReasonStyle}>
                      {row.acknowledgementTextShown}
                    </span>,
                  ],
                })),
          loadError,
          /* ⚠️ THE SERVER'S OWN FIGURES. `page` is 1-based here and `Pipeline`'s is 0-based, which
             is why the two arithmetics are written out rather than passed through. */
          page: page - 1,
          pageSize,
          total: view?.total ?? 0,
          onPageChange: (next) => goTo(next + 1),
          busy,
          /*
           * ⚠️ THE FILTER RENDERS WHILE THE FIRST READ IS IN FLIGHT AND NOT AFTER IT FAILS, and
           * both halves are deliberate.
           *
           * ✅ In flight: an inspector is not shown a screen whose controls appear a moment later.
           *
           * ⛔ After a failure: filtering a register that could not be READ would answer with the
           * same refusal and teach nothing, so the controls are withheld rather than left to be
           * pressed. `declared-acts.spec.ts` asserts that by name.
           *
           * 🔴 AND THIS IS WRITTEN OUT BECAUSE MY FIRST VERSION GOT IT WRONG AND SAID SO IN A
           * COMMENT. It claimed `Pipeline` «hides nothing on a load error of its own accord —
           * which is the same judgement the old code made by hand». `Pipeline` DOES replace the
           * table with the error sentence, and it keeps the filters slot rendered — so the filter
           * reappeared over a refusal and the spec failed by name. A claim about a primitive's
           * behaviour that was not read off the primitive is the class this repository keeps
           * finding; the conditional is the fix and this paragraph is the record.
           */
          filters: loadError !== null ? undefined : (
            <FilterBar
              actions={
                <>
                  <Button variant="secondary" onClick={apply} loading={busy}>
                    {t('declaredActsFilterApply')}
                  </Button>
                  <Button variant="secondary" onClick={clear}>
                    {t('declaredActsFilterClear')}
                  </Button>
                </>
              }
            >
              <Field label={t('declaredActsFilterFrom')}>
                {(props) => (
                  <DateInput
                    {...props}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                )}
              </Field>
              <Field label={t('declaredActsFilterTo')}>
                {(props) => (
                  <DateInput
                    {...props}
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                )}
              </Field>
              {/*
               * ⛔ THE OPTIONS ARE WHAT THIS OFFICE HAS ACTUALLY DECLARED UNDER, from the server's
               * own `articlesDeclared` — never the seven sites. A filter offering seven options
               * where six return nothing teaches an inspector to distrust it, which is decision
               * 170 ruling 3's shape: a picker shows what the screen can answer for.
               */}
              <Field label={t('declaredActsFilterArticle')}>
                {(props) => (
                  <Select
                    {...props}
                    value={articleRef}
                    onChange={(e) => setArticleRef(e.target.value)}
                  >
                    <option value="">{t('declaredActsFilterAll')}</option>
                    {(view?.articlesDeclared ?? []).map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </FilterBar>
          ),
          labels: {
            name: t('declaredActsColDate'),
            /* ⛔ NO `stage`, NO `daysInStage` AND NO `action`: a declared act is an immutable
               event that already happened — there is nothing to do to a row, which is why the
               action column is absent rather than full of em dashes. */
            /*
             * HER ROW 16's SENTENCE — «لا إقرارات مسجّلة في هذه الفترة.»
             *
             * ⚠️ «في هذه الفترة» IS TRUE OF BOTH STATES, which is why one sentence serves both: an
             * office that has never declared anything and a filter that matched nothing are the
             * same statement about the period asked for. ⛔ Inventing a second sentence for «this
             * office has never declared» would be composing Arabic she did not write, and it would
             * also be a claim this screen cannot support — it only ever reads one period.
             */
            empty: t('declaredActsEmptyInPeriod'),
            stripLabel: t('declaredActsHeading'),
            terminalStripLabel: t('declaredActsHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('declaredActsHeading'),
          },
        }}
      />
    </main>
  );
}
