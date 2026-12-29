'use client';

import type { CSSProperties } from 'react';
import { reconcileInvoice, type Invoice } from '../../lib/finance/invoice-api';
import { Button } from '../ui/Button';
import { waitingFor } from '../../lib/finance/instalments';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { formatMoney } from '../../lib/i18n/format';
import { ReceiptForm } from './ReceiptForm';
import { RemittanceForm } from './RemittanceForm';

/**
 * 🔴 THE COLLECTION CYCLE'S THREE CONTROLS, IN ONE PLACE — DECISION 167/13.
 *
 * ## Why this file exists
 *
 * Ahmad works in finance. A customer paid JOD 1,100 and he has to record the receipt, then later
 * the remittance to the insurer. Until now the only place to do either was `FinanceSection` inside
 * `/opportunities/[id]` — a screen finance is refused on, because it needs `opportunity.read`
 * which no finance role holds. So he could not do his main job.
 *
 * Decision 167/13 puts those acts on a finance screen of their own. ⛔ And NOT by giving finance an
 * opportunity permission: the standing rule is that no role is granted a code to make a screen
 * work, and the opportunity page stays closed to them.
 *
 * ⟶ So the controls move HERE and both screens render this one component, which is the owner's own
 *   condition — «reuse the forms and strings `FinanceSection.tsx` already ships, as a shared
 *   component, so the two screens cannot drift».
 *
 * ## ⛔ NOT ONE WORD AND NOT ONE RULE CHANGED IN THE MOVE
 *
 * Every string is the key `FinanceSection` already used, every `disabled` condition is the one it
 * already had, and the reference is still mandatory for the reason its own comment gives: it is the
 * idempotency key, and without it a double-click books the client's payment twice.
 *
 * ## 🔴 ONE THING IS FIXED IN THE MOVE, AND IT WAS A DEAD CONTROL
 *
 * `FinanceSection` gated all three on a single `canCollect` boolean, which its parent computes from
 * `receipt.record`. But `POST /invoices/:id/remittance` requires **`remittance.record`** — a
 * different code. So a holder of `receipt.record` alone saw a remit button that could only 403.
 *
 * Measured 2026-11-28: in the demo seed `FINANCE_COLLECTIONS_OFFICER` holds BOTH, so it never bit
 * there — and a real new office holds NEITHER until it grants them (decision 131), so a custom role
 * with one and not the other is reachable the day an office defines one.
 *
 * ⟶ The two codes are therefore SEPARATE props, which is decision 167/13's own words («show each
 *   action only to holders of its own code») and the UX directive's rule that a control a role
 *   cannot use does not exist on their screen.
 *
 * ## The fork is the server's, not a preference
 *
 * `stepOf` says what each instalment waits for — a receipt, then reconciling, then going to the insurer —
 * and each is what `CollectionService` accepts there.
 */
