'use client';

import {
  printChequeNotice,
  printVoucher,
  type Cheque,
} from '../../lib/finance/money-api';
import { savedPaperName as savedName } from '../../lib/documents/paper-file-name';
import { useLanguage } from '../../lib/i18n/language-context';
import { StoredFileButton } from '../module12/Module12bShared';

/** MODULE 9 — the receipt or the payment voucher, wherever its number is seen. */
export function PrintVoucherButton({
  voucherId,
  number,
}: {
  voucherId: string;
  number: string | null;
}) {
  const { t } = useLanguage();
  return (
    <StoredFileButton
      label={t('m9pPrintVoucher')}
      fileName={savedName(t('m17FileVoucher'), number)}
      fetchFile={() => printVoucher(voucherId)}
      testId={`voucher-paper-${voucherId}`}
    />
  );
}

/** A cheque's paper: its receipt or its payment voucher once it has one, else the notice that it was
 * received and is not money yet. One the office wrote and has not paid by has neither. */
export function ChequePaperButton({
  cheque,
}: {
  cheque: Pick<
    Cheque,
    'id' | 'direction' | 'chequeNumber' | 'voucherId' | 'voucherNumber'
  >;
}) {
  const { t } = useLanguage();
  if (cheque.voucherId) {
    return (
      <PrintVoucherButton
        voucherId={cheque.voucherId}
        number={cheque.voucherNumber}
      />
    );
  }
  if (cheque.direction === 'OUTGOING') return null;
  return (
    <StoredFileButton
      label={t('m9pPrintNotice')}
      fileName={savedName(t('m17FileChequeNotice'), cheque.chequeNumber)}
      fetchFile={() => printChequeNotice(cheque.id)}
      testId={`cheque-notice-${cheque.id}`}
    />
  );
}
