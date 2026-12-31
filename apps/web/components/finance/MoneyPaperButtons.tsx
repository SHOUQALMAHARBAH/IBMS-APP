'use client';

import {
  printChequeNotice,
  printVoucher,
  type Cheque,
} from '../../lib/finance/money-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { StoredFileButton } from '../module12/Module12bShared';

/** MODULE 9 — the receipt or the payment voucher, wherever its number is seen. */
export function PrintVoucherButton({ voucherId }: { voucherId: string }) {
  const { t } = useLanguage();
  return (
    <StoredFileButton
      label={t('m9pPrintVoucher')}
      fileName="voucher"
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
  cheque: Pick<Cheque, 'id' | 'direction' | 'chequeNumber' | 'voucherId'>;
}) {
  const { t } = useLanguage();
  if (cheque.voucherId) {
    return <PrintVoucherButton voucherId={cheque.voucherId} />;
  }
  if (cheque.direction === 'OUTGOING') return null;
  return (
    <StoredFileButton
      label={t('m9pPrintNotice')}
      fileName={`cheque-notice-${cheque.chequeNumber}`}
      fetchFile={() => printChequeNotice(cheque.id)}
      testId={`cheque-notice-${cheque.id}`}
    />
  );
}
