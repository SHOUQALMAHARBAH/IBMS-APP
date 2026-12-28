'use client';

/**
 * `/bank-reconciliation`'s STATEMENT ENTRY AND ITS EXCEPTION ACTS — lifted out of the page when it
 * moved onto `ListPage` in message 70 §5.
 *
 * ## ⚠️ THE STATEMENT ENTRY IS A FORM THAT HAPPENS TO BE A TABLE
 *
 * An officer holds the insurer's paper statement and types one figure per open invoice. That is a
 * create form — it writes a reconciliation run — so decision 195 ruling 2 puts it in the list's
 * side panel behind a named control, and the EXCEPTIONS the last run raised are the list.
 *
 * ⛔ AND IT STAYS A TABLE INSIDE THE PANEL rather than becoming a stack of labelled fields: the
 * officer is reading across a printed statement line by line, and four narrow columns is what
 * matches the paper in their hand. A `Field` per invoice would repeat the same four labels once per
 * row, which is decision 153 ruling 1 multiplied by however many invoices are open.
 */

import { LtrOr } from '../ui/Ltr';
import { Button } from '../ui/Button';
import { Select, TextInput } from '../ui/Field';
import { Form } from '../ui/Form';
import { EntitySearch } from '../ui/EntitySearch';
import { EmptyState } from '../ui/EmptyState';
import { SkeletonList } from '../ui/Skeleton';
import { Table, Td, Th, Tr } from '../ui/Table';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatMoney } from '../../lib/i18n/format';
import {
  investigateReconciliationException,
  resolveReconciliationException,
  type ReconciliationException,
} from '../../lib/finance/reconciliation-api';
/*
 * ⚠️ `InvoiceListRow` AND NOT `Invoice`, which `tsc` is what caught: the policy number and the
 * customer's legal name are on the LIST row and not on the base record — the api resolves both for
 * a listing, which is the whole reason this screen can name an invoice without an id.
 */
import type { InvoiceListRow } from '../../lib/finance/invoice-api';
import { quietLineStyle } from './invoice.styles';
import { reconActionStackStyle } from './reconciliation.styles';

export function StatementEntryForm({
  insurerId,
  onInsurerId,
  openInvoices,
  amounts,
  onAmount,
  filledCount,
  busy,
  onSubmit,
}: {
  insurerId: string | null;
  onInsurerId: (id: string | null) => void;
  openInvoices: readonly InvoiceListRow[] | null;
  amounts: Record<string, string>;
  onAmount: (instalmentId: string, value: string) => void;
  filledCount: number;
  busy: boolean;
  onSubmit: () => void;
}) {
  const { t, language } = useLanguage();
  return (
    <Form
      labels={{ insurerId: t('invColInsurer') }}
      onValidSubmit={onSubmit}
      data-testid="br-statement-form"
    >
      {/*
        THE INSURER, PICKED. `EntitySearch`'s insurer kind reads `GET /insurers/search`, which is
        gated on an ANY-OF including `dashboard.financial.view` — measured 2026-11-28: the FINANCE
        role holds that, so the one role that holds `reconciliation-exception.investigate` reaches
        this picker with ⛔ no widening and no code granted.
      */}
      <EntitySearch
        kind="insurer"
        name="insurerId"
        /* «شركة التأمين» — `invColInsurer`, which this batch sliced from `iaColInsurer`. */
        label={t('invColInsurer')}
        value={insurerId ?? ''}
        onChange={(id) => onInsurerId(id === '' ? null : id)}
      />

      {insurerId === null ? null : openInvoices === null ? (
        <SkeletonList rows={3} label={t('commonLoading')} />
      ) : openInvoices.length === 0 ? (
        <EmptyState title={t('smNoRecords')} />
      ) : (
        <Table>
          <thead>
            <Tr>
              <Th>{t('invColPolicy')}</Th>
              <Th>{t('invColCustomer')}</Th>
              <Th numeric>{t('m7InvPremiumToInsurer')}</Th>
              <Th numeric>{t('brColStatement')}</Th>
            </Tr>
          </thead>
          <tbody>
            {/* Module 7 item 5 — the insurer is paid instalment by instalment, so its statement is read
                against each one, and against the premium inside it: that is what the office sends. */}
            {openInvoices.flatMap((invoice) =>
              invoice.instalments.map((n) => (
                <Tr key={n.id}>
                  {/* ⛔ NO INVOICE ID, TYPED OR SHOWN: the row is named by what is on the paper in the
                      officer's hand. */}
                  <Td>
                    <LtrOr
                      data-recon-policy={invoice.id}
                      value={invoice.policyNumber}
                      fallback={t('commonEmptyField')}
                    />
                    {invoice.instalments.length > 1 ? (
                      <div style={quietLineStyle}>
                        {t('m7InsOne', { الرقم: String(n.sequence) })}
                      </div>
                    ) : null}
                  </Td>
                  <Td>
                    <bdi>{invoice.customerLegalName}</bdi>
                  </Td>
                  <Td numeric>
                    {formatMoney(n.premiumAmount, language, invoice.currency)}
                  </Td>
                  <Td numeric>
                    <TextInput
                      value={amounts[n.id] ?? ''}
                      onChange={(e) => onAmount(n.id, e.target.value)}
                      inputMode="decimal"
                      data-recon-amount={n.id}
                      aria-label={t('brColStatement')}
                    />
                  </Td>
                </Tr>
              )),
            )}
          </tbody>
        </Table>
      )}

      {/* ONLY THE ROWS THAT WERE FILLED are submitted — a blank is «not on this statement», not
          «zero», and sending zero would raise a variance for the whole invoice. */}
      <Button
        type="submit"
        variant="primary"
        loading={busy}
        disabled={filledCount === 0}
      >
        {busy ? t('brRunningButton') : t('brRunButton')}
      </Button>
    </Form>
  );
}

