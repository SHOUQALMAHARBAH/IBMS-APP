"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createInvoice,
  downloadInvoiceDocument,
  listInvoicesForPolicy,
  type Invoice,
} from "../../lib/finance/invoice-api";
import {
  listPoliciesForOpportunity,
  type Policy,
} from "../../lib/policy/policy-api";
import { ApiError, isPermissionRefused } from "../../lib/auth/api-client";
import { errorStyle } from "../auth/auth-form.styles";
import {
  quoteChainCardStyle,
  quoteFieldStyle,
} from "../quotation/quotation.styles";
import { useLanguage } from "../../lib/i18n/language-context";
import { EmptyState } from "../ui";
import { InvoiceCollectionControls } from '../finance/InvoiceCollectionControls';
import { formatDate, formatMoney } from "../../lib/i18n/format";
import {
  invoiceDocumentFileName,
  invoiceNumberText,
} from '../../lib/finance/invoice-number';
import { INVOICE_STATUS_LABEL_KEY } from '../../lib/finance/invoice-status';
import { actionErrorText } from "../../lib/i18n/action-error";
import { refusalSentence } from "../../lib/i18n/field-error";
import {
  ActForm,
  Button,
  DateField,
  Field,
  TextArea,
  TextInput,
} from '../../components/ui';
import { Select } from '../ui/Select';
import {
  equalSchedule,
  fromFils,
  MAX_INSTALMENTS,
  toFils,
  type ScheduleRow,
} from '../../lib/finance/instalments';
import {
  InstalmentSchedule,
  scheduleLabels,
  scheduleProblem,
} from '../finance/InstalmentSchedule';
import { InvoiceMoneyCards } from '../finance/InvoiceMoneyCards';
import {
  correctedBannerStyle,
  financeFormStyle,
} from '../finance/invoice.styles';

interface Props {
  opportunityId: string;
  /** Finance — raise the premium invoice. */
  canInvoice: boolean;
  /** Finance — drive the collection cycle (receipt / reconcile / remittance). */
  canCollect: boolean;
  /**
   * 🔴 `remittance.record` — ADDED with decision 167/13, and it closes a dead control.
   *
   * `canCollect` is `receipt.record`, and the remit route requires a DIFFERENT code. This screen
   * gated all three controls on the one boolean, so a holder of `receipt.record` alone was shown a
   * remit button that could only 403 — the dead control `frontend-ux-directive.md` rules out.
   */
  canRemit: boolean;
}

/** The section only makes sense once a policy exists with an issued premium —
 * #31 bills `Policy.issuedPremium`. */
