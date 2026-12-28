'use client';

import { type CSSProperties, useState } from 'react';
import { ActForm } from '../ui/ActForm';
import {
  recordReceipt,
  recordRemittance,
  reconcileInvoice,
  RECEIPT_METHOD_OPTIONS,
  type Invoice,
} from '../../lib/finance/invoice-api';
import { Button } from '../ui/Button';
import { RECEIPT_METHOD_LABEL_KEY } from '../../lib/finance/invoice-status';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { formatMoney } from '../../lib/i18n/format';
import { buttonStyle } from '../auth/auth-form.styles';
import { Select } from '../ui/Select';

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
 * ## The status fork is the server's, not a preference
 *
 * `INVOICED` → a receipt · `COLLECTED` → reconcile · `RECONCILED` → remit. Each matches what
 * `CollectionService` accepts at that status and 422s outside it, so no control here can be pressed
 * into a refusal.
 */
export function InvoiceCollectionControls({
  invoice,
  canRecordReceipt,
  canRecordRemittance,
  onDone,
  busy,
  receiptForm,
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
   * ⛔ ONLY THE RECEIPT FORM IS AFFECTED. The reconcile and remittance branches are already a
   * single button each, and putting a button behind a button is a click for nothing.
   */
  receiptForm: 'inline' | { openPanel: () => void };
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
  const [receiptMethod, setReceiptMethod] = useState<string>(
    RECEIPT_METHOD_OPTIONS[0],
  );
  const [instalmentAmount, setInstalmentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');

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
      {canRecordReceipt &&
      invoice.status === 'INVOICED' &&
      receiptForm !== 'inline' ? (
        /* ⟶ THE CELL'S WHOLE CONTRIBUTION — walk finding F4. */
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={receiptForm.openPanel}
          data-open-receipt={invoice.id}
        >
          {t('invRecordReceiptButton')}
        </Button>
      ) : null}
      {canRecordReceipt &&
      invoice.status === 'INVOICED' &&
      receiptForm === 'inline' ? (
        /*
         * 🔴 WALK 2 ROW 14 — AND BOTH BOXES ALREADY CARRIED `required`.
         *
         * `instalmentAmount` and `paymentReference` are both `required` with `aria-required`, and
         * there was no FORM around them — so nothing read either one and the raw `<button>` carried
         * the emptiness instead, painting no inert shape. Its own comment said «a blank amount
         * cannot reach the server, because the button is disabled until one is typed», which is
         * true of the REQUEST and silent about the reader.
         *
         * ⟶ `ActForm`: the button works and the empty box earns «{الخانة} مطلوبة.» with focus on
         *   it. The request is still never sent blank — by the constraint rather than by the
         *   button.
         */
        <ActForm
          labels={{
            amount: t('financeInstalmentAmountLabel'),
            reference: t('financePaymentReferenceLabel'),
          }}
          onValidSubmit={() =>
            void run(async () => {
              const result = await recordReceipt(invoice.id, {
                amount: instalmentAmount.trim(),
                method: receiptMethod,
                // Mandatory: it is the idempotency key. Without it a double-click books the
                // client's payment twice.
                reference: paymentReference.trim(),
              });
              setInstalmentAmount('');
              setPaymentReference('');
              await onDone();
              return result;
              /*
               * ⚠️ THE SENTENCE DOES NOT SAY «paid in full». A partial receipt is a legitimate
               * and common act here — the walk's own F3 names one — and the invoice's status
               * after it is the row's business, not this toast's.
               */
            }, t('financeCreateError'), t('finReceiptRecordedToast'))
          }
          submitLabel={t(receiptLabelKey)}
          busy={busy}
          style={{
            display: 'grid',
            gap: 'var(--space-2)',
            maxWidth: '22rem',
          }}
          data-collection-form={invoice.id}
          submitTestId={`record-receipt-${invoice.id}`}
          /* ⛔ THE SHIPPED HOOK, KEPT. Four specs name `data-record-receipt` — three fixture and
             one live — and it belonged to the raw button this conversion removed. */
          submitAttributes={{ 'data-record-receipt': invoice.id }}
        >
          <label>
            {t('financeReceivedViaLabel')}
            <Select
              value={receiptMethod}
              onChange={(e) => setReceiptMethod(e.target.value)}
              style={{ width: '100%' }}
            >
              {RECEIPT_METHOD_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {t(RECEIPT_METHOD_LABEL_KEY[m])}
                </option>
              ))}
            </Select>
          </label>
          <label>
            {t('financeInstalmentAmountLabel')}
            <input
              name="amount"
              value={instalmentAmount}
              onChange={(e) => setInstalmentAmount(e.target.value)}
              inputMode="decimal"
              required
              aria-required="true"
              style={{ width: '100%' }}
            />
            {/*
              🔴 THE BALANCE MOVED OUT OF THE BOX — WALK PATTERN ن٥ AND FINDING F3.
              
              It was `placeholder={invoice.outstandingAmount}`, with the reasoning that it is
              «INFORMATION rather than a default: with the field required, a blank cannot be
              submitted». The second half was true and the first was not: grey text INSIDE the box
              reads as the value, and this one is the REAL figure — which makes it the most
              convincing of the twelve, not the least. The coordinator read exactly that: «رقم
              رمادي يساوي المستحقّ يبدو معبّأً وهو مثال».
              
              ⟶ Beside the field, not inside it. It still tells the officer what is owed, and it
                can no longer be mistaken for what they typed.
            */}
            <span data-outstanding={invoice.id}>
              {t('financeOutstandingLabel')} {invoice.outstandingAmount}
            </span>
          </label>
          <label>
            {t('financePaymentReferenceLabel')}
            <input
              name="reference"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              required
              aria-required="true"
              style={{ width: '100%' }}
            />
          </label>
        </ActForm>
      ) : null}

      {canRecordReceipt && invoice.status === 'COLLECTED' ? (
        <button
          type="button"
          data-reconcile={invoice.id}
          onClick={() =>
            void run(async () => {
              const result = await reconcileInvoice(invoice.id);
              await onDone();
              return result;
            }, t('financeCreateError'))
          }
          disabled={busy}
          style={buttonStyle}
        >
          {t(reconcileLabelKey)}
        </button>
      ) : null}

      {/* ⛔ `canRecordRemittance`, NOT `canRecordReceipt` — the route requires `remittance.record`
          and `FinanceSection` gated this on the receipt code, so it was a button that could only
          403 for a holder of one and not the other. See the header. */}
      {canRecordRemittance && invoice.status === 'RECONCILED' ? (
        <button
          type="button"
          data-record-remittance={invoice.id}
          onClick={() =>
            void run(async () => {
              const result = await recordRemittance(invoice.id);
              await onDone();
              return result;
            }, t('financeCreateError'))
          }
          disabled={busy}
          style={buttonStyle}
        >
          {t(remitLabelKey, {
            amount: formatMoney(
              invoice.premiumToInsurer,
              language,
              invoice.currency,
            ),
          })}
        </button>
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