/**
 * An exception's acts: investigate it, write what was found, and resolve it.
 *
 * ⚠️ THE THREE ARE A STACK AND THE ORDER IS THE PROCESS — investigate first (and only while the
 * exception is still open), then the note, then the resolve that reads it.
 */
/*
 * ONE PROP TYPE FOR THE CELL AND THE PANEL — the panel needs every member but `onOpen`.
 */
export interface ExceptionActionsProps {
  exception: ReconciliationException;
  note: string;
  onNote: (value: string) => void;
  resume: string;
  onResume: (value: string) => void;
  busy: boolean;
  /** Opens the resolution form for this exception — walk finding F4, pattern ن٣. */
  onOpen: (exception: ReconciliationException) => void;
  run: (fn: () => Promise<unknown>) => void;
}

/**
 * THE CELL — walk finding F4, pattern ن٣.
 *
 *   > «والنمط نفسه في «التسوية البنكية» (أربعة عناصر في الخلية)»
 *
 * Four, exactly as she counted: an investigate button, a note box, a resume picker and a resolve
 * button, on every row.
 *
 * ⟶ TWO BUTTONS NOW, AND THE SPLIT IS BY SHAPE RATHER THAN BY COUNT. «فحص» is a one-click act
 *   with nothing to fill in, so putting it behind a panel would add a click for nothing; the
 *   other three are a FORM, and a form does not belong in a cell.
 *
 * ⛔ BOTH WORDS ARE SHIPPED (`brInvestigateButton`, `brResolveButton`) — decision 180 ruling 1
 * gives the engineer refusals and errors, not labels.
 */
export function ExceptionActions({
  exception,
  busy,
  onOpen,
  run,
}: ExceptionActionsProps) {
  const { t } = useLanguage();
  return (
    <span style={reconActionStackStyle}>
      {exception.status === 'open' ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(() => investigateReconciliationException(exception.id))
          }
        >
          {t('brInvestigateButton')}
        </Button>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={() => onOpen(exception)}
        data-open-resolve={exception.id}
      >
        {t('brResolveButton')}
      </Button>
    </span>
  );
}

/**
 * The resolution form itself, for the page's `SidePanel`.
 *
 * ⛔ EXTRACTED, NOT COPIED — the note, the resume picker and the act are byte-for-byte what the
 * cell held, so there is no second set of rules to drift.
 */
export function ExceptionResolveForm({
  exception,
  note,
  onNote,
  resume,
  onResume,
  busy,
  run,
}: Omit<ExceptionActionsProps, 'onOpen'>) {
  const { t } = useLanguage();
  return (
    <div style={reconActionStackStyle}>
      {/*
       * ⚠️ `aria-label` AND NOT `Field` — these sit inside a table cell under a column heading
       * that names it, so a visible label would be the same word twice in one row.
       *
       * 🔴 AND THAT REASONING EXPIRED WITH THE MOVE, which is recorded rather than quietly
       * dropped: in a side panel there IS no column heading overhead, so the `aria-label` is now
       * the control's ONLY name and a sighted reader sees a placeholder where a label belongs.
       * ⛔ Converting these to `Field` needs the two labels as visible words, and
       * `brResolutionNoteRowAria` / `brResumeInvoiceRowAria` are written as screen-reader
       * sentences («ملاحظة تسوية هذا البند») rather than as field labels — turning one into the
       * other is WRITING A LABEL, which decision 180 ruling 1 does not authorise. ⟶ Left as it
       * is, declared here, and named in row 10's own cell so the owner can rule on the two words.
       */}
      <TextInput
        aria-label={t('brResolutionNoteRowAria')}
        placeholder={t('brResolutionNoteAria')}
        value={note}
        onChange={(e) => onNote(e.target.value)}
      />
      <Select
        aria-label={t('brResumeInvoiceRowAria')}
        value={resume}
        onChange={(e) => onResume(e.target.value)}
      >
        <option value="">{t('brResumeInvoiceAs')}</option>
        <option value="RECONCILED">{t('brResumeReconciled')}</option>
      </Select>
      <Button
        variant="primary"
        size="sm"
        disabled={busy}
        onClick={() =>
          void run(() =>
            resolveReconciliationException(exception.id, {
              resolutionNote: note.trim(),
              ...(resume ? { resumeInvoiceAs: resume } : {}),
            }),
          )
        }
      >
        {t('brResolveButton')}
      </Button>
    </div>
  );
}

/** The exception's status word, for the list's own column. */
export function exceptionStatusLabel(
  status: ReconciliationException['status'],
  t: (key: Parameters<ReturnType<typeof useLanguage>['t']>[0]) => string,
): string {
  return t(ENUM_LABEL.ReconciliationExceptionStatus[status]);
}
