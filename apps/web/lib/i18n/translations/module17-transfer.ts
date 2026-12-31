// MODULE 17 — a transfer an office made to an insurance company: the company's list and the office's.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER and is registered in
// `docs/arabic-written-by-engineer.md` for the owner to read and change.
export const MODULE17_TRANSFER = {
  AR: {
    m17TrTab: 'التحويلات',
    m17TrCompanyIntro:
      'ما حوّلته المكاتب إلى شركتك، وما يغطيه كل تحويل. أكّد وصوله، أو اكتب ما الفرق.',
    m17TrOfficeHeading: 'ما أُرسل إلى الشركات',
    m17TrWaitingHeading: 'ينتظر التحويل',
    m17TrOfficeIntro:
      'التحويلات إلى الشركات المسجّلة على البوابة، وجواب كل شركة عنها. الشركة ترى التحويل وحده.',
    m17TrLoadError: 'تعذّر تحميل التحويلات — حاول مرة أخرى.',
    m17TrShow: 'أي التحويلات تظهر',
    m17TrAll: 'الكل',
    m17TrSentCompany: 'بانتظار جواب شركتك',
    m17TrSentOffice: 'لم تُجب الشركة بعد',
    m17TrDiffers: 'فيه فرق',
    m17TrConfirmed: 'وصل',
    m17TrReturned: 'رجع شيكه',
    m17TrReturnedOn:
      'رجع الشيك الذي دُفع به هذا التحويل يوم {اليوم}، والمبلغ ما زال مستحقاً لشركة التأمين.',
    m17TrNone: 'لا تحويلات بعد',
    m17TrNoneCompany: 'يظهر التحويل هنا حين يسجّله المكتب.',
    m17TrNoneOffice:
      'يظهر هنا كل تحويل تسجّله إلى شركة على البوابة، بعد أن تسجّله مباشرة.',
    m17TrNoneInState: 'لا تحويلات في هذه الحالة',
    m17TrReference: 'رقم التحويل في البنك',
    m17TrDay: 'يوم التحويل',
    m17TrPaper: 'سند الصرف',
    m17TrCovers: 'ما يغطيه التحويل',
    m17TrColPolicy: 'الوثيقة',
    m17TrColInstalment: 'الدفعة',
    m17TrInstalmentOf: '{الرقم} من {العدد}',
    m17TrNoPolicyNumber: 'مبلغ أقدم من هذا النظام',
    m17TrColTotal: 'المجموع',
    m17TrAnswerArrived: 'أكّدت الشركة وصوله يوم {اليوم}.',
    m17TrAnswerDiffers: 'قالت الشركة إن ما وصلها {المبلغ}:',
    m17TrAnsweredBy: '{الموظف}، {الوقت}',
    m17TrConfirm: 'تأكيد الوصول',
    m17TrConfirmAgain: 'تصحيح يوم الوصول',
    m17TrSayDiffers: 'يوجد فرق',
    m17TrPanelConfirm: 'تأكيد وصول التحويل {المرجع}',
    m17TrPanelDiffers: 'ما الفرق في التحويل {المرجع}؟',
    m17TrConfirmIntro:
      'المبلغ {المبلغ}. يُسجَّل في سجلات شركتك مستلَماً على كل وثيقة بحصتها، ولا تكتبه مرة ثانية.',
    m17TrArrivedOn: 'يوم وصوله',
    m17TrDiffersIntro:
      'حوّل المكتب {المبلغ}. ما تكتبه يصل إلى المكتب، ويبقى الفرق مفتوحاً عنده حتى يراجعه موظف.',
    m17TrDiffersTakesBack:
      'أكّدت شركتك وصول هذا التحويل من قبل. إن كتبت فرقاً يُسحب ما سُجّل مستلَماً منه.',
    m17TrArrivedAmount: 'المبلغ الذي وصل',
    m17TrArrivedAmountHint: 'اكتب 0 إن لم يصل شيء.',
    m17TrNote: 'ما الفرق',
    m17TrNoteHint:
      'مثل: وثيقة ليست لشركتنا، أو مبلغ ناقص. عشرة أحرف على الأقل.',
    m17TrSend: 'إرسال إلى المكتب',
    m17TrFailed: 'لم يُحفظ الجواب. حاول مرة أخرى.',
    m17TrConfirmedToast: 'سُجّل وصول التحويل.',
    m17TrDiffersToast: 'وصل الفرق إلى المكتب.',
    m17TrWithTransfer: 'سُجّل مع تأكيد التحويل',
    m17DiffInsurerSays: 'شركة التأمين تقول إن التحويل يختلف',
    m17DiffTheirWords: 'قالت الشركة: {الكلام}',
    m17DiffConfirmedLater: 'أكّدت الشركة وصول التحويل بعد ذلك.',
    notifGateTransferNew: 'تحويلات وصلت من المكاتب وتنتظر جواب شركتك',
    homeActGateTransferNew: 'افتح التحويلات',
    m17KindTransfer: 'تحويل إلى شركة التأمين',
    drGateReceiptCameWithATransfer:
      'سُجّل هذا المبلغ مع تأكيد تحويل. صحّحه من التحويل نفسه.',
    drGateTransferAnswerAlreadyStands:
      'هذا هو جواب شركتك المسجّل على هذا التحويل. لم يتغيّر شيء.',
    drGateTransferArrivedBeforeItLeft:
      'حوّل المكتب المبلغ يوم {اليوم}، فلا يكون يوم وصوله قبل ذلك.',
    drGateTransferArrivesInTheFuture:
      'يُؤكَّد التحويل بعد أن يصل: اليوم أو قبله.',
    drGateTransferAlreadyWrittenByHand:
      'على الوثيقة {الرقم} مبلغ كتبته شركتك بيدها ويغطي هذا التحويل. اسحبه أولاً ثم أكّد.',
    drGateTransferCameBack:
      'رجع الشيك الذي دُفع به هذا التحويل، فلا جواب عليه. يحوّل المكتب المبلغ من جديد.',
  },
  EN: {
    m17TrTab: 'Transfers',
    m17TrCompanyIntro:
      'What the offices transferred to your company, and what each transfer covers. Confirm that it arrived, or write what differs.',
    m17TrOfficeHeading: 'Sent to the companies',
    m17TrWaitingHeading: 'Waiting to be sent',
    m17TrOfficeIntro:
      'Transfers to the companies on the portal, and what each company answered. The company sees the transfer alone.',
    m17TrLoadError: 'The transfers could not be loaded — try again.',
    m17TrShow: 'Which transfers are shown',
    m17TrAll: 'All',
    m17TrSentCompany: 'Waiting for your company',
    m17TrSentOffice: 'Not answered yet',
    m17TrDiffers: 'Differs',
    m17TrConfirmed: 'Arrived',
    m17TrReturned: 'Its cheque came back',
    m17TrReturnedOn:
      'The cheque that paid this transfer came back on {اليوم}. The amount is still owed to the insurer.',
    m17TrNone: 'No transfers yet',
    m17TrNoneCompany: 'A transfer appears here when the office records it.',
    m17TrNoneOffice:
      'Every transfer you record to a company on the portal appears here at once.',
    m17TrNoneInState: 'No transfers in this state',
    m17TrReference: 'Bank reference',
    m17TrDay: 'Transferred on',
    m17TrPaper: 'Payment voucher',
    m17TrCovers: 'What it covers',
    m17TrColPolicy: 'Policy',
    m17TrColInstalment: 'Instalment',
    m17TrInstalmentOf: '{الرقم} of {العدد}',
    m17TrNoPolicyNumber: 'An amount older than this system',
    m17TrColTotal: 'Total',
    m17TrAnswerArrived: 'The company confirmed it arrived on {اليوم}.',
    m17TrAnswerDiffers: 'The company said {المبلغ} reached it:',
    m17TrAnsweredBy: '{الموظف}, {الوقت}',
    m17TrConfirm: 'Confirm it arrived',
    m17TrConfirmAgain: 'Correct the day it arrived',
    m17TrSayDiffers: 'It differs',
    m17TrPanelConfirm: 'Confirm transfer {المرجع}',
    m17TrPanelDiffers: 'What differs in transfer {المرجع}?',
    m17TrConfirmIntro:
      'The amount is {المبلغ}. It is recorded as received on each policy by its part, and you do not type it again.',
    m17TrArrivedOn: 'Day it arrived',
    m17TrDiffersIntro:
      'The office transferred {المبلغ}. What you write reaches the office, and the difference stays open there until a person reviews it.',
    m17TrDiffersTakesBack:
      'Your company confirmed this transfer before. Writing a difference withdraws what was recorded as received from it.',
    m17TrArrivedAmount: 'Amount that arrived',
    m17TrArrivedAmountHint: 'Write 0 if nothing arrived.',
    m17TrNote: 'What differs',
    m17TrNoteHint:
      'For example: a policy that is not ours, or a missing amount. At least ten characters.',
    m17TrSend: 'Send to the office',
    m17TrFailed: 'The answer was not saved. Try again.',
    m17TrConfirmedToast: 'The transfer is recorded as arrived.',
    m17TrDiffersToast: 'The difference reached the office.',
    m17TrWithTransfer: 'Recorded with a confirmed transfer',
    m17DiffInsurerSays: 'The insurer says the transfer differs',
    m17DiffTheirWords: 'The company said: {الكلام}',
    m17DiffConfirmedLater: 'The company confirmed the transfer afterwards.',
    notifGateTransferNew: 'Transfers from offices waiting for your company',
    homeActGateTransferNew: 'Open the transfers',
    m17KindTransfer: 'Transfer to the insurer',
    drGateReceiptCameWithATransfer:
      'This amount was recorded when a transfer was confirmed. Correct it on the transfer.',
    drGateTransferAnswerAlreadyStands:
      'This is already your company’s answer on this transfer. Nothing changed.',
    drGateTransferArrivedBeforeItLeft:
      'The office transferred it on {اليوم}, so it did not arrive before that day.',
    drGateTransferArrivesInTheFuture:
      'A transfer is confirmed once it arrived: today or before.',
    drGateTransferAlreadyWrittenByHand:
      'Policy {الرقم} has an amount your company typed that already covers this transfer. Withdraw it first, then confirm.',
    drGateTransferCameBack:
      'The cheque that paid this transfer came back, so there is nothing to answer. The office transfers the amount again.',
  },
} as const;
