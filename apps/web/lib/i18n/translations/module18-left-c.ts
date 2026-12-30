// MODULE 18 — what was left of module 11 (OWNER DECISION 242): the words of a declared act, a free
// text that holds a long run of digits, an insurer with no line, the plan's document and the proof
// of the licence's renewal.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is to be
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md`.
export const MODULE18_LEFT_C = {
  AR: {
    // 7a — `/internal-controls`, the declared acts.
    m18cActDpiaSecondRow: 'من وقّع صفّاً من النموذج / من وقّع صفّاً ثانياً منه',
    m18cDeclaredActUnnamed: 'عملية لم تُسمَّ بعد',
    m18cRoleNameNotKept: 'دور لم يعد اسمه محفوظاً',
    // 7c — under a free-text box.
    m18cNoLongDigitRun:
      'لا يُكتب هنا اثنا عشر رقماً متتالياً أو أكثر. رقم البطاقة أو الحساب لا يُكتب في نصّ حرّ.',
    // 7b — an insurer with no line, where a line would be chosen.
    m18cNoLinesAddFirst:
      'أضف فروع التأمين التي تكتبها الشركة من «تعديل» في أعلى ملفها، ثم عُد إلى هنا.',
    m18cNoLinesOpenEdit: 'تعديل ملف الشركة وإضافة فروعها',
    m18cNoLinesAskHolder:
      'يضيف فروع الشركة من يحمل صلاحية تعديل ملفها. اطلب منه إضافتها، ثم عُد إلى هنا.',
    // 8a — the business-continuity plan's document.
    m18cBcpDocument: 'وثيقة الخطة',
    m18cBcpNoDocument: 'لم تُرفَع وثيقة الخطة بعد',
    m18cBcpReplaceHint: 'رفع وثيقة جديدة يضعها مكان الوثيقة الحالية.',
    // 8b — the proof that the office's own licence renewal was filed.
    m18cRenewalProofHeld: 'إثبات تقديم طلب تجديد الترخيص',
    m18cRenewalProofLaterHeading: 'إرفاق إثبات تقديم طلب تجديد الترخيص',
    m18cRenewalProofLaterIntro:
      'سُجِّل تقديم طلب تجديد الترخيص بلا إثبات. ارفع الإثبات واكتب رقمه لدى البنك المركزي. يُرفَق مرة واحدة ولا يُستبدَل.',
    m18cRenewalProofAttach: 'إرفاق الإثبات',
    drBrokerRenewalProofAlreadyHeld:
      'لطلب تجديد الترخيص إثبات محفوظ، والإثبات لا يُستبدَل.',
    drBrokerRenewalNotFiledYet:
      'لم يُسجَّل تقديم طلب تجديد الترخيص بعد. سجّل تقديمه أولاً، ومعه الإثبات.',
  },
  EN: {
    m18cActDpiaSecondRow:
      'Who signed one row of the form / who signed a second row of it',
    m18cDeclaredActUnnamed: 'An act that has no name yet',
    m18cRoleNameNotKept: 'A role whose name is no longer kept',
    m18cNoLongDigitRun:
      'Twelve digits or more in a row cannot be written here. A card or account number is not written in free text.',
    m18cNoLinesAddFirst:
      'Add the lines this company writes from “Edit” at the top of its file, then come back here.',
    m18cNoLinesOpenEdit: 'Edit the company’s file and add its lines',
    m18cNoLinesAskHolder:
      'The company’s lines are added by whoever may edit its file. Ask them to add the lines, then come back here.',
    m18cBcpDocument: 'The plan’s document',
    m18cBcpNoDocument: 'The plan’s document has not been uploaded yet',
    m18cBcpReplaceHint:
      'Uploading a new document puts it in the place of the current one.',
    m18cRenewalProofHeld: 'Proof that the licence renewal application was filed',
    m18cRenewalProofLaterHeading:
      'Attach the proof that the licence renewal application was filed',
    m18cRenewalProofLaterIntro:
      'The licence renewal application was recorded without a proof. Upload the proof and write its number at the Central Bank. It is attached once and is not replaced.',
    m18cRenewalProofAttach: 'Attach the proof',
    drBrokerRenewalProofAlreadyHeld:
      'The licence renewal application already holds a proof, and a proof is not replaced.',
    drBrokerRenewalNotFiledYet:
      'No licence renewal application is recorded yet. Record it first, with its proof.',
  },
} as const;
