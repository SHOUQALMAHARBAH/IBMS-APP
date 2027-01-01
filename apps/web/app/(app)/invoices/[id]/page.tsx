'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  Form,
  KeyValue,
  SidePanel,
  TextArea,
  Toast,
} from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { Ltr } from '../../../../components/ui/Ltr';
import { DirectPaymentPanel } from '../../../../components/finance/DirectPaymentPanel';
import {
  directlyPayable,
  InvoiceMoneyCards,
} from '../../../../components/finance/InvoiceMoneyCards';
import { InvoiceCollectionControls } from '../../../../components/finance/InvoiceCollectionControls';
import {
  correctedBannerStyle,
  invoiceSectionStyle,
} from '../../../../components/finance/invoice.styles';
import { InvoiceCommission } from '../../../../components/finance/InvoiceCommission';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { ApiError } from '../../../../lib/auth/api-client';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import {
  cancelInvoice,
  downloadInvoiceDocument,
  getInvoice,
  type InvoiceListRow,
} from '../../../../lib/finance/invoice-api';
import {
  invoiceDocumentFileName,
  invoiceNameText,
} from '../../../../lib/finance/invoice-number';
import { invoiceStatusKey } from '../../../../lib/finance/invoice-status';
import { formatDate, formatMoney } from '../../../../lib/i18n/format';
import { refusalSentence } from '../../../../lib/i18n/field-error';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { insurerDisplayName } from '../../../../lib/i18n/names';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { usePickedSinceArrival } from '../../../../lib/navigation/arrival';

/**
 * MODULE 7 — ONE INVOICE. Its number, its gross figures, what was paid on it and what went to the
 * insurer. An invoice is cancelled here, never deleted, and it keeps its number.
 */
