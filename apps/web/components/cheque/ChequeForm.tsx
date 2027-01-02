'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  listChequeInstalments,
  recordCheque,
  type Cheque,
  type ChequeDirection,
  type ChequeInstalment,
} from '../../lib/finance/money-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { listPartnerShares } from '../../lib/partner-share/partner-share-api';
import { inDinars } from '../../lib/finance/instalments';
import { invoiceOfRowText } from '../../lib/finance/invoice-number';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { cfFormStyle, cfQuietStyle } from '../claim/claim-follow.styles';
import {
  ChoiceField,
  PanelSubmit,
  TextField,
  useAct,
} from '../employee/staff-form';
import {
  asksBarredDeclaration,
  MoneyDeclaration,
  useMoneyDeclaration,
} from '../finance/MoneyDeclaration';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import {
  OtherCurrencyFields,
  useOtherCurrency,
} from '../finance/OtherCurrency';
import { PaperUpload } from '../paper/PaperUpload';
import { Field, Form, Note, SidePanel, SkeletonList, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { EntitySearch } from '../ui/EntitySearch';
import { todayForDateInput } from '../ui/Field';

/**
 * MODULE 8 item 5 — a cheque written down once: whose, on which bank, for how much and when it falls due.
 * One that comes in names the instalment it is for, and that instalment stays unpaid until the bank
 * collects it. One that goes out names who it is written to.
 */
export function ChequePanel({
  direction,
  presetCustomerId = '',
  presetInstalmentId = '',
  onClose,
  onDone,
}: {
  /** Null while the panel is closed. */
  direction: ChequeDirection | null;
  presetCustomerId?: string;
  presetInstalmentId?: string;
  onClose: () => void;
  onDone: (cheque: Cheque) => void;
}) {
  const { t } = useLanguage();
  const act = useAct('m8ChFailed');
  return (
    <SidePanel
      open={direction !== null}
      heading={t(direction === 'OUTGOING' ? 'm8ChRecordOut' : 'm8ChRecordIn')}
      closeLabel={t('commonClose')}
      onClose={() => {
        act.setError(null);
        onClose();
      }}
      error={act.error}
      testId="cheque-panel"
    >
      {direction === null ? null : (
        <ChequeForm
          key={direction}
          direction={direction}
          presetCustomerId={presetCustomerId}
          presetInstalmentId={presetInstalmentId}
          act={act}
          onDone={onDone}
        />
      )}
    </SidePanel>
  );
}

function ChequeForm({
  direction,
  presetCustomerId,
  presetInstalmentId,
  act,
  onDone,
}: {
  direction: ChequeDirection;
  presetCustomerId: string;
  presetInstalmentId: string;
  act: ReturnType<typeof useAct>;
  onDone: (cheque: Cheque) => void;
}) {
  const { t, language } = useLanguage();
  const incoming = direction === 'INCOMING';
  const [customerId, setCustomerId] = useState(
    incoming ? presetCustomerId : '',
  );
  const [insurerId, setInsurerId] = useState('');
  const { user } = useAuth();
  const readsPartners =
    hasPermission(user, 'partner-share.read') ||
    hasPermission(user, 'partner-share.pay');
  const [partnerId, setPartnerId] = useState('');
  const [payee, setPayee] = useState<'insurer' | 'customer' | 'partner' | ''>(
    'insurer',
  );
  const [instalment, setInstalment] = useState<ChequeInstalment | null>(null);
  const [chequeNumber, setChequeNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const [holderName, setHolderName] = useState('');
  const [picture, setPicture] = useState<UploadedPaper | null>(null);
  const other = useOtherCurrency();
  const [declaring, setDeclaring] = useState(false);
  const declaration = useMoneyDeclaration();
  // A partner's share is paid in dinars.
  const partnerPaid = !incoming && payee === 'partner';
  const worth = other.open ? inDinars(amount, other.rate) : null;
  const dayLabel = t(incoming ? 'm8ChReceivedOn' : 'm8ChWrittenOn');
  const holderLabel = t(incoming ? 'm8ChHolderIn' : 'm8ChHolderOut');

  return (
    <Form
      labels={{
        customerId: t('m8TrColCustomer'),
        insurerId: t('m8ColInsurer'),
        payee: t('m8ChPayee'),
        partnerId: t('m13sPayeePartner'),
        instalmentId: t('m8TrColInstalment'),
        chequeNumber: t('m8ChNumber'),
        bankName: t('m8ChBank'),
        amount: t('m7InsColAmount'),
        dueDate: t('m8ChDueDate'),
        occurredOn: dayLabel,
        holderName: holderLabel,
        picture: t('m8ChPicture'),
        ...other.labels,
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        void act.run(async () => {
          try {
            onDone(
              await recordCheque({
                direction,
                chequeNumber: chequeNumber.trim(),
                bankName: bankName.trim(),
                ...(other.open
                  ? other.input(amount)
                  : { amount: amount.trim() }),
                dueDate,
                occurredOn,
                holderName: holderName.trim(),
                ...(incoming
                  ? { instalmentId: instalment?.instalmentId }
                  : payee === 'customer'
                    ? { customerId }
                    : payee === 'partner'
                      ? { partnerId }
                      : { insurerId }),
                ...(picture ? { paperId: picture.id } : {}),
                ...(declaring ? declaration.input() : {}),
              }),
            );
          } catch (err) {
            if (asksBarredDeclaration(err)) setDeclaring(true);
            throw err;
          }
        })
      }
    >
      <p style={cfQuietStyle}>{t(incoming ? 'm8ChIntroIn' : 'm8ChIntroOut')}</p>
      {incoming ? null : (
        <ChoiceField
          label={t('m8ChPayee')}
          name="payee"
          required
          value={payee}
          onChange={(next) => {
            setPayee(next);
            if (next === 'partner') other.clear();
          }}
          options={[
            { value: 'insurer', label: t('m8ChPayeeInsurer') },
            { value: 'customer', label: t('m8ChPayeeCustomer') },
            ...(readsPartners
              ? [{ value: 'partner' as const, label: t('m13sPayeePartner') }]
              : []),
          ]}
          emptyLabel={t('m10ChooseOne')}
          testId="cheque-payee"
        />
      )}
      {!incoming && payee === 'insurer' ? (
        <EntitySearch
          kind="insurer"
          name="insurerId"
          label={t('m8ColInsurer')}
          value={insurerId}
          onChange={setInsurerId}
          required
        />
      ) : null}
      {!incoming && payee === 'partner' ? (
        <PartnerChoice value={partnerId} onChange={setPartnerId} />
      ) : null}
      {incoming || payee === 'customer' ? (
        <EntitySearch
          kind="customer"
          name="customerId"
          label={t('m8TrColCustomer')}
          value={customerId}
          onChange={(next) => {
            setCustomerId(next);
            setInstalment(null);
            setDeclaring(false);
          }}
          required
        />
      ) : null}
      {incoming && customerId !== '' ? (
        <InstalmentChoice
          key={customerId}
          customerId={customerId}
          presetId={presetInstalmentId}
          value={instalment}
          onChange={(next) => {
            setInstalment(next);
            setDeclaring(false);
          }}
        />
      ) : null}
      <TextField
        label={t('m8ChNumber')}
        name="chequeNumber"
        required
        maxLength={60}
        value={chequeNumber}
        onChange={setChequeNumber}
        testId="cheque-number"
      />
      <TextField
        label={t('m8ChBank')}
        name="bankName"
        required
        maxLength={120}
        value={bankName}
        onChange={setBankName}
        testId="cheque-bank"
      />
      <Field
        label={t('m7InsColAmount')}
        name="amount"
        required
        hint={
          worth
            ? t('m7PayInDinars', { المبلغ: formatMoney(worth, language) })
            : undefined
        }
      >
        {(props) => (
          <TextInput
            {...props}
            name="amount"
            required
            inputMode="decimal"
            dir="ltr"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            data-testid="cheque-amount"
          />
        )}
      </Field>
      {partnerPaid ? null : (
        <OtherCurrencyFields state={other} ownAmount={false} busy={act.busy} />
      )}
      <DateField
        label={t('m8ChDueDate')}
        name="dueDate"
        hint={t('m8ChDueDateHint')}
        value={dueDate}
        onChange={setDueDate}
        required
      />
      <DateField
        label={dayLabel}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        notFuture
        required
      />
      <TextField
        label={holderLabel}
        name="holderName"
        required
        maxLength={200}
        value={holderName}
        onChange={setHolderName}
        testId="cheque-holder"
      />
      <PaperUpload
        label={t('m8ChPicture')}
        name="picture"
        value={picture}
        onChange={setPicture}
        formAddress={incoming ? '/cheques?record=in' : '/cheques?record=out'}
        testId="cheque-picture"
      />
      {declaring ? (
        <MoneyDeclaration
          name="barred-premium"
          state={declaration}
          lawfulWay={<Note tone="info">{t('m8LawfulBarred')}</Note>}
        />
      ) : null}
      <PanelSubmit
        label={t(declaring ? 'm8DecSubmit' : 'm8ChSubmit')}
        busy={act.busy}
        testId="cheque-submit"
      />
    </Form>
  );
}

/** MODULE 13 part 2 — the brokers this office shares a commission with. */
function PartnerChoice({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const { t } = useLanguage();
  const fetcher = useCallback(() => listPartnerShares('GENERAL'), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'm13sLoadError');
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={1} label={t('commonLoading')} />;
  if (data.items.length === 0)
    return (
      <Note tone="warning" data-testid="cheque-no-partner">
        {t('m13sEmpty')} {t('m13sEmptyNext')}
      </Note>
    );
  return (
    <ChoiceField
      label={t('m13sPayeePartner')}
      name="partnerId"
      required
      value={value}
      onChange={onChange}
      options={data.items.map(({ partner }) => ({
        value: partner.id,
        label: partner.name,
      }))}
      emptyLabel={t('m13sPayeePick')}
      testId="cheque-partner"
    />
  );
}

function InstalmentChoice({
  customerId,
  presetId,
  value,
  onChange,
}: {
  customerId: string;
  presetId: string;
  value: ChequeInstalment | null;
  onChange: (next: ChequeInstalment | null) => void;
}) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(
    () => listChequeInstalments(customerId),
    [customerId],
  );
  const { data, failed, reload } = useMoneyData(
    fetcher,
    'm8ChInstalmentsFailed',
  );
  const preset = data?.find((n) => n.instalmentId === presetId) ?? null;
  useEffect(() => {
    if (preset !== null) onChange(preset);
    // The preset is taken once, when the customer's instalments arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={1} label={t('commonLoading')} />;
  }
  if (data.length === 0) {
    return (
      <Note tone="warning" data-testid="cheque-no-instalment">
        {t('m8ChNoInstalment')}
      </Note>
    );
  }
  return (
    <ChoiceField
      label={t('m8TrColInstalment')}
      name="instalmentId"
      required
      value={value?.instalmentId ?? ''}
      onChange={(id) =>
        onChange(data.find((n) => n.instalmentId === id) ?? null)
      }
      options={data.map((n) => ({
        value: n.instalmentId,
        label: t('m8ChInstalmentOption', {
          الفاتورة: invoiceOfRowText(n, t),
          الوثيقة: n.policyNumber ? ltrIsolate(n.policyNumber) : '—',
          الرقم: String(n.sequence),
          العدد: String(n.instalmentCount),
          المبلغ: formatMoney(n.left, language),
          التاريخ: formatDate(n.dueDate, language),
        }),
      }))}
      emptyLabel={t('m10ChooseOne')}
      testId="cheque-instalment"
    />
  );
}