export function FinanceSection({
  opportunityId,
  canInvoice,
  canCollect,
  canRemit,
}: Props) {
  const { language, t } = useLanguage();
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [taxAmount, setTaxAmount] = useState("0.000");
  const [feesAmount, setFeesAmount] = useState("0.000");
  const [dueDate, setDueDate] = useState("");
  /* Module 7 items 5 and 6 — paid at once, or in parts whose amounts and days the office sets. */
  const [parts, setParts] = useState(1);
  const [edited, setEdited] = useState<Record<number, Partial<ScheduleRow>>>({});
  const [askSplitReason, setAskSplitReason] = useState(false);
  const [splitReason, setSplitReason] = useState("");
  /*
   * ROW 21 — REQUIRED. Owner decision, 2026-11-07.
   *
   * This comment used to read: *"Blank means 'the whole outstanding balance', which is the common
   * case and keeps the one-click full-payment flow intact."* That behaviour is GONE, and a comment
   * describing behaviour that no longer exists is the exact defect class this module exists for, so
   * it is replaced rather than left.
   *
   * The old behaviour was deliberate and commented and **never stated on screen** — the placeholder
   * was the only hint. Her reasoning for closing it: recording a payment that was not received is a
   * money error, and the convenience being given up is one field being typed.
   *
   * NO NEW STRING IN EITHER LANGUAGE. The refusal is this component's own existing pattern — the
   * record button is already `disabled` while `paymentReference` is blank, and the amount simply
   * joins that condition. `required` + `aria-required` are added for the accessible semantics, and
   * are NOT the enforcement: measured 2026-11-07, there is no `<form>` anywhere in this component
   * and every button is `type="button"`, so native validation never fires. That is also true of
   * `paymentReference`'s own `required`, which has always been decorative here — the server is what
   * enforces it. Reported rather than fixed, because making these a real form is a change to five
   * controls and not to one.
   */

  const load = useCallback(async () => {
    setError(null);
    try {
      const policies = await listPoliciesForOpportunity(opportunityId);
      const p = policies[0] ?? null;
      setPolicy(p);
      setInvoices(p ? await listInvoicesForPolicy(p.id) : []);
    } catch (err) {
      if (isPermissionRefused(err)) {
        // A non-finance viewer simply doesn't see billing — not an error.
        setPolicy(null);
        setInvoices([]);
        return;
      }
      setError(actionErrorText(err, t, "financeLoadError"));
    }
  }, [opportunityId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  /*
   * 🔴 IT RETURNED `null` HERE UNTIL OWNER DECISION 197 RULING 1 (message 71 item 4).
   *
   * Her note on this screen is «بتفتحلك شاشة فيها كثير اقسام و بتضلك تنزل لتحت», and the
   * measurement that blocked the panes was THIS line: four of the eight sections decided whether
   * to render from a policy they read THEMSELVES, so the page could not know which panes would
   * have content and an early-stage opportunity would have shown four tabs opening onto nothing.
   *
   * ⟶ So the section SAYS it is empty instead of vanishing, which makes the tab honest -- and a
   * reader can now tell «this does not apply yet» from «this failed to load», which a disappeared
   * block never could.
   */
  if (!policy || policy.issuedPremium === null) {
    return <EmptyState title={t('financeNoIssuedPremiumYet')} />;
  }

  /* A cancelled invoice stays on record; the policy's current one is the one still alive. */
  const invoice = invoices.find((i) => i.status !== "CANCELLED") ?? null;

  const billed = [policy.issuedPremium, taxAmount, feesAmount.trim() || "0"].map(
    toFils,
  );
  const totalFils = billed.every((fils) => fils !== null)
    ? billed.reduce((sum: number, fils) => sum + (fils ?? 0), 0)
    : null;
  const schedule = equalSchedule(totalFils, parts, dueDate).map((row, i) => ({
    ...row,
    ...edited[i],
  }));

  // Part F item #7 — the customer's own languagePreference decides the
  // document's language server-side; no picker here for a first pass. The
  // button is only rendered once an invoice exists (see below).
  async function downloadDocument(id: string) {
    setError(null);
    try {
      const blob = await downloadInvoiceDocument(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = invoiceDocumentFileName(invoice?.invoiceNumber);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        actionErrorText(err, t, 'polFinInvoiceError'),
      );
    }
  }

  async function runStep(step: () => Promise<unknown>, failMsg: string) {
    setBusy(true);
    setError(null);
    try {
      await step();
      await load();
    } catch (err) {
      /*
       * OWNER DECISION 172. `failMsg` is a RESOLVED STRING rather than a key — the three collection
       * controls each pass their own already-translated sentence — so this cannot go through
       * `actionErrorText`, which takes a `TranslationKey`. ⟶ `refusalSentence` directly, with the
       * caller's sentence as the last resort, which is the identical ordering.
       */
      if (
        err instanceof ApiError &&
        err.code === "COMPULSORY_MOTOR_SPLIT_NEEDS_A_REASON"
      ) {
        setAskSplitReason(true);
        return;
      }
      setError(refusalSentence(err, t) ?? failMsg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{ marginTop: "2rem" }}>
      {/* ⛔ NO `<h2>`: this block is a PANE of `/opportunities/[id]` and the TAB carries this
          heading, so drawing it again is decision 153 ruling 1's two copies in one
          viewport (owner decision 197 ruling 1, message 71 item 4). */}

      {error ? <p style={errorStyle}>{error}</p> : null}

      {invoice ? (
        <div style={quoteChainCardStyle}>
          <div style={quoteFieldStyle}>
            <span>{t("m7InvColNumber")}</span>
            <strong data-testid="invoice-number">
              {invoiceNumberText(invoice.invoiceNumber, t)}
            </strong>
          </div>
          <div style={quoteFieldStyle}>
            <span>{t("financePremiumLabel")}</span>
            <strong>
              {formatMoney(invoice.premiumAmount, language, invoice.currency)}
            </strong>
          </div>
          <div style={quoteFieldStyle}>
            <span>{t("financeTaxLabel")}</span>
            <strong>
              {formatMoney(invoice.taxAmount, language, invoice.currency)}
            </strong>
          </div>
          <div style={quoteFieldStyle}>
            <span>{t("financeFeesLabel")}</span>
            <strong>
              {formatMoney(invoice.feesAmount, language, invoice.currency)}
            </strong>
          </div>
          <div style={quoteFieldStyle}>
            <span>{t("m7InvCommission")}</span>
            <strong>
              {formatMoney(
                invoice.commissionAmount,
                language,
                invoice.currency,
              )}
            </strong>
          </div>
          <div style={quoteFieldStyle}>
            <span>{t("financeTotalLabel")}</span>
            <strong>
              {formatMoney(invoice.totalAmount, language, invoice.currency)}
            </strong>
          </div>
          <div style={quoteFieldStyle}>
            <span>{t("financeDueDateLabel")}</span>
            <strong>{formatDate(invoice.dueDate, language)}</strong>
          </div>
          <div style={quoteFieldStyle}>
            <span>{t("financeStatusLabel")}</span>
            {/* The status label and the "Collected" AMOUNT field both read
                "Collected" in English, so the status carries a testid: a bare
                getByText would match two elements. The raw enum token used to
                be unique by accident, which is what made the old assertions
                look unambiguous. */}
            <strong data-testid="invoice-status">
              {t(INVOICE_STATUS_LABEL_KEY[invoice.status])}
            </strong>
          </div>
          {(invoice.receipts?.length ?? 0) > 0 ? (
            <>
              <div style={quoteFieldStyle}>
                <span>{t("financeCollectedLabel")}</span>
                <strong>
                  {formatMoney(
                    invoice.collectedAmount,
                    language,
                    invoice.currency,
                  )}
                </strong>
              </div>
              {!invoice.fullyCollected ? (
                <div style={quoteFieldStyle}>
                  <span>{t("financeOutstandingLabel")}</span>
                  <strong>
                    {formatMoney(
                      invoice.outstandingAmount,
                      language,
                      invoice.currency,
                    )}
                  </strong>
                </div>
              ) : null}
            </>
          ) : null}
          {invoice.remittance ? (
            <div style={quoteFieldStyle}>
              <span>{t("financeRemittedLabel")}</span>
              <strong>
                {invoice.remittance.remittedAt
                  ? t("m7InvRemittedOn", {
                      المبلغ: formatMoney(
                        invoice.remittance.amount,
                        language,
                        invoice.currency,
                      ),
                      التاريخ: formatDate(
                        invoice.remittance.remittedAt,
                        language,
                      ),
                    })
                  : formatMoney(
                      invoice.remittance.amount,
                      language,
                      invoice.currency,
                    )}
              </strong>
            </div>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void downloadDocument(invoice.id)}
          >
            {t('policyDownloadInvoiceButton')}
          </Button>
        </div>
      ) : (
        <p style={{ color: "var(--ink-muted)" }}>
          {t("m7InvNoneYet", {
            amount: formatMoney(
              policy.issuedPremium,
              language,
              policy.currency,
            ),
          })}
        </p>
      )}

      {!invoice && canInvoice ? (
        /* 🔴 WALK 2 ROW 14 — a raw silent submit on the act that issues an invoice. */
        <ActForm
          labels={{
            dueDate: t("financeDueDateLabel"),
            splitReason: t("m7InsSplitReason"),
            ...scheduleLabels(parts, t),
          }}
          onValidSubmit={() =>
            void runStep(
              () =>
                createInvoice({
                  policyId: policy.id,
                  // Sent as typed: a cleared tax box is refused by the server, never read as zero here.
                  taxAmount: taxAmount.trim(),
                  feesAmount: feesAmount.trim() || "0",
                  ...(parts === 1
                    ? { dueDate }
                    : {
                        instalments: schedule.map((row) => ({
                          amount: row.amount.trim(),
                          dueDate: row.dueDate,
                        })),
                        ...(askSplitReason
                          ? { splitReason: splitReason.trim() }
                          : {}),
                      }),
                }),
              t("financeCreateError"),
            )
          }
          submitLabel={t("financeIssueInvoiceButton")}
          busy={busy}
          blockedReason={
            parts === 1
              ? null
              : scheduleProblem(schedule, totalFils, (fils) =>
                  formatMoney(fromFils(fils), language, policy.currency), t)
          }
          style={financeFormStyle}
          submitTestId="finance-issue-invoice"
        >
          <Field label={t("financeTaxAmountLabel")}>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                inputMode="decimal"
              />
            )}
          </Field>
          <Field label={t("financeFeesAmountLabel")}>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                value={feesAmount}
                onChange={(e) => setFeesAmount(e.target.value)}
                inputMode="decimal"
              />
            )}
          </Field>
          <Field label={t("m7InsCount")}>
            {(fieldProps) => (
              <Select
                {...fieldProps}
                value={String(parts)}
                onChange={(e) => {
                  setParts(Number(e.target.value));
                  setEdited({});
                }}
                data-instalment-count
              >
                {Array.from({ length: MAX_INSTALMENTS }, (_, i) => i + 1).map(
                  (n) => (
                    <option key={n} value={String(n)}>
                      {n === 1
                        ? t("m7InsCountOne")
                        : t(n > 10 ? "m7InsCountManyFromEleven" : "m7InsCountMany", {
                            العدد: String(n),
                          })}
                    </option>
                  ),
                )}
              </Select>
            )}
          </Field>
          {parts === 1 ? (
            <DateField
              label={t("financeDueDateLabel")}
              name="dueDate"
              required
              value={dueDate}
              onChange={setDueDate}
            />
          ) : (
            <InstalmentSchedule
              rows={schedule}
              totalFils={totalFils}
              currency={policy.currency}
              onFirstDue={setDueDate}
              onEdit={(index, change) =>
                setEdited((was) => ({
                  ...was,
                  [index]: { ...was[index], ...change },
                }))
              }
            />
          )}
          {askSplitReason && parts > 1 ? (
            <>
              <p role="alert" style={correctedBannerStyle} data-split-warning>
                {t("m7InsSplitWarning")}
              </p>
              <Field label={t("m7InsSplitReason")} name="splitReason" required>
                {(fieldProps) => (
                  <TextArea
                    {...fieldProps}
                    name="splitReason"
                    required
                    minLength={10}
                    value={splitReason}
                    onChange={(e) => setSplitReason(e.target.value)}
                  />
                )}
              </Field>
            </>
          ) : null}
        </ActForm>
      ) : null}

      {/*
        🔴 THE THREE COLLECTION CONTROLS MOVED TO `InvoiceCollectionControls` — DECISION 167/13.
        «ريوز النماذج»: the owner's condition is that the finance invoice screen reuses the forms
        and strings this component already shipped, as a SHARED component, so the two screens cannot
        drift. This is the other call site.

        ⛔ NOT ONE WORD CHANGED HERE. The three label keys are passed in, so this screen keeps
        «تسجيل تحصيل», «تسوية الأموال المستلمة» and «تحويل {amount} إلى المؤمِّن» — including the
        AMOUNT on the remit button, which decision 167/13's plain «تسجيل توريد» does not carry and
        which she did not ask to remove from a control that moves money.

        🔴 AND THE REMIT CONTROL IS GATED ON ITS OWN CODE NOW. It read `canCollect`, which this
        screen's parent computes from `receipt.record` — while the route requires
        `remittance.record`. A holder of one and not the other saw a button that could only 403.
        Measured 2026-11-28: the demo seed's FINANCE role holds both, so it never bit there; a real
        new office holds neither until it grants them (decision 131), so a custom role reaches it.
        `canRemit` is threaded from the page beside `canCollect`.
      */}
      {invoice &&
      (invoice.instalments.length > 1 || invoice.movements.length > 0) ? (
        <InvoiceMoneyCards invoice={invoice} />
      ) : null}
      {invoice ? (
        <InvoiceCollectionControls
          invoice={invoice}
          canRecordReceipt={canCollect}
          canRecordRemittance={canRemit}
          onDone={load}
          busy={busy}
          run={runStep}
          /* ⛔ `'inline'` AND IT IS NOT AN OVERSIGHT — walk finding F4 is about a TABLE CELL. This
             is a policy's own finance pane, where the form has the width of the section and
             nothing is squeezed into a row; putting it behind a button here would add a click
             to reach a form that is already where the reader is looking. */
          receiptForm="inline"
          receiptLabelKey="financeRecordCollectionButton"
          reconcileLabelKey="financeReconcileButton"
          remitLabelKey="financeRemitButton"
        />
      ) : null}
    </section>
  );
}