export default function InvoicePage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const address = useSearchParams();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();

  const [invoice, setInvoice] = useState<InvoiceListRow | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  // The instalment the customer paid the insurer himself; the declaration of a barred kind links to it.
  const [directPicked, setDirectPicked] = usePickedSinceArrival<{
    id: string | null;
  }>();
  const directFor = directPicked ? directPicked.id : address.get('direct');
  const setDirectFor = (instalmentId: string | null) =>
    setDirectPicked({ id: instalmentId });
  const [toast, setToast] = useState<string | null>(null);
  const [toastToken, setToastToken] = useState(0);

  const canRead = !!user && hasPermission(user, 'client-accounting.read');
  const canCancel = !!user && hasPermission(user, 'invoice.cancel');
  const canRecordReceipt = !!user && hasPermission(user, 'receipt.record');
  const canRecordRemittance =
    !!user && hasPermission(user, 'remittance.record');

  const load = useCallback(async () => {
    try {
      setInvoice(await getInvoice(id));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? t('m7InvNotFound')
          : (refusalSentence(err, t) ?? t('m7InvLoadError')),
      );
    }
  }, [id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !canRead) return;
    void (async () => {
      await load();
    })();
  }, [user, canRead, load]);

  async function run(
    step: () => Promise<unknown>,
    failMsg: string,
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
      setActionError(refusalSentence(err, t) ?? failMsg);
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const blob = await downloadInvoiceDocument(id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = invoiceDocumentFileName(invoice?.invoiceNumber, t);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  if (isLoading || !user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <p role="alert">
          {permissionRefusal(t, 'invRefusalAct', 'client-accounting.read')}
        </p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main style={pageStackStyle}>
        <ErrorState title={loadError} />
      </main>
    );
  }

  if (invoice === null) {
    return (
      <main style={pageStackStyle}>
        <p role="status">{t('commonLoading')}</p>
      </main>
    );
  }

  const money = (amount: string) =>
    formatMoney(amount, language, invoice.currency);
  const directInstalment =
    invoice.instalments.find((n) => n.id === directFor) ?? null;
  const cancellable =
    canCancel &&
    invoice.status === 'INVOICED' &&
    // Its receipts were all cancelled, so nothing is left on it.
    Number(invoice.collectedAmount) === 0;
  const insurer =
    invoice.insurerName === null
      ? null
      : insurerDisplayName(
          { name: invoice.insurerName, nameAr: invoice.insurerNameAr },
          language,
        );

  return (
    <main style={pageStackStyle}>
      <RecordPage
        monogram={t('invHeading').slice(0, 2)}
        name={
          invoice.openingBalance
            ? invoiceNameText(invoice, t)
            : t('m7InvTitle', { الرقم: invoiceNameText(invoice, t) })
        }
        status={{
          label: t(invoiceStatusKey(invoice)),
          tone:
            invoice.status === 'REMITTED'
              ? 'success'
              : invoice.status === 'EXCEPTION_RAISED'
                ? 'warning'
                : 'neutral',
        }}
        facts={[
          {
            label: t('invColCustomer'),
            value: hasPermission(user, 'customer.360-view.read') ? (
              <a href={`/customers/${invoice.customerId}`}>
                <bdi>{invoice.customerLegalName}</bdi>
              </a>
            ) : (
              <bdi>{invoice.customerLegalName}</bdi>
            ),
          },
          ...(invoice.policyId && invoice.policyNumber
            ? [
                {
                  label: t('invColPolicy'),
                  value: hasPermission(user, 'policy.read') ? (
                    <a href={`/policies/${invoice.policyId}`}>
                      <Ltr>{invoice.policyNumber}</Ltr>
                    </a>
                  ) : (
                    <Ltr>{invoice.policyNumber}</Ltr>
                  ),
                },
              ]
            : []),
          ...(insurer
            ? [{ label: t('invColInsurer'), value: <bdi>{insurer}</bdi> }]
            : []),
          {
            label: t('invColDue'),
            value: formatDate(invoice.dueDate, language),
          },
        ]}
        /* An old debt was billed on the office's own paper; the system has none to print. */
        primaryAction={
          invoice.openingBalance ? null : (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void run(download, t('polFinInvoiceError'))}
              data-testid="invoice-download"
            >
              {t('policyDownloadInvoiceButton')}
            </Button>
          )
        }
        moreActions={
          cancellable ? (
            <Button
              variant="secondary"
              onClick={() => {
                setActionError(null);
                setCancelling(true);
              }}
              data-testid="invoice-cancel-open"
            >
              {t('m7InvCancelButton')}
            </Button>
          ) : null
        }
        journey={[]}
        journeyLabels={null}
        alerts={
          <>
            {actionError && !cancelling ? (
              <ErrorState title={actionError} />
            ) : null}
            {invoice.cancellation ? (
              <div style={correctedBannerStyle} data-testid="invoice-cancelled">
                <strong>{t('m7InvCancelledTitle')}</strong>
                <span>
                  {t('m7InvCancelledLine', {
                    الموظف:
                      invoice.cancellation.byName ?? t('m7InvUnknownPerson'),
                    التاريخ: formatDate(invoice.cancellation.at, language),
                    السبب: invoice.cancellation.reason,
                  })}
                </span>
              </div>
            ) : null}
            {invoice.endorsement ? (
              <p data-testid="invoice-of-endorsement">
                {invoice.endorsement.effectiveFrom
                  ? t('m14iOfDay', {
                      التاريخ: formatDate(
                        invoice.endorsement.effectiveFrom,
                        language,
                      ),
                    })
                  : t('m14iOf')}
              </p>
            ) : null}
            {invoice.invoiceType === 'endorsement_unnamed' ? (
              <p data-testid="invoice-of-unknown-endorsement">
                {t('c1InvoiceUnnamed')}
              </p>
            ) : null}
            {invoice.openingBalance ? (
              <div
                style={correctedBannerStyle}
                data-testid="invoice-opening-balance"
              >
                <strong>{t('m7ObName')}</strong>
                <span>
                  {t('m7ObRecordedBy', {
                    الموظف:
                      invoice.openingBalance.recordedByName ??
                      t('m7InvUnknownPerson'),
                    السبب: invoice.openingBalance.reason,
                  })}
                </span>
                {invoice.insurerId === null ? (
                  <span>{t('m7ObNoInsurer')}</span>
                ) : null}
              </div>
            ) : null}
            {invoice.grossCorrection ? (
              <div style={correctedBannerStyle} data-testid="invoice-corrected">
                <strong>{t('m7InvCorrectionTitle')}</strong>
                <span>
                  {t('m7InvCorrectedLine', {
                    القديم: money(invoice.grossCorrection.totalBefore),
                    الجديد: money(invoice.totalAmount),
                    التاريخ: formatDate(
                      invoice.grossCorrection.correctedAt,
                      language,
                    ),
                    المدفوع: money(invoice.collectedAmount),
                    الباقي: money(invoice.outstandingAmount),
                  })}
                </span>
                {Number(invoice.insurerShare.sent) > 0 &&
                Number(invoice.insurerShare.left) > 0 ? (
                  <span data-testid="invoice-remitted-short">
                    {t('m7InvCorrectedRemitted', {
                      المورَّد: money(invoice.insurerShare.sent),
                      القسط: money(invoice.insurerShare.total),
                      الفرق: money(invoice.insurerShare.left),
                    })}
                  </span>
                ) : null}
              </div>
            ) : null}
          </>
        }
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={t('invHeading')}
        data-testid="invoice-record"
      >
        <div style={invoiceSectionStyle}>
          <Card title={t('m7InvFiguresTitle')}>
            <KeyValue
              rows={[
                {
                  term: t('m7InvPremium'),
                  value: money(invoice.premiumAmount),
                },
                { term: t('m7InvTax'), value: money(invoice.taxAmount) },
                { term: t('m7InvFees'), value: money(invoice.feesAmount) },
                {
                  term: t('invColTotal'),
                  value: (
                    <strong data-testid="invoice-total">
                      {money(invoice.totalAmount)}
                    </strong>
                  ),
                },
                {
                  term: t('invColCollected'),
                  value: money(invoice.collectedAmount),
                },
                {
                  term: t('m7InvPremiumToInsurer'),
                  value: (
                    <span data-testid="invoice-insurer-share">
                      {money(invoice.insurerShare.total)}
                    </span>
                  ),
                },
                ...(Number(invoice.insurerShare.sent) > 0
                  ? [
                      {
                        term: t('m8ShareSent'),
                        value: (
                          <span data-testid="invoice-insurer-sent">
                            {money(invoice.insurerShare.sent)}
                          </span>
                        ),
                      },
                    ]
                  : []),
                ...(Number(invoice.insurerShare.sent) > 0 &&
                Number(invoice.insurerShare.left) > 0
                  ? [
                      {
                        term: t('m8ShareLeft'),
                        value: (
                          <strong data-testid="invoice-insurer-left">
                            {t('m8ShareLeftParts', {
                              المبلغ: money(invoice.insurerShare.left),
                              القسط: money(invoice.insurerShare.leftPremium),
                              الضريبة: money(invoice.insurerShare.leftTax),
                              الرسوم: money(invoice.insurerShare.leftFees),
                            })}
                          </strong>
                        ),
                      },
                    ]
                  : []),
                {
                  term: t('m7InvCommission'),
                  value:
                    invoice.commissionAmount === null ? (
                      <Badge
                        tone="warning"
                        data-testid="invoice-commission-unrecorded"
                      >
                        {t('m9cNotRecorded')}
                      </Badge>
                    ) : (
                      money(invoice.commissionAmount)
                    ),
                },
              ]}
            />
          </Card>
          <InvoiceMoneyCards
            invoice={invoice}
            onPaidDirect={
              canRecordReceipt ? (n) => setDirectFor(n.id) : undefined
            }
          />
          <InvoiceCollectionControls
            invoice={invoice}
            canRecordReceipt={canRecordReceipt}
            canRecordRemittance={canRecordRemittance}
            onDone={load}
            busy={busy}
            run={run}
            receiptForm="inline"
            receiptLabelKey="invRecordReceiptButton"
            reconcileLabelKey="financeReconcileButton"
            remitLabelKey="invRecordRemittanceButton"
          />
          {invoice.policyId !== null && invoice.openingBalance === null ? (
            <InvoiceCommission policyId={invoice.policyId} />
          ) : null}
          <WorkflowHistoryLink entityType="Invoice" entityId={invoice.id} />
        </div>
      </RecordPage>
      <DirectPaymentPanel
        instalment={
          directInstalment && canRecordReceipt
            ? {
                id: directInstalment.id,
                left: directlyPayable(directInstalment),
                currency: invoice.currency,
              }
            : null
        }
        formAddress={`/invoices/${invoice.id}?direct=${directInstalment?.id ?? ''}`}
        onClose={() => setDirectFor(null)}
        onDone={async () => {
          setDirectFor(null);
          setToast(t('m8DpDone'));
          setToastToken((n) => n + 1);
          await load();
        }}
      />
      <SidePanel
        open={cancelling}
        onClose={() => setCancelling(false)}
        heading={t('m7InvCancelButton')}
        closeLabel={t('commonClose')}
        error={actionError}
        testId="invoice-cancel-panel"
      >
        <p>{t('m7InvCancelIntro')}</p>
        <Form
          labels={{ reason: t('m7InvCancelReason') }}
          onValidSubmit={() =>
            void run(
              async () => {
                setInvoice(
                  await cancelInvoice(invoice.id, cancelReason.trim()),
                );
                setCancelling(false);
                setCancelReason('');
              },
              t('commonTryAgain'),
              t('m7InvCancelledToast'),
            )
          }
        >
          <Field
            label={t('m7InvCancelReason')}
            hint={t('c1ReasonNoNames')}
            name="reason"
          >
            {(fieldProps) => (
              <TextArea
                {...fieldProps}
                name="reason"
                required
                minLength={10}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                data-testid="invoice-cancel-reason"
              />
            )}
          </Field>
          <Button
            type="submit"
            disabled={busy}
            data-testid="invoice-cancel-submit"
          >
            {t('m7InvCancelButton')}
          </Button>
        </Form>
      </SidePanel>
      <Toast
        message={toast}
        token={toastToken}
        onDismiss={() => setToast(null)}
        testId="invoice-act-toast"
      />
    </main>
  );
}
