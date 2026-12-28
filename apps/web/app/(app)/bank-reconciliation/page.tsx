'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
/*
 * ⚠️ THE TWO EXCEPTION WRITES MOVED WITH THE CONTROLS THAT MAKE THEM — they are
 * `ReconciliationControls`' imports now, and `ENUM_LABEL`/`formatMoney` went with the two tables.
 * eslint named all four, which is the right way to find out.
 */
import {
  detectReconciliation,
  listReconciliationExceptions,
  type DetectResult,
  type ReconciliationException,
} from '../../../lib/finance/reconciliation-api';
import { formatMoney } from '../../../lib/i18n/format';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { ActionStatus, Button, SidePanel } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import {
  ExceptionActions,
  ExceptionResolveForm,
  StatementEntryForm,
  exceptionStatusLabel,
} from '../../../components/finance/ReconciliationControls';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import {
  listInvoices,
  type InvoiceListRow,
} from '../../../lib/finance/invoice-api';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';



/*
 * 🔴 THE TEXTAREA PARSE IS GONE — DECISION 167/13 / MESSAGE B §1 ITEM 2.
 *
 * It read a textarea of `invoiceId, amount` lines, split each on a comma or a tab, and substituted
 * `''` for a missing half — so a malformed line was refused SERVER-side by `@IsUUID()` rather than
 * locally. And its placeholder was a literal uuid
 * (`11111111-1111-1111-1111-111111111111, 105600.000`): the screen asked a finance officer to paste
 * invoice uuids they had no way to obtain.
 *
 * ⟶ The insurer is PICKED, its open invoices are LISTED, and each row takes the amount on the
 *   insurer's statement. No separator is parsed at all, so no separator can be got wrong — which
 *   is the same reason §3's lists are entered one per row rather than split on a comma.
 */

