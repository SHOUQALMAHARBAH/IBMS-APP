'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { ApiError } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import {
  DECLARED_ACT_SITE_KEY,
  readDeclaredActRegister,
  type DeclaredActRegister,
  type DeclaredActRow,
} from '../../../lib/compliance-risk/declared-act-api';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  FormCell,
  FormGrid,
  PageHeader,
  Select,
  Spinner,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { declaredActReportLine } from '../../../lib/compliance-risk/declared-act-report-line';
import { formatDateTime, formatNumber } from '../../../lib/i18n/format';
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
          err instanceof ApiError && err.status === 403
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
  const lastPage =
    view === null ? 1 : Math.max(1, Math.ceil(view.total / pageSize));

  return (
    <main style={pageStackStyle}>
      <PageHeader title={t('declaredActsHeading')} />
      <p style={legalValuesIntroStyle}>{t('declaredActsIntro')}</p>

      {loadError ? <ErrorState title={loadError} /> : null}

      {/*
       * ⚠️ THE FILTER RENDERS EVEN WHILE THE FIRST READ IS IN FLIGHT, so an inspector is not shown
       * a screen whose controls appear a moment later. ⛔ But it is hidden once the read has
       * FAILED: filtering a register that could not be read would answer with the same error and
       * teach nothing.
       */}
      {loadError === null ? (
        <section aria-label={t('declaredActsFilterApply')}>
          <FormGrid>
            <FormCell span={3}>
              <Field label={t('declaredActsFilterFrom')}>
                {(props) => (
                  <TextInput
                    {...props}
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
            <FormCell span={3}>
              <Field label={t('declaredActsFilterTo')}>
                {(props) => (
                  <TextInput
                    {...props}
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
            <FormCell span={3}>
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
            </FormCell>
            <FormCell span={3}>
              <Button variant="secondary" onClick={apply} loading={busy}>
                {t('declaredActsFilterApply')}
              </Button>
              <Button variant="secondary" onClick={clear}>
                {t('declaredActsFilterClear')}
              </Button>
            </FormCell>
          </FormGrid>
        </section>
      ) : null}

      {!loadError && view === null ? (
        <Spinner label={t('declaredActsHeading')} />
      ) : null}

      {/*
       * HER ROW 16's SENTENCE — «لا إقرارات مسجّلة في هذه الفترة.»
       *
       * ⚠️ «في هذه الفترة» IS TRUE OF BOTH STATES, which is why one sentence serves both: an
       * office that has never declared anything and a filter that matched nothing are the same
       * statement about the period asked for. ⛔ Inventing a second sentence for «this office has
       * never declared» would be composing Arabic she did not write, and it would also be a claim
       * this screen cannot support — it only ever reads one period.
       */}
      {view !== null && view.rows.length === 0 ? (
        <EmptyState title={t('declaredActsEmptyInPeriod')} />
      ) : null}

      {view !== null && view.rows.length > 0 ? (
        <>
          {/*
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
            * ⛔ AND BOTH FIGURES COME FROM THE SAME READ AS THE ROWS BELOW, with the same four
            * filters applied on the server. A reader who has filtered to one employee sees that
            * employee's rows, and this line counts the same set — the alternative is a sentence
            * about a set nobody can see, under the same heading.
            */}
          <p style={legalValuesIntroStyle} data-declared-acts-total="true">
            {declaredActReportLine(language, view.total, view.distinctActs)}
          </p>
          <Table data-declared-acts-table="true">
            <thead>
              <Tr>
                <Th>{t('declaredActsColDate')}</Th>
                <Th>{t('declaredActsColEmployee')}</Th>
                <Th>{t('declaredActsColAction')}</Th>
                <Th>{t('declaredActsColArticle')}</Th>
                <Th>{t('declaredActsColReason')}</Th>
                <Th>{t('declaredActsColAcknowledgement')}</Th>
              </Tr>
            </thead>
            <tbody>
              {view.rows.map((row) => (
                <Tr key={row.id} data-declared-act-id={row.id}>
                  {/*
                   * THE DATE AND THE TIME. Element 5 records both, and an inspector tying an act to
                   * a business event needs the time — which is why this is `formatDateTime` and
                   * not `formatDate`.
                   */}
                  <Td>{formatDateTime(row.actedAt, language)}</Td>
                  {/*
                   * THE NAME AS IT STOOD, from the row's own column — ⛔ never resolved live. A
                   * register that re-resolved the name would change its answer whenever an HR
                   * record was corrected, which is `display-name.util.ts`'s own stated boundary:
                   * a register answers «who did this, for a human to read», and an audit row keeps
                   * what was stored. Here the STORED name IS the register's answer, because
                   * element 5 made it one.
                   */}
                  <Td>{row.actorNameShown}</Td>
                  <Td>{actionOf(row)}</Td>
                  <Td>{row.articleRef}</Td>
                  {/*
                   * ⛔ THE REASON IS SHOWN WHOLE, NOT TRUNCATED. The adviser asked for «النصُّ
                   * الحرفيُّ للإقرارِ والسببِ لا كلمةُ «نعم»», and a register that cut a reason at
                   * forty characters would be showing a sentence nobody wrote. It wraps instead.
                   */}
                  <Td style={declaredActsReasonStyle}>{row.reason}</Td>
                  {/*
                   * THE ACKNOWLEDGEMENT AS IT WAS DISPLAYED — element 4, and the whole reason that
                   * text is a column. ⛔ Not a tick and not «نعم»: the adviser's own hardening is
                   * that the record carries the verbatim text the employee was shown, and a tick
                   * would be the «نعم» he refused.
                   */}
                  <Td style={declaredActsReasonStyle}>
                    {row.acknowledgementTextShown}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          {lastPage > 1 ? (
            <nav aria-label={t('declaredActsHeading')}>
              <Button
                variant="secondary"
                onClick={() => goTo(page - 1)}
                disabled={page <= 1}
              >
                {formatNumber(Math.max(1, page - 1), language)}
              </Button>
              <Button
                variant="secondary"
                onClick={() => goTo(page + 1)}
                disabled={page >= lastPage}
              >
                {formatNumber(Math.min(lastPage, page + 1), language)}
              </Button>
            </nav>
          ) : null}
        </>
      ) : null}
    </main>
  );
}