export function InvoiceCollectionControls({
  invoice,
  canRecordReceipt,
  canRecordRemittance,
  onDone,
  busy,
  receiptForm,
  only,
  run,
  receiptLabelKey,
  reconcileLabelKey,
  remitLabelKey,
}: {
  invoice: Invoice;
  /** `receipt.record` — the receipt AND the reconcile step, which share that code on the route. */
  canRecordReceipt: boolean;
  /** `remittance.record`. ⛔ A separate prop, never `canRecordReceipt`: see the header. */
  canRecordRemittance: boolean;
  /** Called after any of the three succeeds, so the caller can re-read. */
  onDone: () => void | Promise<void>;
  /** The caller owns the busy flag and the error surface, because the two screens place them
   *  differently — one inside a policy section, one in a table row. */
  busy: boolean;
  /**
   * WHERE THE RECEIPT FORM IS DRAWN — walk finding F4, pattern ن٣.
   *
   * ## 🔴 «نموذج القبض كله (طريقة · مبلغ · مرجع · زرّ) داخل خلية الجدول في كل صفّ: الصفّ بطول ٤٠٠ نقطة»
   *
   * Four controls in one cell, on every row of `/invoices`. ⟶ In a table the cell shows ONE named
   * button («تسجيل قبض», `invRecordReceiptButton` — ⛔ a SHIPPED word, not one written here) and
   * the caller opens the form in a `SidePanel`.
   *
   * ⚠️ AND IT IS REQUIRED RATHER THAN OPTIONAL, which is the whole reason it is shaped this way.
   * The other caller is `FinanceSection`, where the form sits in a policy's own pane and is NOT
   * in a cell — so «draw it here» is a legitimate answer. An OPTIONAL prop defaulting to inline
   * would let the next table caller get the 400px row back by forgetting a line; a required
   * union makes each screen say which it is, and `tsc` names any that does not.
   *
   * ⛔ THE RECONCILE BRANCH IS NOT AFFECTED: it is a single button, and putting a button behind a
   * button is a click for nothing.
   *
   * MODULE 8 (owner decision 241/3) — the remittance is a FORM now too: the real day of the transfer
   * and the bank's reference. So a cell shows its one named button and the caller opens the same
   * panel, told which of the two acts it was opened for.
   */
  receiptForm: 'inline' | { openPanel: (act: 'receipt' | 'remittance') => void };
  /** A panel opened for one act draws that act alone. Absent draws whatever the invoice waits for. */
  only?: 'receipt' | 'remittance';
  /*
   * 🔴 `okMsg` IS OPTIONAL — WALK FINDING F3. The caller owns the runner and therefore owns where
   * the confirmation appears; these controls own only the WORDS, because they own the acts. ⛔ A
   * second toast rendered here would float a sentence out of a table row.
   */
  run: (
    step: () => Promise<unknown>,
    failMsg: string,
    okMsg?: string,
  ) => Promise<void>;
  /**
   * 🔴 THE THREE BUTTON LABELS ARE THE CALLER'S, AND THAT IS NOT A CONVENIENCE.
   *
   * Decision 167/13 gives the INVOICE SCREEN «تسجيل قبض» and «تسجيل توريد». It says nothing about
   * `FinanceSection`'s buttons, and those are not the same strings: the shipped remit button reads
   * «تحويل {amount} إلى المؤمِّن» — it carries the AMOUNT, which is real information on a control
   * that moves money.
   *
   * ⛔ SO HER WORD IS NOT APPLIED TO THE OTHER SCREEN, which would silently drop that amount from
   * a shipped button she did not ask to change. And ⛔ the two screens do not each invent a label
   * either: the keys are passed in and named at both call sites, so what is SHARED is the forms,
   * the validation and the permission split — which is what «so the two screens cannot drift» is
   * actually about.
   *
   * ⚠️ A label carrying `{amount}` gets it; one that does not ignores it, which is `translate`'s
   * own behaviour (it substitutes only the placeholders a resolved string contains). So one call
   * passes the amount and the other does not have to care.
   */
  receiptLabelKey: TranslationKey;
  reconcileLabelKey: TranslationKey;
  remitLabelKey: TranslationKey;
}) {
  const { t, language } = useLanguage();
  const inParts = invoice.instalments.length > 1;
  const owed = waitingFor(invoice, 'receipt');
  // A table cell offers the first instalment that waits; the invoice's own page offers them all.
  const upTo = receiptForm === 'inline' ? undefined : 1;
  const toReconcile = waitingFor(invoice, 'reconcile').slice(0, upTo);
  const toRemit = waitingFor(invoice, 'remittance');
  const shows = (act: 'receipt' | 'remittance') =>
    only === undefined || only === act;
  const named = (label: string, sequence: number) =>
    inParts
      ? t('m7InsActOn', { الفعل: label, الرقم: String(sequence) })
      : label;

  return (
    /*
     * 🔴 §3 FINDING 14 — «عمود الحالة الازرار الي فيه ملزقة في بعض».
     *
     * Measured, the buttons really were stuck together: the three controls were SIBLINGS with no
     * container, each spacing itself — a `marginTop: '0.75rem'` on two of them and none between
     * the status WORD and the first — so whichever pair a given invoice's status happened to show
     * sat at whatever distance its own margin gave it, and the status word had none at all.
     *
     * ⟶ ONE wrapper that owns the spacing, which is the same repair `FilterBar` is for a filter
     * row: the container spaces its children, and no child declares its own gap. ⛔ Not a bigger
     * margin on each button — that is three places to disagree, and at most two of the three are
     * ever on screen at once so no single one of them can be tuned against the others.
     */
    <div style={controlStackStyle} data-invoice-controls={invoice.id}>
      {canRecordReceipt && owed.length > 0 && receiptForm !== 'inline' ? (
        /* ⟶ THE CELL'S WHOLE CONTRIBUTION — walk finding F4. */
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => receiptForm.openPanel('receipt')}
          data-open-receipt={invoice.id}
        >
          {t('invRecordReceiptButton')}
        </Button>
      ) : null}
      {canRecordReceipt &&
      owed.length > 0 &&
      receiptForm === 'inline' &&
      shows('receipt') ? (
        <ReceiptForm
          invoice={invoice}
          owed={owed}
          busy={busy}
          run={run}
          onDone={onDone}
          submitLabel={t(receiptLabelKey)}
        />
      ) : null}

      {canRecordReceipt && only === undefined
        ? toReconcile.map((instalment) => (
            <Button
              key={instalment.id}
              variant={receiptForm === 'inline' ? 'primary' : 'secondary'}
              size="sm"
              disabled={busy}
              data-reconcile={invoice.id}
              data-instalment={String(instalment.sequence)}
              onClick={() =>
                void run(async () => {
                  const result = await reconcileInvoice(
                    invoice.id,
                    instalment.id,
                  );
                  await onDone();
                  return result;
                }, t('financeCreateError'))
              }
            >
              {named(t(reconcileLabelKey), instalment.sequence)}
            </Button>
          ))
        : null}

      {/* ⛔ `canRecordRemittance`, NOT `canRecordReceipt` — the route requires `remittance.record`
          and `FinanceSection` gated this on the receipt code, so it was a button that could only
          403 for a holder of one and not the other. See the header. */}
      {canRecordRemittance &&
      toRemit.length > 0 &&
      receiptForm !== 'inline' ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => receiptForm.openPanel('remittance')}
          data-open-remittance={invoice.id}
          data-instalment={String(toRemit[0].sequence)}
        >
          {named(
            t(remitLabelKey, {
              amount: formatMoney(
                toRemit[0].insurerShare.left,
                language,
                invoice.currency,
              ),
            }),
            toRemit[0].sequence,
          )}
        </Button>
      ) : null}
      {canRecordRemittance &&
      toRemit.length > 0 &&
      receiptForm === 'inline' &&
      shows('remittance') ? (
        <RemittanceForm
          invoice={invoice}
          waiting={toRemit}
          busy={busy}
          run={run}
          onDone={onDone}
          submitLabelKey={remitLabelKey}
        />
      ) : null}
    </div>
  );
}

/**
 * §3 finding 14 — the one place the three controls' spacing is declared.
 *
 * `gap` and not margins: a gap applies BETWEEN children only, so the stack spaces itself
 * correctly whichever one or two of the three a given invoice's status shows — which is exactly
 * what per-child margins could not do.
 */
const controlStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  marginTop: 'var(--space-2)',
  justifyItems: 'start',
};
