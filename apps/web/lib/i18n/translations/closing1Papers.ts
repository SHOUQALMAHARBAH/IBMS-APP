/** CLOSING STAGE 1 — every Arabic sentence here is registered in `docs/arabic-written-by-engineer.md` §٧٩. */
export const CLOSING1_PAPERS = {
  AR: {
    c1CategoryFormSource: 'الورقة الأصلية لنموذج من نماذج المكتب',
    c1CategoryPrivacyPaper: 'ورقة من أوراق الخصوصية',
    c1pOpen: 'النموذج الورقي',
    c1pLoadError: 'تعذّر فتح النموذج. حاول مرة أخرى.',
    c1pPrintPdf: 'تنزيل النموذج (PDF)',
    c1pPrintWord: 'تنزيله ملف Word',
    c1pTopReason: 'سبب فتح البيانات السرّية جداً',
    c1pTopReasonHint:
      'اكتبه إن أردت أن تظهر في الورقة أو أن تفتح النسخة الموقَّعة. من دونه تُطبع خاناتها مغلقة.',
    c1pTopClosed:
      'في هذا النموذج بيانات «سرّي جداً» لا تملك صلاحية فتحها، فتُطبع خاناتها مغلقة.',
    c1pWrite: 'أكمل ما لا يقوله السجل',
    c1pSave: 'احفظ ما كتبته',
    c1pSaved: 'حُفظ ما كتبته على النموذج.',
    c1pSigned: 'النسخة الموقَّعة',
    c1pSignedSave: 'احفظ النسخة الموقَّعة',
    c1pSignedSaved: 'حُفظت النسخة الموقَّعة على السجل.',
    c1pSignedFiled:
      'النسخة الموقَّعة محفوظة، ولا يتغيّر ما كُتب على النموذج بعدها.',
    c1pSignedOpen: 'افتح النسخة الموقَّعة',
    c1pSignedClosed:
      'قد تحمل النسخة الموقَّعة بيانات «سرّي جداً» لا تملك صلاحية فتحها.',
    c1pSignAfterFinish:
      'تُرفع النسخة الموقَّعة بعد أن يكتمل هذا النموذج في شاشة سجله.',
    c1pDrNeedsRecord:
      'هذا النموذج يفتحه ويكمله من يملك صلاحية سجله. اطلبها من مدير المكتب.',
    c1pDrOwnScreen: 'يُكمَل هذا النموذج من شاشة سجله، لا من هنا.',
    c1pDrNotFinished:
      'لم يكتمل هذا النموذج بعد. أكمله من شاشة سجله، ثم ارفع نسخته الموقَّعة.',
    c1pDrChanged:
      'كتب زميلك على هذا النموذج أو أنهاه بعد أن فتحته. أغلق النموذج وافتحه من جديد، ثم أكمل.',
    c1pDrSigned:
      'النسخة الموقَّعة من هذا النموذج محفوظة، فلا يتغيّر ما كُتب عليه.',
  },
  EN: {
    c1CategoryFormSource: 'The original paper of an office form',
    c1CategoryPrivacyPaper: 'A privacy paper',
    c1pOpen: 'The paper form',
    c1pLoadError: 'The form could not be opened. Try again.',
    c1pPrintPdf: 'Download the form (PDF)',
    c1pPrintWord: 'Download as a Word file',
    c1pTopReason: 'Reason for opening the top-grade data',
    c1pTopReasonHint:
      'Write it if it should appear on the paper, or to open the signed copy. Without it those boxes print closed.',
    c1pTopClosed:
      'This form holds top-grade data that you may not open, so those boxes print closed.',
    c1pWrite: 'Fill what the record does not say',
    c1pSave: 'Save what I wrote',
    c1pSaved: 'What you wrote is saved on the form.',
    c1pSigned: 'The signed copy',
    c1pSignedSave: 'Save the signed copy',
    c1pSignedSaved: 'The signed copy is saved on the record.',
    c1pSignedFiled:
      'The signed copy is kept, and what the form says no longer changes.',
    c1pSignedOpen: 'Open the signed copy',
    c1pSignedClosed:
      'The signed copy may hold top-grade data that you may not open.',
    c1pSignAfterFinish:
      'The signed copy is filed once this form is finished on the screen of its record.',
    c1pDrNeedsRecord:
      'This form is opened and filled by whoever holds the permission of its record. Ask the office administrator.',
    c1pDrOwnScreen:
      'This form is filled on the screen of its record, not here.',
    c1pDrNotFinished:
      'This form is not finished yet. Finish it on the screen of its record, then file its signed copy.',
    c1pDrChanged:
      'A colleague wrote on this form, or finished it, after you opened it. Close it, open it again, then go on.',
    c1pDrSigned:
      'The signed copy of this form is kept, so what it says does not change.',
  },
} as const;
