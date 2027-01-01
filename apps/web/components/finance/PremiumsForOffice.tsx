'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  listPremiumsForOffice,
  takePremiumToOffice,
  type PremiumForOffice,
} from '../../lib/finance/invoice-api';
import { invoiceOfRowText } from '../../lib/finance/invoice-number';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { PanelSubmit, TextField } from '../employee/staff-form';
import { Button, Card, Form, SidePanel } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';
import { useInsurerWord, useMoneyAct } from './money-act';
import { MoneyLoadFailed, useMoneyData } from './money-list';
import { moneyHeadStyle, moneyPartStyle } from './money.styles';

/**
 * MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — premiums the insurer took off the office's commission
 * and the customer paid afterwards. The money is the office's own: one act records its transfer out of the
 * trust account, and it never goes to the insurer. Nothing is drawn while none waits.
 */
export function PremiumsForOffice() {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const { data, failed, reload } = useMoneyData(
    listPremiumsForOffice,
    'm14oLoadError',
  );
  const act = useMoneyAct('m14oFailed');
  const [open, setOpen] = useState<PremiumForOffice | null>(null);
  const money = (amount: string) => formatMoney(amount, language);

  if (failed && data === null)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  return (
    <>
      {data === null || data.length === 0 ? null : (
        <Card
          title={t('c1cpOfficeTitle')}
          description={t('c1cpOfficeIntro')}
          data-testid="premiums-for-office"
        >
          <div style={cfStackStyle}>
            {data.map((row) => (
              <div
                key={row.instalmentId}
                style={moneyPartStyle}
                data-premium-for-office={row.instalmentId}
              >
                <div style={moneyHeadStyle}>
                  <strong>
                    <bdi>{row.customerLegalName}</bdi>
                  </strong>
                  <strong data-amount={row.amount}>{money(row.amount)}</strong>
                </div>
                <p style={cfLineStyle}>
                  <Link href={`/invoices/${row.invoiceId}`}>
                    {invoiceOfRowText(row, t)}
                  </Link>
                  {row.policyNumber ? (
                    <>
                      {' · '}
                      <Ltr>{row.policyNumber}</Ltr>
                    </>
                  ) : null}
                  {' · '}
                  {t('m8TrInstalmentOf', {
                    الرقم: String(row.sequence),
                    العدد: String(row.instalmentCount),
                  })}
                </p>
                <p style={cfQuietStyle}>
                  <bdi>{insurerWord(row)}</bdi>
                  {' · '}
                  {t(row.paidByOffice ? 'c1cpPaidByOffice' : 'm14oTakenOn', {
                    التاريخ: formatDate(row.takenOn, language),
                  })}
                </p>
                <div>
                  {row.reconciled ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        act.start();
                        setOpen(row);
                      }}
                      data-take-to-office={row.instalmentId}
                    >
                      {t('m14oTake')}
                    </Button>
                  ) : (
                    <Link href={`/invoices/${row.invoiceId}`}>
                      {t('m8TrNotMatched')}
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
      <SidePanel
        open={open !== null}
        heading={t('m14oTake')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(null)}
        error={act.error}
        testId="premium-to-office-panel"
      >
        {open === null ? null : (
          <TakeForm
            key={open.instalmentId}
            amount={money(open.amount)}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                const written = await takePremiumToOffice(
                  open.instalmentId,
                  input,
                );
                setOpen(null);
                act.say(
                  t('m14oDone', { الرقم: ltrIsolate(written.voucherNumber) }),
                );
                await reload();
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </>
  );
}

function TakeForm({
  amount,
  busy,
  onSend,
}: {
  amount: string;
  busy: boolean;
  onSend: (input: { occurredOn: string; reference: string }) => void;
}) {
  const { t } = useLanguage();
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const [reference, setReference] = useState('');
  return (
    <Form
      labels={{ occurredOn: t('m14oDay'), reference: t('m14oReference') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend({ occurredOn, reference: reference.trim() })}
    >
      <p style={cfLineStyle}>
        <strong>{t('m14oOwedLine', { المبلغ: amount })}</strong>
      </p>
      <DateField
        label={t('m14oDay')}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        notFuture
        required
      />
      <TextField
        label={t('m14oReference')}
        name="reference"
        required
        maxLength={120}
        value={reference}
        onChange={setReference}
        testId="premium-to-office-reference"
      />
      <PanelSubmit
        label={t('m14oTake')}
        busy={busy}
        testId="premium-to-office-submit"
      />
    </Form>
  );
}
