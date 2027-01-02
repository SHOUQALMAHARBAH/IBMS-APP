'use client';

import { useNewestAnswer } from '../../../lib/navigation/search-as-typed';
import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import { Ltr, LtrOr } from '../../../components/ui/Ltr';
import {
  Button,
  ErrorState,
  Field,
  FilterBar,
  KeyValue,
  SidePanel,
  TextInput,
  /* 🔴 WALK FINDING F3 — owner decision 164 ruling 1's confirmation, adopted here. */
  Toast,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  listInvoices,
  type InvoiceListRow,
  listEndorsementsToInvoice,
  listPoliciesToInvoice,
  type EndorsementToInvoice,
  type PolicyToInvoice,
} from '../../../lib/finance/invoice-api';
import {
  invoiceNameText,
  invoiceNumberText,
} from '../../../lib/finance/invoice-number';
import {
  correctedBannerStyle,
  listActionsStyle,
  quietLineStyle,
} from '../../../components/finance/invoice.styles';
import { InvoiceIssuePanel } from '../../../components/finance/InvoiceIssuePanel';
import { invoiceStatusKey } from '../../../lib/finance/invoice-status';
import { OpeningBalancePanel } from '../../../components/finance/OpeningBalancePanel';
import { InvoiceCollectionControls } from '../../../components/finance/InvoiceCollectionControls';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import {
  loadIndependently,
  namedFailures,
} from '../../../lib/load-independently';
import { formatDate, formatMoney } from '../../../lib/i18n/format';
import { insurerDisplayName } from '../../../lib/i18n/names';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { refusalSentence } from '../../../lib/i18n/field-error';

/**
 * 🔴 THE FINANCE INVOICE SCREEN — DECISION 167/13.
 *
 * ## The defect it closes
 *
 * Ahmad works in finance. A customer paid JOD 1,100 for a policy and he has to record the receipt,
 * then later the remittance to the insurer. Until this screen the ONLY place to do either was the
 * finance block inside `/opportunities/[id]` — and finance is refused there, because that page
 * needs `opportunity.read` which no finance role holds. So he could not do his main job.
 *
 * ⛔ AND FINANCE IS NOT GIVEN AN OPPORTUNITY PERMISSION. The standing rule is that no role is
 * granted a code to make a screen work; the opportunity page stays closed to them, and
 * `invoices.spec.ts` asserts that it still is, naming WHICH refusal.
 *
 * ## ⛔ No uuid is typed and none is shown
 *
 * That is the whole of decision 167/13 and of message B. Every row names its customer, its policy
 * and its insurer — resolved on the SERVER, because `GET /insurance-lines`-style catalogue reads
 * are gated on codes finance does not hold and the names therefore travel with the record.
 * Measured over the dev database before this screen was written
 * (`scripts/measurements/invoice-list-page.ts`): 46 of 46 rows named all three, and ZERO display
 * values were a uuid.
 *
 * ## The two acts are each gated on their OWN code
 *
 * `receipt.record` for the receipt and the reconcile step; `remittance.record` for the remittance.
 * ⛔ Not one boolean for all three, which is the dead control this batch found on the other screen:
 * it gated remit on `receipt.record` while the route requires `remittance.record`.
 *
 * ## The list is `client-accounting.read`, which is what the ROUTE enforces
 *
 * ⛔ Not widened to match the nav entry — the ROW 30 rule in `destinations.ts`: a link whose only
 * function is to tell somebody no is worse than no link.
 *
 * Measured 2026-11-28 — `client-accounting.read` in the DEMO SEED: FINANCE_COLLECTIONS_OFFICER,
 * BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR. In a REAL NEW OFFICE: nobody,
 * because its administrator's 47 grants carry no finance code at all and the office grants them
 * itself (decision 131). ⟶ So this screen is built for a set that is empty on day one, which is
 * correct and is reported rather than worked around.
 */
