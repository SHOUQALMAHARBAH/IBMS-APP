/**
 * MODULE 9, LEFT FROM MODULE 8 — the printed receipt and payment voucher.
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md` §٧٤.
 */
export const MODULE9_PAPER = {
  AR: {
    m9pPrintVoucher: 'اطبع السند',
    m9pPrintNotice: 'اطبع إشعار الشيك',
    m9pDrNoticeReceivedOnly:
      'إشعار الاستلام للشيك الذي استلمه المكتب. هذا شيك كتبه المكتب، وورقته سند الصرف الذي دُفع به.',
    m9pDrChequeHasReceipt:
      'حصّل البنك هذا الشيك وصدر سند القبض. اطبع السند بدل الإشعار.',
  },
  EN: {
    m9pPrintVoucher: 'Print the voucher',
    m9pPrintNotice: 'Print the cheque notice',
    m9pDrNoticeReceivedOnly:
      'The notice is for a cheque the office received. The office wrote this one, and its paper is the payment voucher it paid.',
    m9pDrChequeHasReceipt:
      'The bank collected this cheque and the receipt was issued. Print the receipt instead of the notice.',
  },
} as const;