export default function BankReconciliationPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  /* `language` ADDED — decision 167/13: the open-invoice table formats money through
   * `formatMoney`, which renders in the reader's locale. */
  const { t, tPlural, language } = useLanguage();
  const canReconcile =
    !!user &&
    hasPermission(user, 'reconciliation-exception.investigate');

  const [rows, setRows] = useState<ReconciliationException[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /* DECISION 167/13 — the picked insurer, its open invoices, and the amount typed against each.
   * Keyed by invoice id so a row's figure cannot be attributed to its neighbour; the id is a KEY
   * here and is never rendered. */
  const [insurerId, setInsurerId] = useState<string | null>(null);
  const [openInvoices, setOpenInvoices] = useState<InvoiceListRow[] | null>(
    null,
  );
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [detectResult, setDetectResult] = useState<DetectResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  /* 🔴 WALK FINDING F4, PATTERN ن٣ — the exception whose resolution form is open.
     ⛔ ONE PANEL, holding an ID: `load()` replaces every row on each refresh. */
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [resumes, setResumes] = useState<Record<string, string>>({});
  const [panelOpen, setPanelOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(
        await listReconciliationExceptions().then((r) =>
          r.filter((e) => !e.isResolved),
        ),
      );
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'brRefusalAct', 'reconciliation-exception.investigate')
          : actionErrorText(err, t, 'brLoadError'),
      );
    }
  }, [t]);

  /**
   * 🔴 THE PICKED INSURER'S OPEN INVOICES — decision 167/13.
   *
   * Its OWN effect rather than folded into `load()`: that read is gated on
   * `reconciliation-exception.investigate` and this one on `client-accounting.read`, so a reader
   * holding the first and not the second must still get the exception table. Folded in, one 403
   * would close the whole screen — the failure `/settings/org-units` already solved by rendering
   * the half the reader holds, and the same split `/customers/[id]`'s KYC read uses.
   */
  useEffect(() => {
    /*
     * ⚠️ NO SYNCHRONOUS `setState` HERE — `react-hooks/set-state-in-effect` refused the first
     * version, which cleared the list in the effect body when no insurer was picked. It was right:
     * that is a cascading render for a value the render can simply compute.
     *
     * ⟶ `openInvoices` is only ever READ inside the `insurerId !== null` branch of the render, so
     *   «no insurer picked» needs no state change at all — the stale list is unreachable. What the
     *   effect does is set it when a read COMPLETES, which is the callback shape the rule asks for.
     */
    if (!user || insurerId === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const page = await listInvoices({ insurerId });
        if (!cancelled) setOpenInvoices(page.items);
      } catch {
        /* Deliberately silent, and the empty state says it: the exception table below is the
           reason this screen exists, and an error banner for the picker's list would report the
           screen as unloadable when it loaded. */
        if (!cancelled) setOpenInvoices([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, insurerId]);

  /**
   * The rows the officer actually filled, in the detect request's own shape.
   *
   * ⛔ A BLANK IS «NOT ON THIS STATEMENT», NEVER «ZERO». Sending zero for an untouched row would
   * raise a variance for that invoice's whole amount — and `/bank-reconciliation`'s own intro says
   * every non-zero difference opens an exception that is never written off. So a blank row is not
   * submitted at all, and the button is disabled while none is filled.
   */
  function filledLines() {
    return (openInvoices ?? []).flatMap((invoice) =>
      invoice.instalments
        .filter((n) => (amounts[n.id] ?? '').trim().length > 0)
        .map((n) => ({
          invoiceId: invoice.id,
          instalmentId: n.id,
          insurerStatementAmount: amounts[n.id].trim(),
        })),
    );
  }

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  /*
   * ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's submit for every submit
   * now, so a handler taking an event only to prevent it is a handler the next caller writes
   * without one — which three shipped screens already had.
   */
  async function runDetect() {
    setBusy(true);
    setActionError(null);
    try {
      setDetectResult(await detectReconciliation(filledLines()));
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'brDetectError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'brActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  /* ⟶ RESOLVED FROM THE CURRENT ROWS, not held: see `resolvingId`'s own note. */
  const resolvingException =
    (rows ?? []).find((r) => r.id === resolvingId) ?? null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS exception register.
        *
        * ## 🔴 THE SCREEN OPENED ON A FORM THAT WAS ITSELF A TABLE, ABOVE A BARE `<h2>`
        *
        * An insurer picker, then a four-column table of every open invoice with an amount box per
        * row, then a bare submit — and only BELOW all of that, under an `<h2>` the page drew
        * itself, the exceptions the last run had raised. So an officer opening the screen to work
        * the exceptions scrolled past the whole statement-entry sheet to reach them.
        *
        * ⟶ The exceptions ARE the list; the statement entry is a create form (it writes a
        * reconciliation run) and opens in the row panel behind «تشغيل التسوية». ⛔ No new Arabic:
        * `brRunButton` already names the act.
        *
        * ⚠️ AND THE `<h2>` GOES WITH IT. A panel heading repeating what the page is about is
        * decision 153 ruling 1's two copies in one viewport — the page title already says this
        * screen is bank reconciliation, and `brOpenExceptions` was a second heading over the only
        * table left.
        *
        * ⚠️ AND THE RUN'S RESULT LINE IS `ActionStatus`, where it was a bare `<p>` composed of
        * three sentences and a `<strong>`. It reports an ACT, so it belongs in the slot for one.
        */}
      <ListPage
        title={t('brHeading')}
        description={t('brIntro')}
        createAction={
          canReconcile ? (
            <Button onClick={() => setPanelOpen(true)} data-testid="br-new">
              {t('brRunButton')}
            </Button>
          ) : null
        }
        above={
          <ActionStatus
            outcome={
              detectResult
                ? `${tPlural('brDetectLines', detectResult.lineCount)}: ${t(
                    'brDetectReconciled',
                    { count: detectResult.reconciled },
                  )}, ${tPlural(
                    'brDetectExceptions',
                    detectResult.exceptionsRaised,
                  )}.`
                : undefined
            }
            error={actionError ?? undefined}
            testId="br-action"
          />
        }
        list={{
          testId: 'reconciliation-exceptions',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            /* 🔴 WALK 2 ROW 20 — the customer, beside the policy the row's `name` carries.
               ⛔ A shipped label: `poldCustomer` is what `/policies/[id]`, the claim record and
               the receipt panel all head this fact with. */
            t('poldCustomer'),
            t('brColStatement'),
            t('brColBroker'),
            t('brColVariance'),
            t('brColStatus'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  /*
                    🔴 THE WALK'S OWN FINDING — this printed `r.invoiceId`, a bare uuid, unlinked
                    and with nothing beside it. Nothing in the product resolves one for a reader.

                    ⟶ It names the POLICY. ⚠️ AND THE LOOKUP WAS THE SECOND DEFECT, FOUND ON WALK 2
                      (row 20): it searched `openInvoices`, the OPEN list this screen loads to
                      DETECT against — and an exception is raised on an invoice the statement
                      covers, which is normally one already collected and so not in that list. So
                      «—» was not the rare case the paragraph below describes; it was every row.

                    ⟶ `GET /reconciliation-exceptions` resolves both names now, from the
                      exception's own invoice. ⛔ The fallback stays and is now what its own
                      sentence always claimed to be: the genuinely absent case.
                  */
                  name: r.policyNumber ?? t('brNoPolicyOnThisDifference'),
                  ltr: Boolean(r.policyNumber),
                  cells: [
                    /* 🔴 WALK 2 ROW 20 — «ولا اسم عميل». */
                    <bdi key="customer" data-recon-customer={r.customerLegalName ?? ''}>
                      {r.customerLegalName ?? t('commonEmptyField')}
                    </bdi>,
                    /*
                     * 🔴 WALK FINDING F5 — MONEY IN THE SYSTEM'S ONE FORMAT.
                     *
                     * These three printed the api's raw decimal strings — `1250.000` beside
                     * every other figure in the product rendered as the reader's own locale
                     * money. ⚠️ On the one screen whose whole subject is a DIFFERENCE between
                     * two amounts, the two being compared were the two drawn least like money.
                     *
                     * ⚠️ `formatMoney`'s own default currency is JOD and no currency travels
                     * on a reconciliation exception — an office reconciles its own bank account,
                     * and `meta/lex/money-decimal-jod.md` is what makes that the right default
                     * rather than a guess.
                     */
                    formatMoney(r.insurerStatementAmount, language),
                    formatMoney(r.brokerRecordAmount, language),
                    <strong key="variance">
                      {formatMoney(r.varianceAmount, language)}
                    </strong>,
                    exceptionStatusLabel(r.status, t),
                  ],
                  action: canReconcile ? (
                    <ExceptionActions
                      exception={r}
                      note={notes[r.id] ?? ''}
                      onNote={(value) =>
                        setNotes((n) => ({ ...n, [r.id]: value }))
                      }
                      resume={resumes[r.id] ?? ''}
                      onResume={(value) =>
                        setResumes((x) => ({ ...x, [r.id]: value }))
                      }
                      busy={busy}
                      onOpen={(x) => setResolvingId(x.id)}
                      run={run}
                    />
                  ) : undefined,
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /reconciliation-exceptions` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('brRunButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <StatementEntryForm
                insurerId={insurerId}
                onInsurerId={(id) => {
                  setInsurerId(id);
                  /* The amounts belong to the PREVIOUS insurer's invoices. Keeping them would
                     submit one insurer's statement figures against another's rows. */
                  setAmounts({});
                }}
                openInvoices={openInvoices}
                amounts={amounts}
                onAmount={(instalmentId, value) =>
                  setAmounts((prev) => ({ ...prev, [instalmentId]: value }))
                }
                filledCount={filledLines().length}
                busy={busy}
                onSubmit={() => void runDetect()}
              />
            ),
          },
          labels: {
            /* ⚠️ THE COLUMN NAMES THE POLICY, because that is what the cell carries.
               `brColInvoice` is left in the dictionary unread — its Arabic is hers. */
            name: t('invColPolicy'),
            /* ⛔ NO `stage` AND NO `daysInStage`: an exception is open, under investigation or
               resolved, which the status column carries, and nothing records when it entered any
               of the three. */
            action: canReconcile ? t('brColAction') : undefined,
            empty: t('brNone'),
            stripLabel: t('brOpenExceptions'),
            terminalStripLabel: t('brOpenExceptions'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('brLoading'),
          },
        }}
      />

      {/*
        THE RESOLUTION FORM, OUT OF THE CELL — walk finding F4, pattern ن٣.

        ⚠️ The exception is resolved from the CURRENT rows each render, and the panel closes
        itself when the row leaves the list — resolved by somebody else, or the filter moved —
        rather than rendering a form against nothing.
      */}
      {resolvingException === null ? null : (
        <SidePanel
          open
          onClose={() => setResolvingId(null)}
          heading={t('brResolveButton')}
          /* 🔴 WALK 2 ROW 19 — the refusal is INSIDE the panel that raised it: a panel
             dims the page behind it, so a sentence rendered out there is unreadable. */
          error={actionError}
          closeLabel={t('commonClose')}
          testId={`resolve-panel-${resolvingException.id}`}
        >
          <ExceptionResolveForm
            exception={resolvingException}
            note={notes[resolvingException.id] ?? ''}
            onNote={(value) =>
              setNotes((n) => ({ ...n, [resolvingException.id]: value }))
            }
            resume={resumes[resolvingException.id] ?? ''}
            onResume={(value) =>
              setResumes((x) => ({ ...x, [resolvingException.id]: value }))
            }
            busy={busy}
            run={run}
          />
        </SidePanel>
      )}
    </main>
  );
}