export default function InvoicesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();

  const [page, setPage] = useState<{
    items: InvoiceListRow[];
    total: number;
    page: number;
    pageSize: number;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /*
   * 🔴 WALK FINDING F4, PATTERN ن٣ — the invoice whose receipt form is open.
   *
   * ⛔ ONE PANEL FOR THE PAGE, holding an ID rather than the row: `load()` replaces every invoice
   * object on each refresh, so a held object would be a stale copy of the row being collected
   * against — and the amount outstanding is the one figure on it that moves.
   */
  const [collectingId, setCollectingId] = useState<string | null>(null);
  /** Which of the two forms the panel was opened for: the receipt, or the transfer to the insurer. */
  const [collectingAct, setCollectingAct] = useState<'receipt' | 'remittance'>(
    'receipt',
  );
  /* 🔴 WALK FINDING F3 — see `run`. A message and a token, so a second receipt on the same
     invoice restarts the clock rather than reusing the first one's fading toast. */
  const [toast, setToast] = useState<string | null>(null);
  const [toastToken, setToastToken] = useState(0);
  const [search, setSearch] = useKeptOnReturn('/invoices', 'search', '');
  const [correctedOnly, setCorrectedOnly] = useKeptOnReturn(
    '/invoices',
    'correctedOnly',
    false,
  );
  const [openingOnly, setOpeningOnly] = useKeptOnReturn(
    '/invoices',
    'openingOnly',
    false,
  );
  const [recordingOld, setRecordingOld] = useState(false);
  /* Invoices raised while the commission was still subtracted that had money on them. */
  const [correctedCount, setCorrectedCount] = useState(0);
  /* Issued policies with no invoice yet. Finance opens neither the policies nor the opportunities. */
  const [waiting, setWaiting] = useState<PolicyToInvoice[] | null>(null);
  const [waitingFailed, setWaitingFailed] = useState<string | null>(null);
  const [waitingTotal, setWaitingTotal] = useState(0);
  /* Endorsements that raised a premium nobody billed (owner decision 250). */
  const [endorsements, setEndorsements] = useState<EndorsementToInvoice[]>([]);
  const [endorsementTotal, setEndorsementTotal] = useState(0);
  const [issuing, setIssuing] = useState(false);
  const [pageIndex, setPageIndex] = useKeptOnReturn(
    '/invoices',
    'pageIndex',
    0,
  );

  const canRead = !!user && hasPermission(user, 'client-accounting.read');
  const canRecordReceipt = !!user && hasPermission(user, 'receipt.record');
  const canIssue = !!user && hasPermission(user, 'invoice.create');
  const canRecordOpening =
    !!user && hasPermission(user, 'opening-balance.record');
  const canRecordRemittance =
    !!user && hasPermission(user, 'remittance.record');

  /*
   * 🔴 WALK FINDING M19 — `?customerId=` NARROWS THIS LIST.
   *
   * The customer file's counted tab links here with that parameter, and before this row the
   * screen ignored it: a reader pressing a tab that counts four records arrived at every record
   * in the office. A destination that answers a different question from the count beside it is
   * the dead-link class decision 197 and walk finding S3 each cost a row to fix.
   *
   * ⚠️ THE API HAS ALWAYS TAKEN IT — this screen simply never asked.
   */
  const urlCustomerId = useSearchParams().get('customerId') ?? '';

  const ask = useNewestAnswer();
  const load = useCallback(async () => {
    const mine = ask();
    try {
      const answer = await listInvoices({
        ...(urlCustomerId ? { customerId: urlCustomerId } : {}),
        search: search || undefined,
        page: pageIndex,
        ...(correctedOnly
          ? { correctedWithMoney: true, includeSettled: true }
          : {}),
        ...(openingOnly ? { openingBalances: true } : {}),
      });
      if (!mine()) return;
      setPage(answer);
      setLoadError(null);
    } catch (err) {
      if (!mine()) return;
      setPage(null);
      /*
       * ✅ OWNER DECISION 172 §2 ITEM 9 — THE SERVER'S 403 ON A DIRECT URL VISIT NOW SAYS IT IN
       * ARABIC. Named as an outstanding defect in this file's own header (message 58): the nav
       * entry hides the link from a reader without `client-accounting.read`, but somebody arriving
       * by URL got the guard's own sentence, *«You do not hold a permission required to perform
       * this action»*, surfaced raw through `loadError`.
       *
       * ⟶ Her #26 is the SHIPPING `permissionRefusal` template, and the act is this screen's own
       * `invRefusalAct` «عرض الفواتير» — the same call the render below already makes for the
       * permission the page knows about up front. So the two routes to the same refusal now say
       * the same thing, which is what made the raw one findable in the first place.
       *
       * ⛔ AND A 403 IS NOT ANSWERED BY `refusalSentence`, deliberately: her #26 needs the ACT in
       * Arabic and only the calling screen knows it. Everything else — 404, 409, a session end, a
       * network failure, and #32 for the rest — is that function's.
       */
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'invRefusalAct', 'client-accounting.read')
          : (refusalSentence(err, t) ?? t('commonTryAgain')),
      );
    }
  }, [ask, search, pageIndex, correctedOnly, openingOnly, urlCustomerId, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !canRead) return;
    /*
     * ⚠️ THE ASYNC IIFE IS NOT DECORATION — `react-hooks/set-state-in-effect` refused
     * `void load()` here, and CI's whole-workspace lint is where it surfaced because I had linted
     * only the files I changed. `load` calls `setPage`, so a direct call makes that a SYNCHRONOUS
     * setState in an effect body; inside the IIFE it is a callback, which is the shape the rule
     * asks for and the shape every sibling screen already uses (`/bank-reconciliation`,
     * `/client-accounting`, `/customers/[id]`).
     */
    void (async () => {
      await load();
    })();
  }, [user, canRead, load]);

  useEffect(() => {
    if (!user || !canRead) return;
    void (async () => {
      try {
        const corrected = await listInvoices({
          correctedWithMoney: true,
          includeSettled: true,
          pageSize: 1,
        });
        setCorrectedCount(corrected.total ?? 0);
      } catch {
        /* The list says its own refusal; this line only stays away. */
      }
    })();
  }, [user, canRead]);

  const loadWaiting = useCallback(async () => {
    setWaitingFailed(null);
    const { values, failures } = await loadIndependently([
      {
        key: 'policies',
        label: t('m7IipFailed'),
        load: listPoliciesToInvoice,
      },
      {
        key: 'endorsements',
        label: t('m14iFailed'),
        load: listEndorsementsToInvoice,
      },
    ]);
    const found = values.policies as
      Awaited<ReturnType<typeof listPoliciesToInvoice>> | undefined;
    const raised = values.endorsements as
      Awaited<ReturnType<typeof listEndorsementsToInvoice>> | undefined;
    setWaiting(found?.items ?? []);
    setWaitingTotal(found?.total ?? 0);
    setEndorsements(raised?.items ?? []);
    setEndorsementTotal(raised?.total ?? 0);
    // Said inside the panel, where «none waits» would otherwise be claimed without having asked.
    if (failures.length > 0) setWaitingFailed(namedFailures(failures));
  }, [t]);

  useEffect(() => {
    if (!user || !canRead || !canIssue) return;
    void (async () => {
      await loadWaiting();
    })();
  }, [user, canRead, canIssue, loadWaiting]);

  /** The caller-owned runner the shared controls take. Mirrors `FinanceSection.runStep` so the two
   *  screens behave identically on a failure, and re-reads so the row shows what changed. */
  async function run(
    step: () => Promise<unknown>,
    failMsg: string,
    /*
     * 🔴 WALK FINDING F3 — «ولا رسالة نجاح بعد القبض». The payment WAS booked and the screen said
     * nothing: the two boxes emptied and the row's figures moved, which a reader who was watching
     * the button rather than the table does not see.
     *
     * ⚠️ IT IS ON `run` AND NOT ON THE BUTTON, because all three of this screen's acts go through
     * here — a receipt, a reconciliation and a remittance — and three success messages written at
     * three call sites is three chances for the next act to ship without one. ⛔ Optional, so an
     * act whose own result is visible on the row needs no sentence and says nothing rather than
     * saying «تمّ».
     */
    okMsg?: string,
  ) {
    setBusy(true);
    setActionError(null);
    try {
      await step();
      if (okMsg) {
        setToast(okMsg);
        setToastToken((n) => n + 1);
      }
    } catch (err) {
      /*
       * OWNER DECISION 172 — ⛔ NOT HALF-MAPPED. The collection controls post a receipt, a
       * reconciliation and a remittance; a refusal from any of them reached the screen in the
       * server's own English. ⚠️ The per-FIELD half is NOT wired here, deliberately: the controls
       * live in `InvoiceCollectionControls`, which owns their inputs and their labels, so the
       * label map belongs there and not on this page. Named so the next session finds it.
       */
      setActionError(refusalSentence(err, t) ?? failMsg);
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  /*
   * ✅ DECISION 169 RULING 1 — THE REFUSAL NAMES THIS SCREEN NOW, NOT THE SIBLING ONE.
   *
   * ⚠️ `check:four-states` REFUSED THE FIRST VERSION OF THIS SCREEN, which had no client-side
   * refusal at all: «no permission refusal 10 against a budget of 9 … a screen that refuses
   * without saying so sends somebody to ask for the wrong grant», and that budget only falls. It
   * was right, and it is why a refusal is here at all.
   *
   * Message 57 then shipped it borrowing `caRefusalAct` and REPORTED the defect rather than
   * papering over it: that phrase is «عرض تقرير حسابات العملاء», which names the AGEING REPORT —
   * a different screen on the same permission. It declined to compose «عرض الفواتير» out of «عرض»
   * and «الفواتير», because decision 125 forbids making a third word out of two shipped ones and
   * ratifying ONE composition (decision 152 §١) is not ratifying the pattern.
   *
   * ⟶ Decision 169 ruling 1 ratifies this one by name, so the screen takes its OWN act phrase,
   *   `invRefusalAct`. ⛔ `caRefusalAct` IS NOT CHANGED and keeps serving `/client-accounting` —
   *   ruling 1 says so, and decision 157 ruling 2 already required it: one key serving two screens
   *   is one key that cannot move.
   *
   *   ⚠️ AND THE PERMISSION'S OWN NAME IS SETTLED RATHER THAN OUTSTANDING. The sentence's other
   *   half interpolates `({name})` — «يرى ما لم يُقبَض من العملاء وأعماره» — which describes the
   *   ageing report, and message 57 handed that back as a finding. Decision 169 ruling 3 answers
   *   it: the name STAYS as it is, because this screen shows the collected and the uncollected
   *   too. ⛔ Neither the code nor its name is changed.
   */
  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <p role="alert">
          {permissionRefusal(t, 'invRefusalAct', 'client-accounting.read')}
        </p>
      </main>
    );
  }

  /*
   * ✅ AND THE SCREEN'S ACT PHRASE IS NO LONGER AN EMPTY CELL — decision 169 ruling 1 gives it.
   *
   * `permissionRefusal` interpolates an ACT into «ليست لديك صلاحية {act}», and the act here is
   * `invRefusalAct` «عرض الفواتير», which the owner ratified by name. Message 57 reported it as an
   * empty cell for the right reason — «عرض» joined to «الفواتير» is the composition decision 125
   * forbids, and ratifying ONE (decision 152 §١) is not ratifying the pattern — and it is filled
   * here because she filled it, not because the reasoning changed.
   *
   * ⛔ AND THE TWO GATES THAT STOOD IN FOR IT STAY, because neither was a substitute: the nav
   * entry carries `client-accounting.read`, so a reader without it never sees the link
   * (`destinations.ts`), and a direct URL visit gets the SERVER's own 403 surfaced through
   * `loadError` below. ⚠️ That second one is still raw English, which no message has ruled on —
   * named here so the next session finds it rather than rediscovering it.
   */
  /* ⟶ RESOLVED FROM THE CURRENT PAGE, not held: see `collectingId`'s own note. */
  const collectingInvoice =
    (page?.items ?? []).find((i) => i.id === collectingId) ?? null;

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS list.
       *
       * ✅ NO DESCRIPTION, AND THAT CELL IS REMOVED RATHER THAN EMPTY — decision 169 ruling 2:
       * «لا فقرة. الخانة تُشال، لا تُملأ». Message 57 reported it as an empty Arabic cell, because
       * `PageHeader`'s `description` is optional while every sibling finance screen has a ruled
       * intro paragraph (`caIntro`, `iaIntro`, `brIntro`) — so the absence read as something owed.
       * It is not owed: she ruled this screen has no intro. ⛔ So nothing is composed here.
       *
       * ⚠️ WHAT ACTUALLY CHANGED FOR THE READER IS THE PAGING, which her walk asks for twice by
       * name: `Pagination` was BELOW the table, so «عرض ١–٢٥ من …» was the last thing on a page of
       * twenty-five invoices. `Pipeline` draws it above, and ⛔ not also below, which would be
       * decision 153 ruling 1's two-copies defect.
       *
       * ⛔ NO STAGES. An invoice's `status` is a finance state the two acts below move it through
       * on the row itself, not a position in a pipeline this screen walks — and a strip over it
       * would promise a filter this api does not take.
       *
       */}
      <ListPage
        title={t('invHeading')}
        /*
         * 🔴 WALK 2 ROW 19 — THE REFUSAL GOES WHERE THE READER IS.
         *
         * This is the LIST's error slot, and it is the right place for a refusal of an act done
         * FROM the list. ⛔ It is the wrong place for one done inside the receipt panel: that
         * panel dims the page behind it, so «الرصيد المتبقي…» was rendered, correctly worded,
         * where it could not be read. ⟶ While the panel is open the sentence goes to the panel
         * (see its `error` prop below) and this slot stands down, so one refusal is never in two
         * places at once.
         */
        above={
          <>
            {actionError && collectingInvoice === null ? (
              <ErrorState title={actionError} />
            ) : null}
            {waitingTotal > 0 ? (
              <p style={quietLineStyle} data-testid="policies-to-invoice">
                {t('m7IipWaiting', { العدد: String(waitingTotal) })}
              </p>
            ) : null}
            {endorsementTotal > 0 ? (
              <p style={quietLineStyle} data-testid="endorsements-to-invoice">
                {t('m14iWaiting', { العدد: String(endorsementTotal) })}
              </p>
            ) : null}
            {correctedCount > 0 ? (
              <div style={correctedBannerStyle} data-corrected-invoices>
                <span>
                  {t('m7InvCorrectedBanner', { العدد: String(correctedCount) })}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  data-corrected-toggle
                  onClick={() => {
                    setCorrectedOnly((on) => !on);
                    setOpeningOnly(false);
                    setPageIndex(0);
                  }}
                >
                  {t(
                    correctedOnly ? 'm7InvCorrectedBack' : 'm7InvCorrectedShow',
                  )}
                </Button>
              </div>
            ) : null}
          </>
        }
        createAction={
          canIssue || canRecordOpening ? (
            <div style={listActionsStyle}>
              {canRecordOpening ? (
                <Button
                  onClick={() => setRecordingOld(true)}
                  data-testid="opening-balance-new"
                >
                  {t('m7ObNew')}
                </Button>
              ) : null}
              {canIssue ? (
                <Button
                  variant="primary"
                  onClick={() => setIssuing(true)}
                  data-testid="invoice-new"
                >
                  {t('m7IipNew')}
                </Button>
              ) : null}
            </div>
          ) : null
        }
        list={{
          testId: 'invoices',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('m7InvColNumber'),
            t('invColPolicy'),
            t('invColInsurer'),
            t('invColTotal'),
            t('invColCollected'),
            t('invColRemitted'),
            t('invColDue'),
            t('invColStatus'),
          ],
          // A figure is never cut across two lines; the other columns give the room for it, so the
          // list fits a laptop beside the open menu.
          columnKinds: [null, null, null, 'code', 'code', 'code', null, null],
          rows:
            page === null
              ? null
              : page.items.map((invoice) => ({
                  id: invoice.id,
                  /*
                   * ⚠️ A PLAIN STRING, AND THE TWO THINGS IT USED TO CARRY ARE THE PRIMITIVE'S NOW.
                   * `Pipeline` wraps every name in its own `<bdi>` — the bidi case a Latin company
                   * name inside an Arabic table really is — and publishes `data-pipeline-name` with
                   * the row's id, which is the same hook under a name that says which component
                   * owns it. ⟶ The spec reads that selector now; keeping a second one here would
                   * be two attributes meaning one thing, free to disagree.
                   */
                  name: invoice.customerLegalName,
                  href: `/invoices/${invoice.id}`,
                  cells: [
                    <bdi data-invoice-number={invoice.id} key="number">
                      {invoiceNameText(invoice, t)}
                    </bdi>,
                    /* ⛔ AN ABSENCE, NEVER THE UUID. A policy has no number until the insurer
                       issues one, and an invoice may carry no policy at all. */
                    <LtrOr
                      data-invoice-policy={invoice.id}
                      key="policy"
                      value={invoice.policyNumber}
                      fallback={t('commonEmptyField')}
                    />,
                    <bdi data-invoice-insurer={invoice.id} key="insurer">
                      {invoice.insurerName === null
                        ? t('commonEmptyField')
                        : insurerDisplayName(
                            {
                              name: invoice.insurerName,
                              nameAr: invoice.insurerNameAr,
                            },
                            language,
                          )}
                    </bdi>,
                    formatMoney(
                      invoice.totalAmount,
                      language,
                      invoice.currency,
                    ),
                    formatMoney(
                      invoice.collectedAmount,
                      language,
                      invoice.currency,
                    ),
                    // What went to the insurer so far; an invoice in parts sends each on its own.
                    Number(invoice.remittedAmount) === 0
                      ? t('commonEmptyField')
                      : formatMoney(
                          invoice.remittedAmount,
                          language,
                          invoice.currency,
                        ),
                    formatDate(invoice.dueDate, language),
                    <span data-invoice-status={invoice.id} key="status">
                      {t(invoiceStatusKey(invoice))}
                    </span>,
                  ],
                  /*
                   * THE TWO ACTS, in the list's own action column — which is where they belonged
                   * all along: they were inside the STATUS cell, beneath the status word, so the
                   * column headed «الحالة» carried both a state and two controls.
                   *
                   * The shared component decides which of the three controls the invoice's STATUS
                   * permits, which is what `CollectionService` accepts — so no control here can be
                   * pressed into a 422.
                   *
                   * ⛔ Her words on THIS screen: «تسجيل قبض» and «تسجيل توريد», byte-exact from
                   * decision 167/13. `FinanceSection` keeps its own, including the amount on its
                   * remit button — see the component's header for why they are not unified.
                   */
                  action: (
                    <InvoiceCollectionControls
                      invoice={invoice}
                      canRecordReceipt={canRecordReceipt}
                      canRecordRemittance={canRecordRemittance}
                      onDone={load}
                      busy={busy}
                      run={run}
                      /* Walk finding F4, pattern n3: the cell is one named button. */
                      receiptForm={{
                        openPanel: (act) => {
                          setCollectingAct(act);
                          setCollectingId(invoice.id);
                        },
                      }}
                      receiptLabelKey="invRecordReceiptButton"
                      reconcileLabelKey="financeReconcileButton"
                      remitLabelKey="invRecordRemittanceButton"
                    />
                  ),
                })),
          loadError,
          page: page?.page ?? 0,
          pageSize: page?.pageSize ?? 0,
          total: page?.total ?? 0,
          onPageChange: setPageIndex,
          filters: (
            <FilterBar>
              <Field label={t('commonSearch')}>
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    dir="auto"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      /* Back to the first page: a filter that kept the page index would show
                         page 4 of a one-page result and read as an empty screen. */
                      setPageIndex(0);
                    }}
                    placeholder={t('commonSearchPlaceholder')}
                  />
                )}
              </Field>
              <Button
                variant="ghost"
                aria-pressed={openingOnly}
                onClick={() => {
                  setOpeningOnly((on) => !on);
                  setCorrectedOnly(false);
                  setPageIndex(0);
                }}
                data-testid="invoices-opening-only"
              >
                {t(openingOnly ? 'm7ObAll' : 'm7ObOnly')}
              </Button>
            </FilterBar>
          ),
          labels: {
            name: t('invColCustomer'),
            /* ⛔ NO `stage`, NO `daysInStage` AND NO `orderLegend` — see the note above. */
            action: t('leadsColAction'),
            empty: t('smNoRecords'),
            stripLabel: t('invHeading'),
            terminalStripLabel: t('invHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
      {/* 🔴 WALK FINDING F3 — mounted last, floating, non-blocking (decision 164 ruling 1). */}
      <Toast
        message={toast}
        token={toastToken}
        onDismiss={() => setToast(null)}
        testId="invoice-act-toast"
      />

      {issuing ? (
        <InvoiceIssuePanel
          waiting={waiting}
          endorsements={endorsements}
          failed={waitingFailed}
          onRetry={() => void loadWaiting()}
          onClose={() => setIssuing(false)}
          onIssued={async (invoice) => {
            setIssuing(false);
            setToast(
              t('m7IipIssued', {
                الرقم: invoiceNumberText(invoice.invoiceNumber, t),
              }),
            );
            setToastToken((n) => n + 1);
            await load();
            await loadWaiting();
          }}
        />
      ) : null}
      {recordingOld ? (
        <OpeningBalancePanel
          onClose={() => setRecordingOld(false)}
          onSaved={async () => {
            setRecordingOld(false);
            setToast(t('m7ObSaved'));
            setToastToken((n) => n + 1);
            await load();
          }}
        />
      ) : null}

      {/*
        THE RECEIPT FORM, OUT OF THE CELL — walk finding F4, pattern ن٣.

        ⚠️ IT RENDERS THE SAME COMPONENT WITH `receiptForm="inline"`, which is the point of that
        prop: there is ONE receipt form in this product and the panel hosts it. ⛔ A second copy
        written for the panel would be free to disagree with the policy pane's the first time
        either is edited.

        ⚠️ AND THE PANEL CLOSES ITSELF when the invoice leaves the page — collected by somebody
        else, or the filter moved — rather than rendering a form against nothing.
      */}
      {collectingInvoice === null ? null : (
        <SidePanel
          open
          onClose={() => setCollectingId(null)}
          heading={t(
            collectingAct === 'remittance'
              ? 'invRecordRemittanceButton'
              : 'invRecordReceiptButton',
          )}
          closeLabel={t('commonClose')}
          /* 🔴 WALK 2 ROW 19 — the refusal is INSIDE the panel that caused it. */
          error={actionError}
          testId={`receipt-panel-${collectingInvoice.id}`}
        >
          {/*
            🔴 WALK 2 ROW 21 — «لوحة «تسجيل قبض» لا تقول لأي عميل ولا أي وثيقة».

            The panel opens from a row and covers the row: the invoice it is about is behind the
            scrim. ⛔ A receipt is money against ONE customer's ONE policy, and a reader who has
            scrolled a book-wide list has no way back to check which without closing the panel.

            ⛔ BOTH LABELS ARE SHIPPED and both are `/policies/[id]`'s, which is the pairing the
            claim record now uses too — one vocabulary for «whose» and «which policy» across the
            three screens that ask it.

            ⚠️ THE POLICY LINE IS OMITTED RATHER THAN DASHED when there is none: `Invoice.policyId`
            is nullable and a policy's number is null until the insurer issues one, so «رقم
            الوثيقة —» would assert a field that is genuinely absent.
          */}
          <KeyValue
            rows={[
              {
                term: t('poldCustomer'),
                value: (
                  <bdi
                    data-receipt-customer={collectingInvoice.customerLegalName}
                  >
                    {collectingInvoice.customerLegalName}
                  </bdi>
                ),
              },
              ...(collectingInvoice.policyNumber
                ? [
                    {
                      term: t('poldPolicyNumber'),
                      value: (
                        <Ltr
                          data-receipt-policy-number={
                            collectingInvoice.policyNumber
                          }
                        >
                          {collectingInvoice.policyNumber}
                        </Ltr>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          <InvoiceCollectionControls
            invoice={collectingInvoice}
            canRecordReceipt={canRecordReceipt}
            canRecordRemittance={canRecordRemittance}
            onDone={async () => {
              await load();
              /* ⟶ The act is done, so the form it was done in goes. Leaving it open would show a
                 receipt form against an invoice that is no longer awaiting one. */
              setCollectingId(null);
            }}
            busy={busy}
            run={run}
            receiptForm="inline"
            only={collectingAct}
            receiptLabelKey="invRecordReceiptButton"
            reconcileLabelKey="financeReconcileButton"
            remitLabelKey="invRecordRemittanceButton"
          />
        </SidePanel>
      )}
    </main>
  );
}
